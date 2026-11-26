// 아빠스플랜 미니게임 라운지 (인디언 포커 · 지뢰찾기 · 무한의 계단)
(function () {
  const GAME_SCORE_KEY = 'appas_plan_games_v1';
  let gameRecords = { stairsBest: 0, mineWins: 0, pokerWins: 0 };
  try {
    const saved = localStorage.getItem(GAME_SCORE_KEY);
    if (saved) gameRecords = { ...gameRecords, ...JSON.parse(saved) };
  } catch (e) {}

  function saveRecords() {
    try { localStorage.setItem(GAME_SCORE_KEY, JSON.stringify(gameRecords)); } catch (e) {}
  }

  function awardPieceTo(playerIndex, delta, reason) {
    if (typeof window.appasAwardPiece === 'function') {
      window.appasAwardPiece(playerIndex, delta, reason);
    }
  }

  function buildAwardBar(reason) {
    if (window.APPAS_KIDS_MODE) {
      const now = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      return `
        <div style="margin-top:10px; padding:9px 12px; background:rgba(212,175,55,0.12); border:1px dashed rgba(212,175,55,0.5); border-radius:10px; font-size:12.5px; color:#f4dc8c;">
          📸 <strong>클리어 인증 (${now})</strong> · 이 화면을 캡쳐해서 아빠에게 왓츠앱으로 보내면 <strong>+1 피스</strong>!
        </div>
      `;
    }
    return `
      <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin-top:12px;">
        <button class="btn btn-primary btn-sm" data-award="0" data-reason="${reason}">YB +1 피스 적립</button>
        <button class="btn btn-primary btn-sm" data-award="1" data-reason="${reason}">YN +1 피스 적립</button>
      </div>
    `;
  }

  function bindAwardButtons(container) {
    container.querySelectorAll('[data-award]').forEach(btn => {
      btn.addEventListener('click', () => {
        awardPieceTo(parseInt(btn.dataset.award, 10), 1, btn.dataset.reason);
        btn.disabled = true;
        btn.textContent = '적립 완료!';
      });
    });
  }

  // =========================================================================
  // GAME 1: 데블스 인디언 포커 (1~10 두뇌 심리전)
  // =========================================================================
  function initPoker(root) {
    let chipsA = 15, chipsB = 15, pot = 0, cardA = 0, cardB = 0, round = 1;
    let phase = 'bet'; // 'bet' | 'reveal' | 'gameover'
    let mode = 'ai';   // 'ai' | '2p'
    let turn2p = 'A';  // 'A' (YB) or 'B' (YN)
    let betA = 0, betB = 0;

    function drawCard() { return Math.floor(Math.random() * 10) + 1; }

    function startRound() {
      if (chipsA <= 0 || chipsB <= 0) { phase = 'gameover'; render(); return; }
      cardA = drawCard();
      cardB = drawCard();
      chipsA -= 1; chipsB -= 1; pot = 2;
      betA = 1; betB = 1;
      phase = 'bet';
      turn2p = 'A';
      render();
    }

    function resetGame(newMode) {
      if (newMode) mode = newMode;
      chipsA = 15; chipsB = 15; round = 1;
      startRound();
    }

    function resolveAI(action) {
      let msg = '';
      if (action === 'fold') {
        let penalty = 0;
        if (cardA === 10) {
          penalty = Math.min(3, chipsA);
          chipsA -= penalty;
          chipsB += pot + penalty;
          msg = `내 카드가 10이었는데 포기! 페널티 -${penalty}칩 포함 AI 승리`;
        } else {
          chipsB += pot;
          msg = `포기(폴드)했습니다. AI가 팟 ${pot}칩 획득!`;
        }
      } else {
        const extra = action === 'allin' ? Math.min(3, chipsA, chipsB) : Math.min(1, chipsA, chipsB);
        chipsA -= extra; pot += extra;
        // AI decision based on player's visible card (cardA) + slight bluff
        const aiFolds = (cardA >= 9 && extra >= 3 && Math.random() < 0.65) || (cardA === 10 && Math.random() < 0.5);
        if (aiFolds) {
          let pen = cardB === 10 ? Math.min(3, chipsB) : 0;
          chipsB -= pen;
          chipsA += pot + pen;
          msg = pen ? `AI가 10을 들고 포기! 페널티 포함 ${pot + pen}칩 획득!` : `AI가 겁먹고 포기! 내가 ${pot}칩 획득!`;
        } else {
          chipsB -= extra; pot += extra;
          if (cardA > cardB) {
            chipsA += pot;
            msg = `승리! 내 카드(${cardA}) > AI 카드(${cardB}) → +${pot}칩`;
          } else if (cardB > cardA) {
            chipsB += pot;
            msg = `패배! 내 카드(${cardA}) < AI 카드(${cardB}) → AI가 ${pot}칩 획득`;
          } else {
            chipsA += Math.floor(pot / 2); chipsB += Math.ceil(pot / 2);
            msg = `무승부! (${cardA} vs ${cardB}) 칩을 나눠 가집니다.`;
          }
        }
      }
      phase = 'reveal';
      round++;
      render(msg);
    }

    function resolve2P(action) {
      if (turn2p === 'A') {
        if (action === 'fold') {
          let pen = cardA === 10 ? Math.min(3, chipsA) : 0;
          chipsA -= pen; chipsB += pot + pen;
          phase = 'reveal'; round++;
          render(pen ? `YB가 10을 들고 포기! 페널티 포함 YN 승리` : `YB 포기! YN이 ${pot}칩 획득`);
          return;
        }
        const add = action === 'allin' ? Math.min(3, chipsA) : Math.min(1, chipsA);
        chipsA -= add; pot += add; betA += add;
        turn2p = 'handoff';
        render('폰을 YN에게 넘겨주세요! (YB의 카드는 화면에 숨겨집니다)');
      } else if (turn2p === 'B') {
        if (action === 'fold') {
          let pen = cardB === 10 ? Math.min(3, chipsB) : 0;
          chipsB -= pen; chipsA += pot + pen;
          phase = 'reveal'; round++;
          render(pen ? `YN이 10을 들고 포기! 페널티 포함 YB 승리` : `YN 포기! YB가 ${pot}칩 획득`);
          return;
        }
        const match = Math.min(Math.max(0, betA - betB), chipsB);
        chipsB -= match; pot += match;
        phase = 'reveal'; round++;
        if (cardA > cardB) { chipsA += pot; render(`YB 승리! (YB ${cardA} vs YN ${cardB}) → +${pot}칩`); }
        else if (cardB > cardA) { chipsB += pot; render(`YN 승리! (YB ${cardA} vs YN ${cardB}) → +${pot}칩`); }
        else { chipsA += Math.floor(pot / 2); chipsB += Math.ceil(pot / 2); render(`무승부! (${cardA} vs ${cardB})`); }
      }
    }

    function render(statusMsg = '') {
      const nameA = mode === 'ai' ? '나 (도전자)' : 'YB';
      const nameB = mode === 'ai' ? 'AI 딜러' : 'YN';
      const showA = phase === 'reveal' || phase === 'gameover' || (mode === '2p' && turn2p === 'B');
      const showB = phase === 'reveal' || phase === 'gameover' || mode === 'ai' || (mode === '2p' && turn2p === 'A');

      const cardBox = (label, num, visible, chips) => `
        <div style="flex:1; min-width:135px; background:var(--panel-2); border:1px solid var(--border); border-radius:14px; padding:16px; text-align:center;">
          <div style="font-size:13px; font-weight:800; color:var(--gold-light); margin-bottom:8px;">${label}</div>
          <div style="width:92px; height:128px; margin:0 auto 10px; border-radius:12px; display:grid; place-items:center;
            font-size:44px; font-weight:900;
            background:${visible ? 'linear-gradient(145deg,#1d2948,#0e1529)' : 'linear-gradient(145deg,#3a2d12,#1b1407)'};
            border:2px solid ${visible ? '#f4dc8c' : '#b48920'}; color:${visible ? '#fff' : '#d4af37'};
            box-shadow:0 8px 20px rgba(0,0,0,0.45);">
            ${visible ? num : '?'}
          </div>
          <div style="font-size:13px; color:var(--muted);">보유 칩: <strong style="color:var(--gold-light);">${chips}</strong></div>
        </div>
      `;

      let controls = '';
      if (phase === 'gameover') {
        const winner = chipsA > chipsB ? nameA : nameB;
        controls = `
          <div style="text-align:center; padding:14px; background:var(--gold-dim); border-radius:12px; border:1px solid var(--border-strong);">
            <div style="font-size:18px; font-weight:900; color:var(--gold-light);">🏆 최종 승자: ${winner}!</div>
            ${buildAwardBar('인디언 포커 승리')}
            <button class="btn btn-sm" id="pkRestart" style="margin-top:10px;">새 게임 시작</button>
          </div>
        `;
      } else if (mode === '2p' && turn2p === 'handoff') {
        controls = `
          <div style="text-align:center; padding:16px;">
            <p style="margin:0 0 12px; font-size:14px; color:var(--gold-light);">${statusMsg}</p>
            <button class="btn btn-primary" id="pkReadyB">YN 준비 완료 (YB 카드 보기)</button>
          </div>
        `;
      } else if (phase === 'bet') {
        const who = mode === 'ai' ? '내 선택' : (turn2p === 'A' ? 'YB 차례' : 'YN 차례');
        controls = `
          <div style="text-align:center; font-size:13px; color:var(--muted); margin-bottom:10px;">
            <strong>${who}</strong> · 현재 팟: <strong style="color:var(--gold-light);">${pot} 칩</strong> (10을 들고 포기하면 -3칩 페널티!)
          </div>
          <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <button class="btn btn-primary" id="pkCall">${mode === '2p' && turn2p === 'B' ? '콜 (승부!)' : '베팅 (+1칩)'}</button>
            ${!(mode === '2p' && turn2p === 'B') ? '<button class="btn" id="pkAllin" style="border-color:#d94858; color:#ff9ca7;">강하게 베팅 (+3칩)</button>' : ''}
            <button class="btn btn-danger" id="pkFold">포기 (폴드)</button>
          </div>
        `;
      } else if (phase === 'reveal') {
        controls = `
          <div style="text-align:center;">
            <div style="font-size:15px; font-weight:800; color:var(--gold-light); margin-bottom:12px;">${statusMsg}</div>
            <button class="btn btn-primary" id="pkNext">다음 라운드 (R${round})</button>
          </div>
        `;
      }

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
          <div style="font-size:13px; color:var(--muted);">상대 카드(1~10)만 보고 승부하는 데블스플랜 대표 심리전!</div>
          <div class="pills">
            <button class="pill ${mode === 'ai' ? 'active' : ''}" id="pkModeAI">혼자하기 (VS AI)</button>
            <button class="pill ${mode === '2p' ? 'active' : ''}" id="pkMode2P">YB vs YN 2인 대전</button>
          </div>
        </div>
        <div style="display:flex; gap:14px; margin-bottom:16px; flex-wrap:wrap;">
          ${cardBox(nameA, cardA, showA, chipsA)}
          ${cardBox(nameB, cardB, showB, chipsB)}
        </div>
        ${controls}
      `;

      root.querySelector('#pkModeAI').onclick = () => resetGame('ai');
      root.querySelector('#pkMode2P').onclick = () => resetGame('2p');
      if (root.querySelector('#pkCall')) root.querySelector('#pkCall').onclick = () => mode === 'ai' ? resolveAI('call') : resolve2P('call');
      if (root.querySelector('#pkAllin')) root.querySelector('#pkAllin').onclick = () => mode === 'ai' ? resolveAI('allin') : resolve2P('allin');
      if (root.querySelector('#pkFold')) root.querySelector('#pkFold').onclick = () => mode === 'ai' ? resolveAI('fold') : resolve2P('fold');
      if (root.querySelector('#pkReadyB')) root.querySelector('#pkReadyB').onclick = () => { turn2p = 'B'; render(); };
      if (root.querySelector('#pkNext')) root.querySelector('#pkNext').onclick = startRound;
      if (root.querySelector('#pkRestart')) root.querySelector('#pkRestart').onclick = () => resetGame(mode);
      bindAwardButtons(root);
    }

    startRound();
  }

  // =========================================================================
  // GAME 2: 데블스 지뢰찾기 (Minesweeper)
  // =========================================================================
  function initMinesweeper(root) {
    const LEVELS = {
      easy: { name: '초급 (7×7)', size: 7, mines: 8 },
      mid: { name: '중급 (9×9)', size: 9, mines: 12 },
      hard: { name: '데스매치 (10×10)', size: 10, mines: 18 }
    };
    let levelKey = 'easy';
    let size = 7, mineCount = 8;
    let board = [], revealed = [], flagged = [];
    let started = false, ended = false, won = false, flagMode = false;
    let seconds = 0, timerId = null;

    function reset(key) {
      if (key) levelKey = key;
      size = LEVELS[levelKey].size;
      mineCount = LEVELS[levelKey].mines;
      board = Array.from({ length: size }, () => Array(size).fill(0));
      revealed = Array.from({ length: size }, () => Array(size).fill(false));
      flagged = Array.from({ length: size }, () => Array(size).fill(false));
      started = false; ended = false; won = false; seconds = 0;
      clearInterval(timerId); timerId = null;
      render();
    }

    function placeMines(safeR, safeC) {
      let placed = 0;
      while (placed < mineCount) {
        const r = Math.floor(Math.random() * size);
        const c = Math.floor(Math.random() * size);
        if (board[r][c] === -1) continue;
        if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
        board[r][c] = -1;
        placed++;
      }
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (board[r][c] === -1) continue;
          let cnt = 0;
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === -1) cnt++;
          }
          board[r][c] = cnt;
        }
      }
    }

    function revealCell(r, c) {
      if (ended || revealed[r][c] || flagged[r][c]) return;
      if (!started) {
        started = true;
        placeMines(r, c);
        timerId = setInterval(() => {
          seconds++;
          const tEl = root.querySelector('#msTimer');
          if (tEl) tEl.textContent = `${seconds}초`;
        }, 1000);
      }
      if (board[r][c] === -1) {
        ended = true; won = false;
        clearInterval(timerId);
        for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) if (board[i][j] === -1) revealed[i][j] = true;
        render(); return;
      }
      // BFS flood fill
      const q = [[r, c]];
      revealed[r][c] = true;
      while (q.length) {
        const [cr, cc] = q.shift();
        if (board[cr][cc] === 0) {
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            const nr = cr + dr, nc = cc + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && !revealed[nr][nc] && !flagged[nr][nc]) {
              revealed[nr][nc] = true;
              if (board[nr][nc] === 0) q.push([nr, nc]);
            }
          }
        }
      }
      // Check win
      let safeOpen = 0;
      for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) if (revealed[i][j] && board[i][j] !== -1) safeOpen++;
      if (safeOpen === size * size - mineCount) {
        ended = true; won = true;
        clearInterval(timerId);
        gameRecords.mineWins++; saveRecords();
      }
      render();
    }

    function toggleFlag(r, c) {
      if (ended || revealed[r][c]) return;
      flagged[r][c] = !flagged[r][c];
      render();
    }

    const NUM_COLORS = ['', '#56ccf2', '#45d9a5', '#f26680', '#c084fc', '#f4d25c', '#38bdf8', '#fff', '#aaa'];

    function render() {
      const flagCnt = flagged.flat().filter(Boolean).length;
      const cellPx = size >= 10 ? 31 : (size >= 9 ? 34 : 42);

      let gridHtml = `<div style="display:grid; grid-template-columns:repeat(${size}, ${cellPx}px); gap:4px; justify-content:center; margin:14px auto;">`;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const isRev = revealed[r][c], isFlag = flagged[r][c], val = board[r][c];
          let bg = isRev ? (val === -1 ? '#7f1d2a' : '#0b1020') : '#1c2642';
          let border = isRev ? 'rgba(255,255,255,0.08)' : 'rgba(212,175,55,0.35)';
          let text = '';
          let color = '#fff';
          if (isRev) {
            if (val === -1) text = '💣';
            else if (val > 0) { text = val; color = NUM_COLORS[val]; }
          } else if (isFlag) {
            text = '🚩';
          }
          gridHtml += `<button data-r="${r}" data-c="${c}" style="width:${cellPx}px; height:${cellPx}px; border-radius:7px; border:1px solid ${border}; background:${bg}; color:${color}; font-weight:900; font-size:${cellPx > 35 ? 16 : 14}px; cursor:pointer; padding:0;">${text}</button>`;
        }
      }
      gridHtml += '</div>';

      let banner = '';
      if (ended && won) {
        banner = `
          <div style="text-align:center; padding:12px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px; margin-top:10px;">
            <div style="font-weight:900; color:var(--gold-light); font-size:16px;">🎉 지뢰찾기 클리어! (${seconds}초)</div>
            ${buildAwardBar('지뢰찾기 클리어')}
          </div>
        `;
      } else if (ended && !won) {
        banner = `<div style="text-align:center; color:#ff9ca7; font-weight:800; margin-top:8px;">💥 지뢰를 밟았습니다! 다시 도전해 보세요.</div>`;
      }

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <div class="pills">
            ${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-lvl="${k}">${v.name}</button>`).join('')}
          </div>
          <div style="display:flex; gap:12px; font-size:13px; color:var(--gold-light); font-weight:800;">
            <span>💣 ${mineCount - flagCnt}</span>
            <span>⏱ <span id="msTimer">${seconds}초</span></span>
          </div>
        </div>
        <div style="display:flex; justify-content:center; gap:8px; margin-bottom:8px;">
          <button class="btn btn-sm ${!flagMode ? 'btn-primary' : ''}" id="msModeOpen">🔍 칸 열기</button>
          <button class="btn btn-sm ${flagMode ? 'btn-primary' : ''}" id="msModeFlag">🚩 깃발 꽂기</button>
          <button class="btn btn-sm" id="msReset">새 판</button>
        </div>
        ${gridHtml}
        ${banner}
      `;

      root.querySelectorAll('[data-lvl]').forEach(b => b.onclick = () => reset(b.dataset.lvl));
      root.querySelector('#msModeOpen').onclick = () => { flagMode = false; render(); };
      root.querySelector('#msModeFlag').onclick = () => { flagMode = true; render(); };
      root.querySelector('#msReset').onclick = () => reset(levelKey);
      root.querySelectorAll('[data-r]').forEach(btn => {
        const r = parseInt(btn.dataset.r, 10), c = parseInt(btn.dataset.c, 10);
        btn.onclick = () => flagMode ? toggleFlag(r, c) : revealCell(r, c);
        btn.oncontextmenu = e => { e.preventDefault(); toggleFlag(r, c); };
      });
      bindAwardButtons(root);
    }

    reset('easy');
  }

  // =========================================================================
  // GAME 3: 무한의 계단 (Infinite Stairs — 아빠스플랜 에디션)
  // =========================================================================
  function initStairs(root) {
    root.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
        <div style="font-size:13px; color:var(--muted);">방향전환은 <strong>방향을 바꾸며 1칸 오르기</strong>! (50계단 돌파 시 피스 적립)</div>
        <div style="font-size:14px; font-weight:800; color:var(--gold-light);">
          현재: <span id="stScore">0</span>층 · 최고: <span id="stBest">${gameRecords.stairsBest}</span>층
        </div>
      </div>
      <div style="background:#05070e; border:1px solid var(--border); border-radius:14px; padding:10px; display:flex; flex-direction:column; align-items:center;">
        <div style="width:100%; max-width:360px; height:10px; background:rgba(255,255,255,0.08); border-radius:999px; overflow:hidden; margin-bottom:8px;">
          <div id="stEnergy" style="height:100%; width:100%; background:linear-gradient(90deg,#d94858,#f4dc8c); transition:width 0.06s linear;"></div>
        </div>
        <canvas id="stairsCanvas" width="360" height="390" style="width:100%; max-width:360px; border-radius:10px; background:#090e1c;"></canvas>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; width:100%; max-width:360px; margin-top:12px;">
          <button class="btn" id="btnTurnClimb" style="padding:18px 10px; font-size:16px; border-color:#56ccf2; color:#8be4ff;">🔄 방향전환</button>
          <button class="btn btn-primary" id="btnClimb" style="padding:18px 10px; font-size:16px;">⬆️ 오르기</button>
        </div>
        <div id="stOverBox" style="width:100%; max-width:360px; margin-top:10px;"></div>
      </div>
    `;

    const cv = root.querySelector('#stairsCanvas');
    const c = cv.getContext('2d');
    const scoreEl = root.querySelector('#stScore');
    const bestEl = root.querySelector('#stBest');
    const energyEl = root.querySelector('#stEnergy');
    const overBox = root.querySelector('#stOverBox');

    let stairs = []; // { x, y }
    let idx = 0, dir = 1; // 1 = right, -1 = left
    let running = false, dead = false, energy = 100;
    let loopId = null;

    function resetStairs() {
      stairs = [{ x: 0, y: 0 }];
      let cx = 0, d = 1;
      for (let i = 1; i <= 400; i++) {
        if (i > 1 && Math.random() < 0.38) d *= -1;
        cx += d;
        stairs.push({ x: cx, y: i });
      }
      idx = 0; dir = 1; running = false; dead = false; energy = 100;
      scoreEl.textContent = '0';
      energyEl.style.width = '100%';
      overBox.innerHTML = '';
      clearInterval(loopId); loopId = null;
      drawStairs();
    }

    function startTimer() {
      if (loopId) return;
      running = true;
      loopId = setInterval(() => {
        if (dead) return;
        const drain = 1.15 + Math.min(2.6, idx * 0.025);
        energy -= drain;
        if (energy <= 0) {
          energy = 0;
          energyEl.style.width = '0%';
          die('시간 초과!');
        } else {
          energyEl.style.width = energy + '%';
        }
      }, 60);
    }

    function die(reason) {
      dead = true; running = false;
      clearInterval(loopId); loopId = null;
      if (idx > gameRecords.stairsBest) {
        gameRecords.stairsBest = idx;
        bestEl.textContent = idx;
        saveRecords();
      }
      drawStairs();
      overBox.innerHTML = `
        <div style="text-align:center; padding:12px; background:rgba(217,72,88,0.16); border:1px solid rgba(217,72,88,0.45); border-radius:12px;">
          <div style="font-weight:900; color:#ff9ca7; font-size:15px;">${reason} 최종 기록: ${idx}층</div>
          ${idx >= 50 ? buildAwardBar(`무한의 계단 ${idx}층 돌파`) : '<div style="font-size:12px; color:var(--muted); margin-top:4px;">50층 이상 도달하면 피스 적립 버튼이 열립니다!</div>'}
          <button class="btn btn-primary btn-sm" id="stRetry" style="margin-top:10px;">다시 도전</button>
        </div>
      `;
      overBox.querySelector('#stRetry').onclick = resetStairs;
      bindAwardButtons(overBox);
    }

    function step(turnFirst) {
      if (dead) { resetStairs(); return; }
      if (!running) startTimer();
      if (turnFirst) dir *= -1;

      const cur = stairs[idx];
      const next = stairs[idx + 1];
      if (!next) { die('정상 정복!'); return; }
      const expectedDir = next.x - cur.x;
      if (dir !== expectedDir) {
        die('발을 헛디뎠습니다!');
        return;
      }
      idx++;
      energy = Math.min(100, energy + 9);
      scoreEl.textContent = idx;
      if (idx > gameRecords.stairsBest) {
        gameRecords.stairsBest = idx;
        bestEl.textContent = idx;
        saveRecords();
      }
      // Extend stairs if needed
      if (idx > stairs.length - 50) {
        let last = stairs[stairs.length - 1];
        let d = Math.random() < 0.5 ? 1 : -1;
        for (let k = 1; k <= 100; k++) {
          if (Math.random() < 0.38) d *= -1;
          last = { x: last.x + d, y: last.y + 1 };
          stairs.push(last);
        }
      }
      drawStairs();
    }

    function drawStairs() {
      c.clearRect(0, 0, cv.width, cv.height);
      const cur = stairs[idx] || { x: 0, y: 0 };
      const originX = cv.width / 2;
      const originY = cv.height - 95;
      const stepW = 48, stepH = 28;

      for (let i = Math.max(0, idx - 3); i < Math.min(stairs.length, idx + 14); i++) {
        const st = stairs[i];
        const sx = originX + (st.x - cur.x) * stepW;
        const sy = originY - (st.y - cur.y) * stepH;
        c.fillStyle = i === idx ? '#f4dc8c' : (i % 10 === 0 && i > 0 ? '#45d9a5' : '#2a375e');
        c.strokeStyle = 'rgba(212,175,55,0.45)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(sx - 24, sy, 48, 16, 5);
        c.fill(); c.stroke();
      }

      // Player character (golden diamond agent)
      c.save();
      c.translate(originX, originY - 22);
      c.fillStyle = dead ? '#ff6b7a' : '#f4dc8c';
      c.beginPath();
      c.moveTo(0, -18); c.lineTo(15, 0); c.lineTo(0, 18); c.lineTo(-15, 0);
      c.closePath(); c.fill();
      // Facing eye/arrow indicator
      c.fillStyle = '#0b0e17';
      c.beginPath();
      c.arc(dir * 5, -2, 3.5, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    const btnTurn = root.querySelector('#btnTurnClimb');
    const btnClimb = root.querySelector('#btnClimb');
    btnTurn.addEventListener('pointerdown', e => { e.preventDefault(); step(true); });
    btnClimb.addEventListener('pointerdown', e => { e.preventDefault(); step(false); });

    // Keyboard controls when games tab is active
    window.addEventListener('keydown', e => {
      const tab = document.getElementById('tab-games');
      if (!tab || !tab.classList.contains('active')) return;
      const sub = root.closest('.game-subpanel');
      if (!sub || !sub.classList.contains('active')) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowRight') { e.preventDefault(); step(false); }
      else if (e.code === 'ShiftLeft' || e.code === 'ArrowLeft') { e.preventDefault(); step(true); }
    });

    resetStairs();
  }

  // Mount Game Lounge
  window.initAppasGames = function () {
    const lounge = document.getElementById('gamesLounge');
    if (!lounge) return;
    lounge.innerHTML = `
      <div class="card">
        <div class="section-title">
          <span>🎮 아빠스플랜 미니게임 라운지</span>
          <div class="pills" id="gameSwitchPills">
            <button class="pill active" data-game="poker">🃏 인디언 포커</button>
            <button class="pill" data-game="mines">💣 지뢰찾기</button>
            <button class="pill" data-game="stairs">🏃‍♂️ 무한의 계단</button>
          </div>
        </div>
        <div id="game-poker" class="game-subpanel active"></div>
        <div id="game-mines" class="game-subpanel" style="display:none;"></div>
        <div id="game-stairs" class="game-subpanel" style="display:none;"></div>
      </div>
    `;

    initPoker(lounge.querySelector('#game-poker'));
    initMinesweeper(lounge.querySelector('#game-mines'));
    initStairs(lounge.querySelector('#game-stairs'));

    lounge.querySelectorAll('#gameSwitchPills .pill').forEach(p => {
      p.addEventListener('click', () => {
        lounge.querySelectorAll('#gameSwitchPills .pill').forEach(x => x.classList.remove('active'));
        lounge.querySelectorAll('.game-subpanel').forEach(x => { x.style.display = 'none'; x.classList.remove('active'); });
        p.classList.add('active');
        const target = lounge.querySelector('#game-' + p.dataset.game);
        target.style.display = 'block';
        target.classList.add('active');
      });
    });
  };
})();
