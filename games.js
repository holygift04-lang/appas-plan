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
              <option value="poker">🃏 인디언 포커 AI 승리</option>
            </select>
          </div>
          <div>
            <label>질문 / 미션 제목</label>
            <input type="text" id="gmEp" value="아빠가 너희에게 하고 싶은 말" placeholder="예: 오늘 아빠가 기다리는 곳은?" />
          </div>
          <div>
            <label>클리어 시 공개할 비밀 정답</label>
            <input type="text" id="gmLocation" value="사랑해 어서 자 ❤️" placeholder="예: 글로리아 정문 앞" />
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-whatsapp" id="btnShareGameWA" style="flex:1;">왓츠앱으로 게임 미션 링크 공유</button>
          <button class="btn btn-primary" id="btnCopyGameLink">초대 문구+링크 복사</button>
          <button class="btn" id="btnTestGameLink">미리 해보기</button>
        </div>
        <p class="helper-tip" style="margin-bottom:0;">
          아이들이 왓츠앱 링크를 눌러 게임을 클리어하면 숨겨둔 비밀 정답이 화면에 공개됩니다!
        </p>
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

  // Mount Game Lounge
  window.initAppasGames = function () {
    const lounge = document.getElementById('gamesLounge');
    if (!lounge) return;

    if (window.APPAS_KIDS_MODE && (activeMission || initialRoomCode)) {
      const g = (activeMission && activeMission.g) || (initialRoomCode ? 'poker' : 'mines');
      const titles = { mines: '💣 지뢰찾기 미션', stairs: '🏃‍♂️ 무한의 계단 미션', poker: '🃏 인디언 포커 미션' };
      lounge.innerHTML = `
        <div class="card" style="margin-bottom:14px; border-color:var(--border-strong); background:linear-gradient(145deg, rgba(212,175,55,0.16), #101626);">
          <div style="font-size:12px; font-weight:800; color:var(--gold-light); letter-spacing:0.08em;">◆ APPA'S PLAN · GAME MISSION ◆</div>
          <div style="font-size:18px; font-weight:900; color:#fff; margin:4px 0;">${esc(activeMission.ep || titles[g])}</div>
          <div style="font-size:13px; color:var(--muted);">${titles[g]}을 클리어하면 숨겨진 비밀 정답이 공개됩니다!</div>
        </div>
        <div class="card">
          <div id="missionMount" class="game-subpanel active"></div>
        </div>
      `;
      const mount = lounge.querySelector('#missionMount');
      if (g === 'poker') initPoker(mount);
      else if (g === 'stairs') initStairs(mount);
      else initMinesweeper(mount);
      return;
    }

    const shareCard = window.APPAS_KIDS_MODE ? '' : buildMissionShareCard();
    lounge.innerHTML = `
      ${shareCard}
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

    if (!window.APPAS_KIDS_MODE) bindMissionShareCard(lounge);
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
