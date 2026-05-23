/* ============================================================
   공통 입력 핸들러 - 키보드 / 터치 스와이프 / 마우스 드래그
   ============================================================
   사용법:
     const cleanup = createDirectionalInput({
       onDir: (dir) => { ... },   // dir: 'up' | 'down' | 'left' | 'right'
       swipeTarget: someEl,        // 스와이프 받을 요소 (선택)
       swipeThreshold: 30,         // 스와이프 최소 거리 (px)
     });
     // 게임 종료 시:
     cleanup();
   ============================================================ */

const KEY_TO_DIR = {
  'ArrowUp':    'up',   'w': 'up',    'W': 'up',
  'ArrowDown':  'down', 's': 'down',  'S': 'down',
  'ArrowLeft':  'left', 'a': 'left',  'A': 'left',
  'ArrowRight': 'right','d': 'right', 'D': 'right',
};

export function createDirectionalInput({ onDir, swipeTarget = null, swipeThreshold = 30 }) {
  const handleKey = (e) => {
    const dir = KEY_TO_DIR[e.key];
    if (dir) {
      e.preventDefault();
      onDir(dir);
    }
  };

  let touchStart = null;
  const onTouchStart = (e) => {
    const t = e.touches ? e.touches[0] : e;
    touchStart = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    if (!touchStart) return;
    const t = (e.changedTouches && e.changedTouches[0]) || e;
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < swipeThreshold) return;
    if (absX > absY) {
      onDir(dx > 0 ? 'right' : 'left');
    } else {
      onDir(dy > 0 ? 'down' : 'up');
    }
  };

  window.addEventListener('keydown', handleKey);
  if (swipeTarget) {
    swipeTarget.addEventListener('touchstart', onTouchStart, { passive: true });
    swipeTarget.addEventListener('touchend',   onTouchEnd,   { passive: true });
    swipeTarget.addEventListener('mousedown',  onTouchStart);
    swipeTarget.addEventListener('mouseup',    onTouchEnd);
  }

  return function cleanup() {
    window.removeEventListener('keydown', handleKey);
    if (swipeTarget) {
      swipeTarget.removeEventListener('touchstart', onTouchStart);
      swipeTarget.removeEventListener('touchend',   onTouchEnd);
      swipeTarget.removeEventListener('mousedown',  onTouchStart);
      swipeTarget.removeEventListener('mouseup',    onTouchEnd);
    }
  };
}
