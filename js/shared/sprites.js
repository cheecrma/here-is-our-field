/* ============================================================
   스프라이트 경로 통합 관리
   ============================================================
   - 게임에 추가할 이미지가 있으면 여기에 경로만 채우면 자동 적용
   - 경로가 빈 문자열이면 게임은 CSS/이모지 폴백을 사용
   ============================================================ */

export const SPRITE_PATHS = {
  // 지면 / 작물 / 장애물
  'ground':         '',
  'crop-wheat':     '',
  'crop-corn':      '',
  'crop-carrot':    '',
  'crop-cabbage':   '',
  'rock':           '',

  // 트랙터 방향별
  'tractor-up':     'assets/tractor/tractor-up.png',
  'tractor-down':   'assets/tractor/tractor-down.png',
  'tractor-left':   'assets/tractor/tractor-left.png',
  'tractor-right':  'assets/tractor/tractor-right.png',
};

// 작물 이모지 → 스프라이트 타입 매핑
export const CROP_TYPE_BY_EMOJI = {
  '🌾': 'crop-wheat',
  '🌽': 'crop-corn',
  '🥕': 'crop-carrot',
  '🥬': 'crop-cabbage',
};
