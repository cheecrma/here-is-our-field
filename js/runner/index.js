/* ============================================================
   트랙터 런 (Chrome 공룡 스타일 무한 러닝)
   ============================================================
   - 트랙터: 화면 왼쪽 고정, 땅이 오른쪽→왼쪽 스크롤
   - 점프: Space/↑/W/탭/위 스와이프 (단일 점프, 중력)
   - 슬라이드: ↓/S/아래 스와이프 (홀드 방식, 머리 위 장애물 회피)
   - 🪨 돌: 반드시 점프
   - 🦅 새: 반드시 슬라이드 (또는 정점 타이밍 점프)
   - 🌾🌽🥕🥬 작물: 모으면 보너스 점수
   - 시간 지날수록 속도/스폰빈도 증가
   ============================================================ */

import { SPRITE_PATHS } from '../shared/sprites.js';
import {
  spawnScorePopup, spawnParticles,
  shakeBoard, bumpElement,
} from '../shared/effects.js';
import { vibrate, HAPTIC } from '../shared/haptic.js';

// ====== 게임 상수 ======
const GROUND_RATIO     = 0.32;
const TRACTOR_SIZE     = 96;
const TRACTOR_X_RATIO  = 0.16;
const TRACTOR_FOOT     = 0.16;

// 물리 상수는 "기준 트랙터 사이즈" 96px 기준으로 표시되어 있음.
// 실제 사용 시 (state.tractorSize / SIZE_REF) 만큼 스케일링되어 화면 크기에 비례.
// → 모바일에서 화면이 작아져도 점프 궤적이 트랙터 머리 2배 위라는 비율이 유지됨
//   (안 그러면 작은 화면에서 새를 점프로 넘어가버림)
const SIZE_REF         = 96;
const GRAVITY          = 2800;
const JUMP_V           = -1050;

const INITIAL_SPEED    = 340;
const MAX_SPEED        = 900;
const ACCEL            = 12;

const INITIAL_SPAWN    = 1250;
const MIN_SPAWN        = 680;
const SPAWN_DECAY      = 3;

// 스폰 분포 (누적 확률)
const SPAWN_ROCK_P     = 0.50;   // 0    ~ 0.50: 돌
const SPAWN_BIRD_P     = 0.80;   // 0.50 ~ 0.80: 새 (30%)
                                  // 0.80 ~ 1.00: 작물 (20%)

const SWIPE_THRESHOLD  = 25;

const OBSTACLE_EMOJI   = '🪨';
const BIRD_EMOJI       = '🦅';
const CROP_EMOJIS      = ['🌾', '🌽', '🥕', '🥬'];

let state = null;
let cleanupFns = [];

/* ============================================================
   상태 객체
   ============================================================ */
function createState() {
  return {
    // 씬 치수
    width: 0,
    height: 0,
    groundTop: 0,
    tractorSize: TRACTOR_SIZE,
    tractorX: 0,
    tractorBaseY: 0,

    // 트랙터 물리
    tractorY: 0,
    tractorVy: 0,
    isJumping: false,
    isSliding: false,     // 슬라이드 중인지
    slideHeld: false,     // 슬라이드 입력 유지 중인지

    // 게임
    speed: INITIAL_SPEED,
    spawnTimer: INITIAL_SPAWN,
    spawnInterval: INITIAL_SPAWN,
    score: 0,
    bestScore: 0,
    phase: 'ready',

    // 엔티티
    obstacles: [],
    birds: [],
    crops: [],
    clouds: [],
    streaks: [],          // 속도선 (속도감 강화용)

    // 이펙트 타이머
    slideDustT: 0,
    streakSpawnT: 0,

    // 모바일 portrait → CSS 90도 회전 + 입력 좌표 매핑
    rotated: false,

    // 배경
    groundScroll: 0,

    // DOM
    rootEl: null,
    sceneEl: null,
    groundEl: null,
    tractorEl: null,
    tractorShadowEl: null,
    fxLayerEl: null,
    scoreEl: null,
    bestEl: null,
    startOverlayEl: null,
    gameoverOverlayEl: null,
    finalScoreEl: null,

    // 루프
    lastTime: 0,
    rafId: 0,
  };
}

/* ============================================================
   레이아웃
   ============================================================ */
function recalcLayout() {
  // offsetWidth/Height는 CSS transform(회전) 영향을 안 받아 로컬 좌표계 dim 반환
  // → 게임 로직 (엔티티 위치 등) 은 로컬 좌표 기준으로 동작
  const w = state.sceneEl.offsetWidth;
  const h = state.sceneEl.offsetHeight;
  if (w === 0 || h === 0) return;
  state.width = w;
  state.height = h;

  state.tractorSize = Math.max(48, Math.round(h * 0.22));
  state.groundTop = h * (1 - GROUND_RATIO);

  state.tractorBaseY = state.groundTop - state.tractorSize * (1 - TRACTOR_FOOT);
  state.tractorX = rect.width * TRACTOR_X_RATIO;

  if (!state.isJumping) {
    state.tractorY = state.tractorBaseY;
  }

  state.tractorEl.style.width  = state.tractorSize + 'px';
  state.tractorEl.style.height = state.tractorSize + 'px';

  const shW = state.tractorSize * 0.7;
  const shH = state.tractorSize * 0.14;
  state.tractorShadowEl.style.width  = shW + 'px';
  state.tractorShadowEl.style.height = shH + 'px';
}

/* ============================================================
   엔티티 스폰
   ============================================================ */
function spawnObstacle() {
  const size = Math.round(state.tractorSize * (0.6 + Math.random() * 0.25));
  const el = document.createElement('div');
  el.className = 'runner-entity runner-obstacle';
  el.textContent = OBSTACLE_EMOJI;
  el.style.width    = size + 'px';
  el.style.height   = size + 'px';
  el.style.fontSize = size * 0.9 + 'px';
  state.sceneEl.appendChild(el);

  state.obstacles.push({
    x: state.width + 20,
    y: state.groundTop - size * 0.88,
    w: size,
    h: size,
    hbX: 0.18, hbY: 0.22, hbW: 0.64, hbH: 0.7,
    el,
  });
}

// 새: 3마리 수직 대형으로 점프 정점 ~ 슬라이드 직전 높이까지 모두 막음
//   → 점프로는 절대 피할 수 없고 반드시 슬라이드해야 함
function spawnBird() {
  const visualW = Math.round(state.tractorSize * 0.55);
  const totalH  = Math.round(state.tractorSize * 1.85);  // 점프 정점 + 서있는 머리까지 덮음
  const birdFs  = Math.round(visualW * 0.95);

  const el = document.createElement('div');
  el.className = 'runner-entity runner-bird';
  el.style.width  = visualW + 'px';
  el.style.height = totalH + 'px';
  el.innerHTML = `
    <span class="bird-emoji" style="font-size:${birdFs}px">${BIRD_EMOJI}</span>
    <span class="bird-emoji" style="font-size:${birdFs}px">${BIRD_EMOJI}</span>
    <span class="bird-emoji" style="font-size:${birdFs}px">${BIRD_EMOJI}</span>
  `;
  state.sceneEl.appendChild(el);

  // 컨테이너 y 범위: [baseY - 1.40*size, baseY + 0.45*size]
  //  - 위쪽: 점프 정점(약 baseY-197)보다 살짝 더 위까지 막음 → 정점 타이밍에도 충돌
  //  - 아래쪽: 슬라이드 hitbox 시작점(baseY+0.55*size) 직전에서 끝남 → 슬라이드는 안전
  const y = state.tractorBaseY - state.tractorSize * 1.40;

  state.birds.push({
    x: state.width + 20,
    y: y,
    w: visualW,
    h: totalH,
    // 시각 폭은 좁지만 안쪽 70% 만 충돌박스로 (살짝 너그럽게)
    hbX: 0.15, hbY: 0.05, hbW: 0.70, hbH: 0.92,
    el,
  });
}

function spawnCrop() {
  const size = Math.round(state.tractorSize * 0.5);
  const el = document.createElement('div');
  el.className = 'runner-entity runner-crop';
  el.textContent = CROP_EMOJIS[Math.floor(Math.random() * CROP_EMOJIS.length)];
  el.style.width    = size + 'px';
  el.style.height   = size + 'px';
  el.style.fontSize = size + 'px';
  state.sceneEl.appendChild(el);

  const minHover = state.tractorSize * 0.6;
  const maxHover = state.tractorSize * 1.6;
  const yOff = minHover + Math.random() * (maxHover - minHover);

  state.crops.push({
    x: state.width + 20,
    y: state.groundTop - size - yOff,
    w: size,
    h: size,
    hbX: 0.15, hbY: 0.15, hbW: 0.7, hbH: 0.7,
    el,
  });
}

function spawnCloud() {
  const el = document.createElement('div');
  el.className = 'runner-cloud';
  el.textContent = '☁️';
  state.sceneEl.appendChild(el);
  state.clouds.push({
    x: state.width + 50,
    y: 20 + Math.random() * (state.groundTop * 0.5),
    speed: 0.15 + Math.random() * 0.2,
    el,
  });
}

/* ============================================================
   액션 이펙트 (점프/착지/슬라이드 흙먼지 + 셰이크 + 스쿼시)
   ============================================================ */
// 흙먼지 파티클 (지면에서 튀어오르거나 뒤로 흩날림)
function spawnDust(x, y, count = 6, options = {}) {
  if (!state.fxLayerEl) return;
  const baseAngle = options.dir === 'back'
    ? Math.PI                  // 왼쪽 (뒤쪽) 방향
    : -Math.PI / 2;            // 위쪽 (튀어오름)
  const spread     = options.spread     ?? 1.0;
  const minSpeed   = options.minSpeed   ?? 20;
  const maxSpeed   = options.maxSpeed   ?? 70;
  const minSize    = options.minSize    ?? 5;
  const maxSize    = options.maxSize    ?? 11;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'runner-dust';
    const angle = baseAngle + (Math.random() - 0.5) * spread;
    const v     = minSpeed + Math.random() * (maxSpeed - minSpeed);
    const dx    = Math.cos(angle) * v;
    const dy    = Math.sin(angle) * v;
    const size  = minSize + Math.random() * (maxSize - minSize);
    p.style.left   = x + 'px';
    p.style.top    = y + 'px';
    p.style.width  = size + 'px';
    p.style.height = size + 'px';
    p.style.setProperty('--dx', dx + 'px');
    p.style.setProperty('--dy', dy + 'px');
    state.fxLayerEl.appendChild(p);
    setTimeout(() => p.remove(), 520);
  }
}

// 착지 시 화면 살짝 출렁
function bumpScene() {
  if (!state.sceneEl) return;
  state.sceneEl.classList.remove('scene-bump');
  void state.sceneEl.offsetWidth;
  state.sceneEl.classList.add('scene-bump');
  setTimeout(() => state.sceneEl.classList.remove('scene-bump'), 260);
}

// 착지 시 트랙터 세로 압축 (squash-stretch)
function squashTractor() {
  if (!state.tractorEl) return;
  state.tractorEl.classList.remove('squash');
  void state.tractorEl.offsetWidth;
  state.tractorEl.classList.add('squash');
  setTimeout(() => state.tractorEl.classList.remove('squash'), 260);
}

// 속도선 스폰 (오른쪽 가장자리에서 등장 → 빠르게 좌측 사라짐)
function spawnSpeedLine() {
  if (!state.sceneEl || !state.tractorEl) return;
  const el = document.createElement('div');
  el.className = 'runner-streak';
  // y 위치: 지면 위 영역 어디든 (트랙터 머리 위쪽 분포 늘림)
  const yMax = state.groundTop * 0.92;
  el.style.top = (Math.random() * yMax) + 'px';
  const len = 25 + Math.random() * 80;
  el.style.width = len + 'px';
  // 트랙터/엔티티 뒤로 보이도록 트랙터 이전에 삽입
  state.sceneEl.insertBefore(el, state.tractorEl);
  state.streaks.push({
    x: state.width + 20,
    length: len,
    el,
  });
}

/* ============================================================
   입력 액션
   ============================================================ */
function tryJump() {
  if (state.phase === 'gameover') return;
  if (state.phase === 'ready') startGame();
  if (state.isJumping) return;
  // 슬라이드 중에 점프하면 슬라이드 캔슬되고 점프
  state.isSliding = false;
  // 트랙터 사이즈에 비례한 점프 속도 → 화면 크기 무관 일정한 점프 비율
  const scale = state.tractorSize / SIZE_REF;
  state.tractorVy = JUMP_V * scale;
  state.isJumping = true;
  vibrate(HAPTIC.tap);
  // 발 박차고 오르는 흙먼지 puff
  spawnDust(
    state.tractorX + state.tractorSize / 2,
    state.groundTop,
    6,
    { spread: 1.6, minSpeed: 25, maxSpeed: 55 }
  );
}

function setSliding(active) {
  if (state.phase === 'gameover') return;
  if (state.phase === 'ready' && active) startGame();
  state.slideHeld = active;
  if (active && !state.isJumping) {
    if (!state.isSliding) vibrate(HAPTIC.tap);
    state.isSliding = true;
  } else if (!active) {
    state.isSliding = false;
  }
}

function startGame() {
  state.phase = 'playing';
  state.startOverlayEl.classList.add('hidden');
  state.lastTime = performance.now();
  if (!state.rafId) state.rafId = requestAnimationFrame(loop);
}

function endGame() {
  state.phase = 'gameover';
  state.isSliding = false;
  state.slideHeld = false;
  vibrate(HAPTIC.gameover);
  state.bestScore = Math.max(state.bestScore, Math.floor(state.score));
  state.finalScoreEl.innerHTML =
    `이번 점수: <b>${Math.floor(state.score)}</b><br>최고 점수: <b>${state.bestScore}</b>`;
  state.gameoverOverlayEl.classList.remove('hidden');
  shakeBoard(state.sceneEl);
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = 0;
  }
}

function restart() {
  state.obstacles.forEach(o => o.el.remove());
  state.birds.forEach(b => b.el.remove());
  state.crops.forEach(c => c.el.remove());
  state.streaks.forEach(s => s.el.remove());
  state.obstacles = [];
  state.birds = [];
  state.crops = [];
  state.streaks = [];
  state.slideDustT = 0;
  state.streakSpawnT = 0;

  state.speed = INITIAL_SPEED;
  state.spawnTimer = INITIAL_SPAWN;
  state.spawnInterval = INITIAL_SPAWN;
  state.score = 0;
  state.tractorY = state.tractorBaseY;
  state.tractorVy = 0;
  state.isJumping = false;
  state.isSliding = false;
  state.slideHeld = false;
  state.phase = 'playing';

  state.gameoverOverlayEl.classList.add('hidden');
  state.lastTime = performance.now();
  state.rafId = requestAnimationFrame(loop);
  updateScoreUI();
}

/* ============================================================
   충돌
   ============================================================ */
function aabb(a, b) {
  const ax = a.x + (a.w * (a.hbX ?? 0));
  const ay = a.y + (a.h * (a.hbY ?? 0));
  const aw = a.w * (a.hbW ?? 1);
  const ah = a.h * (a.hbH ?? 1);
  const bx = b.x + (b.w * (b.hbX ?? 0));
  const by = b.y + (b.h * (b.hbY ?? 0));
  const bw = b.w * (b.hbW ?? 1);
  const bh = b.h * (b.hbH ?? 1);
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// 현재 자세에 맞는 트랙터 충돌 박스
function getTractorBox() {
  if (state.isSliding) {
    // 슬라이드 시: 박스 하단 40%만 충돌박스 (머리 위쪽 새는 피함)
    return {
      x: state.tractorX, y: state.tractorY,
      w: state.tractorSize, h: state.tractorSize,
      hbX: 0.1, hbY: 0.55, hbW: 0.85, hbH: 0.4,
    };
  }
  return {
    x: state.tractorX, y: state.tractorY,
    w: state.tractorSize, h: state.tractorSize,
    hbX: 0.1, hbY: 0.18, hbW: 0.8, hbH: 0.65,
  };
}

/* ============================================================
   업데이트
   ============================================================ */
function update(dt) {
  // 화면 크기 비례 물리 스케일 (1.0 = 기준 사이즈 96)
  const scale = state.tractorSize / SIZE_REF;

  // 베이스 speed는 사이즈 무관(기준 좌표계). 실제 px/s는 scale 곱해서 사용.
  state.speed = Math.min(MAX_SPEED, state.speed + ACCEL * dt);
  const physicsSpeed = state.speed * scale;

  // 점프 물리 (중력도 스케일링 → 점프 정점이 항상 트랙터 머리 약 2배 위)
  if (state.isJumping) {
    state.tractorVy += GRAVITY * scale * dt;
    state.tractorY  += state.tractorVy * dt;
    if (state.tractorY >= state.tractorBaseY) {
      state.tractorY = state.tractorBaseY;
      state.tractorVy = 0;
      state.isJumping = false;
      // 착지 시 작은 흙먼지만 (스쿼시/화면출렁은 어색해서 제거)
      spawnDust(
        state.tractorX + state.tractorSize / 2,
        state.groundTop,
        5,
        { spread: 1.3, minSpeed: 25, maxSpeed: 55, maxSize: 9 }
      );
      // 착지 후, 슬라이드 키가 여전히 눌려있으면 슬라이드 재진입
      if (state.slideHeld) state.isSliding = true;
    }
  }

  // 슬라이드 트레일 흙먼지 (지속적으로 뒤로 흩날림)
  if (state.isSliding) {
    state.slideDustT += dt;
    if (state.slideDustT > 0.05) {
      state.slideDustT = 0;
      spawnDust(
        state.tractorX + state.tractorSize * 0.2,
        state.groundTop - 3,
        2,
        { dir: 'back', spread: 0.5, minSpeed: 30, maxSpeed: 70, minSize: 4, maxSize: 8 }
      );
    }
  } else {
    state.slideDustT = 0;
  }

  // 💨 속도선 스폰 (속도 빠를수록 더 자주)
  state.streakSpawnT += dt;
  const speedRatio = Math.min(1, (state.speed - INITIAL_SPEED) / (MAX_SPEED - INITIAL_SPEED));
  const streakInterval = 0.18 - speedRatio * 0.15;  // 0.18s → 0.03s
  if (state.streakSpawnT > streakInterval && speedRatio > 0.02) {
    state.streakSpawnT = 0;
    spawnSpeedLine();
  }
  // 속도선 이동 (스크롤 속도의 1.8배 정도로 빠르게 휙)
  const streakDx = physicsSpeed * 1.8 * dt;
  for (const s of state.streaks) s.x -= streakDx;
  state.streaks = state.streaks.filter(s => {
    if (s.x + s.length < -80) { s.el.remove(); return false; }
    return true;
  });

  // 배경 스크롤
  state.groundScroll = (state.groundScroll + physicsSpeed * dt) % 80;

  // 엔티티 이동 (스케일링된 실제 속도로)
  const dx = physicsSpeed * dt;
  for (const o  of state.obstacles) o.x  -= dx;
  for (const b  of state.birds)     b.x  -= dx;
  for (const c  of state.crops)     c.x  -= dx;
  for (const cl of state.clouds)    cl.x -= dx * cl.speed;

  // 화면 밖 제거
  state.obstacles = state.obstacles.filter(o => {
    if (o.x + o.w < -40) { o.el.remove(); return false; }
    return true;
  });
  state.birds = state.birds.filter(b => {
    if (b.x + b.w < -40) { b.el.remove(); return false; }
    return true;
  });
  state.crops = state.crops.filter(c => {
    if (c.x + c.w < -40) { c.el.remove(); return false; }
    return true;
  });
  state.clouds = state.clouds.filter(cl => {
    if (cl.x < -100) { cl.el.remove(); return false; }
    return true;
  });

  // 스폰
  state.spawnTimer -= dt * 1000;
  if (state.spawnTimer <= 0) {
    const r = Math.random();
    if      (r < SPAWN_ROCK_P) spawnObstacle();
    else if (r < SPAWN_BIRD_P) spawnBird();
    else                       spawnCrop();
    state.spawnInterval = Math.max(MIN_SPAWN, state.spawnInterval - SPAWN_DECAY);
    state.spawnTimer = state.spawnInterval + Math.random() * 300;
  }

  if (state.clouds.length < 3 && Math.random() < 0.005) {
    spawnCloud();
  }

  // 충돌
  const tBox = getTractorBox();

  // 작물 (수집)
  state.crops = state.crops.filter(c => {
    if (aabb(tBox, c)) {
      state.score += 50;
      spawnScorePopup(state.fxLayerEl, c.x + c.w / 2, c.y, 50, 1);
      spawnParticles(state.fxLayerEl, c.x + c.w / 2, c.y + c.h / 2, 1);
      bumpElement(state.scoreEl, 'score-bump');
      vibrate(HAPTIC.collect);
      c.el.remove();
      return false;
    }
    return true;
  });

  // 돌 / 새 (게임오버)
  for (const o of state.obstacles) {
    if (aabb(tBox, o)) { endGame(); return; }
  }
  for (const b of state.birds) {
    if (aabb(tBox, b)) { endGame(); return; }
  }

  // 거리 점수
  state.score += dt * 10;
  updateScoreUI();
}

function updateScoreUI() {
  state.scoreEl.textContent = Math.floor(state.score);
  state.bestEl.textContent  = state.bestScore;
}

/* ============================================================
   렌더
   ============================================================ */
function render() {
  state.groundEl.style.backgroundPositionX = -state.groundScroll + 'px';

  // 트랙터 transform 조합:
  //  - 슬라이드: 세로로 압축 (하단 기준)
  //  - 점프: 살짝 앞바퀴 들기 회전
  //  - transform-origin은 CSS에서 50% 100% (하단 중앙)
  let tform = `translate3d(${state.tractorX}px, ${state.tractorY}px, 0)`;
  if (state.isSliding) {
    tform += ' scale(1.1, 0.55)';
  } else if (state.isJumping) {
    const rot = Math.max(-12, state.tractorVy * 0.012);
    tform += ` rotate(${rot}deg)`;
  }
  state.tractorEl.style.transform = tform;

  // 그림자 (점프 시 작아짐)
  const liftY = state.tractorY - state.tractorBaseY;
  const shW = state.tractorSize * 0.7;
  const shH = state.tractorSize * 0.14;
  const shX = state.tractorX + (state.tractorSize - shW) / 2;
  const shY = state.groundTop - shH * 0.4;
  const liftRatio = Math.min(1, -liftY / (state.tractorSize * 1.5));
  let shScale = 1 - liftRatio * 0.5;
  let shOpacity = 1 - liftRatio * 0.5;
  // 슬라이드 시 그림자 살짝 더 진하고 넓게
  if (state.isSliding) {
    shScale = 1.15;
    shOpacity = 1;
  }
  state.tractorShadowEl.style.transform =
    `translate3d(${shX}px, ${shY}px, 0) scale(${shScale})`;
  state.tractorShadowEl.style.opacity = shOpacity;

  for (const o  of state.obstacles) o.el.style.transform  = `translate3d(${o.x}px, ${o.y}px, 0)`;
  for (const b  of state.birds)     b.el.style.transform  = `translate3d(${b.x}px, ${b.y}px, 0)`;
  for (const c  of state.crops)     c.el.style.transform  = `translate3d(${c.x}px, ${c.y}px, 0)`;
  for (const cl of state.clouds)    cl.el.style.transform = `translate3d(${cl.x}px, ${cl.y}px, 0)`;
  for (const s  of state.streaks)   s.el.style.transform  = `translate3d(${s.x}px, 0, 0)`;
}

/* ============================================================
   메인 루프
   ============================================================ */
function loop(now) {
  if (!state || state.phase !== 'playing') {
    state.rafId = 0;
    return;
  }
  const dt = Math.min(0.05, (now - state.lastTime) / 1000);
  state.lastTime = now;
  update(dt);
  render();
  state.rafId = requestAnimationFrame(loop);
}

/* ============================================================
   마운트 / 언마운트
   ============================================================ */
export function mount(rootEl, options = {}) {
  rootEl.innerHTML = `
    <div class="runner-view">
      <div class="runner-hud">
        <button class="back-btn" data-action="back-menu" aria-label="메뉴로">←</button>
        <div class="stats">
          <div class="stat-box score">⭐ <span data-stat="score">0</span></div>
          <div class="stat-box">🏆 <span data-stat="best">0</span></div>
        </div>
      </div>

      <div class="runner-scene">
        <div class="runner-ground"></div>
        <div class="runner-tractor-shadow"></div>
        <div class="runner-tractor">
          <img alt="" data-tractor-sprite>
          <div class="fallback" style="display:none; font-size: 80%;">🚜</div>
        </div>

        <div class="runner-start-overlay">
          <div class="runner-pulse">🚜💨</div>
          <h2>탭해서 출발</h2>
          <p>SPACE / ↑ / 화면 터치</p>
        </div>

        <div class="runner-gameover-overlay hidden">
          <h2>🏁 게임오버</h2>
          <div class="final-score" data-el="final-score"></div>
          <div class="actions">
            <button data-action="restart">🔄 다시 시작</button>
          </div>
        </div>
      </div>

      <div class="runner-hint">
        <span class="hint-chip">🪨 돌은 <b>점프</b> <kbd>SPACE/↑</kbd></span>
        <span class="hint-chip">🦅 새는 <b>슬라이드</b> <kbd>S/↓</kbd></span>
      </div>
    </div>
  `;

  state = createState();
  state.rootEl              = rootEl;
  state.sceneEl             = rootEl.querySelector('.runner-scene');
  state.groundEl            = rootEl.querySelector('.runner-ground');
  state.tractorEl           = rootEl.querySelector('.runner-tractor');
  state.tractorShadowEl     = rootEl.querySelector('.runner-tractor-shadow');
  state.scoreEl             = rootEl.querySelector('[data-stat="score"]');
  state.bestEl              = rootEl.querySelector('[data-stat="best"]');
  state.startOverlayEl      = rootEl.querySelector('.runner-start-overlay');
  state.gameoverOverlayEl   = rootEl.querySelector('.runner-gameover-overlay');
  state.finalScoreEl        = rootEl.querySelector('[data-el="final-score"]');

  // 트랙터 스프라이트
  const spriteImg = state.tractorEl.querySelector('img');
  const fallbackEl = state.tractorEl.querySelector('.fallback');
  const path = SPRITE_PATHS['tractor-right'] || '';
  if (path) {
    spriteImg.src = path;
    spriteImg.style.display = 'block';
    fallbackEl.style.display = 'none';
  } else {
    spriteImg.style.display = 'none';
    fallbackEl.style.display = 'flex';
  }

  // FX 레이어
  state.fxLayerEl = document.createElement('div');
  state.fxLayerEl.id = 'fx-layer';
  state.fxLayerEl.style.position = 'absolute';
  state.fxLayerEl.style.inset = '0';
  state.fxLayerEl.style.pointerEvents = 'none';
  state.fxLayerEl.style.zIndex = '40';
  state.sceneEl.appendChild(state.fxLayerEl);

  recalcLayout();
  render();

  for (let i = 0; i < 3; i++) spawnCloud();
  state.clouds.forEach((cl, i) => {
    cl.x = (state.width / 3) * i + Math.random() * 100;
  });

  /* ============== 키보드 입력 ============== */
  const onKeyDown = (e) => {
    if (e.repeat) {
      // 슬라이드 키만 repeat 허용 (홀드용)
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') return;
      return;
    }
    if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      tryJump();
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      setSliding(true);
    } else if (e.key === 'r' || e.key === 'R') {
      if (state.phase === 'gameover') restart();
    }
  };
  const onKeyUp = (e) => {
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      setSliding(false);
    }
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  cleanupFns.push(() => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  });

  /* ============== 포인터 (마우스/터치 통합) ============== */
  // 탭=점프, 아래 스와이프&홀드=슬라이드
  let pStart = null;
  let isSwipingDown = false;

  // 입력은 폰의 물리적 스와이프 방향을 그대로 사용 (회전 모드여도)
  //  → "아래로 스와이프" = 슬라이드, "탭" = 점프 — 시각 회전과 무관하게 자연스러움

  const onPointerDown = (e) => {
    if (e.target.closest('button')) return;
    pStart = { x: e.clientX, y: e.clientY };
    isSwipingDown = false;
    // pointer capture로 scene 밖 이동도 추적
    if (e.pointerId !== undefined && state.sceneEl.setPointerCapture) {
      try { state.sceneEl.setPointerCapture(e.pointerId); } catch {}
    }
  };
  const onPointerMove = (e) => {
    if (!pStart) return;
    const dy = e.clientY - pStart.y;
    if (dy > SWIPE_THRESHOLD && !isSwipingDown) {
      isSwipingDown = true;
      setSliding(true);
    }
  };
  const onPointerUp = (e) => {
    if (!pStart) return;
    const dy = e.clientY - pStart.y;
    const dx = e.clientX - pStart.x;
    if (isSwipingDown) {
      setSliding(false);
    } else if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) {
      // 짧은 탭 → 점프
      tryJump();
    } else if (dy < -SWIPE_THRESHOLD) {
      // 위 스와이프 → 점프
      tryJump();
    }
    pStart = null;
    isSwipingDown = false;
  };
  state.sceneEl.addEventListener('pointerdown', onPointerDown);
  state.sceneEl.addEventListener('pointermove', onPointerMove);
  state.sceneEl.addEventListener('pointerup', onPointerUp);
  state.sceneEl.addEventListener('pointercancel', onPointerUp);
  cleanupFns.push(() => {
    state.sceneEl.removeEventListener('pointerdown', onPointerDown);
    state.sceneEl.removeEventListener('pointermove', onPointerMove);
    state.sceneEl.removeEventListener('pointerup', onPointerUp);
    state.sceneEl.removeEventListener('pointercancel', onPointerUp);
  });

  // 리사이즈 + 회전 감지
  //  - 모바일 portrait → CSS가 view를 90도 돌려서 화면 long-axis를 게임 가로로 사용
  //  - JS에선 state.rotated 플래그로 입력 좌표 매핑
  const rotMQ = window.matchMedia('(orientation: portrait) and (max-width: 768px)');
  const applyRotation = () => {
    state.rotated = rotMQ.matches;
    rootEl.querySelector('.runner-view')?.classList.toggle('rotated', state.rotated);
  };
  applyRotation();
  const onResize = () => {
    applyRotation();
    recalcLayout();
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  rotMQ.addEventListener?.('change', onResize);
  cleanupFns.push(() => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    rotMQ.removeEventListener?.('change', onResize);
  });

  // 버튼 액션
  const onRestart = () => restart();
  const onBack = () => options.onExit?.();
  rootEl.querySelectorAll('[data-action="restart"]').forEach(b => {
    b.addEventListener('click', onRestart);
    cleanupFns.push(() => b.removeEventListener('click', onRestart));
  });
  rootEl.querySelectorAll('[data-action="back-menu"]').forEach(b => {
    b.addEventListener('click', onBack);
    cleanupFns.push(() => b.removeEventListener('click', onBack));
  });
}

export function unmount() {
  if (state?.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = 0;
  }
  cleanupFns.forEach(fn => {
    try { fn(); } catch (e) { console.warn('cleanup failed', e); }
  });
  cleanupFns = [];
  state = null;
}
