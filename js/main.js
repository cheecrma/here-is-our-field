/* ============================================================
   진입점 - 시작 화면 + 게임 라우팅
   ============================================================
   - 게임 모듈은 lazy import → 선택된 게임만 다운로드
   - 각 게임 모듈은 { mount, unmount } 두 함수를 export 해야 함
   ============================================================ */

const appEl = document.getElementById("app");

const games = {
  puzzle: {
    name: "농작물 수확 퍼즐",
    iconImg: "assets/icons/puzzle.png",
    icon: "🚜🌾", // 이미지 로드 실패 시 폴백
    desc: "한 번 출발하면 끝까지! 시원하게 작물을 쓸어담는 퍼즐",
    load: () => import("./puzzle/index.js"),
  },
  runner: {
    name: "트랙터 런",
    iconImg: "assets/icons/runner.png",
    icon: "🚜💨",
    desc: "점프해서 장애물을 피하고 작물은 쓸어담아 달리자!",
    load: () => import("./runner/index.js"),
  },
};

let currentGame = null;

function renderStart() {
  appEl.innerHTML = `
    <div class="start-screen">
      <div class="start-title">
        <h1>여기가, 우리 필드</h1>
        <p>트랙터와 함께 사는 너와 나의 하루</p>
      </div>
      <div class="game-grid">
        ${Object.entries(games)
          .map(
            ([id, g]) => `
          <div class="game-card ${g.available === false ? "disabled" : ""}" data-game="${id}">
            <div class="game-icon">${
              g.iconImg
                ? `<img src="${g.iconImg}" alt="${g.name}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'${g.icon}'}))">`
                : g.icon
            }</div>
            <div class="game-name">${g.name}</div>
            <div class="game-desc">${g.desc}</div>
            ${g.available === false ? '<div class="game-badge">곧 출시</div>' : ""}
          </div>
        `,
          )
          .join("")}
      </div>
    </div>
  `;

  appEl.querySelectorAll(".game-card").forEach((card) => {
    card.addEventListener("click", () => {
      const id = card.dataset.game;
      const g = games[id];
      if (g.available === false) return;
      startGame(id);
    });
  });
}

async function startGame(id) {
  const g = games[id];
  if (currentGame) currentGame.unmount();
  currentGame = null;
  appEl.innerHTML = '<div class="loading">⏳ 로딩 중…</div>';
  try {
    const mod = await g.load();
    appEl.innerHTML = "";
    mod.mount(appEl, { onExit: backToStart });
    currentGame = mod;
  } catch (e) {
    console.error("게임 로드 실패:", e);
    appEl.innerHTML = '<div class="loading">⚠️ 로드 실패 (콘솔 확인)</div>';
  }
}

function backToStart() {
  if (currentGame) currentGame.unmount();
  currentGame = null;
  renderStart();
}

renderStart();
