/* ============================================================
   게임 로직 - 스테이지 초기화 / 슬라이드 이동 / 수확 / 클리어
   ============================================================ */

import {
  BOARD_SIZE, CROP_EMOJIS,
  CELL_EMPTY, CELL_CROP, CELL_ROCK,
  toScreen, updateCellEl,
} from './board.js';
import { positionTractor } from './tractor.js';
import {
  spawnScorePopup, spawnParticles,
  showComboBanner, shakeBoard, bumpElement,
} from '../shared/effects.js';
import { vibrate, HAPTIC } from '../shared/haptic.js';

// 방향 벡터
const DIRS = {
  up:    { dr: -1, dc:  0, rotate: 0   },
  right: { dr:  0, dc:  1, rotate: 90  },
  down:  { dr:  1, dc:  0, rotate: 180 },
  left:  { dr:  0, dc: -1, rotate: 270 },
};

/* ============================================================
   스테이지 1 초기화
   ============================================================ */
export function initStage1(state) {
  state.board = [];
  state.cropIcons = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    const row = [];
    const iconRow = [];
    for (let c = 0; c < BOARD_SIZE; c++) {
      row.push(CELL_CROP);
      iconRow.push(CROP_EMOJIS[Math.floor(Math.random() * CROP_EMOJIS.length)]);
    }
    state.board.push(row);
    state.cropIcons.push(iconRow);
  }

  // 돌 장애물 7개 (퍼즐 풀이 보장된 배치)
  const rocks = [
    [0, 4], [4, 0], [4, 7], [7, 4],
    [2, 2], [5, 3], [2, 6],
  ];
  for (const [r, c] of rocks) {
    state.board[r][c] = CELL_ROCK;
  }

  state.tractor = { r: 0, c: 0 };
  state.board[0][0] = CELL_EMPTY;

  state.moves = 0;
  state.cleared = false;
  state.isMoving = false;
  state.lastDirKey = 'tractor-down';
  state.prevTractorR = 0;
  state.bufferedDir = null;

  state.totalScore = 0;
  state.comboCount = 0;
  if (state.comboResetTimer) {
    clearTimeout(state.comboResetTimer);
    state.comboResetTimer = null;
  }
  if (state.zIndexSettleTimer) {
    clearTimeout(state.zIndexSettleTimer);
    state.zIndexSettleTimer = null;
  }
}

/* ============================================================
   슬라이드 이동 (방향 입력 → 끝까지 미끄러져 작물 수확)
   - 슬라이드 중 입력은 bufferedDir에 큐로 저장 → 끝나면 이어 실행
   - 수확 셀은 즉시 board[][] = EMPTY로 갱신 (중복 수확 방지)
   ============================================================ */
export function move(state, direction) {
  if (state.cleared) return;
  if (state.isMoving) {
    state.bufferedDir = direction;
    return;
  }

  const dir = DIRS[direction];
  if (!dir) return;

  let nr = state.tractor.r;
  let nc = state.tractor.c;
  const harvested = [];

  while (true) {
    const tr = nr + dir.dr;
    const tc = nc + dir.dc;
    if (tr < 0 || tr >= BOARD_SIZE || tc < 0 || tc >= BOARD_SIZE) break;
    if (state.board[tr][tc] === CELL_ROCK) break;
    nr = tr;
    nc = tc;
    if (state.board[nr][nc] === CELL_CROP) {
      harvested.push([nr, nc]);
      state.board[nr][nc] = CELL_EMPTY;
    }
  }

  // 막혀서 못 움직임 → 방향만 갱신 (시각적 피드백)
  if (nr === state.tractor.r && nc === state.tractor.c) {
    positionTractor(state, state.tractor.r, state.tractor.c, dir.rotate);
    return;
  }

  state.isMoving = true;
  state.moves++;

  state.tractor.r = nr;
  state.tractor.c = nc;
  positionTractor(state, nr, nc, dir.rotate);
  updateStats(state);

  // 햅틱 (move 한 번에 한 번만, 수확량에 따라 강도 증가)
  if      (harvested.length >= 5) vibrate(HAPTIC.hit);
  else if (harvested.length >= 3) vibrate(HAPTIC.combo);
  else if (harvested.length >= 1) vibrate(HAPTIC.collect);
  else                            vibrate(HAPTIC.tap);  // 빈 이동도 살짝

  // 수확 애니메이션 트리거 (보드는 위에서 이미 EMPTY로 변경됨)
  harvested.forEach(([hr, hc], i) => {
    const delay = (i / Math.max(harvested.length, 1)) * 130;
    setTimeout(() => harvestCell(state, hr, hc), delay);
  });

  // 슬라이드 끝나면 잠금 해제 + 버퍼된 다음 방향 실행
  setTimeout(() => {
    state.isMoving = false;
    if (state.bufferedDir && !state.cleared) {
      const next = state.bufferedDir;
      state.bufferedDir = null;
      move(state, next);
    } else {
      checkClear(state);
    }
  }, 180);
}

/* ============================================================
   한 칸 수확 + 아케이드 이펙트
   - board[r][c]는 move()에서 이미 EMPTY로 갱신됨
   - 여기선 콤보/점수/팝업/파티클/시각 펑 효과만 처리
   ============================================================ */
export function harvestCell(state, r, c) {
  const idx = r * BOARD_SIZE + c;
  const cellEl = state.boardEl.children[idx];
  if (!cellEl || !cellEl.classList.contains('tile-crop')) return;

  // 콤보 + 점수
  state.comboCount++;
  const points = 10 + (state.comboCount - 1) * 5;
  state.totalScore += points;

  // 이펙트 좌표
  const { x, y } = toScreen(state, r, c);
  const cx = x + state.TILE_SIZE / 2;
  const cy = y + state.TILE_SIZE / 2;

  spawnScorePopup(state.fxLayerEl, cx, y + state.TILE_SIZE * 0.2, points, state.comboCount);
  spawnParticles(state.fxLayerEl, cx, cy, state.comboCount);
  bumpElement(state.scoreEl, 'score-bump');
  if (state.comboCount >= 3) showComboBanner(state.comboBannerEl, state.comboCount);
  if (state.comboCount >= 5) shakeBoard(state.boardEl);
  // 햅틱은 move() 한 번에 한 번만 (수확 N칸마다 진동하면 메인 스레드 부담 + 어색)

  // 800ms 동안 추가 수확 없으면 콤보 리셋
  if (state.comboResetTimer) clearTimeout(state.comboResetTimer);
  state.comboResetTimer = setTimeout(() => {
    state.comboCount = 0;
  }, 800);

  cellEl.classList.add('harvesting');
  setTimeout(() => {
    updateCellEl(state, cellEl, r, c);
    updateStats(state);
    checkClear(state);
  }, 220);
}

/* ============================================================
   통계 & 클리어
   ============================================================ */
export function countRemaining(state) {
  let cnt = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (state.board[r][c] === CELL_CROP) cnt++;
    }
  }
  return cnt;
}

export function updateStats(state) {
  state.movesEl.textContent     = state.moves;
  state.remainingEl.textContent = countRemaining(state);
  state.scoreEl.textContent     = state.totalScore;
}

export function checkClear(state) {
  if (countRemaining(state) === 0 && !state.cleared) {
    state.cleared = true;
    state.clearMsgEl.innerHTML =
      `⭐ <b>${state.totalScore}점</b> · ${state.moves}번 이동<br>모든 농작물을 수확했어요! 🌾`;
    state.overlayEl.classList.add('show');
    vibrate(HAPTIC.clear);  // 클리어 축포 진동
  }
}
