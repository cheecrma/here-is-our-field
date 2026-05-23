/* ============================================================
   트랙터 - DOM 생성, 위치/방향 적용
   ============================================================ */

import { SPRITE_PATHS } from '../shared/sprites.js';
import { toScreen } from './board.js';

// 회전 각도 → 방향 스프라이트 키 (폴백 이모지 회전 각도이기도 함)
const TRACTOR_FALLBACK_ROTATE = {
  'tractor-up':     0,
  'tractor-right':  90,
  'tractor-down':   180,
  'tractor-left':   270,
};

// 트랙터 DOM 요소 생성 (그림자/스프라이트/이모지 폴백 포함)
export function createTractorEl() {
  const tractorEl = document.createElement('div');
  tractorEl.id = 'tractor';

  const shadow = document.createElement('div');
  shadow.className = 'tractor-shadow';
  tractorEl.appendChild(shadow);

  const sprite = document.createElement('img');
  sprite.className = 'tractor-sprite';
  sprite.alt = '';
  tractorEl.appendChild(sprite);

  const fallback = document.createElement('span');
  fallback.className = 'tractor-fallback';
  fallback.textContent = '🚜';
  tractorEl.appendChild(fallback);

  return tractorEl;
}

// 트랙터 위치/방향 적용
//  - rotateDeg가 주어지면 그에 맞춰 스프라이트/방향 교체
//  - immediate=true면 슬라이드 transition 일시 정지 (초기 배치/리사이즈용)
//  - 위로 슬라이드 시 z-index 빨려들어감 방지:
//    슬라이드 중에는 max(prev, new) 행 기준 z 유지, 끝나면 새 행으로 정착
export function positionTractor(state, r, c, rotateDeg, immediate) {
  if (!state.tractorEl) return;

  const { x, y } = toScreen(state, r, c);

  if (immediate) {
    state.tractorEl.style.transition = 'none';
  }

  state.tractorEl.style.width    = state.TILE_SIZE + 'px';
  state.tractorEl.style.height   = state.TILE_SIZE + 'px';
  state.tractorEl.style.left     = x + 'px';
  state.tractorEl.style.top      = y + 'px';
  state.tractorEl.style.fontSize = state.TILE_SIZE + 'px';

  // z-index 처리
  if (state.zIndexSettleTimer) {
    clearTimeout(state.zIndexSettleTimer);
    state.zIndexSettleTimer = null;
  }
  if (immediate) {
    state.tractorEl.style.zIndex = r * 2 + 1;
  } else {
    state.tractorEl.style.zIndex = Math.max(state.prevTractorR, r) * 2 + 1;
    state.zIndexSettleTimer = setTimeout(() => {
      state.tractorEl.style.zIndex = r * 2 + 1;
      state.zIndexSettleTimer = null;
    }, 180);
  }
  state.prevTractorR = r;

  // 방향 결정
  let dirKey = state.lastDirKey;
  if (rotateDeg !== undefined) {
    switch (rotateDeg) {
      case 0:   dirKey = 'tractor-up';    break;
      case 90:  dirKey = 'tractor-right'; break;
      case 180: dirKey = 'tractor-down';  break;
      case 270: dirKey = 'tractor-left';  break;
    }
  }
  applyTractorDirection(state, dirKey);

  if (immediate) {
    void state.tractorEl.offsetWidth;
    state.tractorEl.style.transition = '';
  }
}

// 방향별 스프라이트 src 교체 (이미지 없으면 폴백 이모지 회전)
export function applyTractorDirection(state, dirKey) {
  state.lastDirKey = dirKey;
  const spriteEl   = state.tractorEl.querySelector('.tractor-sprite');
  const fallbackEl = state.tractorEl.querySelector('.tractor-fallback');

  const path = SPRITE_PATHS[dirKey] || '';
  if (spriteEl) {
    spriteEl.dataset.type = dirKey;
    if (path) {
      spriteEl.src = path;
      state.tractorEl.classList.add('has-sprite');
    } else {
      spriteEl.removeAttribute('src');
      state.tractorEl.classList.remove('has-sprite');
    }
  }
  if (fallbackEl) {
    const deg = TRACTOR_FALLBACK_ROTATE[dirKey] ?? 0;
    fallbackEl.style.transform = `rotate(${deg}deg)`;
  }
}
