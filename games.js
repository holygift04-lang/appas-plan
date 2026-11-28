// 아빠스플랜 미니게임 라운지 (컬러링크 · 무한의 계단 · 숫자야구 · 메모리 패턴 · 지뢰찾기 · 인디언 포커)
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
      return window.appasAwardPiece(playerIndex, delta, reason);
    }
    return null;
  }

  function esc(str) {
    return String(str).replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
  }

  function getPlayBaseUrl() {
    try { return new URL('play.html', location.href).href; }
    catch (e) { return 'play.html'; }
  }

  function getStudioBaseUrl() {
    try { return new URL('index.html', location.href).href; }
    catch (e) { return 'index.html'; }
  }

  function appendPieceParams(params) {
    if (typeof window.appasGetPieceSummary === 'function') {
      const sum = window.appasGetPieceSummary();
      params.yb = String(sum.yb || 0);
      params.yn = String(sum.yn || 0);
      params.goal = String(sum.goal || 10);
      if (typeof sum.dyb === 'number') params.dyb = String(sum.dyb);
      if (typeof sum.dyn === 'number') params.dyn = String(sum.dyn);
      if (sum.reward) params.rw = sum.reward;
    }
    return params;
  }

  const GAME_DIFFS = {
    omok: { easy: '중급 AI (스마트 공수)', mid: '상급 AI (2수 앞 수읽기)', hard: '데스매치 AI (3수 앞 최강)' },
    rushhour: { easy: '초급 (8~9수 탈출)', mid: '중급 (10~14수 탈출)', hard: '데스매치 (고난도 탈출)' },
    colorlink: { easy: '초급 (6×6 · 6색)', mid: '중급 (7×7 · 7색)', hard: '데스매치 (8×8 · 8색)' },
    stairs: { easy: '초급 (100층 돌파)', mid: '중급 (150층 돌파)', hard: '데스매치 (200층 돌파)' },
    mines: { easy: '초급 (7×7 · 8지뢰)', mid: '중급 (9×9 · 12지뢰)', hard: '데스매치 (10×10 · 18지뢰)' },
    baseball: { easy: '초급 (3자리 · 8회)', mid: '중급 (3자리 · 6회)', hard: '데스매치 (4자리 · 8회)' },
    memory: { easy: '초급 (4라운드)', mid: '중급 (5라운드 · 역순)', hard: '데스매치 (6라운드 · 고속 역순)' },
    poker: { easy: '초급 (20칩 기본)', mid: '중급 (15칩 빠른전)', hard: '데스매치 (10칩 승부)' }
  };

  function normDiff(d) {
    return (d === 'easy' || d === 'mid' || d === 'hard') ? d : '';
  }

  const urlParams = new URLSearchParams(location.search);
  const initialRoomCode = urlParams.get('room') || '';
  const matchCodeParam = urlParams.get('match') || '';
  const activeDiff = normDiff(urlParams.get('diff') || '');
  const activeMission = urlParams.get('loc') ? {
    g: urlParams.get('g') || ((initialRoomCode || matchCodeParam) ? 'poker' : 'mines'),
    ep: urlParams.get('ep') || 'MISSION',
    loc: urlParams.get('loc'),
    diff: activeDiff
  } : null;

  function buildAwardBar(reason) {
    const delta = (activeMission && activeMission.loc) ? 2 : 1;
    const now = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const pickerHtml = `
      <div class="award-picker-box" style="margin-top:12px; padding:12px; background:rgba(10,15,29,0.75); border:1.5px solid rgba(212,175,55,0.5); border-radius:12px; text-align:center;">
        <div style="font-size:13px; font-weight:800; color:#f4dc8c; margin-bottom:4px;">💎 누가 클리어했나요? 본인 이름을 누르면 +${delta} 피스 자동 적립!</div>
        <div style="font-size:11px; color:var(--muted); margin-bottom:9px;">(하루 최대 4피스까지 적립 가능)</div>
        <div class="award-btn-row" style="display:grid; grid-template-columns:1fr 1fr; gap:10px; max-width:320px; margin:0 auto;">
          <button class="btn btn-primary" data-award="0" data-delta="${delta}" data-reason="${esc(reason)}" style="padding:12px 8px; font-size:14px;">😎 YB (+${delta} ◆)</button>
          <button class="btn" data-award="1" data-delta="${delta}" data-reason="${esc(reason)}" style="padding:12px 8px; font-size:14px; border:2px solid #56ccf2; color:#9be7ff;">🔥 YN (+${delta} ◆)</button>
        </div>
        <div class="award-done-msg" style="display:none; margin-top:8px;"></div>
      </div>
    `;
    if (activeMission && activeMission.loc) {
      return `
        <div style="margin-top:12px; padding:16px 14px; background:linear-gradient(145deg, rgba(212,175,55,0.28), rgba(18,25,45,0.95)); border:2px solid #f4dc8c; border-radius:14px; text-align:center; box-shadow:0 0 24px rgba(212,175,55,0.35);">
          <div style="font-size:12px; font-weight:800; letter-spacing:0.08em; color:#f4dc8c; margin-bottom:6px;">🔓 MISSION CLEAR · 비밀 정답 공개 (${now})</div>
          <div style="font-size:13px; color:#d8d5cc; margin-bottom:6px;">${esc(activeMission.ep || '오늘의 정답')}</div>
          <div style="font-size:25px; font-weight:900; color:#ffffff; padding:10px 14px; background:rgba(0,0,0,0.45); border-radius:10px; border:1px solid rgba(244,220,140,0.5);">
            ✨ ${esc(activeMission.loc)}
          </div>
          ${pickerHtml}
        </div>
      `;
    }
    return pickerHtml;
  }

  function bindAwardButtons(container) {
    container.querySelectorAll('.award-picker-box').forEach(box => {
      const btns = box.querySelectorAll('[data-award]');
      const doneEl = box.querySelector('.award-done-msg');
      btns.forEach(btn => {
        btn.addEventListener('click', () => {
          if (box.dataset.claimed === '1') return;
          box.dataset.claimed = '1';
          const idx = parseInt(btn.dataset.award, 10);
          const delta = parseInt(btn.dataset.delta, 10) || 1;
          const reason = btn.dataset.reason || '미니게임 클리어';
          const res = awardPieceTo(idx, delta, reason);
          const pName = (res && res.name) || (idx === 0 ? 'YB' : 'YN');
          const total = (res && typeof res.pieces === 'number') ? res.pieces : delta;
          const actual = (res && typeof res.actualDelta === 'number') ? res.actualDelta : ((res && typeof res.delta === 'number') ? res.delta : delta);
          const todayCnt = (res && typeof res.todayCount === 'number') ? res.todayCount : ((res && typeof res.earnedToday === 'number') ? res.earnedToday : actual);
          const cap = (res && res.cap) || 4;
          const cid = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 999);
          btns.forEach(b => { b.disabled = true; b.style.opacity = '0.45'; });
          btn.style.opacity = '1';
          btn.textContent = actual > 0 ? `✅ ${pName} +${actual} 적립!` : `⚠️ ${pName} 오늘 한도 완료`;

          if (doneEl) {
            doneEl.style.display = 'block';
            if (actual <= 0) {
              doneEl.innerHTML = `
                <div style="font-size:13px; font-weight:800; color:#f4d25c;">⚠️ ${esc(pName)}은(는) 오늘 이미 최대 ${cap}피스를 모두 적립했어요! (현재 총 ${total} ◆ · 내일 다시 적립 가능)</div>
              `;
              return;
            }
            const capNote = actual < delta
              ? ` (하루 최대 ${cap}피스 제한으로 +${actual}만 반영 · 현재 총 ${total} ◆)`
              : ` (오늘 ${todayCnt}/${cap} ◆ · 현재 총 ${total} ◆)`;
            const reportBtn = window.APPAS_KIDS_MODE
              ? `<button class="btn btn-whatsapp btn-sm" id="btnReportDad_${cid}" style="margin-top:8px; width:100%;">📲 아빠 폰에도 적립 반영하기 (왓츠앱 전송)</button>`
              : '';
            doneEl.innerHTML = `
              <div style="font-size:13.5px; font-weight:800; color:#8cf0cd;">🎉 ${esc(pName)} +${actual} 피스 누적 적립 완료!${capNote}</div>
              ${reportBtn}
            `;
            const rep = doneEl.querySelector(`#btnReportDad_${cid}`);
            if (rep) {
              rep.addEventListener('click', () => {
                const claimParams = new URLSearchParams({ claim: pName, delta: String(actual), reason, cid });
                const claimUrl = `${getStudioBaseUrl()}?${claimParams.toString()}`;
                const msg = `[아빠스플랜 피스 적립 보고]\n${pName}가 [${reason}] 클리어해서 +${actual} 피스 획득! (오늘 ${todayCnt}/${cap} ◆ · 총 ${total} ◆)\n아빠 폰 점수판에 자동 반영하기 👇\n${claimUrl}`;
                window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
              });
            }
          }
        });
      });
    });
  }

  // =========================================================================
  // GAME 1: 데블스 인디언 포커 PRO (카지노 테이블 · 20장 덱 카운팅 · 실시간 블러핑 이모티콘)
  // =========================================================================
  function initPoker(root, lockedDiff = '') {
    const SUITS = ['♠', '♦', '♣', '♥'];
    const EMOTES = ['😏 자신있어', '🤨 블러핑 아냐?', '🔥 올인 가자', '🥶 떨리네...'];
    const LEVELS = {
      easy: { name: '초급 (20칩)', chips: 20 },
      mid: { name: '중급 (15칩)', chips: 15 },
      hard: { name: '데스매치 (10칩)', chips: 10 }
    };
    let levelKey = normDiff(lockedDiff) || 'easy';
    const isLocked = Boolean(normDiff(lockedDiff));
    function startChips() { return LEVELS[levelKey].chips; }

    let mode = 'online';
    let chipsA = startChips(), chipsB = startChips(), pot = 0, round = 1;
    let deck = [], usedCounts = {};
    let cardA = { num: 0, suit: '♠' }, cardB = { num: 0, suit: '♦' };
    let phase = 'lobby';
    let turn = 'A';
    let betA = 0, betB = 0, lastMsg = '', winnerSide = '';
    let emoteA = '', emoteB = '', showCounter = false;
    let peer = null, conn = null, myRole = null, roomCode = '', netStatus = '';

    function buildDeck() {
      const d = [];
      for (let n = 1; n <= 10; n++) {
        d.push({ num: n, suit: SUITS[n % 2 === 0 ? 0 : 1] });
        d.push({ num: n, suit: SUITS[n % 2 === 0 ? 2 : 3] });
      }
      for (let i = d.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [d[i], d[j]] = [d[j], d[i]];
      }
      usedCounts = {};
      for (let n = 1; n <= 10; n++) usedCounts[n] = 0;
      return d;
    }

    function drawFromDeck() {
      if (deck.length < 2) deck = buildDeck();
      return deck.pop();
    }

    function recordRevealed() {
      if (cardA.num) usedCounts[cardA.num] = (usedCounts[cardA.num] || 0) + 1;
      if (cardB.num) usedCounts[cardB.num] = (usedCounts[cardB.num] || 0) + 1;
    }

    function cleanupPeer() {
      try { if (conn) conn.close(); } catch (e) {}
      try { if (peer) peer.destroy(); } catch (e) {}
      peer = null; conn = null; myRole = null; roomCode = ''; netStatus = '';
    }

    function syncToGuest() {
      if (myRole === 'A' && conn && conn.open) {
        conn.send({
          type: 'sync',
          chipsA, chipsB, pot, cardA, cardB, round, phase, turn,
          betA, betB, lastMsg, winnerSide, deckLeft: deck.length, usedCounts, emoteA, emoteB
        });
      }
    }

    function hostStartRound() {
      if (chipsA <= 0 || chipsB <= 0) { phase = 'gameover'; syncToGuest(); render(); return; }
      cardA = drawFromDeck(); cardB = drawFromDeck();
      chipsA -= 1; chipsB -= 1; pot = 2; betA = 1; betB = 1;
      phase = 'bet'; turn = 'A'; lastMsg = '기본 베팅 1칩씩 완료! YB 선공입니다.'; winnerSide = '';
      emoteA = ''; emoteB = '';
      if (typeof playTone === 'function') playTone(480, 0.06, 'triangle', 0.12);
      syncToGuest(); render();
    }

    function hostHandleAction(who, action) {
      if (phase === 'reveal' && action === 'next') { hostStartRound(); return; }
      if (phase === 'gameover' && action === 'restart') {
        chipsA = startChips(); chipsB = startChips(); round = 1; deck = buildDeck(); hostStartRound(); return;
      }
      if (phase !== 'bet' || turn !== who) return;

      if (who === 'A') {
        if (action === 'fold') {
          const pen = cardA.num === 10 ? Math.min(4, chipsA) : 0;
          chipsA -= pen; chipsB += pot + pen; winnerSide = 'B';
          recordRevealed();
          lastMsg = pen ? `💥 YB가 10을 들고 폴드! 페널티(-${pen}칩) 포함 YN 승리` : `YB 폴드! YN이 팟 ${pot}칩 획득`;
          phase = 'reveal'; round++;
        } else {
          const add = action === 'allin' ? Math.min(chipsA, chipsB) : (action === 'raise2' ? Math.min(2, chipsA, chipsB) : (action === 'raise1' ? Math.min(1, chipsA, chipsB) : 0));
          chipsA -= add; pot += add; betA += add;
          turn = 'B';
          lastMsg = add === 0 ? 'YB 체크(0칩). YN 차례입니다!' : (action === 'allin' ? `🔥 YB 올인(+${add}칩)! YN의 선택은?` : `YB +${add}칩 레이즈! YN 차례입니다.`);
          if (typeof playTone === 'function') playTone(620, 0.07, 'sine', 0.13);
        }
      } else if (who === 'B') {
        if (action === 'fold') {
          const pen = cardB.num === 10 ? Math.min(4, chipsB) : 0;
          chipsB -= pen; chipsA += pot + pen; winnerSide = 'A';
          recordRevealed();
          lastMsg = pen ? `💥 YN이 10을 들고 폴드! 페널티(-${pen}칩) 포함 YB 승리` : `YN 폴드! YB가 팟 ${pot}칩 획득`;
          phase = 'reveal'; round++;
        } else {
          const match = Math.min(Math.max(0, betA - betB), chipsB);
          chipsB -= match; pot += match;
          recordRevealed();
          phase = 'reveal'; round++;
          if (cardA.num > cardB.num) {
            chipsA += pot; winnerSide = 'A';
            lastMsg = `🏆 YB 승리! (YB ${cardA.num} vs YN ${cardB.num}) → +${pot}칩`;
          } else if (cardB.num > cardA.num) {
            chipsB += pot; winnerSide = 'B';
            lastMsg = `🏆 YN 승리! (YB ${cardA.num} vs YN ${cardB.num}) → +${pot}칩`;
          } else {
            chipsA += Math.floor(pot / 2); chipsB += Math.ceil(pot / 2); winnerSide = 'draw';
            lastMsg = `🤝 무승부! (${cardA.num} vs ${cardB.num}) 팟을 반씩 나눕니다.`;
          }
          if (typeof playTone === 'function') playTone(840, 0.14, 'sine', 0.14);
        }
      }
      if (phase === 'reveal' && (chipsA <= 0 || chipsB <= 0)) phase = 'gameover';
      syncToGuest(); render();
    }

    function sendEmote(text) {
      if (mode === 'online') {
        if (myRole === 'A') { emoteA = text; syncToGuest(); render(); }
        else if (myRole === 'B' && conn && conn.open) { emoteB = text; conn.send({ type: 'emote', text }); render(); }
      } else {
        emoteA = text; render();
      }
      if (typeof playTone === 'function') playTone(700, 0.05, 'triangle', 0.09);
    }

    let retryJoinTimer = null;
    function createOnlineRoom(fixedCode) {
      if (typeof Peer === 'undefined') { netStatus = '실시간 연결 모듈 로딩 중... 잠시 후 다시 눌러주세요.'; render(); return; }
      clearInterval(retryJoinTimer);
      cleanupPeer();
      myRole = 'A';
      roomCode = fixedCode ? String(fixedCode) : String(Math.floor(1000 + Math.random() * 9000));
      netStatus = `YB 입장 완료! (방 #${roomCode}) YN이 입장하면 자동 시작됩니다...`;
      phase = 'lobby'; render();

      peer = new Peer('appasplan-poker-' + roomCode);
      peer.on('open', () => {
        netStatus = `YB 입장 완료! (방 #${roomCode}) YN 접속 대기 중...`;
        render();
      });
      peer.on('connection', c => {
        conn = c;
        conn.on('open', () => {
          netStatus = '연결 완료! 실시간 대전 시작!';
          chipsA = startChips(); chipsB = startChips(); round = 1; deck = buildDeck();
          hostStartRound();
        });
        conn.on('data', d => {
          if (d && d.type === 'action') hostHandleAction('B', d.action);
          if (d && d.type === 'emote') { emoteB = d.text; syncToGuest(); render(); }
        });
        conn.on('close', () => { netStatus = '상대방 연결이 끊어졌습니다.'; phase = 'lobby'; render(); });
      });
      peer.on('error', err => { netStatus = '연결 오류: ' + (err.type || '다시 시도해 주세요'); render(); });
    }

    let guestDeckLeft = 20;
    function joinOnlineRoom(code, autoRetry = false) {
      const clean = String(code || '').replace(/[^0-9]/g, '');
      if (clean.length !== 4) { netStatus = '4자리 숫자 방 코드를 입력하세요.'; render(); return; }
      if (typeof Peer === 'undefined') { setTimeout(() => joinOnlineRoom(clean, autoRetry), 600); return; }
      clearInterval(retryJoinTimer);
      cleanupPeer();
      myRole = 'B';
      roomCode = clean;
      netStatus = `YN 입장 완료! 방 #${roomCode}의 YB를 찾는 중...`;
      phase = 'lobby'; render();

      peer = new Peer();
      let connected = false;
      const attemptConnect = () => {
        if (connected || !peer || peer.destroyed) return;
        const c = peer.connect('appasplan-poker-' + roomCode);
        conn = c;
        c.on('open', () => {
          connected = true;
          clearInterval(retryJoinTimer);
          netStatus = 'YB와 연결 완료! 카드 배분 중...';
          render();
        });
        c.on('data', d => {
          if (d && d.type === 'sync') {
            chipsA = d.chipsA; chipsB = d.chipsB; pot = d.pot;
            cardA = d.cardA; cardB = d.cardB; round = d.round;
            phase = d.phase; turn = d.turn; betA = d.betA; betB = d.betB;
            lastMsg = d.lastMsg; winnerSide = d.winnerSide || '';
            guestDeckLeft = d.deckLeft ?? 20;
            usedCounts = d.usedCounts || usedCounts;
            emoteA = d.emoteA || ''; emoteB = d.emoteB || '';
            render();
          }
        });
        c.on('close', () => { connected = false; netStatus = 'YB와의 연결이 종료되었습니다.'; phase = 'lobby'; render(); });
      };

      peer.on('open', () => {
        attemptConnect();
        if (autoRetry) {
          retryJoinTimer = setInterval(() => {
            if (!connected) attemptConnect();
          }, 1800);
        }
      });
      peer.on('error', () => {
        if (autoRetry && !connected) {
          netStatus = `YB가 아직 입장 전입니다... YB가 들어오면 자동 연결됩니다! (방 #${roomCode})`;
          render();
        } else {
          netStatus = '방을 찾을 수 없습니다. 방 코드를 확인하세요.';
          render();
        }
      });
    }

    function sendMyAction(action) {
      if (mode === 'ai') { resolveAI(action); return; }
      if (myRole === 'A') hostHandleAction('A', action);
      else if (myRole === 'B' && conn && conn.open) conn.send({ type: 'action', action });
    }

    function startSoloAI() {
      cleanupPeer(); mode = 'ai'; chipsA = startChips(); chipsB = startChips(); round = 1; deck = buildDeck();
      cardA = drawFromDeck(); cardB = drawFromDeck(); chipsA -= 1; chipsB -= 1; pot = 2;
      phase = 'bet'; lastMsg = '상대(AI)의 카드를 보고 베팅을 결정하세요!'; winnerSide = ''; emoteA = ''; emoteB = '';
      render();
    }

    function resolveAI(action) {
      if (action === 'next') {
        if (chipsA <= 0 || chipsB <= 0) { phase = 'gameover'; render(); return; }
        cardA = drawFromDeck(); cardB = drawFromDeck(); chipsA -= 1; chipsB -= 1; pot = 2;
        phase = 'bet'; lastMsg = ''; winnerSide = ''; emoteA = ''; emoteB = ''; render(); return;
      }
      if (action === 'restart') { startSoloAI(); return; }
      if (action === 'fold') {
        const pen = cardA.num === 10 ? Math.min(4, chipsA) : 0;
        chipsA -= pen; chipsB += pot + pen; winnerSide = 'B';
        recordRevealed();
        lastMsg = pen ? `💥 내 카드가 10이었는데 폴드! 페널티(-${pen}칩) 포함 AI 승리` : `폴드! AI가 팟 ${pot}칩 획득`;
      } else {
        const extra = action === 'allin' ? Math.min(chipsA, chipsB) : (action === 'raise2' ? Math.min(2, chipsA, chipsB) : (action === 'raise1' ? Math.min(1, chipsA, chipsB) : 0));
        chipsA -= extra; pot += extra;
        const aiFolds = (cardA.num >= 8 && extra >= 2 && Math.random() < 0.55) || (cardA.num === 10 && Math.random() < 0.6);
        if (aiFolds) {
          const pen = cardB.num === 10 ? Math.min(4, chipsB) : 0;
          chipsB -= pen; chipsA += pot + pen; winnerSide = 'A'; emoteB = '🥶 무서워서 포기...';
          recordRevealed();
          lastMsg = pen ? `🔥 AI가 10을 들고 포기! 페널티 포함 +${pot + pen}칩 대승!` : `😏 블러핑 성공! AI가 포기해 +${pot}칩 획득!`;
        } else {
          chipsB -= extra; pot += extra;
          recordRevealed();
          if (cardA.num > cardB.num) { chipsA += pot; winnerSide = 'A'; emoteB = '😱 졌다!'; lastMsg = `🏆 승리! 내 카드(${cardA.num}) > AI(${cardB.num}) → +${pot}칩`; }
          else if (cardB.num > cardA.num) { chipsB += pot; winnerSide = 'B'; emoteB = '😎 내 승리!'; lastMsg = `패배! 내 카드(${cardA.num}) < AI(${cardB.num})`; }
          else { chipsA += Math.floor(pot / 2); chipsB += Math.ceil(pot / 2); winnerSide = 'draw'; lastMsg = `🤝 무승부! (${cardA.num} vs ${cardB.num})`; }
        }
      }
      if (typeof playTone === 'function') playTone(winnerSide === 'A' ? 860 : 240, 0.14, 'triangle', 0.13);
      phase = (chipsA <= 0 || chipsB <= 0) ? 'gameover' : 'reveal';
      round++; render();
    }

    function buildRoomInviteUrl() {
      const params = appendPieceParams({ g: 'poker', room: roomCode, diff: levelKey });
      if (activeMission) { params.ep = activeMission.ep; params.loc = activeMission.loc; }
      return `${getPlayBaseUrl()}?${new URLSearchParams(params).toString()}`;
    }

    function renderPokerCard(label, cardObj, visible, chips, isWinner, emote) {
      const isRed = cardObj.suit === '♦' || cardObj.suit === '♥';
      const glow = isWinner ? 'box-shadow:0 0 26px rgba(244,220,140,0.65); border-color:#f4dc8c;' : '';
      const faceHtml = visible ? `
        <div style="position:relative; width:104px; height:146px; margin:0 auto 10px; border-radius:14px;
          background:linear-gradient(155deg,#ffffff,#ebe6d8); color:${isRed ? '#c82333' : '#111827'};
          border:2.5px solid ${isWinner ? '#f4dc8c' : '#d4af37'}; box-shadow:0 12px 24px rgba(0,0,0,0.55); display:grid; place-items:center;">
          <div style="position:absolute; top:7px; left:9px; font-size:16px; font-weight:900; line-height:1;">${cardObj.num}<br><span style="font-size:13px;">${cardObj.suit}</span></div>
          <div style="font-size:48px; font-weight:900; letter-spacing:-0.03em;">${cardObj.num}</div>
          <div style="position:absolute; bottom:7px; right:9px; font-size:16px; font-weight:900; line-height:1; transform:rotate(180deg);">${cardObj.num}<br><span style="font-size:13px;">${cardObj.suit}</span></div>
        </div>
      ` : `
        <div style="position:relative; width:104px; height:146px; margin:0 auto 10px; border-radius:14px;
          background:repeating-linear-gradient(45deg,#18213b,#18213b 8px,#11182c 8px,#11182c 16px);
          border:2.5px solid #d4af37; box-shadow:0 12px 24px rgba(0,0,0,0.55); display:grid; place-items:center;">
          <div style="width:66px; height:106px; border:1.5px solid rgba(212,175,55,0.6); border-radius:8px; display:grid; place-items:center; color:#f4dc8c; font-size:32px; font-weight:900;">◆</div>
        </div>
      `;

      return `
        <div style="flex:1; min-width:142px; background:rgba(9,14,28,0.75); border:1.5px solid rgba(212,175,55,0.3); border-radius:16px; padding:14px 10px; text-align:center; position:relative; ${glow}">
          ${emote ? `<div style="position:absolute; top:-12px; left:50%; transform:translateX(-50%); white-space:nowrap; background:#1c2848; border:1px solid #f4dc8c; color:#fff; font-size:11.5px; font-weight:800; padding:3px 10px; border-radius:999px; box-shadow:0 4px 10px rgba(0,0,0,0.4);">${esc(emote)}</div>` : ''}
          <div style="font-size:13px; font-weight:800; color:var(--gold-light); margin:4px 0 10px;">${label}</div>
          ${faceHtml}
          <div style="display:inline-flex; align-items:center; gap:5px; padding:4px 12px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.35); font-size:13px; font-weight:800; color:#f4dc8c;">
            🪙 ${chips} 칩
          </div>
        </div>
      `;
    }

    function render() {
      const diffBar = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${LEVELS[levelKey].name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-pk-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      const modeBar = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
          ${diffBar}
          <div class="pills">
            <button class="pill ${mode === 'online' ? 'active' : ''}" id="pkModeOnline">📡 실시간 2인 (각자 폰)</button>
            <button class="pill ${mode === 'ai' ? 'active' : ''}" id="pkModeAI">🤖 혼자하기 (VS AI)</button>
          </div>
        </div>
      `;

      const bindDiffBar = () => {
        root.querySelectorAll('[data-pk-lvl]').forEach(b => b.onclick = () => {
          levelKey = b.dataset.pkLvl;
          if (mode === 'ai') startSoloAI();
          else render();
        });
      };

      if (mode === 'online' && phase === 'lobby') {
        if (matchCodeParam) {
          root.innerHTML = `
            ${modeBar}
            <div style="background:radial-gradient(circle at top,#14302a,#0b1322); border:2px solid var(--border-strong); border-radius:16px; padding:22px 16px; text-align:center;">
              <div style="font-size:12px; font-weight:800; color:var(--gold-light); letter-spacing:0.1em;">ROOM #${esc(matchCodeParam)} · ${LEVELS[levelKey].name}</div>
              <div style="font-size:19px; font-weight:900; color:#fff; margin:6px 0 8px;">🃏 YB vs YN 실시간 인디언 포커</div>
              <div style="font-size:13px; color:var(--muted); margin-bottom:18px;">본인 이름을 누르면 두 사람의 폰이 자동으로 연결됩니다!</div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; max-width:340px; margin:0 auto;">
                <button class="btn btn-primary" id="pkRoleYB" style="padding:18px 10px; font-size:16px;">😎 나는 YB</button>
                <button class="btn" id="pkRoleYN" style="padding:18px 10px; font-size:16px; border:2px solid #56ccf2; color:#9be7ff;">🔥 나는 YN</button>
              </div>
              ${netStatus ? `<div style="margin-top:14px; font-size:13.5px; font-weight:700; color:#8be4ff;">${esc(netStatus)}</div>` : ''}
            </div>
          `;
          bindDiffBar();
          root.querySelector('#pkModeOnline').onclick = () => { mode = 'online'; phase = 'lobby'; render(); };
          root.querySelector('#pkModeAI').onclick = startSoloAI;
          root.querySelector('#pkRoleYB').onclick = () => createOnlineRoom(matchCodeParam);
          root.querySelector('#pkRoleYN').onclick = () => joinOnlineRoom(matchCodeParam, true);
          return;
        }

        if (!window.APPAS_KIDS_MODE) {
          const previewCode = roomCode || String(Math.floor(1000 + Math.random() * 9000));
          roomCode = previewCode;
          root.innerHTML = `
            ${modeBar}
            <div style="background:radial-gradient(circle at top,#14302a,#0b1322); border:1.5px solid var(--border-strong); border-radius:16px; padding:20px; text-align:center;">
              <div style="font-size:16px; font-weight:900; color:var(--gold-light); margin-bottom:6px;">🃏 YB vs YN 대전방 개설 (아빠 미참여 · ${LEVELS[levelKey].name})</div>
              <div style="font-size:13px; color:var(--muted); margin-bottom:14px;">아래 버튼으로 방 링크를 왓츠앱 단톡방에 보내면, <strong>YB와 YN이 각자 폰에서 링크를 눌러 둘이서 바로 실시간 대결</strong>합니다!</div>
              <div style="font-size:28px; font-weight:900; letter-spacing:0.18em; color:#f4dc8c; margin-bottom:12px;">ROOM #${roomCode}</div>
              <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                <button class="btn btn-whatsapp" id="pkDadShareRoom" style="flex:1; min-width:220px;">왓츠앱으로 YB·YN 대전방 링크 공유</button>
                <button class="btn" id="pkDadNewCode">새 방 번호</button>
              </div>
            </div>
          `;
          bindDiffBar();
          root.querySelector('#pkModeOnline').onclick = () => { mode = 'online'; phase = 'lobby'; render(); };
          root.querySelector('#pkModeAI').onclick = startSoloAI;
          root.querySelector('#pkDadNewCode').onclick = () => { roomCode = String(Math.floor(1000 + Math.random() * 9000)); render(); };
          root.querySelector('#pkDadShareRoom').onclick = () => {
            const params = appendPieceParams({ g: 'poker', match: roomCode, diff: levelKey });
            const url = `${getPlayBaseUrl()}?${new URLSearchParams(params).toString()}`;
            const msg = `[아빠스플랜 : YB vs YN 인디언 포커 실시간 대전!]\n난이도: ${GAME_DIFFS.poker[levelKey]}\n방 번호: #${roomCode}\nYB, YN 둘 다 아래 링크를 눌러 각자 이름을 선택해 대결해라! 👇\n${url}`;
            window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
          };
          return;
        }

        const inviteHtml = (myRole === 'A' && roomCode) ? `
          <div style="margin-top:14px; padding:14px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px; text-align:center;">
            <div style="font-size:12px; color:var(--muted);">방 코드</div>
            <div style="font-size:34px; font-weight:900; letter-spacing:0.18em; color:var(--gold-light); margin:4px 0 10px;">${roomCode}</div>
            <button class="btn btn-whatsapp" id="pkInviteWA" style="width:100%;">왓츠앱으로 상대방 초대 링크 보내기</button>
          </div>
        ` : '';
        root.innerHTML = `
          ${modeBar}
          <div style="background:radial-gradient(circle at top,#14302a,#0b1322); border:1.5px solid var(--border-strong); border-radius:16px; padding:20px; text-align:center;">
            <div style="font-size:16px; font-weight:900; color:var(--gold-light); margin-bottom:6px;">🃏 THE DEVIL'S INDIAN POKER</div>
            <div style="font-size:13px; color:var(--muted); margin-bottom:14px;">YB와 YN이 각자 폰에서 실시간으로 상대 카드만 보며 대결합니다.</div>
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
        bindDiffBar();
        root.querySelector('#pkModeOnline').onclick = () => { mode = 'online'; phase = 'lobby'; render(); };
        root.querySelector('#pkModeAI').onclick = startSoloAI;
        root.querySelector('#pkCreateRoom').onclick = () => createOnlineRoom();
        root.querySelector('#pkJoinBtn').onclick = () => joinOnlineRoom(root.querySelector('#pkJoinInput').value, true);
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
      const leftCards = (mode === 'online' && myRole === 'B') ? guestDeckLeft : deck.length;

      const counterCells = Array.from({ length: 10 }, (_, idx) => {
        const n = idx + 1;
        const left = Math.max(0, 2 - (usedCounts[n] || 0));
        return `<div style="padding:4px 2px; border-radius:6px; background:${left === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(212,175,55,0.12)'}; color:${left === 0 ? '#555e75' : '#f4dc8c'}; font-size:11px; font-weight:800; text-align:center;">${n}<div style="font-size:9px; color:${left === 0 ? '#444' : '#8be4ff'};">${'●'.repeat(left)}${'○'.repeat(2 - left)}</div></div>`;
      }).join('');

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
        const isResponder = mode === 'online' && myRole === 'B';
        controls = isMyTurn ? `
          <div style="display:flex; gap:7px; justify-content:center; flex-wrap:wrap; margin-bottom:10px;">
            ${isResponder
              ? `<button class="btn btn-primary" id="pkCall">콜 (승부!)</button>`
              : `<button class="btn" id="pkCheck">체크 (0칩)</button>
                 <button class="btn btn-primary" id="pkRaise1">레이즈 (+1칩)</button>
                 <button class="btn btn-primary" id="pkRaise2">강하게 (+2칩)</button>
                 <button class="btn" id="pkAllin" style="border-color:#d94858; color:#ff9ca7;">🔥 올인!</button>`
            }
            <button class="btn btn-danger" id="pkFold">폴드 (포기)</button>
          </div>
        ` : `
          <div style="text-align:center; padding:12px; color:#8be4ff; font-weight:700;">⏳ 상대방이 표정을 숨기며 고민 중입니다...</div>
        `;
      } else if (phase === 'reveal') {
        controls = `
          <div style="text-align:center;">
            <button class="btn btn-primary" id="pkNext">다음 라운드 (R${round})</button>
          </div>
        `;
      }

      const emoteBar = phase === 'bet' ? `
        <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap; margin-top:10px;">
          ${EMOTES.map(e => `<button class="pill" data-emote="${e}" style="font-size:11.5px; padding:5px 10px;">${e}</button>`).join('')}
        </div>
      ` : '';

      root.innerHTML = `
        ${modeBar}
        <div style="background:radial-gradient(ellipse at center,#12332c 0%,#0b1922 70%,#070c17 100%); border:2px solid var(--border-strong); border-radius:18px; padding:16px; box-shadow:inset 0 0 34px rgba(0,0,0,0.6);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; font-size:12px; color:var(--gold-light); font-weight:800;">
            <span>ROUND ${round}</span>
            <span style="padding:4px 14px; border-radius:999px; background:rgba(0,0,0,0.45); border:1px solid #f4dc8c; font-size:13.5px;">🏆 POT: ${pot} 칩</span>
            <span>남은 덱 ${leftCards}장</span>
          </div>

          <div style="display:flex; gap:12px; margin-bottom:14px; flex-wrap:wrap;">
            ${renderPokerCard(nameA, cardA, showA, chipsA, winnerSide === 'A', emoteA)}
            ${renderPokerCard(nameB, cardB, showB, chipsB, winnerSide === 'B', emoteB)}
          </div>

          ${lastMsg ? `<div style="text-align:center; font-size:13.5px; font-weight:800; color:#f4dc8c; margin-bottom:12px; padding:8px 12px; background:rgba(0,0,0,0.35); border-radius:10px;">${esc(lastMsg)}</div>` : ''}
          ${controls}
          ${emoteBar}

          <div style="margin-top:12px; border-top:1px solid rgba(255,255,255,0.08); padding-top:10px;">
            <button class="btn btn-sm" id="pkToggleCount" style="width:100%; font-size:11.5px; padding:6px;">
              ${showCounter ? '▲ 카드 카운팅 표 숨기기' : '▼ 카드 카운팅 표 보기 (남은 1~10 카드 추적)'}
            </button>
            ${showCounter ? `<div style="display:grid; grid-template-columns:repeat(10, 1fr); gap:4px; margin-top:8px;">${counterCells}</div>` : ''}
          </div>
        </div>
      `;

      bindDiffBar();
      root.querySelector('#pkModeOnline').onclick = () => { cleanupPeer(); mode = 'online'; phase = 'lobby'; render(); };
      root.querySelector('#pkModeAI').onclick = startSoloAI;
      if (root.querySelector('#pkCheck')) root.querySelector('#pkCheck').onclick = () => sendMyAction('check');
      if (root.querySelector('#pkCall')) root.querySelector('#pkCall').onclick = () => sendMyAction('call');
      if (root.querySelector('#pkRaise1')) root.querySelector('#pkRaise1').onclick = () => sendMyAction('raise1');
      if (root.querySelector('#pkRaise2')) root.querySelector('#pkRaise2').onclick = () => sendMyAction('raise2');
      if (root.querySelector('#pkAllin')) root.querySelector('#pkAllin').onclick = () => sendMyAction('allin');
      if (root.querySelector('#pkFold')) root.querySelector('#pkFold').onclick = () => sendMyAction('fold');
      if (root.querySelector('#pkNext')) root.querySelector('#pkNext').onclick = () => sendMyAction('next');
      if (root.querySelector('#pkRestart')) root.querySelector('#pkRestart').onclick = () => sendMyAction('restart');
      root.querySelector('#pkToggleCount').onclick = () => { showCounter = !showCounter; render(); };
      root.querySelectorAll('[data-emote]').forEach(b => b.onclick = () => sendEmote(b.dataset.emote));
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
  function initMinesweeper(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (7×7)', size: 7, mines: 8 },
      mid: { name: '중급 (9×9)', size: 9, mines: 12 },
      hard: { name: '데스매치 (10×10)', size: 10, mines: 18 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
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
            <div style="font-weight:900; color:var(--gold-light); font-size:16px;">🎉 지뢰찾기 ${LEVELS[levelKey].name} 클리어! (${seconds}초)</div>
            ${buildAwardBar(`지뢰찾기 ${LEVELS[levelKey].name} 클리어`)}
          </div>
        `;
      } else if (ended && !won) {
        banner = `<div style="text-align:center; color:#ff9ca7; font-weight:800; margin-top:8px;">💥 지뢰를 밟았습니다! 다시 도전해 보세요.</div>`;
      }

      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 미션 난이도: ${LEVELS[levelKey].name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          ${lvlUi}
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

    reset(levelKey);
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
  // GAME 3: 무한의 계단 PRO (100층 · 150층 · 200층 난이도 시스템)
  // =========================================================================
  function initStairs(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (100층)', goal: 100 },
      mid: { name: '중급 (150층)', goal: 150 },
      hard: { name: '데스매치 (200층)', goal: 200 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    let goalFloor = LEVELS[levelKey].goal;

    const lvlBarHtml = isLocked
      ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 미션 목표: ${LEVELS[levelKey].name}</span>`
      : `<div class="pills" id="stLvlPills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-st-lvl="${k}">${v.name}</button>`).join('')}</div>`;

    root.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
        ${lvlBarHtml}
        <div style="display:flex; align-items:center; gap:10px;">
          <button class="btn btn-sm" id="stMuteBtn" style="padding:4px 9px;">🔊</button>
          <div style="font-size:14px; font-weight:800; color:var(--gold-light);">
            <span id="stScore">0</span> / <span id="stGoal">${goalFloor}</span>층 · 최고 <span id="stBest">${gameRecords.stairsBest}</span>층
          </div>
        </div>
      </div>
      <div style="font-size:12px; color:var(--muted); margin-bottom:8px;">
        <strong>↩ 방향전환</strong>: 돌아서며 1칸 오르기 · <strong>▲ 오르기</strong>: 보는 방향으로 1칸 오르기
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
    const goalEl = root.querySelector('#stGoal');
    const bestEl = root.querySelector('#stBest');
    const energyEl = root.querySelector('#stEnergy');
    const overBox = root.querySelector('#stOverBox');
    const muteBtn = root.querySelector('#stMuteBtn');

    muteBtn.onclick = () => {
      soundMuted = !soundMuted;
      muteBtn.textContent = soundMuted ? '🔇' : '🔊';
    };

    root.querySelectorAll('[data-st-lvl]').forEach(btn => {
      btn.addEventListener('click', () => {
        levelKey = btn.dataset.stLvl;
        goalFloor = LEVELS[levelKey].goal;
        goalEl.textContent = goalFloor;
        root.querySelectorAll('[data-st-lvl]').forEach(x => x.classList.toggle('active', x.dataset.stLvl === levelKey));
        resetStairs();
      });
    });

    let stairs = [];
    let idx = 0, dir = 1;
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
        if (stairs.length <= 3) d = 1;
        else if (Math.random() < 0.36) d *= -1;
        last = { x: last.x + d, y: last.y + 1 };
        stairs.push(last);
      }
    }

    function resetStairs() {
      stairs = [{ x: 0, y: 0 }];
      generateMore(320);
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
          ${cleared ? buildAwardBar(`무한의 계단 ${goalFloor}층 돌파`) : `<div style="font-size:12px; color:var(--muted); margin-top:4px;">목표 ${goalFloor}층에 도달하면 미션 클리어!</div>`}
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
      if (idx >= goalFloor && activeMission && activeMission.g === 'stairs') {
        die(`🎉 목표 ${goalFloor}층 돌파!`);
        return;
      }
      if (idx === goalFloor) {
        popups.push({ text: `🏆 ${goalFloor}층 목표 달성!`, y: 410, life: 1.8, color: '#f4dc8c' });
      }
      if (idx > stairs.length - 60) generateMore(160);
    }

    function drawCharacter(x, y, facing, bounce, leg) {
      c.save();
      c.translate(x, y - bounce * 22);
      c.scale(facing, 1);

      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath(); c.ellipse(0, 26 + bounce * 18, 22, 7, 0, 0, Math.PI * 2); c.fill();

      c.strokeStyle = '#d4af37'; c.lineWidth = 7; c.lineCap = 'round';
      const stride = leg ? 10 : -10;
      c.beginPath(); c.moveTo(-4, 10); c.lineTo(-4 + stride, 24); c.stroke();
      c.beginPath(); c.moveTo(4, 10); c.lineTo(4 - stride, 24); c.stroke();

      c.fillStyle = '#d94858';
      c.beginPath();
      c.moveTo(-8, -14); c.lineTo(-28 - bounce * 6, 8); c.lineTo(-10, 12);
      c.closePath(); c.fill();

      c.fillStyle = '#1d2948';
      c.strokeStyle = '#f4dc8c'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(-13, -16, 26, 28, 8); c.fill(); c.stroke();

      c.fillStyle = '#ffe0bd';
      c.beginPath(); c.arc(2, -28, 15, 0, Math.PI * 2); c.fill();

      c.fillStyle = '#d4af37';
      c.beginPath(); c.arc(1, -32, 15, Math.PI, Math.PI * 2); c.fill();
      c.fillRect(0, -34, 22, 6);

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
        const drain = (16 + Math.min(28, idx * 0.16)) * dt;
        energy -= drain;
        if (energy <= 0) { energy = 0; energyEl.style.width = '0%'; die('시간 초과!'); }
        else energyEl.style.width = energy + '%';
      }

      const cur = stairs[idx] || { x: 0, y: 0 };
      camX += (cur.x - camX) * Math.min(1, dt * 16);
      camY += (cur.y - camY) * Math.min(1, dt * 16);
      if (jumpAnim > 0) jumpAnim = Math.max(0, jumpAnim - dt * 7);
      if (dead) fallY = Math.min(260, fallY + dt * 520);

      const alt = Math.min(1, idx / goalFloor);
      const bg = c.createLinearGradient(0, 0, 0, 800);
      bg.addColorStop(0, alt > 0.5 ? '#04030d' : '#0b132b');
      bg.addColorStop(1, alt > 0.5 ? '#1c1038' : '#1b2645');
      c.fillStyle = bg; c.fillRect(0, 0, 720, 800);

      stars.forEach(s => {
        s.tw += dt * 3;
        const a = 0.25 + 0.55 * Math.abs(Math.sin(s.tw));
        c.fillStyle = `rgba(244,220,140,${a})`;
        c.beginPath(); c.arc(s.x, (s.y + camY * 14) % 720, s.r, 0, Math.PI * 2); c.fill();
      });

      const originX = 360, originY = 590, stepW = 92, stepH = 54;
      for (let i = Math.max(0, idx - 4); i < Math.min(stairs.length, idx + 13); i++) {
        const st = stairs[i];
        const sx = originX + (st.x - camX) * stepW;
        const sy = originY - (st.y - camY) * stepH;
        const isMilestone = i > 0 && i % 10 === 0;
        const isGoal = i === goalFloor;

        c.fillStyle = isGoal ? '#992233' : (isMilestone ? '#1e6e53' : '#18223d');
        c.beginPath(); c.roundRect(sx - 44, sy + 12, 88, 22, 6); c.fill();

        c.fillStyle = isGoal ? '#ff4d6d' : (i === idx ? '#f4dc8c' : (isMilestone ? '#45d9a5' : '#324473'));
        c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 2;
        c.beginPath(); c.roundRect(sx - 44, sy, 88, 18, 6); c.fill(); c.stroke();

        if (isMilestone || isGoal) {
          c.fillStyle = '#fff'; c.font = '900 20px sans-serif'; c.textAlign = 'center';
          c.fillText(isGoal ? `GOAL ${i}` : `${i}F`, sx, sy - 8);
        }
      }

      const px = originX + (cur.x - camX) * stepW;
      const py = originY - (cur.y - camY) * stepH - 26 + fallY;
      drawCharacter(px, py, dir, Math.sin(jumpAnim * Math.PI), legFlip);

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

      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.font = '900 84px sans-serif'; c.textAlign = 'center';
      c.fillText(`${idx}`, 360, 110);

      rafId = requestAnimationFrame(loop);
    }

    root.querySelector('#btnTurnClimb').addEventListener('pointerdown', e => { e.preventDefault(); step(true); });
    root.querySelector('#btnClimb').addEventListener('pointerdown', e => { e.preventDefault(); step(false); });

    window.addEventListener('keydown', e => {
      const tab = document.getElementById('tab-games');
      if (tab && !tab.classList.contains('active')) return;
      const sub = root.closest('.game-subpanel');
      if (!sub || !sub.classList.contains('active')) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); step(false); }
      else if (e.code === 'ShiftLeft' || e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); step(true); }
    });

    resetStairs();
  }

  // =========================================================================
  // GAME 4: 🧠 데블스 숫자야구 (3자리 8회 · 3자리 6회 · 4자리 8회)
  // =========================================================================
  function initBaseball(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (3자리 · 8회)', digits: 3, tries: 8 },
      mid: { name: '중급 (3자리 · 6회)', digits: 3, tries: 6 },
      hard: { name: '데스매치 (4자리 · 8회)', digits: 4, tries: 8 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    let secret = [], history = [], input = [], ended = false, won = false;

    function curCfg() { return LEVELS[levelKey]; }

    function reset(key) {
      if (key) levelKey = key;
      const { digits } = curCfg();
      const pool = [0,1,2,3,4,5,6,7,8,9];
      secret = [];
      for (let i = 0; i < digits; i++) {
        const r = Math.floor(Math.random() * pool.length);
        secret.push(pool.splice(r, 1)[0]);
      }
      history = []; input = []; ended = false; won = false;
      render();
    }

    function submitGuess() {
      const { digits, tries } = curCfg();
      if (ended || input.length !== digits) return;
      let s = 0, b = 0;
      for (let i = 0; i < digits; i++) {
        if (input[i] === secret[i]) s++;
        else if (secret.includes(input[i])) b++;
      }
      history.unshift({ guess: input.join(' '), s, b, turn: history.length + 1 });
      input = [];
      if (s === digits) {
        ended = true; won = true;
        playTone(880, 0.18, 'sine', 0.16);
      } else if (history.length >= tries) {
        ended = true; won = false;
        playTone(180, 0.22, 'sawtooth', 0.12);
      } else {
        playTone(540 + s * 110, 0.07, 'triangle', 0.11);
      }
      render();
    }

    function render() {
      const { digits, tries, name } = curCfg();
      const slotW = digits === 4 ? 52 : 58;
      const slots = Array.from({ length: digits }, (_, i) => `
        <div style="width:${slotW}px; height:64px; border-radius:12px; background:#0b1020; border:2px solid ${input[i] !== undefined ? '#f4dc8c' : 'rgba(255,255,255,0.16)'}; display:grid; place-items:center; font-size:28px; font-weight:900; color:#fff;">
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
          <strong style="font-size:18px; letter-spacing:0.18em; color:#fff;">${h.guess}</strong>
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
            ${buildAwardBar(`숫자야구 ${name} 클리어`)}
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

      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 미션 난이도: ${name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-bb-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
          ${lvlUi}
          <div style="font-size:13px; font-weight:800; color:var(--gold-light);">남은 기회: ${tries - history.length} / ${tries}</div>
        </div>
        <div style="font-size:12.5px; color:var(--muted); margin-bottom:12px;">서로 다른 ${digits}자리 숫자 추리! <strong>S</strong>=숫자·자리 일치, <strong>B</strong>=숫자만 일치</div>
        ${banner}
        <div style="display:flex; justify-content:center; gap:10px; margin-bottom:12px;">${slots}</div>
        <div style="display:grid; grid-template-columns:repeat(5, 1fr); gap:8px; max-width:340px; margin:0 auto 10px;">${pad}</div>
        <div style="display:flex; gap:8px; max-width:340px; margin:0 auto 16px;">
          <button class="btn" id="bbBack" style="flex:1;">⌫ 지우기</button>
          <button class="btn btn-primary" id="bbSubmit" style="flex:2;" ${input.length !== digits || ended ? 'disabled' : ''}>확인 (제출)</button>
        </div>
        <div style="display:flex; flex-direction:column; gap:7px; max-width:360px; margin:0 auto;">${rows}</div>
      `;

      root.querySelectorAll('[data-bb-lvl]').forEach(b => b.onclick = () => reset(b.dataset.bbLvl));
      root.querySelectorAll('[data-num]').forEach(b => b.onclick = () => {
        if (ended || input.length >= digits) return;
        const n = parseInt(b.dataset.num, 10);
        if (!input.includes(n)) { input.push(n); playTone(440 + n * 30, 0.04); render(); }
      });
      root.querySelector('#bbBack').onclick = () => { input.pop(); render(); };
      root.querySelector('#bbSubmit').onclick = submitGuess;
      if (root.querySelector('#bbReset')) root.querySelector('#bbReset').onclick = () => reset(levelKey);
      bindAwardButtons(root);
    }

    reset(levelKey);
  }

  // =========================================================================
  // GAME 5: ⚡ 데블스 메모리 패턴 (초급 4R · 중급 5R 역순 · 데스매치 6R 고속 역순)
  // =========================================================================
  function initMemory(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (4라운드)', target: 4, revFrom: 99, startLen: 3, speed: 1.05 },
      mid: { name: '중급 (5R · 역순)', target: 5, revFrom: 4, startLen: 4, speed: 1.0 },
      hard: { name: '데스매치 (6R · 고속 역순)', target: 6, revFrom: 4, startLen: 4, speed: 0.78 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'mid';

    const FREQS = [
      262, 294, 330, 349,
      392, 440, 494, 523,
      587, 659, 698, 784,
      880, 988, 1046, 1175
    ];
    const COLORS = [
      '#f4d25c','#56ccf2','#45d9a5','#f26680',
      '#c084fc','#fb923c','#38bdf8','#a3e635',
      '#f472b6','#facc15','#2dd4bf','#fb7185',
      '#818cf8','#34d399','#f59e0b','#e879f9'
    ];

    let round = 1, seq = [], userIdx = 0, status = 'idle', litTile = -1;
    let lives = 2, timeLeft = 15, timerId = null;

    function curCfg() { return LEVELS[levelKey]; }
    function isReverseRound() { return round >= curCfg().revFrom; }
    function clearTimer() { clearInterval(timerId); timerId = null; }

    function startInputTimer() {
      clearTimer();
      timeLeft = 15;
      timerId = setInterval(() => {
        if (status !== 'input') { clearTimer(); return; }
        timeLeft -= 0.1;
        const bar = root.querySelector('#memTimerBar');
        if (bar) bar.style.width = Math.max(0, (timeLeft / 15) * 100) + '%';
        if (timeLeft <= 0) {
          clearTimer();
          handleMistake('⏰ 시간 초과!');
        }
      }, 100);
    }

    function startChallenge() {
      clearTimer();
      round = 1; lives = 2; seq = [];
      const startLen = curCfg().startLen;
      for (let i = 0; i < startLen; i++) seq.push(Math.floor(Math.random() * 16));
      playSequence();
    }

    function nextRound() {
      round++;
      seq.push(Math.floor(Math.random() * 16));
      playSequence();
    }

    function playSequence() {
      clearTimer();
      status = 'showing'; userIdx = 0; litTile = -1; render();
      const spd = curCfg().speed;
      const stepMs = Math.round(Math.max(260, (520 - round * 35) * spd));
      const onMs = Math.round(Math.max(170, (340 - round * 25) * spd));
      seq.forEach((tile, i) => {
        setTimeout(() => {
          litTile = tile; playTone(FREQS[tile], 0.18, 'sine', 0.15); render();
          setTimeout(() => {
            litTile = -1; render();
            if (i === seq.length - 1) {
              status = 'input';
              render();
              startInputTimer();
            }
          }, onMs);
        }, 420 + i * stepMs);
      });
    }

    function handleMistake(reason) {
      clearTimer();
      lives--;
      playTone(150, 0.25, 'sawtooth', 0.14);
      if (lives > 0) {
        status = 'retry';
        render(reason);
        setTimeout(() => playSequence(), 1100);
      } else {
        status = 'fail';
        render(reason);
      }
    }

    function tapTile(idx) {
      if (status !== 'input') return;
      litTile = idx; playTone(FREQS[idx], 0.12, 'sine', 0.14); render();
      setTimeout(() => { litTile = -1; render(); }, 150);

      const expected = isReverseRound() ? seq[seq.length - 1 - userIdx] : seq[userIdx];
      if (expected !== idx) {
        handleMistake('💥 순서가 틀렸습니다!');
        return;
      }
      userIdx++;
      if (userIdx === seq.length) {
        clearTimer();
        if (round >= curCfg().target) {
          status = 'win';
          playTone(880, 0.22, 'sine', 0.18);
          render();
        } else {
          status = 'between';
          render();
          setTimeout(nextRound, 700);
        }
      }
    }

    function render(errReason = '') {
      const cfg = curCfg();
      const rev = isReverseRound();
      const revNote = cfg.revFrom <= cfg.target ? `${cfg.revFrom}~${cfg.target}라운드는 거꾸로(REVERSE) 눌러야 합니다.` : '본 순서대로 4라운드까지 정확히 누르세요!';
      const msgMap = {
        idle: `4×4(16칸) ${cfg.name}! ${revNote}`,
        showing: rev ? `🔄 [역순 라운드!] 패턴(${seq.length}칸)을 보고 거꾸로 외우세요!` : `👀 패턴(${seq.length}칸)을 잘 기억하세요...`,
        input: rev ? `🔄 거꾸로(역순) 누르세요! (${userIdx} / ${seq.length})` : `👆 본 순서대로 누르세요! (${userIdx} / ${seq.length})`,
        retry: `${errReason} 남은 목숨 ❤️ 1개 — 패턴을 다시 보여줍니다!`,
        between: `✨ ${round}라운드 통과! 다음 라운드는 더 빨라집니다...`,
        win: `🏆 4×4 메모리 패턴 ${cfg.name} 완벽 클리어!`,
        fail: `${errReason || '💥 실패!'} (${round}라운드에서 탈락)`
      };

      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 미션 난이도: ${cfg.name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-mem-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      let grid = `<div style="display:grid; grid-template-columns:repeat(4, 72px); gap:8px; justify-content:center; margin:14px auto;">`;
      for (let i = 0; i < 16; i++) {
        const isLit = litTile === i;
        grid += `
          <button data-tile="${i}" style="width:72px; height:72px; border-radius:12px; cursor:pointer;
            border:2px solid ${isLit ? COLORS[i] : (rev ? 'rgba(217,72,88,0.45)' : 'rgba(212,175,55,0.28)')};
            background:${isLit ? COLORS[i] : '#141d34'};
            box-shadow:${isLit ? `0 0 24px ${COLORS[i]}` : 'inset 0 0 10px rgba(0,0,0,0.45)'};
            transition:transform 0.07s ease; transform:${isLit ? 'scale(0.94)' : 'scale(1)'};">
          </button>
        `;
      }
      grid += '</div>';

      let footer = '';
      if (status === 'idle' || status === 'fail') {
        footer = `<div style="text-align:center;"><button class="btn btn-primary" id="memStart">${status === 'fail' ? '다시 도전하기' : `${cfg.name} 시작`}</button></div>`;
      } else if (status === 'win') {
        footer = `
          <div style="text-align:center; padding:14px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px;">
            <div style="font-size:17px; font-weight:900; color:var(--gold-light);">⚡ 데블스 기억력 테스트 통과!</div>
            ${buildAwardBar(`메모리 패턴 ${cfg.name} 클리어`)}
            <button class="btn btn-sm" id="memStart" style="margin-top:10px;">다시 하기</button>
          </div>
        `;
      }

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
          ${lvlUi}
          <div style="display:flex; gap:10px; font-size:13px; font-weight:800; color:var(--muted);">
            <span>${'❤️'.repeat(lives)}${'🖤'.repeat(2 - lives)}</span>
            <span>R${round} / ${cfg.target}</span>
          </div>
        </div>
        <div style="font-size:13px; color:${rev ? '#ff9ca7' : 'var(--gold-light)'}; font-weight:800; margin-bottom:8px;">${msgMap[status]}</div>
        <div style="width:100%; max-width:312px; height:7px; margin:0 auto 6px; background:rgba(255,255,255,0.08); border-radius:999px; overflow:hidden;">
          <div id="memTimerBar" style="height:100%; width:${status === 'input' ? Math.max(0, (timeLeft / 15) * 100) : 100}%; background:linear-gradient(90deg,#d94858,#f4dc8c); transition:width 0.1s linear;"></div>
        </div>
        ${grid}
        ${footer}
      `;

      root.querySelectorAll('[data-mem-lvl]').forEach(b => b.onclick = () => {
        clearTimer(); levelKey = b.dataset.memLvl; round = 1; lives = 2; status = 'idle'; seq = []; render();
      });
      root.querySelectorAll('[data-tile]').forEach(b => {
        b.addEventListener('pointerdown', e => { e.preventDefault(); tapTile(parseInt(b.dataset.tile, 10)); });
      });
      if (root.querySelector('#memStart')) root.querySelector('#memStart').onclick = startChallenge;
      bindAwardButtons(root);
    }

    render();
  }

  // =========================================================================
  // GAME 6: 🌈 데블스 컬러링크 (6×6 초급 · 7×7 중급 · 8×8 데스매치)
  // =========================================================================
  function initColorLink(root, lockedDiff = '') {
    const PALETTE = ['#ff5268', '#38bdf8', '#45d9a5', '#f4d25c', '#c084fc', '#fb923c', '#f472b6', '#2dd4bf'];
    const LEVELS = {
      easy: '초급 (6×6)',
      mid: '중급 (7×7)',
      hard: '데스매치 (8×8)'
    };
    const PUZZLES = {
      easy: [
        { size: 6, pairs: [[[0,0],[3,2]], [[0,5],[4,3]], [[2,2],[3,0]], [[1,5],[5,3]], [[2,1],[4,0]], [[5,0],[4,2]]] },
        { size: 6, pairs: [[[0,0],[5,1]], [[1,1],[2,4]], [[0,5],[3,4]], [[1,3],[4,1]], [[2,3],[4,5]], [[3,2],[5,5]]] }
      ],
      mid: [
        { size: 7, pairs: [[[0,0],[3,2]], [[2,4],[2,6]], [[2,2],[4,0]], [[1,5],[4,3]], [[2,1],[6,1]], [[3,6],[4,2]], [[6,2],[5,6]]] },
        { size: 7, pairs: [[[0,0],[2,5]], [[0,6],[5,5]], [[1,4],[3,0]], [[2,1],[4,5]], [[3,1],[4,4]], [[4,0],[5,2]], [[6,2],[6,6]]] }
      ],
      hard: [
        { size: 8, pairs: [[[0,0],[1,6]], [[0,7],[6,6]], [[1,5],[4,0]], [[2,1],[4,6]], [[3,1],[5,6]], [[4,1],[6,5]], [[5,0],[5,3]], [[6,3],[7,7]]] },
        { size: 8, pairs: [[[0,0],[7,1]], [[0,1],[2,7]], [[1,1],[7,2]], [[1,6],[4,2]], [[3,7],[7,3]], [[2,6],[5,2]], [[3,6],[6,3]], [[3,4],[5,5]]] }
      ]
    };

    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    let puzzleIdx = 0;
    let size = 6;
    let endpoints = [];
    let epMap = {};
    let paths = {};
    let draggingColor = -1;
    let won = false;

    function transformPt(r, c, n, rot, flip) {
      let nr = r, nc = c;
      if (flip) nc = n - 1 - nc;
      for (let i = 0; i < rot; i++) { const t = nr; nr = nc; nc = n - 1 - t; }
      return [nr, nc];
    }

    function loadPuzzle(key, next = false) {
      if (key) { levelKey = key; puzzleIdx = 0; }
      const list = PUZZLES[levelKey];
      if (next) puzzleIdx = (puzzleIdx + 1) % list.length;
      const base = list[puzzleIdx];
      size = base.size;
      const rot = Math.floor(Math.random() * 4);
      const flip = Math.random() < 0.5;

      endpoints = base.pairs.map((p, i) => ({
        color: i,
        a: transformPt(p[0][0], p[0][1], size, rot, flip),
        b: transformPt(p[1][0], p[1][1], size, rot, flip)
      }));
      epMap = {};
      paths = {};
      endpoints.forEach(ep => {
        epMap[`${ep.a[0]},${ep.a[1]}`] = ep.color;
        epMap[`${ep.b[0]},${ep.b[1]}`] = ep.color;
        paths[ep.color] = [];
      });
      draggingColor = -1; won = false;
      renderShell();
      drawBoard();
    }

    function clearPaths() {
      endpoints.forEach(ep => { paths[ep.color] = []; });
      draggingColor = -1; won = false;
      updateStatus();
      drawBoard();
    }

    function sameCell(a, b) { return a && b && a[0] === b[0] && a[1] === b[1]; }
    function isAdj(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1; }

    function isColorConnected(ci) {
      const p = paths[ci];
      if (!p || p.length < 2) return false;
      const ep = endpoints[ci];
      return (sameCell(p[0], ep.a) && sameCell(p[p.length - 1], ep.b)) ||
             (sameCell(p[0], ep.b) && sameCell(p[p.length - 1], ep.a));
    }

    function countFilledCells() {
      const seen = new Set();
      endpoints.forEach(ep => {
        seen.add(`${ep.a[0]},${ep.a[1]}`);
        seen.add(`${ep.b[0]},${ep.b[1]}`);
      });
      Object.values(paths).forEach(p => p.forEach(([r, c]) => seen.add(`${r},${c}`)));
      return seen.size;
    }

    function findCellOwner(r, c) {
      for (const [ci, p] of Object.entries(paths)) {
        const idx = p.findIndex(pt => pt[0] === r && pt[1] === c);
        if (idx >= 0) return { color: parseInt(ci, 10), idx };
      }
      return null;
    }

    function updateStatus() {
      const connCnt = endpoints.filter(ep => isColorConnected(ep.color)).length;
      const filled = countFilledCells();
      const pct = Math.round((filled / (size * size)) * 100);
      const statEl = root.querySelector('#clStat');
      const tipEl = root.querySelector('#clTip');
      if (statEl) statEl.textContent = `연결 ${connCnt}/${endpoints.length} · 채움 ${pct}%`;
      if (tipEl) {
        if (won) tipEl.textContent = '';
        else if (connCnt === endpoints.length && filled < size * size) tipEl.textContent = '✨ 모든 색이 연결됐어요! 빈 칸 없이 100% 채우면 클리어!';
        else tipEl.textContent = '같은 색 점을 손가락으로 드래그해 선이 겹치지 않게 100% 연결하세요.';
      }
      const winBox = root.querySelector('#clWinBox');
      if (winBox) {
        if (won && !winBox.dataset.shown) {
          winBox.dataset.shown = '1';
          winBox.innerHTML = `
            <div style="text-align:center; padding:14px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px; margin-top:12px;">
              <div style="font-size:17px; font-weight:900; color:var(--gold-light);">🌈 컬러링크 (${size}×${size}) 100% 완벽 클리어!</div>
              ${buildAwardBar(`컬러링크 ${size}×${size} 클리어`)}
              <button class="btn btn-primary btn-sm" id="clNextAfterWin" style="margin-top:10px;">다음 퍼즐 도전</button>
            </div>
          `;
          winBox.querySelector('#clNextAfterWin').onclick = () => loadPuzzle(levelKey, true);
          bindAwardButtons(winBox);
        } else if (!won) {
          winBox.dataset.shown = '';
          winBox.innerHTML = '';
        }
      }
    }

    function checkWin() {
      const allConn = endpoints.every(ep => isColorConnected(ep.color));
      const full = countFilledCells() === size * size;
      if (allConn && full && !won) {
        won = true;
        draggingColor = -1;
        playTone(659, 0.09, 'sine', 0.14);
        setTimeout(() => playTone(784, 0.09, 'sine', 0.14), 90);
        setTimeout(() => playTone(1046, 0.18, 'sine', 0.16), 180);
      }
      updateStatus();
    }

    function getCellFromPointer(cv, e) {
      const rect = cv.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * cv.width;
      const y = ((e.clientY - rect.top) / rect.height) * cv.height;
      const pad = 16;
      const cell = (cv.width - pad * 2) / size;
      const c = Math.floor((x - pad) / cell);
      const r = Math.floor((y - pad) / cell);
      if (r < 0 || r >= size || c < 0 || c >= size) return null;
      return [r, c];
    }

    function handleDown(cv, e) {
      if (won) return;
      const pt = getCellFromPointer(cv, e);
      if (!pt) return;
      const [r, c] = pt;
      const key = `${r},${c}`;
      if (epMap[key] !== undefined) {
        const ci = epMap[key];
        draggingColor = ci;
        paths[ci] = [[r, c]];
        playTone(440 + ci * 45, 0.05, 'triangle', 0.1);
        drawBoard(); updateStatus();
        return;
      }
      const owner = findCellOwner(r, c);
      if (owner) {
        draggingColor = owner.color;
        paths[owner.color] = paths[owner.color].slice(0, owner.idx + 1);
        drawBoard(); updateStatus();
      }
    }

    function handleMove(cv, e) {
      if (won || draggingColor < 0) return;
      const pt = getCellFromPointer(cv, e);
      if (!pt) return;
      const [r, c] = pt;
      const p = paths[draggingColor];
      if (!p || !p.length) return;
      const last = p[p.length - 1];
      if (sameCell(last, pt)) return;

      if (isColorConnected(draggingColor)) {
        if (p.length >= 2 && sameCell(p[p.length - 2], pt)) {
          p.pop();
          drawBoard(); updateStatus();
        }
        return;
      }

      if (!isAdj(last, pt)) return;

      if (p.length >= 2 && sameCell(p[p.length - 2], pt)) {
        p.pop();
        drawBoard(); updateStatus();
        return;
      }

      const key = `${r},${c}`;
      if (epMap[key] !== undefined && epMap[key] !== draggingColor) return;

      const selfIdx = p.findIndex(x => sameCell(x, pt));
      if (selfIdx >= 0) {
        paths[draggingColor] = p.slice(0, selfIdx + 1);
        drawBoard(); updateStatus();
        return;
      }

      const owner = findCellOwner(r, c);
      if (owner && owner.color !== draggingColor) {
        paths[owner.color] = paths[owner.color].slice(0, owner.idx);
      }

      p.push(pt);
      if (isColorConnected(draggingColor)) {
        playTone(760 + draggingColor * 30, 0.09, 'sine', 0.14);
      } else {
        playTone(360 + p.length * 14, 0.03, 'triangle', 0.06);
      }
      drawBoard();
      checkWin();
    }

    function drawBoard() {
      const cv = root.querySelector('#clCanvas');
      if (!cv) return;
      const ctx = cv.getContext('2d');
      const W = cv.width, pad = 16;
      const cell = (W - pad * 2) / size;

      ctx.clearRect(0, 0, W, W);
      ctx.fillStyle = '#070b15';
      ctx.fillRect(0, 0, W, W);

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const x = pad + c * cell, y = pad + r * cell;
          const owner = findCellOwner(r, c);
          ctx.fillStyle = owner ? `${PALETTE[owner.color]}22` : '#0f1629';
          ctx.strokeStyle = 'rgba(212,175,55,0.2)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(x + 2.5, y + 2.5, cell - 5, cell - 5, 8);
          ctx.fill(); ctx.stroke();
        }
      }

      endpoints.forEach(ep => {
        const p = paths[ep.color];
        if (!p || p.length < 2) return;
        const col = PALETTE[ep.color];
        ctx.save();
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = col;
        ctx.lineWidth = cell * 0.34;
        ctx.shadowColor = col; ctx.shadowBlur = 14;
        ctx.beginPath();
        p.forEach(([r, c], i) => {
          const cx = pad + c * cell + cell / 2;
          const cy = pad + r * cell + cell / 2;
          if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
        });
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = cell * 0.1;
        ctx.stroke();
        ctx.restore();
      });

      endpoints.forEach(ep => {
        const col = PALETTE[ep.color];
        const connected = isColorConnected(ep.color);
        [ep.a, ep.b].forEach(([r, c]) => {
          const cx = pad + c * cell + cell / 2;
          const cy = pad + r * cell + cell / 2;
          ctx.save();
          ctx.beginPath(); ctx.arc(cx, cy, cell * 0.32, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.shadowColor = col; ctx.shadowBlur = connected ? 18 : 8;
          ctx.fill();
          ctx.lineWidth = connected ? 3.5 : 2;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          if (connected) {
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#080b14';
            ctx.font = `900 ${Math.round(cell * 0.28)}px sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('✓', cx, cy + 1);
          }
          ctx.restore();
        });
      });
    }

    function renderShell() {
      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 미션 난이도: ${LEVELS[levelKey]}</span>`
        : `<div class="pills">
            <button class="pill ${levelKey === 'easy' ? 'active' : ''}" data-cl-lvl="easy">초급 (6×6)</button>
            <button class="pill ${levelKey === 'mid' ? 'active' : ''}" data-cl-lvl="mid">중급 (7×7)</button>
            <button class="pill ${levelKey === 'hard' ? 'active' : ''}" data-cl-lvl="hard">데스매치 (8×8)</button>
          </div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          ${lvlUi}
          <div id="clStat" style="font-size:13px; font-weight:800; color:var(--gold-light);">연결 0/${endpoints.length} · 채움 0%</div>
        </div>
        <div id="clTip" style="font-size:12.5px; color:var(--muted); margin-bottom:10px; text-align:center;">
          같은 색 점을 손가락으로 드래그해 선이 겹치지 않게 100% 연결하세요.
        </div>
        <div style="display:flex; flex-direction:column; align-items:center;">
          <canvas id="clCanvas" width="560" height="560" style="width:100%; max-width:356px; height:auto; border-radius:14px; border:1.5px solid var(--border-strong); touch-action:none; cursor:pointer; box-shadow:0 10px 26px rgba(0,0,0,0.5);"></canvas>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <button class="btn btn-sm" id="clClear">선 지우기</button>
            <button class="btn btn-primary btn-sm" id="clNew">새 퍼즐</button>
          </div>
          <div id="clWinBox" style="width:100%; max-width:360px;"></div>
        </div>
      `;

      const cv = root.querySelector('#clCanvas');
      cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); handleDown(cv, e); });
      cv.addEventListener('pointermove', e => { if (draggingColor >= 0) { e.preventDefault(); handleMove(cv, e); } });
      const endDrag = () => { draggingColor = -1; };
      cv.addEventListener('pointerup', endDrag);
      cv.addEventListener('pointercancel', endDrag);

      root.querySelectorAll('[data-cl-lvl]').forEach(b => b.onclick = () => loadPuzzle(b.dataset.clLvl, false));
      root.querySelector('#clClear').onclick = clearPaths;
      root.querySelector('#clNew').onclick = () => loadPuzzle(levelKey, true);
      updateStatus();
    }

    loadPuzzle(levelKey, false);
  }

  // =========================================================================
  // GAME 7: ⚫⚪ 데블스 오목 PRO (15×15 · 중상급 알파-베타 AI · 실시간 2인 YB vs YN)
  // =========================================================================
  function initOmok(root, lockedDiff = '') {
    const N = 15;
    const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
    const LEVELS = {
      easy: { name: '중급 AI', depth: 1, cands: 12 },
      mid: { name: '상급 AI (2수 앞)', depth: 2, cands: 12 },
      hard: { name: '데스매치 AI (3수 앞)', depth: 3, cands: 9 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'mid';
    let mode = (matchCodeParam && (!activeMission || activeMission.g === 'omok')) ? 'online' : 'ai';
    let board = Array.from({ length: N }, () => Array(N).fill(0));
    let turn = 1, winner = 0, winLine = [], history = [];
    let previewPt = null, confirmMode = true, aiThinking = false;
    let peer = null, conn = null, myRole = null, roomCode = '', netStatus = '', phase = 'play';
    let retryTimer = null;

    function resetBoard(keepOnline = false) {
      board = Array.from({ length: N }, () => Array(N).fill(0));
      turn = 1; winner = 0; winLine = []; history = [];
      previewPt = null; aiThinking = false;
      if (!keepOnline && mode === 'ai') phase = 'play';
    }

    function cleanupPeer() {
      clearInterval(retryTimer);
      try { if (conn) conn.close(); } catch (e) {}
      try { if (peer) peer.destroy(); } catch (e) {}
      peer = null; conn = null; myRole = null; netStatus = '';
    }

    function checkWinAt(b, r, c, p) {
      for (const [dr, dc] of DIRS) {
        const line = [[r, c]];
        for (let k = 1; k < 6; k++) {
          const nr = r + dr * k, nc = c + dc * k;
          if (nr >= 0 && nr < N && nc >= 0 && nc < N && b[nr][nc] === p) line.push([nr, nc]);
          else break;
        }
        for (let k = 1; k < 6; k++) {
          const nr = r - dr * k, nc = c - dc * k;
          if (nr >= 0 && nr < N && nc >= 0 && nc < N && b[nr][nc] === p) line.unshift([nr, nc]);
          else break;
        }
        if (line.length >= 5) return line.slice(0, 5);
      }
      return null;
    }

    function scoreDir(b, r, c, dr, dc, p) {
      let cnt = 1, open1 = 0, open2 = 0, gap1 = 0, gap2 = 0;
      let i = 1;
      while (r + dr * i >= 0 && r + dr * i < N && c + dc * i >= 0 && c + dc * i < N && b[r + dr * i][c + dc * i] === p) { cnt++; i++; }
      if (r + dr * i >= 0 && r + dr * i < N && c + dc * i >= 0 && c + dc * i < N && b[r + dr * i][c + dc * i] === 0) {
        open1 = 1;
        let j = i + 1;
        while (r + dr * j >= 0 && r + dr * j < N && c + dc * j >= 0 && c + dc * j < N && b[r + dr * j][c + dc * j] === p) { gap1++; j++; }
      }
      let k = 1;
      while (r - dr * k >= 0 && r - dr * k < N && c - dc * k >= 0 && c - dc * k < N && b[r - dr * k][c - dc * k] === p) { cnt++; k++; }
      if (r - dr * k >= 0 && r - dr * k < N && c - dc * k >= 0 && c - dc * k < N && b[r - dr * k][c - dc * k] === 0) {
        open2 = 1;
        let m = k + 1;
        while (r - dr * m >= 0 && r - dr * m < N && c - dc * m >= 0 && c - dc * m < N && b[r - dr * m][c - dc * m] === p) { gap2++; m++; }
      }
      const opens = open1 + open2;
      if (cnt >= 5) return { sc: 100000000, f4: 1, o3: 0 };
      if (cnt === 4 && opens === 2) return { sc: 2500000, f4: 2, o3: 0 };
      if (cnt === 4 && opens === 1) return { sc: 150000, f4: 1, o3: 0 };
      if (cnt + gap1 >= 4 && open1) return { sc: 110000, f4: 1, o3: 0 };
      if (cnt + gap2 >= 4 && open2) return { sc: 110000, f4: 1, o3: 0 };
      if (cnt === 3 && opens === 2) return { sc: 32000, f4: 0, o3: 1 };
      if (cnt + gap1 === 3 && open1 && open2) return { sc: 20000, f4: 0, o3: 1 };
      if (cnt + gap2 === 3 && open1 && open2) return { sc: 20000, f4: 0, o3: 1 };
      if (cnt === 3 && opens === 1) return { sc: 3200, f4: 0, o3: 0 };
      if (cnt === 2 && opens === 2) return { sc: 900, f4: 0, o3: 0 };
      if (cnt === 2 && opens === 1) return { sc: 150, f4: 0, o3: 0 };
      return { sc: opens * 25, f4: 0, o3: 0 };
    }

    function evalPoint(b, r, c, p) {
      let total = 0, fours = 0, o3s = 0;
      for (const [dr, dc] of DIRS) {
        const res = scoreDir(b, r, c, dr, dc, p);
        total += res.sc;
        fours += res.f4;
        o3s += res.o3;
      }
      if (fours >= 2) total += 1800000;
      else if (fours >= 1 && o3s >= 1) total += 1200000;
      else if (o3s >= 2) total += 480000;
      total += (7 - Math.abs(r - 7)) * 12 + (7 - Math.abs(c - 7)) * 12;
      return total;
    }

    function getCandidates(b, limit) {
      let hasAny = false;
      const cands = [];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (b[r][c] !== 0) { hasAny = true; continue; }
          let near = false;
          for (let dr = -2; dr <= 2 && !near; dr++) {
            for (let dc = -2; dc <= 2 && !near; dc++) {
              const nr = r + dr, nc = c + dc;
              if (nr >= 0 && nr < N && nc >= 0 && nc < N && b[nr][nc] !== 0) near = true;
            }
          }
          if (near) {
            const att = evalPoint(b, r, c, 2);
            const def = evalPoint(b, r, c, 1);
            cands.push({ r, c, att, def, score: att * 1.06 + def });
          }
        }
      }
      if (!hasAny) return [{ r: 7, c: 7, att: 100, def: 100, score: 200 }];
      cands.sort((a, b) => b.score - a.score);
      return cands.slice(0, limit);
    }

    function evalBoardStatic(b) {
      let aiBest = 0, huBest = 0, aiSum = 0, huSum = 0;
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (b[r][c] !== 0) continue;
          let near = false;
          for (let dr = -1; dr <= 1 && !near; dr++) for (let dc = -1; dc <= 1 && !near; dc++) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < N && nc >= 0 && nc < N && b[nr][nc] !== 0) near = true;
          }
          if (!near) continue;
          const a = evalPoint(b, r, c, 2);
          const h = evalPoint(b, r, c, 1);
          if (a > aiBest) aiBest = a;
          if (h > huBest) huBest = h;
          aiSum += a * 0.08;
          huSum += h * 0.08;
        }
      }
      return (aiBest * 1.05 + aiSum) - (huBest * 1.15 + huSum);
    }

    function minimax(b, depth, alpha, beta, maximizing, candLimit) {
      const cands = getCandidates(b, candLimit);
      if (!cands.length) return 0;
      const p = maximizing ? 2 : 1;
      for (const m of cands) {
        if ((maximizing ? m.att : m.def) >= 100000000) {
          return maximizing ? (50000000 + depth * 1000) : (-50000000 - depth * 1000);
        }
      }
      if (depth === 0) return evalBoardStatic(b);
      if (maximizing) {
        let best = -Infinity;
        for (const m of cands) {
          b[m.r][m.c] = p;
          const val = minimax(b, depth - 1, alpha, beta, false, Math.max(6, candLimit - 2));
          b[m.r][m.c] = 0;
          if (val > best) best = val;
          if (best > alpha) alpha = best;
          if (beta <= alpha) break;
        }
        return best;
      } else {
        let best = Infinity;
        for (const m of cands) {
          b[m.r][m.c] = p;
          const val = minimax(b, depth - 1, alpha, beta, true, Math.max(6, candLimit - 2));
          b[m.r][m.c] = 0;
          if (val < best) best = val;
          if (best < beta) beta = best;
          if (beta <= alpha) break;
        }
        return best;
      }
    }

    function chooseAIMove() {
      const cfg = LEVELS[levelKey] || LEVELS.mid;
      const cands = getCandidates(board, cfg.cands);
      if (!cands.length) return null;
      const winMove = cands.find(m => m.att >= 100000000);
      if (winMove) return winMove;
      const blockWin = cands.find(m => m.def >= 100000000);
      if (blockWin) return blockWin;
      const win4 = cands.find(m => m.att >= 1800000);
      if (win4) return win4;
      const block4 = cands.find(m => m.def >= 1800000);
      if (block4) return block4;

      if (cfg.depth === 1) {
        if (cands[0].score < 25000 && cands.length >= 2 && Math.random() < 0.28) return cands[1];
        return cands[0];
      }
      let bestMove = cands[0], bestVal = -Infinity;
      for (const m of cands) {
        board[m.r][m.c] = 2;
        const val = minimax(board, cfg.depth - 1, -Infinity, Infinity, false, Math.max(6, cfg.cands - 2));
        board[m.r][m.c] = 0;
        if (val > bestVal) { bestVal = val; bestMove = m; }
      }
      return bestMove;
    }

    function placeStone(r, c, fromRemote = false) {
      if (winner || board[r][c] !== 0) return;
      if (mode === 'ai' && (turn !== 1 || aiThinking)) return;
      if (mode === 'online' && !fromRemote) {
        const myNum = myRole === 'A' ? 1 : 2;
        if (turn !== myNum || !conn || !conn.open) return;
      }

      const p = turn;
      board[r][c] = p;
      history.push({ r, c, p });
      previewPt = null;
      playTone(p === 1 ? 310 : 420, 0.055, 'triangle', 0.14);

      const wl = checkWinAt(board, r, c, p);
      if (wl) {
        winner = p; winLine = wl;
        playTone(660, 0.1, 'sine', 0.15);
        setTimeout(() => playTone(880, 0.2, 'sine', 0.16), 110);
      } else if (history.length >= N * N) {
        winner = 3;
      } else {
        turn = p === 1 ? 2 : 1;
      }

      if (mode === 'online' && !fromRemote && conn && conn.open) {
        conn.send({ type: 'move', r, c });
      }

      renderShell();
      drawBoard();

      if (mode === 'ai' && !winner && turn === 2) {
        aiThinking = true;
        updateTurnBadge();
        setTimeout(() => {
          const m = chooseAIMove();
          aiThinking = false;
          if (m && !winner && board[m.r][m.c] === 0) {
            board[m.r][m.c] = 2;
            history.push({ r: m.r, c: m.c, p: 2 });
            playTone(430, 0.06, 'triangle', 0.13);
            const wl2 = checkWinAt(board, m.r, m.c, 2);
            if (wl2) {
              winner = 2; winLine = wl2;
              playTone(210, 0.25, 'sawtooth', 0.13);
            } else {
              turn = 1;
            }
          }
          renderShell();
          drawBoard();
        }, 95);
      }
    }

    function createOnlineRoom(fixedCode) {
      if (typeof Peer === 'undefined') { netStatus = '연결 모듈 로딩 중... 잠시 후 다시 눌러주세요.'; renderShell(); return; }
      cleanupPeer();
      myRole = 'A';
      roomCode = fixedCode ? String(fixedCode) : String(Math.floor(1000 + Math.random() * 9000));
      phase = 'lobby';
      netStatus = `YB(흑돌) 입장 완료! 방 #${roomCode} — YN 접속 대기 중...`;
      renderShell();

      peer = new Peer('appasplan-omok-' + roomCode);
      peer.on('open', () => {
        netStatus = `YB(흑돌) 대기 중... (방 #${roomCode}) YN이 들어오면 바로 시작!`;
        renderShell();
      });
      peer.on('connection', c => {
        conn = c;
        c.on('open', () => {
          resetBoard(true); phase = 'play'; netStatus = '연결 완료! YB(흑돌) 선공!';
          renderShell(); drawBoard();
        });
        c.on('data', d => {
          if (d && d.type === 'move') placeStone(d.r, d.c, true);
          if (d && d.type === 'restart') { resetBoard(true); phase = 'play'; renderShell(); drawBoard(); }
        });
        c.on('close', () => { netStatus = '상대방 연결이 끊어졌습니다.'; phase = 'lobby'; renderShell(); });
      });
      peer.on('error', err => { netStatus = '연결 오류: ' + (err.type || '다시 시도해 주세요'); renderShell(); });
    }

    function joinOnlineRoom(code, autoRetry = false) {
      const clean = String(code || '').replace(/[^0-9]/g, '');
      if (clean.length !== 4) { netStatus = '4자리 방 코드를 입력하세요.'; renderShell(); return; }
      if (typeof Peer === 'undefined') { setTimeout(() => joinOnlineRoom(clean, autoRetry), 600); return; }
      cleanupPeer();
      myRole = 'B'; roomCode = clean; phase = 'lobby';
      netStatus = `YN(백돌) 입장 완료! 방 #${roomCode}의 YB를 찾는 중...`;
      renderShell();

      peer = new Peer();
      let connected = false;
      const tryConn = () => {
        if (connected || !peer || peer.destroyed) return;
        const c = peer.connect('appasplan-omok-' + roomCode);
        conn = c;
        c.on('open', () => {
          connected = true; clearInterval(retryTimer);
          resetBoard(true); phase = 'play'; netStatus = 'YB와 연결 완료! 대국 시작!';
          renderShell(); drawBoard();
        });
        c.on('data', d => {
          if (d && d.type === 'move') placeStone(d.r, d.c, true);
          if (d && d.type === 'restart') { resetBoard(true); phase = 'play'; renderShell(); drawBoard(); }
        });
        c.on('close', () => { connected = false; netStatus = 'YB와 연결이 종료되었습니다.'; phase = 'lobby'; renderShell(); });
      };
      peer.on('open', () => {
        tryConn();
        if (autoRetry) retryTimer = setInterval(() => { if (!connected) tryConn(); }, 1800);
      });
      peer.on('error', () => {
        netStatus = autoRetry && !connected ? `YB가 아직 입장 전입니다... 들어오면 자동 연결! (방 #${roomCode})` : '방을 찾을 수 없습니다.';
        renderShell();
      });
    }

    function drawBoard() {
      const cv = root.querySelector('#omokCanvas');
      if (!cv) return;
      const ctx = cv.getContext('2d');
      const W = cv.width, pad = 34;
      const step = (W - pad * 2) / (N - 1);

      const wood = ctx.createLinearGradient(0, 0, W, W);
      wood.addColorStop(0, '#dcb26e');
      wood.addColorStop(0.5, '#cfa059');
      wood.addColorStop(1, '#ba8740');
      ctx.fillStyle = wood;
      ctx.fillRect(0, 0, W, W);

      ctx.strokeStyle = 'rgba(90, 52, 12, 0.07)';
      ctx.lineWidth = 2;
      for (let y = 12; y < W; y += 18) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y + Math.sin(y * 0.05) * 4); ctx.stroke();
      }

      ctx.strokeStyle = '#5c3711';
      ctx.lineWidth = 3;
      ctx.strokeRect(pad, pad, W - pad * 2, W - pad * 2);

      ctx.strokeStyle = 'rgba(62, 36, 10, 0.72)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < N; i++) {
        const p = pad + i * step;
        ctx.beginPath(); ctx.moveTo(pad, p); ctx.lineTo(W - pad, p); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p, pad); ctx.lineTo(p, W - pad); ctx.stroke();
      }

      [[3,3],[3,11],[7,7],[11,3],[11,11]].forEach(([r, c]) => {
        ctx.fillStyle = '#3d2207';
        ctx.beginPath(); ctx.arc(pad + c * step, pad + r * step, 5.5, 0, Math.PI * 2); ctx.fill();
      });

      const lastMove = history[history.length - 1];
      const winSet = new Set(winLine.map(([r, c]) => `${r},${c}`));

      const rad = step * 0.44;
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const v = board[r][c];
          if (!v) continue;
          const x = pad + c * step, y = pad + r * step;
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 7; ctx.shadowOffsetX = 2; ctx.shadowOffsetY = 3;
          const g = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.3, rad * 0.1, x, y, rad);
          if (v === 1) {
            g.addColorStop(0, '#525b6e'); g.addColorStop(0.4, '#1b1f2a'); g.addColorStop(1, '#07080d');
          } else {
            g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#ece9e1'); g.addColorStop(1, '#bdb7aa');
          }
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
          ctx.restore();

          if (winSet.has(`${r},${c}`)) {
            ctx.save();
            ctx.strokeStyle = '#ff3b5c'; ctx.lineWidth = 4;
            ctx.shadowColor = '#ff3b5c'; ctx.shadowBlur = 12;
            ctx.beginPath(); ctx.arc(x, y, rad + 2, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
          } else if (lastMove && lastMove.r === r && lastMove.c === c) {
            ctx.fillStyle = v === 1 ? '#f4dc8c' : '#d94858';
            ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
          }
        }
      }

      if (previewPt && !winner && board[previewPt[0]][previewPt[1]] === 0) {
        const [pr, pc] = previewPt;
        const x = pad + pc * step, y = pad + pr * step;
        ctx.save();
        ctx.fillStyle = turn === 1 ? 'rgba(15,20,30,0.55)' : 'rgba(255,255,255,0.65)';
        ctx.beginPath(); ctx.arc(x, y, rad * 0.88, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ff3b5c'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, rad + 3, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    function updateTurnBadge() {
      const el = root.querySelector('#omokStatus');
      if (!el) return;
      if (winner === 3) { el.textContent = '🤝 무승부!'; return; }
      if (winner) {
        if (mode === 'ai') el.textContent = winner === 1 ? '🏆 승리! AI를 꺾었습니다!' : '🤖 AI 승리! 다시 도전해 보세요!';
        else el.textContent = winner === 1 ? '🏆 YB(흑돌) 승리!' : '🏆 YN(백돌) 승리!';
        return;
      }
      if (aiThinking) { el.textContent = '🤖 AI가 다음 수를 읽는 중...'; return; }
      if (mode === 'ai') el.textContent = turn === 1 ? '⚫ 내 차례 (흑돌)' : '⚪ AI 차례 (백돌)';
      else {
        const myNum = myRole === 'A' ? 1 : 2;
        el.textContent = turn === myNum ? `✨ 내 차례! (${myNum === 1 ? '⚫ 흑돌' : '⚪ 백돌'})` : `⏳ 상대 차례 (${turn === 1 ? 'YB 흑돌' : 'YN 백돌'})`;
      }
    }

    function handleBoardTap(cv, e) {
      if (winner || aiThinking) return;
      if (mode === 'online') {
        const myNum = myRole === 'A' ? 1 : 2;
        if (turn !== myNum) return;
      }
      const rect = cv.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * cv.width;
      const y = ((e.clientY - rect.top) / rect.height) * cv.height;
      const pad = 34, step = (cv.width - pad * 2) / (N - 1);
      const c = Math.round((x - pad) / step);
      const r = Math.round((y - pad) / step);
      if (r < 0 || r >= N || c < 0 || c >= N || board[r][c] !== 0) return;

      if (!confirmMode) {
        placeStone(r, c);
        return;
      }
      if (previewPt && previewPt[0] === r && previewPt[1] === c) {
        placeStone(r, c);
      } else {
        previewPt = [r, c];
        playTone(620, 0.03, 'sine', 0.06);
        drawBoard();
        const btn = root.querySelector('#omokConfirmBtn');
        if (btn) { btn.disabled = false; btn.textContent = `${turn === 1 ? '⚫' : '⚪'} 여기에 착수 확인`; }
      }
    }

    function renderShell() {
      const modeBar = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <div class="pills">
            <button class="pill ${mode === 'ai' ? 'active' : ''}" id="omModeAI">🤖 VS AI (중상급)</button>
            <button class="pill ${mode === 'online' ? 'active' : ''}" id="omModeOnline">📡 실시간 2인 (YB vs YN)</button>
          </div>
          ${mode === 'ai' ? (isLocked
            ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${LEVELS[levelKey].name}</span>`
            : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-om-lvl="${k}">${v.name}</button>`).join('')}</div>`
          ) : ''}
        </div>
      `;

      if (mode === 'online' && phase === 'lobby') {
        if (matchCodeParam) {
          root.innerHTML = `
            ${modeBar}
            <div style="background:radial-gradient(circle at top,#2a2114,#0b111e); border:2px solid var(--border-strong); border-radius:16px; padding:22px 16px; text-align:center;">
              <div style="font-size:12px; font-weight:800; color:var(--gold-light); letter-spacing:0.1em;">OMOK ROOM #${esc(matchCodeParam)}</div>
              <div style="font-size:19px; font-weight:900; color:#fff; margin:6px 0 8px;">⚫⚪ YB vs YN 실시간 오목 대결</div>
              <div style="font-size:13px; color:var(--muted); margin-bottom:18px;">본인 이름을 누르면 두 사람의 폰이 자동으로 연결됩니다!</div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; max-width:340px; margin:0 auto;">
                <button class="btn btn-primary" id="omRoleYB" style="padding:18px 10px; font-size:15px;">⚫ 나는 YB (선공)</button>
                <button class="btn" id="omRoleYN" style="padding:18px 10px; font-size:15px; border:2px solid #56ccf2; color:#9be7ff;">⚪ 나는 YN (후공)</button>
              </div>
              ${netStatus ? `<div style="margin-top:14px; font-size:13.5px; font-weight:700; color:#8be4ff;">${esc(netStatus)}</div>` : ''}
            </div>
          `;
          root.querySelector('#omModeAI').onclick = () => { cleanupPeer(); mode = 'ai'; resetBoard(); renderShell(); drawBoard(); };
          root.querySelector('#omModeOnline').onclick = () => { mode = 'online'; phase = 'lobby'; renderShell(); };
          root.querySelector('#omRoleYB').onclick = () => createOnlineRoom(matchCodeParam);
          root.querySelector('#omRoleYN').onclick = () => joinOnlineRoom(matchCodeParam, true);
          return;
        }

        if (!window.APPAS_KIDS_MODE) {
          roomCode = roomCode || String(Math.floor(1000 + Math.random() * 9000));
          root.innerHTML = `
            ${modeBar}
            <div style="background:radial-gradient(circle at top,#2a2114,#0b111e); border:1.5px solid var(--border-strong); border-radius:16px; padding:20px; text-align:center;">
              <div style="font-size:16px; font-weight:900; color:var(--gold-light); margin-bottom:6px;">⚫⚪ YB vs YN 오목 대전방 개설 (아빠 미참여)</div>
              <div style="font-size:13px; color:var(--muted); margin-bottom:14px;">링크를 왓츠앱에 보내면 <strong>YB(흑)와 YN(백)이 각자 폰에서 실시간으로 오목 대결</strong>을 펼칩니다!</div>
              <div style="font-size:28px; font-weight:900; letter-spacing:0.18em; color:#f4dc8c; margin-bottom:12px;">ROOM #${roomCode}</div>
              <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                <button class="btn btn-whatsapp" id="omDadShare" style="flex:1; min-width:220px;">왓츠앱으로 YB·YN 오목 방 링크 공유</button>
                <button class="btn" id="omDadNew">새 방 번호</button>
              </div>
            </div>
          `;
          root.querySelector('#omModeAI').onclick = () => { cleanupPeer(); mode = 'ai'; resetBoard(); renderShell(); drawBoard(); };
          root.querySelector('#omModeOnline').onclick = () => { mode = 'online'; phase = 'lobby'; renderShell(); };
          root.querySelector('#omDadNew').onclick = () => { roomCode = String(Math.floor(1000 + Math.random() * 9000)); renderShell(); };
          root.querySelector('#omDadShare').onclick = () => {
            const params = appendPieceParams({ g: 'omok', match: roomCode });
            const url = `${getPlayBaseUrl()}?${new URLSearchParams(params).toString()}`;
            const msg = `[아빠스플랜 : YB vs YN 실시간 오목 대결!]\n방 번호: #${roomCode}\nYB(흑돌), YN(백돌) 둘 다 아래 링크를 눌러 대결해라! 👇\n${url}`;
            window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
          };
          return;
        }

        root.innerHTML = `
          ${modeBar}
          <div style="background:radial-gradient(circle at top,#2a2114,#0b111e); border:1.5px solid var(--border-strong); border-radius:16px; padding:20px; text-align:center;">
            <div style="font-size:16px; font-weight:900; color:var(--gold-light); margin-bottom:8px;">⚫⚪ 실시간 2인 오목</div>
            <div style="display:flex; gap:10px; justify-content:center; margin-bottom:14px;">
              <button class="btn btn-primary" id="omCreate">방 만들기 (YB 흑돌)</button>
            </div>
            <div style="display:flex; gap:8px; max-width:260px; margin:0 auto;">
              <input type="text" id="omJoinCode" maxlength="4" placeholder="4자리 방 코드" style="text-align:center; font-weight:800; letter-spacing:0.15em;" />
              <button class="btn" id="omJoin" style="white-space:nowrap;">입장 (YN)</button>
            </div>
            ${netStatus ? `<div style="margin-top:12px; font-size:13px; color:#8be4ff;">${esc(netStatus)}</div>` : ''}
          </div>
        `;
        root.querySelector('#omModeAI').onclick = () => { cleanupPeer(); mode = 'ai'; resetBoard(); renderShell(); drawBoard(); };
        root.querySelector('#omModeOnline').onclick = () => { mode = 'online'; phase = 'lobby'; renderShell(); };
        root.querySelector('#omCreate').onclick = () => createOnlineRoom();
        root.querySelector('#omJoin').onclick = () => joinOnlineRoom(root.querySelector('#omJoinCode').value, true);
        return;
      }

      let resultBanner = '';
      if (winner) {
        const playerWon = (mode === 'ai' && winner === 1) || (mode === 'online' && (winner === 1 || winner === 2));
        const winTitle = mode === 'ai'
          ? (winner === 1 ? `🏆 ${LEVELS[levelKey].name} 격파! 오목 승리!` : '🤖 AI가 5목을 완성했습니다!')
          : (winner === 1 ? '🏆 YB(흑돌) 오목 승리!' : '🏆 YN(백돌) 오목 승리!');
        resultBanner = `
          <div style="text-align:center; padding:14px; background:${playerWon ? 'var(--gold-dim)' : 'rgba(217,72,88,0.16)'}; border:1px solid ${playerWon ? 'var(--border-strong)' : 'rgba(217,72,88,0.45)'}; border-radius:12px; margin-top:12px;">
            <div style="font-size:17px; font-weight:900; color:${playerWon ? 'var(--gold-light)' : '#ff9ca7'};">${winTitle} (${history.length}수)</div>
            ${playerWon ? buildAwardBar(mode === 'ai' ? `오목 ${LEVELS[levelKey].name} 승리` : '오목 실시간 대전 승리') : ''}
            <button class="btn btn-primary btn-sm" id="omRestart" style="margin-top:10px;">새 대국 시작</button>
          </div>
        `;
      }

      root.innerHTML = `
        ${modeBar}
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <div id="omokStatus" style="font-size:14px; font-weight:800; color:var(--gold-light);"></div>
          <div style="display:flex; align-items:center; gap:6px;">
            <button class="pill ${confirmMode ? 'active' : ''}" id="omToggleConfirm" style="font-size:11.5px; padding:4px 10px;">🎯 오터치 방지 ${confirmMode ? 'ON' : 'OFF'}</button>
            <span style="font-size:12px; color:var(--muted);">${history.length}수</span>
          </div>
        </div>
        <div style="display:flex; flex-direction:column; align-items:center;">
          <canvas id="omokCanvas" width="720" height="720" style="width:100%; max-width:366px; height:auto; border-radius:12px; border:2px solid var(--border-strong); touch-action:manipulation; cursor:pointer; box-shadow:0 12px 28px rgba(0,0,0,0.55);"></canvas>
          <div style="display:flex; gap:8px; width:100%; max-width:366px; margin-top:10px; flex-wrap:wrap;">
            ${confirmMode && !winner ? `<button class="btn btn-primary" id="omokConfirmBtn" style="flex:2;" ${previewPt ? '' : 'disabled'}>${previewPt ? `${turn === 1 ? '⚫' : '⚪'} 여기에 착수 확인` : '칸을 먼저 터치하세요'}</button>` : ''}
            ${mode === 'ai' ? `<button class="btn btn-sm" id="omUndo" ${history.length < 2 || winner || aiThinking ? 'disabled' : ''}>↩ 무르기</button>` : ''}
            <button class="btn btn-sm" id="omNewGame">새 판</button>
          </div>
          <div style="width:100%; max-width:366px;">${resultBanner}</div>
        </div>
      `;

      updateTurnBadge();
      const cv = root.querySelector('#omokCanvas');
      cv.addEventListener('pointerdown', e => { e.preventDefault(); handleBoardTap(cv, e); });
      root.querySelector('#omModeAI').onclick = () => { cleanupPeer(); mode = 'ai'; resetBoard(); renderShell(); drawBoard(); };
      root.querySelector('#omModeOnline').onclick = () => { cleanupPeer(); mode = 'online'; phase = 'lobby'; renderShell(); };
      root.querySelectorAll('[data-om-lvl]').forEach(b => b.onclick = () => { levelKey = b.dataset.omLvl; resetBoard(); renderShell(); drawBoard(); });
      root.querySelector('#omToggleConfirm').onclick = () => { confirmMode = !confirmMode; previewPt = null; renderShell(); drawBoard(); };
      if (root.querySelector('#omokConfirmBtn')) {
        root.querySelector('#omokConfirmBtn').onclick = () => { if (previewPt) placeStone(previewPt[0], previewPt[1]); };
      }
      if (root.querySelector('#omUndo')) {
        root.querySelector('#omUndo').onclick = () => {
          if (history.length < 2 || aiThinking || winner) return;
          for (let k = 0; k < 2; k++) { const m = history.pop(); if (m) board[m.r][m.c] = 0; }
          turn = 1; previewPt = null; renderShell(); drawBoard();
        };
      }
      const doRestart = () => {
        resetBoard(true);
        if (mode === 'online' && conn && conn.open) conn.send({ type: 'restart' });
        renderShell(); drawBoard();
      };
      root.querySelector('#omNewGame').onclick = doRestart;
      if (root.querySelector('#omRestart')) root.querySelector('#omRestart').onclick = doRestart;
      bindAwardButtons(root);
    }

    if (mode === 'online') phase = 'lobby';
    renderShell();
    if (phase === 'play') drawBoard();
  }

  // =========================================================================
  // GAME 8: 🚗 데블스 러시 아워 탈출 (6×6 슬라이딩 퍼즐 · 직접 터치 드래그)
  // =========================================================================
  function initRushHour(root, lockedDiff = '') {
    const LEVELS = {
      easy: '초급 (8~9수)',
      mid: '중급 (10~14수)',
      hard: '데스매치 (고난도)'
    };
    const CAR_COLORS = ['#38bdf8', '#45d9a5', '#c084fc', '#f4d25c', '#fb923c', '#2dd4bf', '#818cf8', '#f472b6', '#a3e635', '#60a5fa', '#34d399', '#fbbf24'];
    const PUZZLES = {
      easy: [
        {
          par: 8, cars: [
            { id: 'X', r: 2, c: 1, len: 2, dir: 'h', hero: true },
            { id: 'A', r: 0, c: 0, len: 2, dir: 'h' }, { id: 'B', r: 0, c: 3, len: 3, dir: 'v' },
            { id: 'H', r: 0, c: 4, len: 2, dir: 'h' }, { id: 'C', r: 1, c: 0, len: 3, dir: 'v' },
            { id: 'D', r: 2, c: 5, len: 2, dir: 'v' }, { id: 'E', r: 3, c: 1, len: 3, dir: 'h' },
            { id: 'F', r: 4, c: 2, len: 2, dir: 'v' }, { id: 'G', r: 5, c: 3, len: 2, dir: 'h' }
          ]
        },
        {
          par: 9, cars: [
            { id: 'X', r: 2, c: 0, len: 2, dir: 'h', hero: true },
            { id: 'A', r: 0, c: 0, len: 2, dir: 'v' }, { id: 'B', r: 0, c: 1, len: 2, dir: 'h' },
            { id: 'C', r: 0, c: 5, len: 3, dir: 'v' }, { id: 'D', r: 1, c: 2, len: 3, dir: 'v' },
            { id: 'F', r: 1, c: 3, len: 2, dir: 'h' }, { id: 'J', r: 2, c: 4, len: 2, dir: 'v' },
            { id: 'G', r: 4, c: 1, len: 2, dir: 'v' }, { id: 'H', r: 4, c: 2, len: 2, dir: 'h' },
            { id: 'I', r: 5, c: 2, len: 2, dir: 'h' }
          ]
        }
      ],
      mid: [
        {
          par: 14, cars: [
            { id: 'X', r: 2, c: 1, len: 2, dir: 'h', hero: true },
            { id: 'A', r: 0, c: 0, len: 2, dir: 'h' }, { id: 'B', r: 0, c: 3, len: 3, dir: 'v' },
            { id: 'C', r: 0, c: 4, len: 2, dir: 'h' }, { id: 'D', r: 1, c: 0, len: 2, dir: 'v' },
            { id: 'E', r: 2, c: 5, len: 2, dir: 'v' }, { id: 'F', r: 3, c: 0, len: 2, dir: 'h' },
            { id: 'G', r: 3, c: 3, len: 2, dir: 'h' }, { id: 'H', r: 4, c: 0, len: 2, dir: 'v' },
            { id: 'I', r: 4, c: 1, len: 3, dir: 'h' }, { id: 'K', r: 5, c: 1, len: 3, dir: 'h' },
            { id: 'J', r: 4, c: 4, len: 2, dir: 'v' }
          ]
        },
        {
          par: 9, cars: [
            { id: 'X', r: 2, c: 0, len: 2, dir: 'h', hero: true },
            { id: 'A', r: 0, c: 0, len: 2, dir: 'v' }, { id: 'B', r: 0, c: 2, len: 3, dir: 'h' },
            { id: 'K', r: 1, c: 1, len: 2, dir: 'h' }, { id: 'C', r: 1, c: 3, len: 2, dir: 'v' },
            { id: 'D', r: 1, c: 5, len: 3, dir: 'v' }, { id: 'E', r: 3, c: 0, len: 2, dir: 'h' },
            { id: 'F', r: 4, c: 2, len: 2, dir: 'v' }, { id: 'G', r: 4, c: 3, len: 3, dir: 'h' },
            { id: 'H', r: 5, c: 3, len: 3, dir: 'h' }
          ]
        }
      ],
      hard: [
        {
          par: 14, cars: [
            { id: 'X', r: 2, c: 0, len: 2, dir: 'h', hero: true },
            { id: 'A', r: 0, c: 1, len: 2, dir: 'h' }, { id: 'C', r: 0, c: 3, len: 2, dir: 'h' },
            { id: 'D', r: 0, c: 5, len: 3, dir: 'v' }, { id: 'H', r: 1, c: 2, len: 2, dir: 'v' },
            { id: 'F', r: 2, c: 3, len: 2, dir: 'v' }, { id: 'G', r: 3, c: 0, len: 2, dir: 'h' },
            { id: 'I', r: 3, c: 4, len: 2, dir: 'h' }, { id: 'J', r: 4, c: 0, len: 2, dir: 'v' },
            { id: 'K', r: 4, c: 4, len: 2, dir: 'h' }, { id: 'L', r: 5, c: 1, len: 3, dir: 'h' },
            { id: 'M', r: 5, c: 4, len: 2, dir: 'h' }
          ]
        },
        {
          par: 12, cars: [
            { id: 'X', r: 2, c: 0, len: 2, dir: 'h', hero: true },
            { id: 'B', r: 0, c: 2, len: 2, dir: 'h' }, { id: 'Q', r: 0, c: 4, len: 3, dir: 'v' },
            { id: 'P', r: 1, c: 2, len: 2, dir: 'v' }, { id: 'R', r: 1, c: 5, len: 3, dir: 'v' },
            { id: 'D', r: 3, c: 0, len: 2, dir: 'v' }, { id: 'E', r: 3, c: 1, len: 3, dir: 'h' },
            { id: 'F', r: 4, c: 1, len: 2, dir: 'v' }, { id: 'G', r: 4, c: 2, len: 3, dir: 'h' },
            { id: 'H', r: 5, c: 2, len: 3, dir: 'h' }
          ]
        }
      ]
    };

    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    let stageIdx = 0, cars = [], par = 8, moves = 0, undoStack = [], won = false;
    let drag = null, exitOffset = 0, exitRaf = null;

    function loadStage(key, next = false) {
      cancelAnimationFrame(exitRaf); exitOffset = 0;
      if (key) { levelKey = key; stageIdx = 0; }
      const list = PUZZLES[levelKey];
      if (next) stageIdx = (stageIdx + 1) % list.length;
      const src = list[stageIdx];
      par = src.par;
      cars = src.cars.map((car, i) => ({ ...car, color: car.hero ? '#e63946' : CAR_COLORS[i % CAR_COLORS.length] }));
      moves = 0; undoStack = []; won = false; drag = null;
      renderShell(); drawBoard();
    }

    function buildGrid(skipIdx = -1) {
      const g = Array.from({ length: 6 }, () => Array(6).fill(-1));
      cars.forEach((car, idx) => {
        if (idx === skipIdx) return;
        for (let k = 0; k < car.len; k++) {
          const r = car.dir === 'v' ? car.r + k : car.r;
          const c = car.dir === 'h' ? car.c + k : car.c;
          if (r >= 0 && r < 6 && c >= 0 && c < 6) g[r][c] = idx;
        }
      });
      return g;
    }

    function getBounds(carIdx) {
      const car = cars[carIdx];
      const g = buildGrid(carIdx);
      let minP = car.dir === 'h' ? car.c : car.r;
      let maxP = minP;
      if (car.dir === 'h') {
        while (minP > 0 && g[car.r][minP - 1] === -1) minP--;
        while (maxP + car.len < 6 && g[car.r][maxP + car.len] === -1) maxP++;
      } else {
        while (minP > 0 && g[minP - 1][car.c] === -1) minP--;
        while (maxP + car.len < 6 && g[maxP + car.len][car.c] === -1) maxP++;
      }
      return { minP, maxP };
    }

    function drawCar(ctx, x, y, w, h, car) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
      const grad = ctx.createLinearGradient(x, y, car.dir === 'h' ? x : x + w, car.dir === 'h' ? y + h : y);
      grad.addColorStop(0, car.color);
      grad.addColorStop(1, car.hero ? '#9e1925' : '#1e293b');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
      ctx.restore();

      ctx.strokeStyle = car.hero ? '#ffd166' : 'rgba(255,255,255,0.38)';
      ctx.lineWidth = car.hero ? 2.8 : 1.8;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke();

      if (car.hero) {
        ctx.fillStyle = 'rgba(255, 224, 130, 0.78)';
        ctx.fillRect(x + 12, y + h * 0.38, w - 24, 4);
        ctx.fillRect(x + 12, y + h * 0.56, w - 24, 4);
      }

      ctx.fillStyle = 'rgba(10, 18, 34, 0.72)';
      if (car.dir === 'h') {
        ctx.beginPath(); ctx.roundRect(x + w - 34, y + 10, 20, h - 20, 6); ctx.fill();
        ctx.beginPath(); ctx.roundRect(x + 14, y + 12, 14, h - 24, 5); ctx.fill();
        ctx.fillStyle = '#fff5cc';
        ctx.fillRect(x + w - 5, y + 12, 4, 10);
        ctx.fillRect(x + w - 5, y + h - 22, 4, 10);
        ctx.fillStyle = '#ff4d6d';
        ctx.fillRect(x + 1, y + 12, 4, 10);
        ctx.fillRect(x + 1, y + h - 22, 4, 10);
      } else {
        ctx.beginPath(); ctx.roundRect(x + 10, y + 14, w - 20, 20, 6); ctx.fill();
        ctx.beginPath(); ctx.roundRect(x + 12, y + h - 28, w - 24, 14, 5); ctx.fill();
        ctx.fillStyle = '#fff5cc';
        ctx.fillRect(x + 12, y + 1, 10, 4);
        ctx.fillRect(x + w - 22, y + 1, 10, 4);
      }
    }

    function drawBoard() {
      const cv = root.querySelector('#rhCanvas');
      if (!cv) return;
      const ctx = cv.getContext('2d');
      const W = cv.width, pad = 26, cell = (W - pad * 2) / 6;

      ctx.clearRect(0, 0, W, W);
      ctx.fillStyle = '#070b15'; ctx.fillRect(0, 0, W, W);

      ctx.fillStyle = '#11182c';
      ctx.beginPath(); ctx.roundRect(pad - 6, pad - 6, cell * 6 + 12, cell * 6 + 12, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(212,175,55,0.45)'; ctx.lineWidth = 2.5; ctx.stroke();

      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          const x = pad + c * cell, y = pad + r * cell;
          ctx.fillStyle = r === 2 ? 'rgba(230, 57, 70, 0.08)' : '#0d1324';
          ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.roundRect(x + 2, y + 2, cell - 4, cell - 4, 6); ctx.fill(); ctx.stroke();
        }
      }

      const exitY = pad + 2 * cell;
      ctx.fillStyle = '#070b15';
      ctx.fillRect(pad + 6 * cell - 2, exitY + 4, 28, cell - 8);
      ctx.fillStyle = '#ff5268';
      ctx.font = '900 17px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save();
      ctx.translate(W - 12, exitY + cell / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('EXIT ▲', 0, 0);
      ctx.restore();

      cars.forEach((car, idx) => {
        let r = car.r, c = car.c;
        if (drag && drag.idx === idx) {
          if (car.dir === 'h') c = drag.curPos;
          else r = drag.curPos;
        }
        if (car.hero && won) c += exitOffset;
        const x = pad + c * cell + 5;
        const y = pad + r * cell + 5;
        const w = (car.dir === 'h' ? car.len * cell : cell) - 10;
        const h = (car.dir === 'v' ? car.len * cell : cell) - 10;
        drawCar(ctx, x, y, w, h, car);
      });
    }

    function triggerWin() {
      won = true;
      playTone(659, 0.08, 'sine', 0.14);
      setTimeout(() => playTone(880, 0.09, 'sine', 0.14), 90);
      setTimeout(() => playTone(1046, 0.2, 'sine', 0.16), 190);
      const anim = () => {
        exitOffset += 0.14;
        drawBoard();
        if (exitOffset < 2.6) exitRaf = requestAnimationFrame(anim);
        else renderWinBox();
      };
      exitRaf = requestAnimationFrame(anim);
    }

    function renderWinBox() {
      const box = root.querySelector('#rhWinBox');
      if (!box) return;
      box.innerHTML = `
        <div style="text-align:center; padding:14px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px; margin-top:12px;">
          <div style="font-size:17px; font-weight:900; color:var(--gold-light);">🚗 러시 아워 탈출 성공! (${moves}수 · 최소 ${par}수)</div>
          ${buildAwardBar(`러시 아워 ${LEVELS[levelKey]} 탈출`)}
          <button class="btn btn-primary btn-sm" id="rhNextWin" style="margin-top:10px;">다음 스테이지 도전</button>
        </div>
      `;
      box.querySelector('#rhNextWin').onclick = () => loadStage(levelKey, true);
      bindAwardButtons(box);
    }

    function updateStat() {
      const el = root.querySelector('#rhStat');
      if (el) el.textContent = `이동 ${moves}수 · 목표 ${par}수`;
      const undoBtn = root.querySelector('#rhUndo');
      if (undoBtn) undoBtn.disabled = undoStack.length === 0 || won;
    }

    function getBoardCoords(cv, e) {
      const rect = cv.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * cv.width;
      const y = ((e.clientY - rect.top) / rect.height) * cv.height;
      const pad = 26, cell = (cv.width - pad * 2) / 6;
      return { gx: (x - pad) / cell, gy: (y - pad) / cell, cell };
    }

    function renderShell() {
      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 미션 난이도: ${LEVELS[levelKey]}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-rh-lvl="${k}">${v}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          ${lvlUi}
          <div id="rhStat" style="font-size:13px; font-weight:800; color:var(--gold-light);">이동 ${moves}수 · 목표 ${par}수</div>
        </div>
        <div style="font-size:12.5px; color:var(--muted); margin-bottom:10px; text-align:center;">
          막고 있는 차들을 손가락으로 밀어 <strong style="color:#ff6b7a;">빨간 스포츠카</strong>를 오른쪽 <strong>EXIT</strong>로 탈출시키세요!
        </div>
        <div style="display:flex; flex-direction:column; align-items:center;">
          <canvas id="rhCanvas" width="560" height="560" style="width:100%; max-width:356px; height:auto; border-radius:14px; border:1.5px solid var(--border-strong); touch-action:none; cursor:grab; box-shadow:0 12px 28px rgba(0,0,0,0.55);"></canvas>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <button class="btn btn-sm" id="rhUndo" disabled>↩ 되돌리기</button>
            <button class="btn btn-sm" id="rhReset">🔄 처음부터</button>
            <button class="btn btn-primary btn-sm" id="rhNext">새 스테이지</button>
          </div>
          <div id="rhWinBox" style="width:100%; max-width:360px;"></div>
        </div>
      `;

      const cv = root.querySelector('#rhCanvas');
      cv.addEventListener('pointerdown', e => {
        if (won) return;
        e.preventDefault();
        const { gx, gy } = getBoardCoords(cv, e);
        const r = Math.floor(gy), c = Math.floor(gx);
        if (r < 0 || r >= 6 || c < 0 || c >= 6) return;
        const g = buildGrid();
        const idx = g[r][c];
        if (idx < 0) return;
        const car = cars[idx];
        const { minP, maxP } = getBounds(idx);
        const origPos = car.dir === 'h' ? car.c : car.r;
        drag = { idx, startPtr: car.dir === 'h' ? gx : gy, origPos, curPos: origPos, minP, maxP };
        cv.setPointerCapture(e.pointerId);
      });
      cv.addEventListener('pointermove', e => {
        if (!drag || won) return;
        e.preventDefault();
        const car = cars[drag.idx];
        const { gx, gy } = getBoardCoords(cv, e);
        const ptr = car.dir === 'h' ? gx : gy;
        const next = Math.max(drag.minP, Math.min(drag.maxP, drag.origPos + (ptr - drag.startPtr)));
        drag.curPos = next;
        drawBoard();
      });
      const finishDrag = () => {
        if (!drag) return;
        const car = cars[drag.idx];
        const snapped = Math.round(drag.curPos);
        if (snapped !== drag.origPos) {
          undoStack.push({ idx: drag.idx, pos: drag.origPos });
          if (car.dir === 'h') car.c = snapped; else car.r = snapped;
          moves++;
          playTone(360 + snapped * 28, 0.05, 'triangle', 0.1);
          updateStat();
        }
        drag = null;
        drawBoard();
        if (car.hero && car.c === 4 && !won) triggerWin();
      };
      cv.addEventListener('pointerup', finishDrag);
      cv.addEventListener('pointercancel', finishDrag);

      root.querySelectorAll('[data-rh-lvl]').forEach(b => b.onclick = () => loadStage(b.dataset.rhLvl, false));
      root.querySelector('#rhUndo').onclick = () => {
        if (!undoStack.length || won) return;
        const last = undoStack.pop();
        const car = cars[last.idx];
        if (car.dir === 'h') car.c = last.pos; else car.r = last.pos;
        moves = Math.max(0, moves - 1);
        updateStat(); drawBoard();
      };
      root.querySelector('#rhReset').onclick = () => loadStage(levelKey, false);
      root.querySelector('#rhNext').onclick = () => loadStage(levelKey, true);
      updateStat();
    }

    loadStage(levelKey, false);
  }

  // =========================================================================
  // GAME MISSION SHARE CARD (Dad Studio — 8종 게임 + 난이도 선택 후 전송!)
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
          <textarea id="gmRawPaste" rows="2" placeholder="제미나이가 준 게임 미션 텍스트(게임/난이도/질문/정답)를 붙여넣고 [자동 채우기]를 누르세요."></textarea>
        </div>
        <div class="row-2 field">
          <div>
            <label>미션 게임</label>
            <select id="gmGame">
              <option value="omok">⚫⚪ 데블스 오목 PRO (VS AI / 2인)</option>
              <option value="rushhour">🚗 러시 아워 탈출 (슬라이딩 퍼즐)</option>
              <option value="colorlink">🌈 컬러링크 (100% 연결)</option>
              <option value="stairs">🏃‍♂️ 무한의 계단 (층수 돌파)</option>
              <option value="mines">💣 지뢰찾기 클리어</option>
              <option value="baseball">🧠 숫자야구 (숫자 추리)</option>
              <option value="memory">⚡ 메모리 패턴 (기억력)</option>
              <option value="poker">🃏 인디언 포커 실시간 대전</option>
            </select>
          </div>
          <div>
            <label>난이도 선택 (아이들 폰에 고정 적용)</label>
            <select id="gmDiff">
              <option value="easy">초급</option>
              <option value="mid" selected>중급</option>
              <option value="hard">데스매치</option>
            </select>
          </div>
        </div>
        <div class="row-2 field">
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
    const selDiff = container.querySelector('#gmDiff');
    const inpEp = container.querySelector('#gmEp');
    const inpLoc = container.querySelector('#gmLocation');
    const rawPaste = container.querySelector('#gmRawPaste');

    function syncDiffOptions() {
      const g = selGame.value;
      const prev = selDiff.value || 'mid';
      const labels = GAME_DIFFS[g] || { easy: '초급', mid: '중급', hard: '데스매치' };
      selDiff.innerHTML = `
        <option value="easy">${labels.easy}</option>
        <option value="mid">${labels.mid}</option>
        <option value="hard">${labels.hard}</option>
      `;
      selDiff.value = (prev === 'easy' || prev === 'mid' || prev === 'hard') ? prev : 'mid';
    }
    selGame.addEventListener('change', syncDiffOptions);
    syncDiffOptions();

    function parseGamePaste(raw) {
      const txt = (raw || '').trim();
      if (!txt) { if (typeof showToast === 'function') showToast('붙여넣은 텍스트가 없습니다.'); return; }
      if (/오목|omok/i.test(txt)) selGame.value = 'omok';
      else if (/러시\s*아워|러시아워|탈출|rush\s*hour/i.test(txt)) selGame.value = 'rushhour';
      else if (/컬러\s*링크|color\s*link/i.test(txt)) selGame.value = 'colorlink';
      else if (/계단|stairs/i.test(txt)) selGame.value = 'stairs';
      else if (/야구|baseball/i.test(txt)) selGame.value = 'baseball';
      else if (/메모리|패턴|기억|memory/i.test(txt)) selGame.value = 'memory';
      else if (/포커|카드|poker/i.test(txt)) selGame.value = 'poker';
      else if (/지뢰|mines/i.test(txt)) selGame.value = 'mines';
      syncDiffOptions();

      if (/데스매치|최강|어려움|hard|8\s*[x×]\s*8|200\s*층|4\s*자리|3수/i.test(txt)) selDiff.value = 'hard';
      else if (/상급|중급|보통|mid|7\s*[x×]\s*7|150\s*층|2수/i.test(txt)) selDiff.value = 'mid';
      else if (/초급|쉬움|easy|6\s*[x×]\s*6|100\s*층/i.test(txt)) selDiff.value = 'easy';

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
      const diff = selDiff.value || 'mid';
      const diffLabel = (GAME_DIFFS[g] && GAME_DIFFS[g][diff]) || diff;
      const ep = inpEp.value.trim() || '오늘의 비밀 미션';
      const loc = inpLoc.value.trim() || '글로리아 정문 앞';
      const names = {
        omok: `⚫⚪ 데블스 오목 [${diffLabel}]에서 승리하면`,
        rushhour: `🚗 러시 아워 탈출 [${diffLabel}]을 클리어하면`,
        mines: `💣 지뢰찾기 [${diffLabel}]를 클리어하면`,
        colorlink: `🌈 컬러링크 [${diffLabel}]를 100% 연결해 클리어하면`,
        stairs: `🏃‍♂️ 무한의 계단 [${diffLabel}]에 성공하면`,
        baseball: `🧠 숫자야구 [${diffLabel}] 추리에 성공하면`,
        memory: `⚡ 메모리 패턴 [${diffLabel}]을 클리어하면`,
        poker: `🃏 인디언 포커 [${diffLabel}] 실시간 대전에서 승리하면`
      };
      const params = appendPieceParams({ g, diff, ep, loc });
      let extraLine = '';
      if (g === 'poker') {
        const mc = String(Math.floor(1000 + Math.random() * 9000));
        params.match = mc;
        extraLine = `\n(방 번호 #${mc} — YB, YN 둘 다 이 링크를 눌러 본인 이름을 선택해!)`;
      }
      const q = new URLSearchParams(params).toString();
      const url = `${getPlayBaseUrl()}?${q}`;
      const msg = `[아빠스플랜 : 오늘은 게임 미션이다!]\n질문: ${ep}\n난이도: ${diffLabel}\n\n${names[g]} 정답이 공개된다!${extraLine}\n아래 링크를 눌러 바로 도전해라 👇\n${url}`;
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
  // MOUNT GAME LOUNGE (8 Games!)
  // =========================================================================
  window.initAppasGames = function () {
    const lounge = document.getElementById('gamesLounge');
    if (!lounge) return;

    if (window.APPAS_KIDS_MODE && (activeMission || initialRoomCode || matchCodeParam)) {
      const g = (activeMission && activeMission.g) || urlParams.get('g') || ((initialRoomCode || matchCodeParam) ? 'poker' : 'mines');
      const mDiff = activeDiff || '';
      const diffLabel = mDiff && GAME_DIFFS[g] ? GAME_DIFFS[g][mDiff] : '';
      const titles = {
        omok: '⚫⚪ 데블스 오목 PRO',
        rushhour: '🚗 러시 아워 탈출 미션',
        mines: '💣 지뢰찾기 미션',
        colorlink: '🌈 컬러링크 미션',
        stairs: '🏃‍♂️ 무한의 계단 미션',
        baseball: '🧠 숫자야구 미션',
        memory: '⚡ 메모리 패턴 미션',
        poker: '🃏 인디언 포커 실시간 대전'
      };
      lounge.innerHTML = `
        <div class="card" style="margin-bottom:14px; border-color:var(--border-strong); background:linear-gradient(145deg, rgba(212,175,55,0.16), #101626);">
          <div style="font-size:12px; font-weight:800; color:var(--gold-light); letter-spacing:0.08em;">◆ APPA'S PLAN · GAME MISSION ◆</div>
          <div style="font-size:18px; font-weight:900; color:#fff; margin:4px 0;">${esc((activeMission && activeMission.ep) || titles[g])}</div>
          <div style="font-size:13px; color:var(--muted);">${titles[g]}${diffLabel ? ` (${diffLabel})` : ''}을 클리어하면 숨겨진 비밀 정답이 공개됩니다!</div>
        </div>
        <div class="card">
          <div id="missionMount" class="game-subpanel active"></div>
        </div>
      `;
      const mount = lounge.querySelector('#missionMount');
      if (g === 'omok') initOmok(mount, mDiff);
      else if (g === 'rushhour') initRushHour(mount, mDiff);
      else if (g === 'poker') initPoker(mount, mDiff);
      else if (g === 'colorlink') initColorLink(mount, mDiff);
      else if (g === 'stairs') initStairs(mount, mDiff);
      else if (g === 'baseball') initBaseball(mount, mDiff);
      else if (g === 'memory') initMemory(mount, mDiff);
      else initMinesweeper(mount, mDiff);
      return;
    }

    const shareCard = window.APPAS_KIDS_MODE ? '' : buildMissionShareCard();
    lounge.innerHTML = `
      ${shareCard}
      <div class="card">
        <div class="section-title">
          <span>🎮 아빠스플랜 미니게임 라운지 (8종)</span>
          <div class="pills" id="gameSwitchPills">
            <button class="pill active" data-game="omok">⚫⚪ 오목 PRO</button>
            <button class="pill" data-game="rushhour">🚗 러시 아워</button>
            <button class="pill" data-game="colorlink">🌈 컬러링크</button>
            <button class="pill" data-game="stairs">🏃‍♂️ 무한의 계단</button>
            <button class="pill" data-game="baseball">🧠 숫자야구</button>
            <button class="pill" data-game="memory">⚡ 메모리 패턴</button>
            <button class="pill" data-game="mines">💣 지뢰찾기</button>
            <button class="pill" data-game="poker">🃏 인디언 포커</button>
          </div>
        </div>
        <div id="game-omok" class="game-subpanel active"></div>
        <div id="game-rushhour" class="game-subpanel" style="display:none;"></div>
        <div id="game-colorlink" class="game-subpanel" style="display:none;"></div>
        <div id="game-stairs" class="game-subpanel" style="display:none;"></div>
        <div id="game-baseball" class="game-subpanel" style="display:none;"></div>
        <div id="game-memory" class="game-subpanel" style="display:none;"></div>
        <div id="game-mines" class="game-subpanel" style="display:none;"></div>
        <div id="game-poker" class="game-subpanel" style="display:none;"></div>
      </div>
    `;

    if (!window.APPAS_KIDS_MODE) bindMissionShareCard(lounge);
    initOmok(lounge.querySelector('#game-omok'));
    initRushHour(lounge.querySelector('#game-rushhour'));
    initColorLink(lounge.querySelector('#game-colorlink'));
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
