/* ============================================================
   퍼즐 보드 - 좌표계, 타일 DOM 생성/배치/갱신
   ============================================================ */

import { SPRITE_PATHS, CROP_TYPE_BY_EMOJI } from '../shared/sprites.js';

// 상수
export const BOARD_SIZE = 8;
export const CROP_EMOJIS = ['🌾', '🌽', '🥕', '🥬'];
export const CELL_EMPTY = 0;
export const CELL_CROP  = 1;
export const CELL_ROCK  = 2;

// (row, col) → 타일 박스 좌상단 픽셀 좌표
export function toScreen(state, r, c) {
  return {
    x: c * state.TILE_SIZE + state.offsetX,
    y: r * state.TILE_SIZE + state.offsetY,
  };
}

// 보드 크기에 맞춰 TILE_SIZE / offset 재계산
//  - TOP_ROOM: row 0의 트랙터/작물이 위로 솟아오를 여유 (TILE_SIZE 비율)
//  - BOTTOM_ROOM: 아래쪽 안정감용 여유공간 (트랙터가 row 7에서 살짝 아래로 솟는 것도 흡수)
//  - SIDE_ROOM: col 0/7의 스프라이트가 좌우로 살짝 튀어나갈 여유
//  → 격자가 보드 정중앙 대신 위/아래 여유 안에 자연스럽게 배치됨
export function recalcLayout(state) {
  const rect = state.boardEl.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const padding     = 8;
  const TOP_ROOM    = 0.6;
  const BOTTOM_ROOM = 0.4;   // 트랙터가 약간 아래로 내려가도 안 잘리도록
  const SIDE_ROOM   = 0.12;

  // 격자 + 모든 여유공간이 들어가도록 TILE_SIZE 산출
  const widthLimit  = (rect.width  - padding * 2) / (BOARD_SIZE + 2 * SIDE_ROOM);
  const heightLimit = (rect.height - padding * 2) / (BOARD_SIZE + TOP_ROOM + BOTTOM_ROOM);
  state.TILE_SIZE = Math.max(20, Math.floor(Math.min(widthLimit, heightLimit)));

  const gridSize    = state.TILE_SIZE * BOARD_SIZE;
  const topRoom     = state.TILE_SIZE * TOP_ROOM;
  const bottomRoom  = state.TILE_SIZE * BOTTOM_ROOM;

  state.offsetX = (rect.width - gridSize) / 2;
  // 위/아래 여유공간을 우선 확보하고, 남은 vertical은 균등 분배
  state.offsetY = topRoom + (rect.height - gridSize - topRoom - bottomRoom) / 2;
}

// 타일 DOM 요소 한 칸 생성 (그림자/스프라이트/폴백 포함)
export function createTileEl(r, c) {
  const tileEl = document.createElement('div');
  tileEl.className = 'tile';
  tileEl.dataset.r = r;
  tileEl.dataset.c = c;

  const shadowEl = document.createElement('div');
  shadowEl.className = 'tile-shadow';
  tileEl.appendChild(shadowEl);

  const spriteEl = document.createElement('img');
  spriteEl.className = 'tile-sprite';
  spriteEl.alt = '';
  tileEl.appendChild(spriteEl);

  const fallbackEl = document.createElement('span');
  fallbackEl.className = 'tile-fallback';
  tileEl.appendChild(fallbackEl);

  return tileEl;
}

// 타일 위치/크기/z-index 설정
export function positionTile(state, tileEl, r, c) {
  const { x, y } = toScreen(state, r, c);
  tileEl.style.width    = state.TILE_SIZE + 'px';
  tileEl.style.height   = state.TILE_SIZE + 'px';
  tileEl.style.left     = x + 'px';
  tileEl.style.top      = y + 'px';
  tileEl.style.zIndex   = r * 2;       // 앞 행이 위로 그려지도록
  tileEl.style.fontSize = state.TILE_SIZE + 'px';  // .tile-fallback의 % 기준
}

// 한 칸의 모양 갱신 (board[r][c] 상태에 따라)
export function updateCellEl(state, cellEl, r, c) {
  const type = state.board[r][c];
  cellEl.classList.remove('tile-crop', 'tile-rock', 'tile-empty', 'harvesting', 'has-sprite');

  const spriteEl   = cellEl.querySelector('.tile-sprite');
  const fallbackEl = cellEl.querySelector('.tile-fallback');

  let dataType = 'ground';
  let fallbackText = '';

  if (type === CELL_CROP) {
    cellEl.classList.add('tile-crop');
    dataType = CROP_TYPE_BY_EMOJI[state.cropIcons[r][c]] || 'crop-wheat';
    fallbackText = state.cropIcons[r][c];
  } else if (type === CELL_ROCK) {
    cellEl.classList.add('tile-rock');
    dataType = 'rock';
    fallbackText = '🪨';
  } else {
    cellEl.classList.add('tile-empty');
  }

  if (spriteEl) {
    spriteEl.dataset.type = dataType;
    const path = SPRITE_PATHS[dataType] || '';
    if (path) {
      spriteEl.src = path;
      cellEl.classList.add('has-sprite');
    } else {
      spriteEl.removeAttribute('src');
    }
  }
  if (fallbackEl) {
    fallbackEl.style.animation = '';
    fallbackEl.textContent = fallbackText;
  }
}
