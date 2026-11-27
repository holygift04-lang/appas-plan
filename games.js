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

  function esc(str) {
    return String(str).replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
  }

  function getPlayBaseUrl() {
    try { return new URL('play.html', location.href).href; }
    catch (e) { return 'play.html'; }
  }

  const urlParams = new URLSearchParams(location.search);
  const initialRoomCode = urlParams.get('room') || '';
  const activeMission = urlParams.get('loc') ? {
    g: urlParams.get('g') || (initialRoomCode ? 'poker' : 'mines'),
    ep: urlParams.get('ep') || 'MISSION',
    loc: urlParams.get('loc')
  } : null;

  function buildAwardBar(reason) {
    if (activeMission && activeMission.loc) {
      const now = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      return `
        <div style="margin-top:12px; padding:16px 14px; background:linear-gradient(145deg, rgba(212,175,55,0.28), rgba(18,25,45,0.95)); border:2px solid #f4dc8c; border-radius:14px; text-align:center; box-shadow:0 0 24px rgba(212,175,55,0.35);">
          <div style="font-size:12px; font-weight:800; letter-spacing:0.08em; color:#f4dc8c; margin-bottom:6px;">🔓 MISSION CLEAR · 비밀 정답 공개 (${now})</div>
          <div style="font-size:13px; color:#d8d5cc; margin-bottom:6px;">${esc(activeMission.ep || '오늘의 정답')}</div>
          <div style="font-size:25px; font-weight:900; color:#ffffff; padding:10px 14px; background:rgba(0,0,0,0.45); border-radius:10px; border:1px solid rgba(244,220,140,0.5); margin-bottom:8px;">
            ✨ ${esc(activeMission.loc)}
          </div>
          <div style="font-size:12px; color:#f4dc8c;">이 화면을 캡쳐해 왓츠앱으로 아빠에게 보내세요!</div>
        </div>
      `;
    }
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
        <button class="btn btn-primary btn-sm" data-award="0" data-reason="${esc(reason)}">YB +1 피스 적립</button>
        <button class="btn btn-primary btn-sm" data-award="1" data-reason="${esc(reason)}">YN +1 피스 적립</button>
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
  // GAME 1: 데블스 인디언 포커 (서로 다른 폰 실시간 2인 대전 + VS AI)
  // =========================================================================
  function initPoker(root) {
    let mode = 'online';
    let chipsA = 15, chipsB = 15, pot = 0, cardA = 0, cardB = 0, round = 1;
    let phase = 'lobby';
    let turn = 'A';
    let betA = 0, betB = 0, lastMsg = '';
    let peer = null, conn = null, myRole = null, roomCode = '', netStatus = '';

    function drawCard() { return Math.floor(Math.random() * 10) + 1; }

    function cleanupPeer() {
      try { if (conn) conn.close(); } catch (e) {}
      try { if (peer) peer.destroy(); } catch (e) {}
      peer = null; conn = null; myRole = null; roomCode = ''; netStatus = '';
    }

    function syncToGuest() {
      if (myRole === 'A' && conn && conn.open) {
        conn.send({ type: 'sync', chipsA, chipsB, pot, cardA, cardB, round, phase, turn, betA, betB, lastMsg });
      }
    }

    function hostStartRound() {
      if (chipsA <= 0 || chipsB <= 0) { phase = 'gameover'; syncToGuest(); render(); return; }
      cardA = drawCard(); cardB = drawCard();
      chipsA -= 1; chipsB -= 1; pot = 2; betA = 1; betB = 1;
      phase = 'bet'; turn = 'A'; lastMsg = '';
      syncToGuest(); render();
    }

    function hostHandleAction(who, action) {
      if (phase === 'reveal' && action === 'next') { hostStartRound(); return; }
      if (phase === 'gameover' && action === 'restart') { chipsA = 15; chipsB = 15; round = 1; hostStartRound(); return; }
      if (phase !== 'bet' || turn !== who) return;

      if (who === 'A') {
        if (action === 'fold') {
          const pen = cardA === 10 ? Math.min(3, chipsA) : 0;
          chipsA -= pen; chipsB += pot + pen;
          lastMsg = pen ? `YB가 10을 들고 포기! 페널티(-${pen}) 포함 YN 승리` : `YB 포기! YN이 ${pot}칩 획득`;
          phase = 'reveal'; round++;
        } else {
          const add = action === 'allin' ? Math.min(3, chipsA) : Math.min(1, chipsA);
          chipsA -= add; pot += add; betA += add;
          turn = 'B';
          lastMsg = `YB가 +${add}칩 베팅! YN 차례입니다.`;
        }
      } else if (who === 'B') {
        if (action === 'fold') {
          const pen = cardB === 10 ? Math.min(3, chipsB) : 0;
          chipsB -= pen; chipsA += pot + pen;
          lastMsg = pen ? `YN이 10을 들고 포기! 페널티(-${pen}) 포함 YB 승리` : `YN 포기! YB가 ${pot}칩 획득`;
          phase = 'reveal'; round++;
        } else {
          const match = Math.min(Math.max(0, betA - betB), chipsB);
          chipsB -= match; pot += match;
          phase = 'reveal'; round++;
          if (cardA > cardB) { chipsA += pot; lastMsg = `YB 승리! (YB ${cardA} vs YN ${cardB}) → +${pot}칩`; }
          else if (cardB > cardA) { chipsB += pot; lastMsg = `YN 승리! (YB ${cardA} vs YN ${cardB}) → +${pot}칩`; }
          else { chipsA += Math.floor(pot / 2); chipsB += Math.ceil(pot / 2); lastMsg = `무승부! (${cardA} vs ${cardB})`; }
        }
      }
      if (phase === 'reveal' && (chipsA <= 0 || chipsB <= 0)) phase = 'gameover';
      syncToGuest(); render();
    }

    function createOnlineRoom() {
      if (typeof Peer === 'undefined') { netStatus = '실시간 연결 모듈 로딩 중... 잠시 후 다시 눌러주세요.'; render(); return; }
      cleanupPeer();
      myRole = 'A';
      roomCode = String(Math.floor(1000 + Math.random() * 9000));
      netStatus = `방 코드 [${roomCode}] 생성 중...`;
      phase = 'lobby'; render();

      peer = new Peer('appasplan-poker-' + roomCode);
      peer.on('open', () => {
        netStatus = `방 코드 [${roomCode}] 준비 완료! 상대방(YN) 접속 대기 중...`;
        render();
      });
      peer.on('connection', c => {
        conn = c;
        conn.on('open', () => {
          netStatus = '연결 완료! 실시간 대전 시작!';
          chipsA = 15; chipsB = 15; round = 1;
          hostStartRound();
        });
        conn.on('data', d => { if (d && d.type === 'action') hostHandleAction('B', d.action); });
        conn.on('close', () => { netStatus = '상대방 연결이 끊어졌습니다.'; phase = 'lobby'; render(); });
      });
      peer.on('error', err => { netStatus = '연결 오류: ' + (err.type || '다시 시도해 주세요'); render(); });
    }

    function joinOnlineRoom(code) {
      const clean = String(code || '').replace(/[^0-9]/g, '');
      if (clean.length !== 4) { netStatus = '4자리 숫자 방 코드를 입력하세요.'; render(); return; }
      if (typeof Peer === 'undefined') { setTimeout(() => joinOnlineRoom(clean), 600); return; }
      cleanupPeer();
      myRole = 'B';
      roomCode = clean;
      netStatus = `방 [${roomCode}]에 연결하는 중...`;
      phase = 'lobby'; render();

      peer = new Peer();
      peer.on('open', () => {
        conn = peer.connect('appasplan-poker-' + roomCode);
        conn.on('open', () => { netStatus = '방장(YB)과 연결되었습니다! 카드 배분 중...'; render(); });
        conn.on('data', d => {
          if (d && d.type === 'sync') {
            chipsA = d.chipsA; chipsB = d.chipsB; pot = d.pot;
            cardA = d.cardA; cardB = d.cardB; round = d.round;
            phase = d.phase; turn = d.turn; betA = d.betA; betB = d.betB; lastMsg = d.lastMsg;
            render();
          }
        });
        conn.on('close', () => { netStatus = '방장과의 연결이 종료되었습니다.'; phase = 'lobby'; render(); });
      });
      peer.on('error', () => { netStatus = '방을 찾을 수 없습니다. 방 코드를 확인하세요.'; render(); });
    }

    function sendMyAction(action) {
      if (mode === 'ai') { resolveAI(action); return; }
      if (myRole === 'A') hostHandleAction('A', action);
      else if (myRole === 'B' && conn && conn.open) conn.send({ type: 'action', action });
    }

    function startSoloAI() {
      cleanupPeer(); mode = 'ai'; chipsA = 15; chipsB = 15; round = 1;
      cardA = drawCard(); cardB = drawCard(); chipsA -= 1; chipsB -= 1; pot = 2;
      phase = 'bet'; lastMsg = ''; render();
    }

    function resolveAI(action) {
      if (action === 'next') {
        if (chipsA <= 0 || chipsB <= 0) { phase = 'gameover'; render(); return; }
        cardA = drawCard(); cardB = drawCard(); chipsA -= 1; chipsB -= 1; pot = 2;
        phase = 'bet'; lastMsg = ''; render(); return;
      }
      if (action === 'restart') { startSoloAI(); return; }
      if (action === 'fold') {
        const pen = cardA === 10 ? Math.min(3, chipsA) : 0;
        chipsA -= pen; chipsB += pot + pen;
        lastMsg = pen ? `내 카드가 10이었는데 포기! 페널티(-${pen}) 포함 AI 승리` : `포기! AI가 ${pot}칩 획득`;
      } else {
        const extra = action === 'allin' ? Math.min(3, chipsA, chipsB) : Math.min(1, chipsA, chipsB);
        chipsA -= extra; pot += extra;
        const aiFolds = (cardA >= 9 && extra >= 3 && Math.random() < 0.65) || (cardA === 10 && Math.random() < 0.5);
        if (aiFolds) {
          const pen = cardB === 10 ? Math.min(3, chipsB) : 0;
          chipsB -= pen; chipsA += pot + pen;
          lastMsg = `AI가 겁먹고 포기! 내가 ${pot + pen}칩 획득!`;
        } else {
          chipsB -= extra; pot += extra;
          if (cardA > cardB) { chipsA += pot; lastMsg = `승리! 내 카드(${cardA}) > AI(${cardB}) → +${pot}칩`; }
          else if (cardB > cardA) { chipsB += pot; lastMsg = `패배! 내 카드(${cardA}) < AI(${cardB})`; }
          else { chipsA += Math.floor(pot / 2); chipsB += Math.ceil(pot / 2); lastMsg = `무승부! (${cardA} vs ${cardB})`; }
        }
      }
      phase = (chipsA <= 0 || chipsB <= 0) ? 'gameover' : 'reveal';
      round++; render();
    }

    function buildRoomInviteUrl() {
      const params = new URLSearchParams({ g: 'poker', room: roomCode });
      if (activeMission) { params.set('ep', activeMission.ep); params.set('loc', activeMission.loc); }
      return `${getPlayBaseUrl()}?${params.toString()}`;
    }

    function render() {
      const modeBar = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
          <div style="font-size:13px; color:var(--muted);">서로의 폰에서 상대 카드(1~10)만 보며 실시간 심리전!</div>
          <div class="pills">
            <button class="pill ${mode === 'online' ? 'active' : ''}" id="pkModeOnline">📡 실시간 2인 (각자 폰)</button>
            <button class="pill ${mode === 'ai' ? 'active' : ''}" id="pkModeAI">🤖 혼자하기 (VS AI)</button>
          </div>
        </div>
      `;

      if (mode === 'online' && phase === 'lobby') {
        const inviteHtml = (myRole === 'A' && roomCode) ? `
          <div style="margin-top:14px; padding:14px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px; text-align:center;">
            <div style="font-size:12px; color:var(--muted);">방 코드</div>
            <div style="font-size:34px; font-weight:900; letter-spacing:0.18em; color:var(--gold-light); margin:4px 0 10px;">${roomCode}</div>
            <button class="btn btn-whatsapp" id="pkInviteWA" style="width:100%;">왓츠앱으로 상대방 초대 링크 보내기</button>
          </div>
        ` : '';
        root.innerHTML = `
          ${modeBar}
          <div style="background:var(--panel-2); border:1px solid var(--border); border-radius:14px; padding:18px; text-align:center;">
            <div style="font-size:15px; font-weight:800; color:var(--gold-light); margin-bottom:12px;">두 대의 폰을 실시간으로 연결하세요</div>
            <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap; margin-bottom:14px;">
              <button class="btn btn-primary" id="pkCreateRoom">방 만들기 (YB)</button>
            </div>
            <div style="display:flex; gap:8px; max-width:260px; margin:0 auto;">
              <input type="text" id="pkJoinInput" maxlength="4" placeholder="4자리 방 코드" value="${esc(initialRoomCode)}" style="text-align:center; font-weight:800; letter-spacing:0.15em;" />
              <button class="btn" id="pkJoinBtn" style="white-space:nowrap;">입장 (YN)</button>
            </div>
            ${netStatus ? `<div style="margin-top:12px; font-size:13px; color:#8be4ff;">${esc(netStatus)}</div>` : ''}
            ${inviteHtml}
          </div>
        `;
        root.querySelector('#pkModeOnline').onclick = () => { mode = 'online'; phase = 'lobby'; render(); };
        root.querySelector('#pkModeAI').onclick = startSoloAI;
        root.querySelector('#pkCreateRoom').onclick = createOnlineRoom;
        root.querySelector('#pkJoinBtn').onclick = () => joinOnlineRoom(root.querySelector('#pkJoinInput').value);
        if (root.querySelector('#pkInviteWA')) {
          root.querySelector('#pkInviteWA').onclick = () => {
            const url = buildRoomInviteUrl();
            const msg = `[아빠스플랜 인디언 포커 실시간 대전!]\n방 코드: ${roomCode}\n아래 링크를 눌러 바로 입장하세요 👇\n${url}`;
            window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
          };
        }
        return;
      }

      const nameA = mode === 'ai' ? '나 (도전자)' : (myRole === 'A' ? 'YB (나)' : 'YB (상대)');
      const nameB = mode === 'ai' ? 'AI 딜러' : (myRole === 'B' ? 'YN (나)' : 'YN (상대)');
      const showA = phase === 'reveal' || phase === 'gameover' || (mode === 'online' && myRole === 'B');
      const showB = phase === 'reveal' || phase === 'gameover' || mode === 'ai' || (mode === 'online' && myRole === 'A');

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
      } else if (phase === 'bet') {
        const isMyTurn = mode === 'ai' || turn === myRole;
        controls = isMyTurn ? `
          <div style="text-align:center; font-size:13px; color:var(--muted); margin-bottom:10px;">
            ${lastMsg ? `<div style="color:#8be4ff; margin-bottom:4px;">${esc(lastMsg)}</div>` : ''}
            <strong>내 차례!</strong> · 현재 팟: <strong style="color:var(--gold-light);">${pot} 칩</strong> (10 포기 시 -3칩)
          </div>
          <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <button class="btn btn-primary" id="pkCall">${mode === 'online' && myRole === 'B' ? '콜 (승부!)' : '베팅 (+1칩)'}</button>
            ${!(mode === 'online' && myRole === 'B') ? '<button class="btn" id="pkAllin" style="border-color:#d94858; color:#ff9ca7;">강하게 베팅 (+3칩)</button>' : ''}
            <button class="btn btn-danger" id="pkFold">포기 (폴드)</button>
          </div>
        ` : `
          <div style="text-align:center; padding:14px; color:#8be4ff; font-weight:700;">⏳ 상대방이 베팅을 고민 중입니다... (현재 팟 ${pot}칩)</div>
        `;
      } else if (phase === 'reveal') {
        controls = `
          <div style="text-align:center;">
            <div style="font-size:15px; font-weight:800; color:var(--gold-light); margin-bottom:12px;">${esc(lastMsg)}</div>
            <button class="btn btn-primary" id="pkNext">다음 라운드 (R${round})</button>
          </div>
        `;
      }

      root.innerHTML = `
        ${modeBar}
        <div style="display:flex; gap:14px; margin-bottom:16px; flex-wrap:wrap;">
          ${cardBox(nameA, cardA, showA, chipsA)}
          ${cardBox(nameB, cardB, showB, chipsB)}
        </div>
        ${controls}
      `;

      root.querySelector('#pkModeOnline').onclick = () => { cleanupPeer(); mode = 'online'; phase = 'lobby'; render(); };
      root.querySelector('#pkModeAI').onclick = startSoloAI;
      if (root.querySelector('#pkCall')) root.querySelector('#pkCall').onclick = () => sendMyAction('call');
      if (root.querySelector('#pkAllin')) root.querySelector('#pkAllin').onclick = () => sendMyAction('allin');
      if (root.querySelector('#pkFold')) root.querySelector('#pkFold').onclick = () => sendMyAction('fold');
      if (root.querySelector('#pkNext')) root.querySelector('#pkNext').onclick = () => sendMyAction('next');
      if (root.querySelector('#pkRestart')) root.querySelector('#pkRestart').onclick = () => sendMyAction('restart');
      bindAwardButtons(root);
    }

    if (initialRoomCode) {
      mode = 'online'; phase = 'lobby'; render();
      setTimeout(() => joinOnlineRoom(initialRoomCode), 400);
    } else {
      phase = 'lobby'; render();
    }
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
  // SOUND HELPER (Web Audio API — zero external files)
  // =========================================================================
  let audioCtx = null;
  let soundMuted = false;
  function playTone(freq, dur = 0.07, type = 'triangle', vol = 0.14) {
    if (soundMuted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }

  // =========================================================================
  // GAME 3: 무한의 계단 PRO (실제 무한의 계단 조작법 & 아케이드 퀄리티)
  // =========================================================================
  function initStairs(root) {
    const goalFloor = 50;
    root.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
        <div style="font-size:12.5px; color:var(--muted);">
          <strong>↩ 방향전환</strong>: 돌아서며 1칸 오르기 · <strong>▲ 오르기</strong>: 보는 방향으로 1칸 오르기
        </div>
        <div style="display:flex; align-items:center; gap:10px;">
          <button class="btn btn-sm" id="stMuteBtn" style="padding:4px 9px;">🔊</button>
          <div style="font-size:14px; font-weight:800; color:var(--gold-light);">
            <span id="stScore">0</span>층 · 최고 <span id="stBest">${gameRecords.stairsBest}</span>층
          </div>
        </div>
      </div>
      <div style="background:#05070e; border:1px solid var(--border); border-radius:16px; padding:12px; display:flex; flex-direction:column; align-items:center;">
        <div style="width:100%; max-width:360px; height:12px; background:rgba(255,255,255,0.08); border-radius:999px; overflow:hidden; margin-bottom:10px; border:1px solid rgba(255,255,255,0.12);">
          <div id="stEnergy" style="height:100%; width:100%; background:linear-gradient(90deg,#ff4d6d,#f4dc8c,#45d9a5); transition:width 0.05s linear;"></div>
        </div>
        <canvas id="stairsCanvas" width="720" height="800" style="width:100%; max-width:360px; height:auto; border-radius:12px; background:#090e1c; box-shadow:inset 0 0 24px rgba(0,0,0,0.65);"></canvas>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; width:100%; max-width:360px; margin-top:12px;">
          <button class="btn" id="btnTurnClimb" style="padding:20px 10px; font-size:17px; border:2px solid #56ccf2; background:linear-gradient(180deg,#16324f,#0d1f33); color:#9be7ff; box-shadow:0 6px 0 #0a1929;">
            ↩ 방향전환
          </button>
          <button class="btn btn-primary" id="btnClimb" style="padding:20px 10px; font-size:17px; box-shadow:0 6px 0 #7a5c11;">
            ▲ 오르기
          </button>
        </div>
        <div id="stOverBox" style="width:100%; max-width:360px; margin-top:12px;"></div>
      </div>
    `;

    const cv = root.querySelector('#stairsCanvas');
    const c = cv.getContext('2d');
    const scoreEl = root.querySelector('#stScore');
    const bestEl = root.querySelector('#stBest');
    const energyEl = root.querySelector('#stEnergy');
    const overBox = root.querySelector('#stOverBox');
    const muteBtn = root.querySelector('#stMuteBtn');

    muteBtn.onclick = () => {
      soundMuted = !soundMuted;
      muteBtn.textContent = soundMuted ? '🔇' : '🔊';
    };

    let stairs = [];
    let idx = 0, dir = 1; // 1 = 오른쪽, -1 = 왼쪽
    let running = false, dead = false, energy = 100;
    let camX = 0, camY = 0;
    let jumpAnim = 0, fallY = 0, legFlip = 0;
    let particles = [], popups = [], stars = [];
    let rafId = null, lastTime = 0;

    for (let i = 0; i < 45; i++) {
      stars.push({ x: Math.random() * 720, y: Math.random() * 650, r: 1 + Math.random() * 2.2, tw: Math.random() * 6 });
    }

    function generateMore(count) {
      let last = stairs[stairs.length - 1];
      let d = stairs.length > 1 ? (stairs[stairs.length - 1].x - stairs[stairs.length - 2].x) : 1;
      for (let k = 0; k < count; k++) {
        // 처음 3칸은 무조건 오른쪽으로 직진해 리듬을 쉽게 잡도록 설계
        if (stairs.length <= 3) d = 1;
        else if (Math.random() < 0.36) d *= -1;
        last = { x: last.x + d, y: last.y + 1 };
        stairs.push(last);
      }
    }

    function resetStairs() {
      stairs = [{ x: 0, y: 0 }];
      generateMore(300);
      idx = 0; dir = 1; running = false; dead = false; energy = 100;
      camX = 0; camY = 0; jumpAnim = 0; fallY = 0; legFlip = 0;
      particles = []; popups = [];
      scoreEl.textContent = '0';
      energyEl.style.width = '100%';
      overBox.innerHTML = '';
      if (!rafId) { lastTime = performance.now(); rafId = requestAnimationFrame(loop); }
    }

    function spawnParticles(px, py, color, count = 10) {
      for (let i = 0; i < count; i++) {
        particles.push({
          x: px, y: py,
          vx: (Math.random() - 0.5) * 9,
          vy: -2 - Math.random() * 6,
          life: 1,
          color
        });
      }
    }

    function die(reason) {
      dead = true; running = false;
      playTone(170, 0.22, 'sawtooth', 0.14);
      if (idx > gameRecords.stairsBest) {
        gameRecords.stairsBest = idx;
        bestEl.textContent = idx;
        saveRecords();
      }
      const cleared = idx >= goalFloor;
      overBox.innerHTML = `
        <div style="text-align:center; padding:14px; background:${cleared ? 'var(--gold-dim)' : 'rgba(217,72,88,0.16)'}; border:1px solid ${cleared ? 'var(--border-strong)' : 'rgba(217,72,88,0.45)'}; border-radius:12px;">
          <div style="font-weight:900; color:${cleared ? 'var(--gold-light)' : '#ff9ca7'}; font-size:16px;">${reason} · 최종 ${idx}층</div>
          ${cleared ? buildAwardBar(`무한의 계단 ${idx}층 돌파`) : `<div style="font-size:12px; color:var(--muted); margin-top:4px;">${goalFloor}층에 도달하면 미션 클리어!</div>`}
          <button class="btn btn-primary btn-sm" id="stRetry" style="margin-top:10px;">다시 도전</button>
        </div>
      `;
      overBox.querySelector('#stRetry').onclick = resetStairs;
      bindAwardButtons(overBox);
    }

    function step(turnFirst) {
      if (dead) { resetStairs(); return; }
      if (!running) running = true;
      if (turnFirst) dir *= -1;

      const cur = stairs[idx], next = stairs[idx + 1];
      if (!next) { die('정상 정복!'); return; }
      const expectedDir = next.x - cur.x;
      if (dir !== expectedDir) {
        die('발을 헛디뎠습니다!');
        return;
      }

      idx++;
      legFlip = 1 - legFlip;
      jumpAnim = 1;
      energy = Math.min(100, energy + 9.5);
      scoreEl.textContent = idx;

      const notes = [523, 587, 659, 698, 784, 880, 988, 1046];
      playTone(notes[idx % notes.length], 0.06, 'triangle', 0.12);
      spawnParticles(360, 560, idx % 10 === 0 ? '#45d9a5' : '#f4dc8c', idx % 10 === 0 ? 18 : 7);

      if (idx % 10 === 0) {
        playTone(1046, 0.14, 'sine', 0.16);
        popups.push({ text: `${idx}층! 🔥`, y: 470, life: 1.2, color: '#45d9a5' });
      }
      if (idx > gameRecords.stairsBest) {
        gameRecords.stairsBest = idx;
        bestEl.textContent = idx;
        saveRecords();
      }
      if (activeMission && activeMission.g === 'stairs' && idx >= goalFloor) {
        die(`🎉 목표 ${goalFloor}층 돌파!`);
        return;
      }
      if (idx > stairs.length - 60) generateMore(150);
    }

    function drawCharacter(x, y, facing, bounce, leg) {
      c.save();
      c.translate(x, y - bounce * 22);
      c.scale(facing, 1); // 오른쪽(+1) / 왼쪽(-1) 완전 반전!

      // 그림자
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath(); c.ellipse(0, 26 + bounce * 18, 22, 7, 0, 0, Math.PI * 2); c.fill();

      // 다리 (달리기 교차 모션)
      c.strokeStyle = '#d4af37'; c.lineWidth = 7; c.lineCap = 'round';
      const stride = leg ? 10 : -10;
      c.beginPath(); c.moveTo(-4, 10); c.lineTo(-4 + stride, 24); c.stroke();
      c.beginPath(); c.moveTo(4, 10); c.lineTo(4 - stride, 24); c.stroke();

      // 망토 (뒤로 휘날림)
      c.fillStyle = '#d94858';
      c.beginPath();
      c.moveTo(-8, -14); c.lineTo(-28 - bounce * 6, 8); c.lineTo(-10, 12);
      c.closePath(); c.fill();

      // 몸통 (골드 수트)
      c.fillStyle = '#1d2948';
      c.strokeStyle = '#f4dc8c'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(-13, -16, 26, 28, 8); c.fill(); c.stroke();

      // 머리
      c.fillStyle = '#ffe0bd';
      c.beginPath(); c.arc(2, -28, 15, 0, Math.PI * 2); c.fill();

      // 모자/헤어 + 앞챙 (바라보는 방향 명확!)
      c.fillStyle = '#d4af37';
      c.beginPath(); c.arc(1, -32, 15, Math.PI, Math.PI * 2); c.fill();
      c.fillRect(0, -34, 22, 6); // 앞챙!

      // 눈 (바라보는 쪽을 향함)
      c.fillStyle = '#0b0e17';
      c.beginPath(); c.arc(9, -27, 3, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(10, -28, 1.1, 0, Math.PI * 2); c.fill();

      c.restore();
    }

    function loop(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (running && !dead) {
        const drain = (17 + Math.min(36, idx * 0.42)) * dt;
        energy -= drain;
        if (energy <= 0) { energy = 0; energyEl.style.width = '0%'; die('시간 초과!'); }
        else energyEl.style.width = energy + '%';
      }

      const cur = stairs[idx] || { x: 0, y: 0 };
      camX += (cur.x - camX) * Math.min(1, dt * 16);
      camY += (cur.y - camY) * Math.min(1, dt * 16);
      if (jumpAnim > 0) jumpAnim = Math.max(0, jumpAnim - dt * 7);
      if (dead) fallY = Math.min(260, fallY + dt * 520);

      // 1. 고도에 따라 변하는 하늘 배경
      const alt = Math.min(1, idx / 60);
      const bg = c.createLinearGradient(0, 0, 0, 800);
      bg.addColorStop(0, alt > 0.5 ? '#04030d' : '#0b132b');
      bg.addColorStop(1, alt > 0.5 ? '#1c1038' : '#1b2645');
      c.fillStyle = bg; c.fillRect(0, 0, 720, 800);

      // 별 반짝임
      stars.forEach(s => {
        s.tw += dt * 3;
        const a = 0.25 + 0.55 * Math.abs(Math.sin(s.tw));
        c.fillStyle = `rgba(244,220,140,${a})`;
        c.beginPath(); c.arc(s.x, (s.y + camY * 14) % 720, s.r, 0, Math.PI * 2); c.fill();
      });

      // 2. 3D 입체 계단 렌더링
      const originX = 360, originY = 590, stepW = 92, stepH = 54;
      for (let i = Math.max(0, idx - 4); i < Math.min(stairs.length, idx + 13); i++) {
        const st = stairs[i];
        const sx = originX + (st.x - camX) * stepW;
        const sy = originY - (st.y - camY) * stepH;
        const isMilestone = i > 0 && i % 10 === 0;
        const isGoal = activeMission && activeMission.g === 'stairs' && i === goalFloor;

        // 입체 앞면(두께)
        c.fillStyle = isGoal ? '#992233' : (isMilestone ? '#1e6e53' : '#18223d');
        c.beginPath(); c.roundRect(sx - 44, sy + 12, 88, 22, 6); c.fill();

        // 계단 윗면
        c.fillStyle = isGoal ? '#ff4d6d' : (i === idx ? '#f4dc8c' : (isMilestone ? '#45d9a5' : '#324473'));
        c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 2;
        c.beginPath(); c.roundRect(sx - 44, sy, 88, 18, 6); c.fill(); c.stroke();

        // 10층마다 층수 표지
        if (isMilestone || isGoal) {
          c.fillStyle = '#fff'; c.font = '900 20px sans-serif'; c.textAlign = 'center';
          c.fillText(isGoal ? `GOAL ${i}` : `${i}F`, sx, sy - 8);
        }
      }

      // 3. 캐릭터
      const px = originX + (cur.x - camX) * stepW;
      const py = originY - (cur.y - camY) * stepH - 26 + fallY;
      drawCharacter(px, py, dir, Math.sin(jumpAnim * Math.PI), legFlip);

      // 4. 파티클 & 팝업
      particles = particles.filter(p => p.life > 0);
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.vy += 0.35; p.life -= dt * 2.4;
        c.globalAlpha = Math.max(0, p.life);
        c.fillStyle = p.color;
        c.beginPath(); c.arc(p.x, p.y, 4.5, 0, Math.PI * 2); c.fill();
      });
      c.globalAlpha = 1;

      popups = popups.filter(p => p.life > 0);
      popups.forEach(p => {
        p.y -= dt * 65; p.life -= dt;
        c.globalAlpha = Math.min(1, p.life);
        c.fillStyle = p.color; c.font = '900 34px sans-serif'; c.textAlign = 'center';
        c.fillText(p.text, 360, p.y);
      });
      c.globalAlpha = 1;

      // 상단 대형 층수 워터마크
      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.font = '900 84px sans-serif'; c.textAlign = 'center';
      c.fillText(`${idx}`, 360, 110);

      rafId = requestAnimationFrame(loop);
    }

    root.querySelector('#btnTurnClimb').addEventListener('pointerdown', e => { e.preventDefault(); step(true); });
    root.querySelector('#btnClimb').addEventListener('pointerdown', e => { e.preventDefault(); step(false); });

    window.addEventListener('keydown', e => {
      const tab = document.getElementById('tab-games');
      if (!tab || !tab.classList.contains('active')) return;
      const sub = root.closest('.game-subpanel');
      if (!sub || !sub.classList.contains('active')) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); step(false); }
      else if (e.code === 'ShiftLeft' || e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); step(true); }
    });

    resetStairs();
  }

  // =========================================================================
  // GAME 4: 🧠 데블스 숫자야구 (3자리 두뇌 추리 — 아이폰 전용 숫자 패드)
  // =========================================================================
  function initBaseball(root) {
    let secret = [], history = [], input = [], ended = false, won = false;
    const MAX_TRIES = 8;

    function reset() {
      const pool = [0,1,2,3,4,5,6,7,8,9];
      secret = [];
      for (let i = 0; i < 3; i++) {
        const r = Math.floor(Math.random() * pool.length);
        secret.push(pool.splice(r, 1)[0]);
      }
      history = []; input = []; ended = false; won = false;
      render();
    }

    function submitGuess() {
      if (ended || input.length !== 3) return;
      let s = 0, b = 0;
      for (let i = 0; i < 3; i++) {
        if (input[i] === secret[i]) s++;
        else if (secret.includes(input[i])) b++;
      }
      history.unshift({ guess: input.join(' '), s, b, turn: history.length + 1 });
      input = [];
      if (s === 3) {
        ended = true; won = true;
        playTone(880, 0.18, 'sine', 0.16);
      } else if (history.length >= MAX_TRIES) {
        ended = true; won = false;
        playTone(180, 0.22, 'sawtooth', 0.12);
      } else {
        playTone(540 + s * 110, 0.07, 'triangle', 0.11);
      }
      render();
    }

    function render() {
      const slots = [0, 1, 2].map(i => `
        <div style="width:58px; height:64px; border-radius:12px; background:#0b1020; border:2px solid ${input[i] !== undefined ? '#f4dc8c' : 'rgba(255,255,255,0.16)'}; display:grid; place-items:center; font-size:30px; font-weight:900; color:#fff;">
          ${input[i] !== undefined ? input[i] : ''}
        </div>
      `).join('');

      const pad = [1,2,3,4,5,6,7,8,9,0].map(n => {
        const used = input.includes(n);
        return `<button class="btn" data-num="${n}" ${used || ended ? 'disabled' : ''} style="padding:14px 0; font-size:18px; opacity:${used ? 0.35 : 1};">${n}</button>`;
      }).join('');

      const rows = history.map(h => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:9px 14px; background:var(--panel-2); border:1px solid rgba(255,255,255,0.08); border-radius:10px;">
          <span style="font-size:12px; color:var(--muted);">#${h.turn}</span>
          <strong style="font-size:18px; letter-spacing:0.2em; color:#fff;">${h.guess}</strong>
          <div style="display:flex; gap:6px;">
            ${h.s === 0 && h.b === 0
              ? '<span style="padding:3px 9px; border-radius:999px; background:rgba(217,72,88,0.2); color:#ff9ca7; font-size:12px; font-weight:800;">OUT</span>'
              : `<span style="padding:3px 9px; border-radius:999px; background:rgba(212,175,55,0.22); color:#f4dc8c; font-size:12px; font-weight:800;">${h.s}S</span>
                 <span style="padding:3px 9px; border-radius:999px; background:rgba(86,204,242,0.2); color:#8be4ff; font-size:12px; font-weight:800;">${h.b}B</span>`
            }
          </div>
        </div>
      `).join('');

      let banner = '';
      if (ended && won) {
        banner = `
          <div style="text-align:center; padding:14px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px; margin-bottom:12px;">
            <div style="font-size:17px; font-weight:900; color:var(--gold-light);">🎯 ${history.length}번 만에 정답(${secret.join('')}) 추리 성공!</div>
            ${buildAwardBar('숫자야구 클리어')}
            <button class="btn btn-sm" id="bbReset" style="margin-top:10px;">새 문제</button>
          </div>
        `;
      } else if (ended && !won) {
        banner = `
          <div style="text-align:center; padding:12px; background:rgba(217,72,88,0.16); border:1px solid rgba(217,72,88,0.45); border-radius:12px; margin-bottom:12px;">
            <div style="font-weight:900; color:#ff9ca7;">기회 소진! 비밀 숫자는 ${secret.join('')} 이었습니다.</div>
            <button class="btn btn-primary btn-sm" id="bbReset" style="margin-top:8px;">다시 도전</button>
          </div>
        `;
      }

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
          <div style="font-size:13px; color:var(--muted);">서로 다른 3자리 숫자 추리! <strong>S</strong>=숫자·자리 일치, <strong>B</strong>=숫자만 일치</div>
          <div style="font-size:13px; font-weight:800; color:var(--gold-light);">남은 기회: ${MAX_TRIES - history.length} / ${MAX_TRIES}</div>
        </div>
        ${banner}
        <div style="display:flex; justify-content:center; gap:10px; margin-bottom:12px;">${slots}</div>
        <div style="display:grid; grid-template-columns:repeat(5, 1fr); gap:8px; max-width:340px; margin:0 auto 10px;">${pad}</div>
        <div style="display:flex; gap:8px; max-width:340px; margin:0 auto 16px;">
          <button class="btn" id="bbBack" style="flex:1;">⌫ 지우기</button>
          <button class="btn btn-primary" id="bbSubmit" style="flex:2;" ${input.length !== 3 || ended ? 'disabled' : ''}>확인 (제출)</button>
        </div>
        <div style="display:flex; flex-direction:column; gap:7px; max-width:360px; margin:0 auto;">${rows}</div>
      `;

      root.querySelectorAll('[data-num]').forEach(b => b.onclick = () => {
        if (ended || input.length >= 3) return;
        const n = parseInt(b.dataset.num, 10);
        if (!input.includes(n)) { input.push(n); playTone(440 + n * 30, 0.04); render(); }
      });
      root.querySelector('#bbBack').onclick = () => { input.pop(); render(); };
      root.querySelector('#bbSubmit').onclick = submitGuess;
      if (root.querySelector('#bbReset')) root.querySelector('#bbReset').onclick = reset;
      bindAwardButtons(root);
    }

    reset();
  }

  // =========================================================================
  // GAME 5: ⚡ 데블스 메모리 패턴 (3×3 빛·피아노 기억력 챌린지)
  // =========================================================================
  function initMemory(root) {
    const TARGET_ROUND = 5; // 1R(3칸) → 5R(7칸) 클리어 시 성공!
    const FREQS = [262, 294, 330, 349, 392, 440, 494, 523, 587];
    const COLORS = ['#f4d25c','#56ccf2','#45d9a5','#f26680','#c084fc','#fb923c','#38bdf8','#a3e635','#f472b6'];

    let round = 1, seq = [], userIdx = 0, status = 'idle', litTile = -1;

    function startChallenge() {
      round = 1; seq = [];
      for (let i = 0; i < 3; i++) seq.push(Math.floor(Math.random() * 9));
      playSequence();
    }

    function nextRound() {
      round++;
      seq.push(Math.floor(Math.random() * 9));
      playSequence();
    }

    function playSequence() {
      status = 'showing'; userIdx = 0; litTile = -1; render();
      seq.forEach((tile, i) => {
        setTimeout(() => {
          litTile = tile; playTone(FREQS[tile], 0.22, 'sine', 0.16); render();
          setTimeout(() => {
            litTile = -1; render();
            if (i === seq.length - 1) { status = 'input'; render(); }
          }, 360);
        }, 450 + i * 560);
      });
    }

    function tapTile(idx) {
      if (status !== 'input') return;
      litTile = idx; playTone(FREQS[idx], 0.14, 'sine', 0.15); render();
      setTimeout(() => { litTile = -1; render(); }, 180);

      if (seq[userIdx] !== idx) {
        status = 'fail';
        playTone(150, 0.28, 'sawtooth', 0.14);
        render(); return;
      }
      userIdx++;
      if (userIdx === seq.length) {
        if (round >= TARGET_ROUND) {
          status = 'win';
          playTone(880, 0.2, 'sine', 0.18);
          render();
        } else {
          status = 'between';
          render();
          setTimeout(nextRound, 650);
        }
      }
    }

    function render() {
      const msgMap = {
        idle: '시작 버튼을 누르면 타일이 빛나는 순서를 기억하세요!',
        showing: `👀 패턴을 잘 기억하세요... (${seq.length}칸)`,
        input: `👆 기억한 순서대로 누르세요! (${userIdx} / ${seq.length})`,
        between: `✨ ${round}라운드 성공! 다음 라운드 준비 중...`,
        win: `🏆 ${TARGET_ROUND}라운드 완벽 클리어!`,
        fail: `💥 틀렸습니다! (${round}라운드에서 실패)`
      };

      let grid = `<div style="display:grid; grid-template-columns:repeat(3, 86px); gap:10px; justify-content:center; margin:16px auto;">`;
      for (let i = 0; i < 9; i++) {
        const isLit = litTile === i;
        grid += `
          <button data-tile="${i}" style="width:86px; height:86px; border-radius:14px; cursor:pointer;
            border:2px solid ${isLit ? COLORS[i] : 'rgba(212,175,55,0.28)'};
            background:${isLit ? COLORS[i] : '#141d34'};
            box-shadow:${isLit ? `0 0 26px ${COLORS[i]}` : 'inset 0 0 12px rgba(0,0,0,0.45)'};
            transition:transform 0.08s ease; transform:${isLit ? 'scale(0.95)' : 'scale(1)'};">
          </button>
        `;
      }
      grid += '</div>';

      let footer = '';
      if (status === 'idle' || status === 'fail') {
        footer = `<div style="text-align:center;"><button class="btn btn-primary" id="memStart">${status === 'fail' ? '다시 도전하기' : '패턴 챌린지 시작'}</button></div>`;
      } else if (status === 'win') {
        footer = `
          <div style="text-align:center; padding:14px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px;">
            <div style="font-size:17px; font-weight:900; color:var(--gold-light);">⚡ 기억력 테스트 통과!</div>
            ${buildAwardBar('메모리 패턴 클리어')}
            <button class="btn btn-sm" id="memStart" style="margin-top:10px;">다시 하기</button>
          </div>
        `;
      }

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
          <div style="font-size:13px; color:var(--gold-light); font-weight:700;">${msgMap[status]}</div>
          <div style="font-size:13px; color:var(--muted); font-weight:800;">라운드 ${round} / ${TARGET_ROUND}</div>
        </div>
        ${grid}
        ${footer}
      `;

      root.querySelectorAll('[data-tile]').forEach(b => {
        b.addEventListener('pointerdown', e => { e.preventDefault(); tapTile(parseInt(b.dataset.tile, 10)); });
      });
      if (root.querySelector('#memStart')) root.querySelector('#memStart').onclick = startChallenge;
      bindAwardButtons(root);
    }

    render();
  }

  // =========================================================================
  // GAME MISSION SHARE CARD (Dad Studio)
  // =========================================================================
  function buildMissionShareCard() {
    return `
      <div class="card" style="margin-bottom:18px; border-color:var(--border-strong); background:linear-gradient(155deg, #161f38, #0f1526);">
        <div class="section-title">
          <span>🎯 게임 미션 자동 채우기 & 왓츠앱 공유</span>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" id="btnPasteGameMission">클립보드 붙여넣기</button>
            <button class="btn btn-primary btn-sm" id="btnFillGameMission">자동 채우기</button>
          </div>
        </div>
        <div class="field">
          <textarea id="gmRawPaste" rows="2" placeholder="제미나이가 준 게임 미션 텍스트(게임/질문/정답)를 붙여넣고 [자동 채우기]를 누르세요."></textarea>
        </div>
        <div class="row-3 field">
          <div>
            <label>미션 게임</label>
            <select id="gmGame">
              <option value="mines">💣 지뢰찾기 클리어</option>
              <option value="stairs">🏃‍♂️ 무한의 계단 (50층 돌파)</option>
              <option value="baseball">🧠 숫자야구 (3자리 추리)</option>
              <option value="memory">⚡ 메모리 패턴 (5라운드)</option>
              <option value="poker">🃏 인디언 포커 실시간 대전</option>
            </select>
          </div>
          <div>
            <label>질문 / 미션 제목</label>
            <input type="text" id="gmEp" value="오늘 아빠가 기다리는 곳은?" placeholder="예: 오늘 아빠가 기다리는 곳은?" />
          </div>
          <div>
            <label>클리어 시 공개할 비밀 정답</label>
            <input type="text" id="gmLocation" value="글로리아 정문 앞" placeholder="예: 글로리아 정문 앞" />
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-whatsapp" id="btnShareGameWA" style="flex:1;">왓츠앱으로 게임 미션 링크 공유</button>
          <button class="btn btn-primary" id="btnCopyGameLink">초대 문구+링크 복사</button>
          <button class="btn" id="btnTestGameLink">미리 해보기</button>
        </div>
      </div>
    `;
  }

  function bindMissionShareCard(container) {
    const selGame = container.querySelector('#gmGame');
    const inpEp = container.querySelector('#gmEp');
    const inpLoc = container.querySelector('#gmLocation');
    const rawPaste = container.querySelector('#gmRawPaste');

    function parseGamePaste(raw) {
      const txt = (raw || '').trim();
      if (!txt) { if (typeof showToast === 'function') showToast('붙여넣은 텍스트가 없습니다.'); return; }
      if (/계단|stairs/i.test(txt)) selGame.value = 'stairs';
      else if (/야구|baseball/i.test(txt)) selGame.value = 'baseball';
      else if (/메모리|패턴|기억|memory/i.test(txt)) selGame.value = 'memory';
      else if (/포커|카드|poker/i.test(txt)) selGame.value = 'poker';
      else if (/지뢰|mines/i.test(txt)) selGame.value = 'mines';

      const qMatch = txt.match(/(?:질문|제목|에피소드|미션)\s*[:：]\s*(.+)/);
      if (qMatch) inpEp.value = qMatch[1].replace(/\*\*/g, '').trim();
      const aMatch = txt.match(/(?:정답|장소|비밀)\s*[:：]\s*(.+)/);
      if (aMatch) inpLoc.value = aMatch[1].replace(/\*\*/g, '').trim();
      if (typeof showToast === 'function') showToast('게임 미션 자동 채우기 완료! 이제 왓츠앱으로 공유하세요.');
    }

    window.appasAutoFillGameMission = function (txt) {
      rawPaste.value = txt;
      parseGamePaste(txt);
    };

    container.querySelector('#btnFillGameMission').addEventListener('click', () => parseGamePaste(rawPaste.value));
    container.querySelector('#btnPasteGameMission').addEventListener('click', async () => {
      try {
        const clip = await navigator.clipboard.readText();
        if (!clip) { if (typeof showToast === 'function') showToast('클립보드가 비어 있습니다.'); return; }
        rawPaste.value = clip;
        parseGamePaste(clip);
      } catch (e) {
        if (typeof showToast === 'function') showToast('칸을 길게 눌러 붙여넣기 후 [자동 채우기]를 누르세요.');
      }
    });

    function makeLinkAndMsg() {
      const g = selGame.value;
      const ep = inpEp.value.trim() || '오늘의 비밀 미션';
      const loc = inpLoc.value.trim() || '글로리아 정문 앞';
      const names = {
        mines: '💣 지뢰찾기를 클리어하면',
        stairs: '🏃‍♂️ 무한의 계단 50층을 돌파하면',
        baseball: '🧠 숫자야구 3자리 추리에 성공하면',
        memory: '⚡ 메모리 패턴 5라운드를 클리어하면',
        poker: '🃏 인디언 포커 실시간 대전에서 승리하면'
      };
      const q = new URLSearchParams({ g, ep, loc }).toString();
      const url = `${getPlayBaseUrl()}?${q}`;
      const msg = `[아빠스플랜 : 오늘은 게임 미션이다!]\n질문: ${ep}\n\n${names[g]} 정답이 공개된다!\n아래 링크를 눌러 바로 도전해라 👇\n${url}`;
      return { url, msg };
    }

    container.querySelector('#btnShareGameWA').addEventListener('click', () => {
      const { msg } = makeLinkAndMsg();
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
    });
    container.querySelector('#btnCopyGameLink').addEventListener('click', async () => {
      const { msg } = makeLinkAndMsg();
      try {
        await navigator.clipboard.writeText(msg);
        if (typeof showToast === 'function') showToast('게임 미션 링크를 복사했습니다!');
      } catch (e) {}
    });
    container.querySelector('#btnTestGameLink').addEventListener('click', () => {
      const { url } = makeLinkAndMsg();
      window.open(url, '_blank');
    });
  }

  // =========================================================================
  // MOUNT GAME LOUNGE (5 Games!)
  // =========================================================================
  window.initAppasGames = function () {
    const lounge = document.getElementById('gamesLounge');
    if (!lounge) return;

    if (window.APPAS_KIDS_MODE && (activeMission || initialRoomCode)) {
      const g = (activeMission && activeMission.g) || (initialRoomCode ? 'poker' : 'mines');
      const titles = {
        mines: '💣 지뢰찾기 미션',
        stairs: '🏃‍♂️ 무한의 계단 미션',
        baseball: '🧠 숫자야구 미션',
        memory: '⚡ 메모리 패턴 미션',
        poker: '🃏 인디언 포커 실시간 대전'
      };
      lounge.innerHTML = `
        <div class="card" style="margin-bottom:14px; border-color:var(--border-strong); background:linear-gradient(145deg, rgba(212,175,55,0.16), #101626);">
          <div style="font-size:12px; font-weight:800; color:var(--gold-light); letter-spacing:0.08em;">◆ APPA'S PLAN · GAME MISSION ◆</div>
          <div style="font-size:18px; font-weight:900; color:#fff; margin:4px 0;">${esc((activeMission && activeMission.ep) || titles[g])}</div>
          <div style="font-size:13px; color:var(--muted);">${titles[g]}을 클리어하면 숨겨진 비밀 정답이 공개됩니다!</div>
        </div>
        <div class="card">
          <div id="missionMount" class="game-subpanel active"></div>
        </div>
      `;
      const mount = lounge.querySelector('#missionMount');
      if (g === 'poker') initPoker(mount);
      else if (g === 'stairs') initStairs(mount);
      else if (g === 'baseball') initBaseball(mount);
      else if (g === 'memory') initMemory(mount);
      else initMinesweeper(mount);
      return;
    }

    const shareCard = window.APPAS_KIDS_MODE ? '' : buildMissionShareCard();
    lounge.innerHTML = `
      ${shareCard}
      <div class="card">
        <div class="section-title">
          <span>🎮 아빠스플랜 미니게임 라운지 (5종)</span>
          <div class="pills" id="gameSwitchPills">
            <button class="pill active" data-game="stairs">🏃‍♂️ 무한의 계단</button>
            <button class="pill" data-game="baseball">🧠 숫자야구</button>
            <button class="pill" data-game="memory">⚡ 메모리 패턴</button>
            <button class="pill" data-game="mines">💣 지뢰찾기</button>
            <button class="pill" data-game="poker">🃏 인디언 포커</button>
          </div>
        </div>
        <div id="game-stairs" class="game-subpanel active"></div>
        <div id="game-baseball" class="game-subpanel" style="display:none;"></div>
        <div id="game-memory" class="game-subpanel" style="display:none;"></div>
        <div id="game-mines" class="game-subpanel" style="display:none;"></div>
        <div id="game-poker" class="game-subpanel" style="display:none;"></div>
      </div>
    `;

    if (!window.APPAS_KIDS_MODE) bindMissionShareCard(lounge);
    initStairs(lounge.querySelector('#game-stairs'));
    initBaseball(lounge.querySelector('#game-baseball'));
    initMemory(lounge.querySelector('#game-memory'));
    initMinesweeper(lounge.querySelector('#game-mines'));
    initPoker(lounge.querySelector('#game-poker'));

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
