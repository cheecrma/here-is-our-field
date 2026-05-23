/* ============================================================
   햅틱 (모바일 진동) - navigator.vibrate 래퍼
   ============================================================
   - 데스크탑 / 진동 미지원 기기에서는 조용히 무시
   - 사용: vibrate(10)  // 10ms 단발
   -      vibrate([10, 30, 10])  // 패턴 (진동-쉼-진동)
   ============================================================ */

const supported = typeof navigator !== 'undefined' && 'vibrate' in navigator;

// 너무 빠른 연속 호출 방지 (메인 스레드 부담 + 진동 겹침)
let lastVibrateAt = 0;
const THROTTLE_MS = 40;

export function vibrate(pattern = 10) {
  if (!supported) return;
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  if (now - lastVibrateAt < THROTTLE_MS) return;
  lastVibrateAt = now;
  try {
    navigator.vibrate(pattern);
  } catch {
    // 일부 브라우저 정책에 따라 throw 가능
  }
}

// 사전 정의 패턴 (게임에서 일관된 햅틱 톤 유지용)
export const HAPTIC = {
  tap:        8,
  light:      10,
  medium:     20,
  collect:    14,
  combo:      [10, 25, 10],
  hit:        [40, 30, 40],
  gameover:   [60, 50, 120],
  clear:      [40, 40, 60, 40, 100],
};
