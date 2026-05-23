/* ============================================================
   퍼즐 게임 진입점 - mount / unmount
   ============================================================
   - main.js가 startGame('puzzle') 호출 시 동적으로 import
   - mount(rootEl, { onExit }): DOM/리스너 구성, 게임 시작
   - unmount(): 모든 리스너/타이머 정리
   ============================================================ */

import {
  BOARD_SIZE,
  recalcLayout, createTileEl, positionTile, updateCellEl,
} from './board.js';
import { createTractorEl, positionTractor } from './tractor.js';
import { initStage1, move, updateStats } from './logic.js';
import { createDirectionalInput } from '../shared/input.js';

let state = null;
let cleanupFns = [];

/* ============================================================
   상태 객체 생성 (한 게임 인스턴스의 모든 가변 상태)
   ============================================================ */
function createState() {
  return {
    // 레이아웃 (리사이즈 시 갱신)
    TILE_SIZE: 56,
    offsetX: 0,
    offsetY: 0,

    // 게임 상태
    board: [],
    cropIcons: [],
    tractor: { r: 0, c: 0 },
    prevTractorR: 0,
    moves: 0,
    isMoving: false,
    cleared: false,
    lastDirKey: 'tractor-down',
    bufferedDir: null,

    // 아케이드 상태
    totalScore: 0,
    comboCount: 0,
    comboResetTimer: null,
    zIndexSettleTimer: null,

    // DOM 참조 (mount에서 설정)
    boardEl: null,
    tractorEl: null,
    fxLayerEl: null,
    movesEl: null,
    remainingEl: null,
    scoreEl: null,
    overlayEl: null,
    clearMsgEl: null,
    comboBannerEl: null,
  };
}

/* ============================================================
   보드 전체 렌더링
   ============================================================ */
function renderBoard() {
  recalcLayout(state);
  state.boardEl.innerHTML = '';

  // 타일 8x8 (r * BOARD_SIZE + c 순서 → boardEl.children[idx] 접근 호환)
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const tileEl = createTileEl(r, c);
      positionTile(state, tileEl, r, c);
      updateCellEl(state, tileEl, r, c);
      state.boardEl.appendChild(tileEl);
    }
  }

  // 트랙터 (boardEl의 마지막 자식 → 동일 z일 때 DOM 후순위로 위에)
  state.tractorEl = createTractorEl();
  state.boardEl.appendChild(state.tractorEl);

  // FX 레이어 (점수팝업/파티클이 보드 위로 뜸)
  state.fxLayerEl = document.createElement('div');
  state.fxLayerEl.id = 'fx-layer';
  state.boardEl.appendChild(state.fxLayerEl);

  requestAnimationFrame(() => {
    positionTractor(state, state.tractor.r, state.tractor.c, undefined, true);
  });

  updateStats(state);
}

// 화면 크기 변경 시 모든 타일/트랙터 재배치
function repositionAll() {
  recalcLayout(state);
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const tileEl = state.boardEl.children[r * BOARD_SIZE + c];
      if (tileEl) positionTile(state, tileEl, r, c);
    }
  }
  if (state.tractorEl) {
    positionTractor(state, state.tractor.r, state.tractor.c, undefined, true);
  }
}

/* ============================================================
   마운트 - DOM 구성 + 리스너 부착 + 게임 시작
   ============================================================ */
export function mount(rootEl, options = {}) {
  rootEl.innerHTML = `
    <div class="puzzle-view">
      <header class="puzzle-header">
        <div class="puzzle-header-row">
          <button class="header-btn restart-btn" data-action="restart">🔄<span class="btn-text"> 다시하기</span></button>
          <div class="stats">
            <div class="stat-box score">⭐ <span data-stat="score">0</span></div>
            <div class="stat-box">이동 <span data-stat="moves">0</span></div>
            <div class="stat-box">남은 <span data-stat="remaining">0</span></div>
          </div>
          <button class="header-btn back-btn" data-action="back-menu">←<span class="btn-text"> 메뉴</span></button>
        </div>
      </header>

      <div id="board"></div>

      <div class="hint">⬅️⬆️⬇️➡️ 방향키 / WASD / 화면 스와이프</div>

      <div id="combo-banner"></div>
      <div id="clear-overlay" class="overlay">
        <div class="clear-card">
          <h2>🎉 클리어!</h2>
          <p data-el="clear-msg">완료!</p>
          <div class="clear-actions">
            <button data-action="play-again">🌱 다시 플레이</button>
            <button data-action="back-menu" class="secondary">← 메뉴</button>
          </div>
        </div>
      </div>
    </div>
  `;

  // 상태 초기화 + DOM 참조 캐시
  state = createState();
  state.boardEl       = rootEl.querySelector('#board');
  state.movesEl       = rootEl.querySelector('[data-stat="moves"]');
  state.remainingEl   = rootEl.querySelector('[data-stat="remaining"]');
  state.scoreEl       = rootEl.querySelector('[data-stat="score"]');
  state.comboBannerEl = rootEl.querySelector('#combo-banner');
  state.overlayEl     = rootEl.querySelector('#clear-overlay');
  state.clearMsgEl    = rootEl.querySelector('[data-el="clear-msg"]');

  // 게임 시작
  initStage1(state);
  renderBoard();

  // 입력 핸들러
  cleanupFns.push(createDirectionalInput({
    onDir: (dir) => move(state, dir),
    swipeTarget: state.boardEl,
  }));

  // 리사이즈 핸들러
  const onResize = () => repositionAll();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  cleanupFns.push(() => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
  });

  // 버튼 액션
  const onRestart = () => {
    state.overlayEl.classList.remove('show');
    initStage1(state);
    renderBoard();
  };
  const onBack = () => options.onExit?.();

  rootEl.querySelectorAll('[data-action="restart"], [data-action="play-again"]').forEach(b => {
    b.addEventListener('click', onRestart);
    cleanupFns.push(() => b.removeEventListener('click', onRestart));
  });
  rootEl.querySelectorAll('[data-action="back-menu"]').forEach(b => {
    b.addEventListener('click', onBack);
    cleanupFns.push(() => b.removeEventListener('click', onBack));
  });
}

/* ============================================================
   언마운트 - 리스너/타이머 정리
   ============================================================ */
export function unmount() {
  cleanupFns.forEach(fn => {
    try { fn(); } catch (e) { console.warn('cleanup failed', e); }
  });
  cleanupFns = [];
  if (state) {
    if (state.comboResetTimer)   clearTimeout(state.comboResetTimer);
    if (state.zIndexSettleTimer) clearTimeout(state.zIndexSettleTimer);
  }
  state = null;
}
