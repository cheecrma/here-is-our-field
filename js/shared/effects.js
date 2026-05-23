/* ============================================================
   아케이드 이펙트 - 점수팝업 / 파티클 / 콤보배너 / 화면셰이크
   ============================================================
   - 두 게임에서 재사용 가능하도록 DOM 요소를 인자로 받는 형태
   - 대응 CSS 클래스(.score-popup, .particle 등)는 puzzle.css에 정의됨
     (다른 게임에서 쓸 땐 해당 CSS도 같이 import)
   ============================================================ */

const PARTICLE_COLORS = [
  '#ffeb3b', '#ff9800', '#ff5722',
  '#4caf50', '#aed581', '#ffc107', '#ffffff'
];

// 점수 팝업 (+N) - 지정 좌표에서 떠오르며 페이드아웃
export function spawnScorePopup(fxLayerEl, x, y, value, comboLevel = 1) {
  if (!fxLayerEl) return;
  const popup = document.createElement('div');
  popup.className = 'score-popup';
  if      (comboLevel >= 5) popup.classList.add('big');
  else if (comboLevel >= 3) popup.classList.add('mid');
  popup.textContent = `+${value}`;
  popup.style.left = x + 'px';
  popup.style.top  = y + 'px';
  fxLayerEl.appendChild(popup);
  setTimeout(() => popup.remove(), 900);
}

// 작은 파티클이 사방으로 튐 (콤보 레벨에 따라 개수 / 속도 증가)
export function spawnParticles(fxLayerEl, x, y, comboLevel = 1) {
  if (!fxLayerEl) return;
  const count = 6 + Math.min(comboLevel * 2, 10);
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.background = PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)];
    p.style.left = x + 'px';
    p.style.top  = y + 'px';
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
    const speed = 30 + Math.random() * 40 + comboLevel * 4;
    const dx = Math.cos(angle) * speed;
    const dy = Math.sin(angle) * speed - 20;
    p.style.setProperty('--dx', dx + 'px');
    p.style.setProperty('--dy', dy + 'px');
    fxLayerEl.appendChild(p);
    setTimeout(() => p.remove(), 700);
  }
}

// 화면 중앙에 "N COMBO!" 배너
export function showComboBanner(bannerEl, n) {
  if (!bannerEl) return;
  bannerEl.textContent = `${n} COMBO!`;
  bannerEl.classList.remove('show');
  void bannerEl.offsetWidth;  // 강제 리플로우로 애니메이션 재시작
  bannerEl.classList.add('show');
}

// 화면 흔들림
export function shakeBoard(boardEl) {
  if (!boardEl) return;
  boardEl.classList.remove('shake');
  void boardEl.offsetWidth;
  boardEl.classList.add('shake');
  setTimeout(() => boardEl.classList.remove('shake'), 320);
}

// 임의 요소에 펑 튕기는 효과 (점수 라벨 등)
export function bumpElement(el, className = 'score-bump') {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}
