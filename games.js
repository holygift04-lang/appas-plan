// 아빠스플랜 미니게임 라운지 (9종: 농구 · 축구 · 볼링 · 자동차 레이싱 · 미니 올림픽 · 컬러링크 · 무한의 계단 · 지뢰찾기 · 숫자야구)
(function () {
  const GAME_SCORE_KEY = 'appas_plan_games_v1';
  let gameRecords = { stairsBest: 0, mineWins: 0, basketBest: 0, racingBest: 0 };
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
    basketball: { easy: '초급 (5점 돌파 · 45초)', mid: '중급 (9점 돌파 · 45초)', hard: '데스매치 (13점 · 무빙 림)' },
    soccer: { easy: '초급 (5킥 중 3골)', mid: '중급 (5킥 중 4골)', hard: '데스매치 (5킥 중 5골 · 슈퍼키퍼)' },
    bowling: { easy: '초급 (3프레임 · 20점)', mid: '중급 (3프레임 · 30점)', hard: '데스매치 (3프레임 · 42점)' },
    racing: { easy: '초급 (600m 완주)', mid: '중급 (1,000m 완주)', hard: '데스매치 (1,500m · 터보)' },
    olympics: { easy: '초급 (동메달 180점)', mid: '중급 (은메달 220점)', hard: '데스매치 (금메달 255점)' },
    colorlink: { easy: '초급 (6×6 · 6색)', mid: '중급 (7×7 · 7색)', hard: '데스매치 (8×8 · 8색)' },
    stairs: { easy: '초급 (50층 돌파)', mid: '중급 (100층 돌파)', hard: '데스매치 (150층 돌파)' },
    mines: { easy: '초급 (6×6 · 5지뢰)', mid: '중급 (7×7 · 8지뢰)', hard: '데스매치 (9×9 · 12지뢰)' },
    baseball: { easy: '초급 (3자리 · 8회)', mid: '중급 (3자리 · 6회)', hard: '데스매치 (4자리 · 8회)' }
  };

  function normDiff(d) {
    return (d === 'easy' || d === 'mid' || d === 'hard') ? d : '';
  }

  const urlParams = new URLSearchParams(location.search);
  const activeDiff = normDiff(urlParams.get('diff') || '');
  const activeMission = urlParams.get('loc') ? {
    g: urlParams.get('g') || 'basketball',
    ep: urlParams.get('ep') || 'MISSION',
    loc: urlParams.get('loc'),
    diff: activeDiff
  } : null;

  function isPanelVisible(root) {
    const tab = document.getElementById('tab-games');
    if (tab && !tab.classList.contains('active')) return false;
    const sub = root.closest('.game-subpanel');
    return !sub || sub.classList.contains('active');
  }

  // =========================================================================
  // SOUND HELPER (Web Audio API — zero external files)
  // =========================================================================
  let audioCtx = null;
  let soundMuted = false;
  function playTone(freq, dur = 0.07, type = 'triangle', vol = 0.13) {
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

  function playWinFanfare() {
    playTone(523, 0.09, 'sine', 0.14);
    setTimeout(() => playTone(659, 0.09, 'sine', 0.14), 90);
    setTimeout(() => playTone(784, 0.09, 'sine', 0.14), 180);
    setTimeout(() => playTone(1046, 0.22, 'sine', 0.16), 270);
  }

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
              doneEl.innerHTML = `<div style="font-size:13px; font-weight:800; color:#f4d25c;">⚠️ ${esc(pName)}은(는) 오늘 이미 최대 ${cap}피스를 모두 적립했어요! (현재 총 ${total} ◆ · 내일 다시 적립 가능)</div>`;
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
  // GAME 1: 🏀 데블스 농구 자유투 (Slingshot / Drag-Aim · 궤적 미리보기 · 스위시 콤보)
  // =========================================================================
  function initBasketball(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (5점)', goal: 5, time: 45, moveSpeed: 0 },
      mid: { name: '중급 (9점)', goal: 9, time: 45, moveSpeed: 55 },
      hard: { name: '데스매치 (13점)', goal: 13, time: 45, moveSpeed: 120 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    let score = 0, streak = 0, timeLeft = 45, running = false, ended = false, won = false;
    let hoopX = 480, hoopY = 230, hoopDir = 1, netSwish = 0;
    const RIM_W = 104, BALL_R = 26, GRAV = 1550;
    let ball = { x: 165, y: 540, vx: 0, vy: 0, rot: 0, flying: false, scored: false, touchedRim: false };
    let drag = null, particles = [], popups = [], rafId = null, lastTime = 0;

    function cfg() { return LEVELS[levelKey]; }

    function spawnBall() {
      const rx = 120 + Math.random() * 140;
      const ry = 490 + Math.random() * 75;
      ball = { x: rx, y: ry, vx: 0, vy: 0, rot: 0, flying: false, scored: false, touchedRim: false };
    }

    function resetGame(key) {
      if (key) levelKey = key;
      score = 0; streak = 0; timeLeft = cfg().time; running = false; ended = false; won = false;
      hoopX = 490; hoopY = 230; hoopDir = 1; netSwish = 0;
      particles = []; popups = []; drag = null;
      spawnBall();
      renderShell();
      if (!rafId) { lastTime = performance.now(); rafId = requestAnimationFrame(loop); }
    }

    function finishGame(isWin) {
      ended = true; running = false; won = isWin;
      if (score > gameRecords.basketBest) { gameRecords.basketBest = score; saveRecords(); }
      if (isWin) playWinFanfare(); else playTone(180, 0.25, 'sawtooth', 0.13);
      const box = root.querySelector('#bkResult');
      if (box) {
        box.innerHTML = `
          <div style="text-align:center; padding:14px; background:${isWin ? 'var(--gold-dim)' : 'rgba(217,72,88,0.16)'}; border:1px solid ${isWin ? 'var(--border-strong)' : 'rgba(217,72,88,0.45)'}; border-radius:12px; margin-top:12px;">
            <div style="font-size:17px; font-weight:900; color:${isWin ? 'var(--gold-light)' : '#ff9ca7'};">
              ${isWin ? `🏀 ${cfg().name} 목표 달성! (최종 ${score}점)` : `⏱ 시간 종료! (${score} / ${cfg().goal}점)`}
            </div>
            ${isWin ? buildAwardBar(`농구 자유투 ${cfg().name} 클리어`) : '<div style="font-size:12px; color:var(--muted); margin-top:4px;">림을 안 건드리고 넣으면 SWISH +2점!</div>'}
            <button class="btn btn-primary btn-sm" id="bkRetry" style="margin-top:10px;">다시 도전</button>
          </div>
        `;
        box.querySelector('#bkRetry').onclick = () => resetGame(levelKey);
        bindAwardButtons(box);
      }
    }

    function computeLaunch(d) {
      const dx = d.startX - d.curX;
      const dy = d.startY - d.curY;
      const mag = Math.hypot(dx, dy);
      const clamped = Math.min(220, mag);
      const scale = mag > 1 ? (clamped / mag) * 6.5 : 0;
      return { vx: dx * scale, vy: dy * scale };
    }

    function collideCircle(cx, cy, cr) {
      const dx = ball.x - cx, dy = ball.y - cy;
      const dist = Math.hypot(dx, dy);
      const minD = BALL_R + cr;
      if (dist > 0 && dist < minD) {
        const nx = dx / dist, ny = dy / dist;
        ball.x = cx + nx * minD;
        ball.y = cy + ny * minD;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx = (ball.vx - 2 * dot * nx) * 0.72;
          ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
          ball.touchedRim = true;
          playTone(260, 0.05, 'triangle', 0.11);
        }
      }
    }

    function loop(now) {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;
      if (!root.isConnected) { rafId = null; return; }
      if (!isPanelVisible(root)) { rafId = requestAnimationFrame(loop); return; }

      const cv = root.querySelector('#bkCanvas');
      if (!cv) { rafId = requestAnimationFrame(loop); return; }
      const c = cv.getContext('2d');
      const W = cv.width, H = cv.height;

      if (running && !ended) {
        timeLeft = Math.max(0, timeLeft - dt);
        const tEl = root.querySelector('#bkTime');
        if (tEl) tEl.textContent = Math.ceil(timeLeft) + '초';
        if (timeLeft <= 0) finishGame(score >= cfg().goal);
      }

      if (!ended && cfg().moveSpeed > 0) {
        hoopY += hoopDir * cfg().moveSpeed * dt;
        if (hoopY < 165) { hoopY = 165; hoopDir = 1; }
        if (hoopY > 305) { hoopY = 305; hoopDir = -1; }
      }
      if (netSwish > 0) netSwish = Math.max(0, netSwish - dt * 3.5);

      const rimL = hoopX - RIM_W / 2, rimR = hoopX + RIM_W / 2;
      const boardX = rimR + 10, boardTop = hoopY - 105, boardBot = hoopY + 25;

      if (ball.flying) {
        const prevY = ball.y;
        ball.vy += GRAV * dt;
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        ball.rot += ball.vx * dt * 0.015;

        // Backboard bounce
        if (ball.x + BALL_R > boardX && ball.x - BALL_R < boardX + 16 && ball.y > boardTop && ball.y < boardBot) {
          ball.x = boardX - BALL_R;
          ball.vx = -Math.abs(ball.vx) * 0.72;
          playTone(320, 0.05, 'square', 0.08);
        }
        // Left & right rim edges
        collideCircle(rimL, hoopY, 7);
        collideCircle(rimR, hoopY, 7);

        // Score detection: ball center passes downward through rim opening
        if (!ball.scored && prevY <= hoopY && ball.y > hoopY && ball.x > rimL + 6 && ball.x < rimR - 6 && ball.vy > 0) {
          ball.scored = true;
          netSwish = 1;
          streak++;
          const pts = ball.touchedRim ? 1 : 2;
          score += pts;
          const sEl = root.querySelector('#bkScore');
          if (sEl) sEl.textContent = `${score} / ${cfg().goal}`;
          playTone(ball.touchedRim ? 680 : 880, 0.12, 'sine', 0.16);
          if (!ball.touchedRim) setTimeout(() => playTone(1175, 0.14, 'sine', 0.15), 80);
          popups.push({
            x: hoopX, y: hoopY - 30,
            text: ball.touchedRim ? `+1 GOAL!` : `🔥 SWISH +2!${streak >= 2 ? ` (${streak}연속)` : ''}`,
            color: ball.touchedRim ? '#45d9a5' : '#f4dc8c', life: 1.2
          });
          for (let i = 0; i < 18; i++) {
            particles.push({ x: hoopX, y: hoopY + 12, vx: (Math.random() - 0.5) * 260, vy: -80 - Math.random() * 180, life: 1, color: i % 2 ? '#f4dc8c' : '#ff6b4a' });
          }
          if (score >= cfg().goal && activeMission && activeMission.g === 'basketball') {
            finishGame(true);
          }
        }

        // Floor / out of bounds -> reset ball
        if (ball.y > H + 50 || ball.x > W + 70 || ball.x < -70) {
          if (!ball.scored) streak = 0;
          if (!ended) spawnBall();
        }
      }

      // --- DRAW ARENA ---
      const bg = c.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0a1024'); bg.addColorStop(0.75, '#131d3a'); bg.addColorStop(1, '#261a12');
      c.fillStyle = bg; c.fillRect(0, 0, W, H);

      // Arena spotlights
      const spot = c.createRadialGradient(hoopX, 70, 10, hoopX, 220, 320);
      spot.addColorStop(0, 'rgba(244,220,140,0.18)'); spot.addColorStop(1, 'rgba(244,220,140,0)');
      c.fillStyle = spot; c.fillRect(0, 0, W, H);

      // Hardwood court floor
      c.fillStyle = '#382213'; c.fillRect(0, H - 72, W, 72);
      c.strokeStyle = '#d4af37'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, H - 72); c.lineTo(W, H - 72); c.stroke();

      // Support pole
      c.fillStyle = '#25314d'; c.fillRect(boardX + 14, hoopY - 10, 60, 16);
      c.fillRect(boardX + 58, hoopY - 10, 22, H - hoopY);

      // Backboard
      c.fillStyle = 'rgba(225, 240, 255, 0.16)';
      c.strokeStyle = '#e2e8f0'; c.lineWidth = 4;
      c.beginPath(); c.roundRect(boardX, boardTop, 14, boardBot - boardTop, 4); c.fill(); c.stroke();
      c.fillStyle = '#ff4d6d'; c.fillRect(boardX, hoopY - 46, 5, 36);

      // Net (animated swish)
      c.strokeStyle = 'rgba(255,255,255,0.82)'; c.lineWidth = 2.6;
      const sway = Math.sin(netSwish * Math.PI * 3) * 14 * netSwish;
      for (let i = 0; i <= 5; i++) {
        const tx = rimL + (RIM_W * i) / 5;
        const bx = rimL + 16 + ((RIM_W - 32) * i) / 5 + sway;
        c.beginPath(); c.moveTo(tx, hoopY + 4); c.lineTo(bx, hoopY + 66); c.stroke();
      }
      for (let r = 1; r <= 3; r++) {
        const py = hoopY + r * 18;
        const inset = r * 4.5;
        c.beginPath(); c.moveTo(rimL + inset + sway * (r / 4), py); c.lineTo(rimR - inset + sway * (r / 4), py); c.stroke();
      }

      // Trajectory preview dots while aiming
      if (drag && !ball.flying && !ended) {
        const { vx, vy } = computeLaunch(drag);
        for (let t = 0.06; t <= 0.78; t += 0.06) {
          const px = ball.x + vx * t;
          const py = ball.y + vy * t + 0.5 * GRAV * t * t;
          c.fillStyle = `rgba(244, 220, 140, ${Math.max(0.15, 0.9 - t)})`;
          c.beginPath(); c.arc(px, py, 5.5 - t * 3, 0, Math.PI * 2); c.fill();
        }
        // Pull-back sling line
        c.strokeStyle = 'rgba(255, 107, 74, 0.55)'; c.lineWidth = 3; c.setLineDash([6, 6]);
        c.beginPath(); c.moveTo(ball.x, ball.y); c.lineTo(ball.x - (drag.startX - drag.curX) * 0.55, ball.y - (drag.startY - drag.curY) * 0.55); c.stroke();
        c.setLineDash([]);
      }

      // Basketball
      c.save();
      c.translate(ball.x, ball.y); c.rotate(ball.rot);
      const bgBall = c.createRadialGradient(-8, -8, 4, 0, 0, BALL_R);
      bgBall.addColorStop(0, '#ff9f43'); bgBall.addColorStop(0.7, '#e65c1c'); bgBall.addColorStop(1, '#8c2d08');
      c.fillStyle = bgBall;
      c.beginPath(); c.arc(0, 0, BALL_R, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#3b1506'; c.lineWidth = 2.4;
      c.beginPath(); c.arc(0, 0, BALL_R, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(-BALL_R, 0); c.lineTo(BALL_R, 0); c.stroke();
      c.beginPath(); c.moveTo(0, -BALL_R); c.lineTo(0, BALL_R); c.stroke();
      c.beginPath(); c.arc(-BALL_R * 0.72, 0, BALL_R * 0.62, -1.1, 1.1); c.stroke();
      c.beginPath(); c.arc(BALL_R * 0.72, 0, BALL_R * 0.62, Math.PI - 1.1, Math.PI + 1.1); c.stroke();
      c.restore();

      // Front Rim (drawn over ball)
      c.strokeStyle = '#ff4d2e'; c.lineWidth = 9; c.lineCap = 'round';
      c.beginPath(); c.moveTo(rimL, hoopY); c.lineTo(rimR, hoopY); c.stroke();

      // Particles & popups
      particles = particles.filter(p => p.life > 0);
      particles.forEach(p => {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; p.life -= dt * 1.9;
        c.globalAlpha = Math.max(0, p.life); c.fillStyle = p.color;
        c.beginPath(); c.arc(p.x, p.y, 4.5, 0, Math.PI * 2); c.fill();
      });
      c.globalAlpha = 1;

      popups = popups.filter(p => p.life > 0);
      popups.forEach(p => {
        p.y -= dt * 55; p.life -= dt;
        c.globalAlpha = Math.min(1, p.life);
        c.fillStyle = p.color; c.font = '900 30px sans-serif'; c.textAlign = 'center';
        c.fillText(p.text, p.x, p.y);
      });
      c.globalAlpha = 1;

      if (!running && !ended) {
        c.fillStyle = 'rgba(244,220,140,0.85)'; c.font = '800 22px sans-serif'; c.textAlign = 'center';
        c.fillText('👆 화면을 뒤로 당겼다가 놓아서 슛!', W / 2, H - 24);
      }

      rafId = requestAnimationFrame(loop);
    }

    function renderShell() {
      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${cfg().name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-bk-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          ${lvlUi}
          <div style="display:flex; gap:12px; font-size:14px; font-weight:900; color:var(--gold-light);">
            <span>🏀 <span id="bkScore">${score} / ${cfg().goal}</span></span>
            <span>⏱ <span id="bkTime">${Math.ceil(timeLeft)}초</span></span>
          </div>
        </div>
        <div style="font-size:12.5px; color:var(--muted); margin-bottom:8px; text-align:center;">
          새총처럼 <strong>뒤로 당겨서 조준</strong>하고 놓으세요! 림에 안 닿고 넣으면 <strong style="color:#f4dc8c;">SWISH +2점</strong>!
        </div>
        <div style="display:flex; flex-direction:column; align-items:center;">
          <canvas id="bkCanvas" width="640" height="640" style="width:100%; max-width:366px; height:auto; border-radius:14px; border:1.5px solid var(--border-strong); touch-action:none; cursor:grab; box-shadow:0 12px 28px rgba(0,0,0,0.55);"></canvas>
          <div style="display:flex; gap:8px; margin-top:10px;">
            <button class="btn btn-sm" id="bkRestartBtn">🔄 다시 시작</button>
          </div>
          <div id="bkResult" style="width:100%; max-width:366px;"></div>
        </div>
      `;

      const cv = root.querySelector('#bkCanvas');
      const ptOf = e => {
        const r = cv.getBoundingClientRect();
        return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height };
      };
      cv.addEventListener('pointerdown', e => {
        if (ended || ball.flying) return;
        e.preventDefault();
        if (!running) running = true;
        const p = ptOf(e);
        drag = { startX: p.x, startY: p.y, curX: p.x, curY: p.y };
        cv.setPointerCapture(e.pointerId);
      });
      cv.addEventListener('pointermove', e => {
        if (!drag) return;
        e.preventDefault();
        const p = ptOf(e);
        drag.curX = p.x; drag.curY = p.y;
      });
      const releaseShot = () => {
        if (!drag) return;
        const { vx, vy } = computeLaunch(drag);
        drag = null;
        if (Math.hypot(vx, vy) > 180) {
          ball.vx = vx; ball.vy = vy; ball.flying = true;
          playTone(390, 0.08, 'triangle', 0.13);
        }
      };
      cv.addEventListener('pointerup', releaseShot);
      cv.addEventListener('pointercancel', releaseShot);
      root.querySelectorAll('[data-bk-lvl]').forEach(b => b.onclick = () => resetGame(b.dataset.bkLvl));
      root.querySelector('#bkRestartBtn').onclick = () => resetGame(levelKey);
    }

    resetGame(levelKey);
  }

  // =========================================================================
  // GAME 2: ⚽ 데블스 승부차기 축구 (3D 원근 골대 · 다이빙 골키퍼 · 타겟 조준)
  // =========================================================================
  function initSoccer(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (3골)', goal: 3, total: 5, keeperAcc: 0.34, reach: 64 },
      mid: { name: '중급 (4골)', goal: 4, total: 5, keeperAcc: 0.52, reach: 74 },
      hard: { name: '데스매치 (5골)', goal: 5, total: 5, keeperAcc: 0.68, reach: 82 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    let kicks = [], phase = 'aim', aimT = 0, powerPos = 0.5, powerDir = 1;
    let shot = null, keeper = { x: 320, y: 270, tx: 320, ty: 270, dive: 0 };
    let bannerMsg = '', bannerColor = '#f4dc8c', bannerLife = 0;
    let particles = [], ended = false, won = false, rafId = null, lastTime = 0;

    function cfg() { return LEVELS[levelKey]; }
    function goalCount() { return kicks.filter(k => k === 'goal').length; }

    function resetGame(key) {
      if (key) levelKey = key;
      kicks = []; phase = 'aim'; ended = false; won = false;
      shot = null; keeper = { x: 320, y: 278, tx: 320, ty: 278, dive: 0 };
      bannerMsg = ''; bannerLife = 0; particles = [];
      renderShell();
      if (!rafId) { lastTime = performance.now(); rafId = requestAnimationFrame(loop); }
    }

    function updateKickIcons() {
      const el = root.querySelector('#scKicks');
      if (!el) return;
      const tot = cfg().total;
      let html = '';
      for (let i = 0; i < tot; i++) {
        if (kicks[i] === 'goal') html += '⚽';
        else if (kicks[i] === 'miss') html += '❌';
        else html += '⚪';
      }
      el.textContent = `${html} (${goalCount()}/${cfg().goal}골)`;
    }

    function shootAt(tx, ty) {
      if (phase !== 'aim' || ended) return;
      // Clamp target inside goal frame (x: 110..530, y: 155..305)
      const gx = Math.max(108, Math.min(532, tx));
      const gy = Math.max(152, Math.min(308, ty));
      // Power sweet spot is center (0.5): slight spread if far from center
      const spread = Math.abs(powerPos - 0.5) * 48;
      const finalX = gx + (Math.random() - 0.5) * spread;
      const finalY = gy + (Math.random() - 0.5) * (spread * 0.5);

      // Keeper AI prediction
      const smart = Math.random() < cfg().keeperAcc;
      const ktx = smart ? finalX + (Math.random() - 0.5) * 58 : (140 + Math.random() * 360);
      const kty = smart ? Math.max(200, Math.min(295, finalY + 12)) : (220 + Math.random() * 75);
      keeper.tx = ktx; keeper.ty = kty;
      keeper.dive = ktx < 300 ? -1 : (ktx > 340 ? 1 : 0);

      shot = { sx: 320, sy: 545, tx: finalX, ty: finalY, t: 0, dur: 0.48, curve: (finalX - 320) * 0.18 };
      phase = 'flight';
      playTone(220, 0.08, 'triangle', 0.16);
    }

    function resolveShot() {
      const inGoal = shot.tx > 116 && shot.tx < 524 && shot.ty > 158 && shot.ty < 312;
      const distK = Math.hypot(shot.tx - keeper.x, shot.ty - (keeper.y - 12));
      const saved = distK < cfg().reach;

      if (inGoal && !saved) {
        kicks.push('goal');
        bannerMsg = '⚽ GOAL!! 환상적인 슛!'; bannerColor = '#45d9a5'; bannerLife = 1.1;
        playTone(740, 0.1, 'sine', 0.15);
        setTimeout(() => playTone(988, 0.16, 'sine', 0.16), 90);
        for (let i = 0; i < 24; i++) {
          particles.push({ x: shot.tx, y: shot.ty, vx: (Math.random() - 0.5) * 320, vy: -80 - Math.random() * 200, life: 1, color: i % 2 ? '#f4dc8c' : '#45d9a5' });
        }
      } else {
        kicks.push('miss');
        bannerMsg = saved ? '🧤 슈퍼 세이브! 키퍼에게 막혔습니다' : '💥 골대를 벗어났습니다!';
        bannerColor = '#ff7b8b'; bannerLife = 1.1;
        playTone(170, 0.2, 'sawtooth', 0.13);
      }
      updateKickIcons();
      phase = 'result';

      setTimeout(() => {
        const g = goalCount();
        const rem = cfg().total - kicks.length;
        if (g >= cfg().goal || g + rem < cfg().goal || kicks.length >= cfg().total) {
          ended = true; won = g >= cfg().goal;
          if (won) playWinFanfare();
          const box = root.querySelector('#scResult');
          if (box) {
            box.innerHTML = `
              <div style="text-align:center; padding:14px; background:${won ? 'var(--gold-dim)' : 'rgba(217,72,88,0.16)'}; border:1px solid ${won ? 'var(--border-strong)' : 'rgba(217,72,88,0.45)'}; border-radius:12px; margin-top:12px;">
                <div style="font-size:17px; font-weight:900; color:${won ? 'var(--gold-light)' : '#ff9ca7'};">
                  ${won ? `🏆 승부차기 승리! (${g}/${cfg().total}골)` : `😢 아쉽습니다! (${g}/${cfg().goal}골 달성 실패)`}
                </div>
                ${won ? buildAwardBar(`승부차기 축구 ${cfg().name} 승리`) : ''}
                <button class="btn btn-primary btn-sm" id="scRetry" style="margin-top:10px;">다시 도전</button>
              </div>
            `;
            box.querySelector('#scRetry').onclick = () => resetGame(levelKey);
            bindAwardButtons(box);
          }
        } else {
          shot = null;
          keeper = { x: 320, y: 278, tx: 320, ty: 278, dive: 0 };
          phase = 'aim';
        }
      }, 950);
    }

    function loop(now) {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;
      if (!root.isConnected) { rafId = null; return; }
      if (!isPanelVisible(root)) { rafId = requestAnimationFrame(loop); return; }

      const cv = root.querySelector('#scCanvas');
      if (!cv) { rafId = requestAnimationFrame(loop); return; }
      const c = cv.getContext('2d');
      const W = cv.width, H = cv.height;

      aimT += dt;
      if (phase === 'aim') {
        keeper.x = 320 + Math.sin(aimT * 2.4) * 55;
        keeper.y = 278;
        powerPos += powerDir * dt * 1.45;
        if (powerPos >= 1) { powerPos = 1; powerDir = -1; }
        if (powerPos <= 0) { powerPos = 0; powerDir = 1; }
      } else if (phase === 'flight' && shot) {
        shot.t += dt / shot.dur;
        keeper.x += (keeper.tx - keeper.x) * Math.min(1, dt * 8.5);
        keeper.y += (keeper.ty - keeper.y) * Math.min(1, dt * 8.5);
        if (shot.t >= 1) {
          shot.t = 1;
          resolveShot();
        }
      }
      if (bannerLife > 0) bannerLife = Math.max(0, bannerLife - dt);

      // --- DRAW NIGHT STADIUM ---
      const sky = c.createLinearGradient(0, 0, 0, 320);
      sky.addColorStop(0, '#070b18'); sky.addColorStop(1, '#14213d');
      c.fillStyle = sky; c.fillRect(0, 0, W, 320);

      // Stadium stands & lights
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.fillRect(0, 120, W, 195);
      [110, 530].forEach(lx => {
        const lg = c.createRadialGradient(lx, 55, 6, lx, 55, 110);
        lg.addColorStop(0, 'rgba(255,248,210,0.75)'); lg.addColorStop(1, 'rgba(255,248,210,0)');
        c.fillStyle = lg; c.beginPath(); c.arc(lx, 55, 110, 0, Math.PI * 2); c.fill();
      });

      // Pitch grass with stripes
      const grass = c.createLinearGradient(0, 315, 0, H);
      grass.addColorStop(0, '#135c36'); grass.addColorStop(1, '#0b3d22');
      c.fillStyle = grass; c.fillRect(0, 315, W, H - 315);
      c.fillStyle = 'rgba(255,255,255,0.04)';
      for (let y = 325; y < H; y += 52) c.fillRect(0, y, W, 26);

      // Penalty box lines
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(40, 315); c.lineTo(W - 40, 315); c.stroke();
      c.beginPath(); c.moveTo(95, 315); c.lineTo(40, 495); c.lineTo(W - 40, 495); c.lineTo(W - 95, 315); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(320, 545, 5, 0, Math.PI * 2); c.fill();

      // Goal net & frame
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.fillRect(110, 152, 420, 163);
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1.5;
      for (let x = 130; x < 530; x += 26) { c.beginPath(); c.moveTo(x, 152); c.lineTo(x, 315); c.stroke(); }
      for (let y = 172; y < 315; y += 24) { c.beginPath(); c.moveTo(110, y); c.lineTo(530, y); c.stroke(); }
      c.strokeStyle = '#f8fafc'; c.lineWidth = 10; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(110, 315); c.lineTo(110, 152); c.lineTo(530, 152); c.lineTo(530, 315); c.stroke();

      // Target zone hints while aiming
      if (phase === 'aim' && !ended) {
        [[165, 195], [475, 195], [165, 275], [475, 275]].forEach(([tx, ty]) => {
          c.strokeStyle = 'rgba(244,220,140,0.38)'; c.lineWidth = 2; c.setLineDash([5, 5]);
          c.beginPath(); c.arc(tx, ty, 22, 0, Math.PI * 2); c.stroke();
          c.setLineDash([]);
        });
      }

      // Goalkeeper
      c.save();
      c.translate(keeper.x, keeper.y);
      if (phase !== 'aim' && keeper.dive !== 0) c.rotate(keeper.dive * 0.75);
      // Shadow
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath(); c.ellipse(0, 36, 30, 8, 0, 0, Math.PI * 2); c.fill();
      // Jersey
      c.fillStyle = '#facc15';
      c.beginPath(); c.roundRect(-20, -24, 40, 44, 10); c.fill();
      // Arms & gloves
      c.strokeStyle = '#facc15'; c.lineWidth = 12; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-18, -14); c.lineTo(-44, -26); c.stroke();
      c.beginPath(); c.moveTo(18, -14); c.lineTo(44, -26); c.stroke();
      c.fillStyle = '#ff4d6d';
      c.beginPath(); c.arc(-47, -28, 10, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(47, -28, 10, 0, Math.PI * 2); c.fill();
      // Legs
      c.strokeStyle = '#111827'; c.lineWidth = 11;
      c.beginPath(); c.moveTo(-10, 18); c.lineTo(-14, 38); c.stroke();
      c.beginPath(); c.moveTo(10, 18); c.lineTo(14, 38); c.stroke();
      // Head
      c.fillStyle = '#ffe0bd';
      c.beginPath(); c.arc(0, -38, 15, 0, Math.PI * 2); c.fill();
      c.restore();

      // Soccer ball
      let bx = 320, by = 545, br = 28;
      if (shot) {
        const u = shot.t;
        const arc = Math.sin(u * Math.PI) * 95;
        bx = shot.sx + (shot.tx - shot.sx) * u + Math.sin(u * Math.PI) * shot.curve;
        by = shot.sy + (shot.ty - shot.sy) * u - arc;
        br = 28 - u * 13;
      }
      c.save();
      c.translate(bx, by);
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath(); c.ellipse(0, br + 6, br * 0.9, br * 0.3, 0, 0, Math.PI * 2); c.fill();
      const bGrad = c.createRadialGradient(-br * 0.3, -br * 0.3, 2, 0, 0, br);
      bGrad.addColorStop(0, '#ffffff'); bGrad.addColorStop(1, '#cbd5e1');
      c.fillStyle = bGrad;
      c.beginPath(); c.arc(0, 0, br, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#111827';
      c.beginPath(); c.arc(0, 0, br * 0.36, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#111827'; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, br, 0, Math.PI * 2); c.stroke();
      c.restore();

      // Precision power gauge at bottom
      if (!ended) {
        const gx = 120, gy = 602, gw = 400, gh = 16;
        c.fillStyle = 'rgba(0,0,0,0.55)';
        c.beginPath(); c.roundRect(gx, gy, gw, gh, 8); c.fill();
        // Green sweet spot in middle
        c.fillStyle = '#45d9a5';
        c.fillRect(gx + gw * 0.36, gy + 2, gw * 0.28, gh - 4);
        // Marker
        const mx = gx + powerPos * gw;
        c.fillStyle = '#fff';
        c.beginPath(); c.roundRect(mx - 5, gy - 4, 10, gh + 8, 4); c.fill();
      }

      // Particles & Banner
      particles = particles.filter(p => p.life > 0);
      particles.forEach(p => {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt * 1.8;
        c.globalAlpha = Math.max(0, p.life); c.fillStyle = p.color;
        c.beginPath(); c.arc(p.x, p.y, 5, 0, Math.PI * 2); c.fill();
      });
      c.globalAlpha = 1;

      if (bannerLife > 0) {
        c.fillStyle = 'rgba(8,11,20,0.78)';
        c.beginPath(); c.roundRect(80, 62, W - 160, 56, 14); c.fill();
        c.fillStyle = bannerColor; c.font = '900 28px sans-serif'; c.textAlign = 'center';
        c.fillText(bannerMsg, W / 2, 100);
      } else if (phase === 'aim' && !ended) {
        c.fillStyle = 'rgba(244,220,140,0.9)'; c.font = '800 22px sans-serif'; c.textAlign = 'center';
        c.fillText('👆 골대 안 원하는 구석을 터치해서 슛!', W / 2, 105);
      }

      rafId = requestAnimationFrame(loop);
    }

    function renderShell() {
      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${cfg().name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-sc-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          ${lvlUi}
          <div id="scKicks" style="font-size:14px; font-weight:900; color:var(--gold-light);"></div>
        </div>
        <div style="font-size:12.5px; color:var(--muted); margin-bottom:8px; text-align:center;">
          아래 게이지가 <strong style="color:#45d9a5;">초록 구간</strong>일 때 골대 구석을 터치하면 정확도가 올라갑니다!
        </div>
        <div style="display:flex; flex-direction:column; align-items:center;">
          <canvas id="scCanvas" width="640" height="640" style="width:100%; max-width:366px; height:auto; border-radius:14px; border:1.5px solid var(--border-strong); touch-action:none; cursor:crosshair; box-shadow:0 12px 28px rgba(0,0,0,0.55);"></canvas>
          <div style="display:flex; gap:8px; margin-top:10px;">
            <button class="btn btn-sm" id="scRestartBtn">🔄 다시 시작</button>
          </div>
          <div id="scResult" style="width:100%; max-width:366px;"></div>
        </div>
      `;
      updateKickIcons();
      const cv = root.querySelector('#scCanvas');
      cv.addEventListener('pointerdown', e => {
        if (phase !== 'aim' || ended) return;
        e.preventDefault();
        const r = cv.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * cv.width;
        const y = ((e.clientY - r.top) / r.height) * cv.height;
        shootAt(x, y);
      });
      root.querySelectorAll('[data-sc-lvl]').forEach(b => b.onclick = () => resetGame(b.dataset.scLvl));
      root.querySelector('#scRestartBtn').onclick = () => resetGame(levelKey);
    }

    resetGame(levelKey);
  }

  // =========================================================================
  // GAME 3: 🎳 네온 볼링 (10핀 리얼 물리 충돌 · 3프레임 스코어링 · 스핀 조준)
  // =========================================================================
  function initBowling(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (20점)', goal: 20, aimSpeed: 1.8 },
      mid: { name: '중급 (30점)', goal: 30, aimSpeed: 2.5 },
      hard: { name: '데스매치 (42점)', goal: 42, aimSpeed: 3.3 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    const LANE_L = 125, LANE_R = 435, LANE_CX = 280;
    let frame = 1, rollInFrame = 1, frameRolls = [[], [], []], totalScore = 0;
    let phase = 'pos', aimAngle = 0, aimDir = 1, ended = false, won = false;
    let ball = { x: LANE_CX, y: 585, vx: 0, vy: 0, r: 22 };
    let pins = [], banner = '', bannerLife = 0, rollTimer = 0, rafId = null, lastTime = 0;

    function cfg() { return LEVELS[levelKey]; }

    function setupPins() {
      pins = [];
      const startY = 175, rowGap = 34, colGap = 40;
      for (let row = 0; row < 4; row++) {
        const y = startY - row * rowGap;
        const startX = LANE_CX - (row * colGap) / 2;
        for (let i = 0; i <= row; i++) {
          pins.push({ x: startX + i * colGap, y, vx: 0, vy: 0, r: 12, down: false, cleared: false });
        }
      }
    }

    function computeScore() {
      let s = 0;
      const flat = [];
      frameRolls.forEach(fr => fr.forEach(v => flat.push(v)));
      let idx = 0;
      for (let f = 0; f < 3; f++) {
        const fr = frameRolls[f];
        if (!fr.length) break;
        if (fr[0] === 10) { // Strike
          s += 10 + (flat[idx + 1] || 0) + (flat[idx + 2] || 0);
          idx += 1;
        } else if (fr.length >= 2 && fr[0] + fr[1] === 10) { // Spare
          s += 10 + (flat[idx + 2] || 0);
          idx += 2;
        } else {
          s += (fr[0] || 0) + (fr[1] || 0);
          idx += fr.length;
        }
      }
      totalScore = s;
      const el = root.querySelector('#bwScore');
      if (el) el.textContent = `${totalScore} / ${cfg().goal}점`;
    }

    function updateScoreStrip() {
      const strip = root.querySelector('#bwFrames');
      if (!strip) return;
      strip.innerHTML = [0, 1, 2].map(i => {
        const fr = frameRolls[i];
        const r1 = fr[0] === undefined ? '-' : (fr[0] === 10 ? 'X' : fr[0]);
        const r2 = fr[1] === undefined ? (fr[0] === 10 ? '' : '-') : (fr[0] + fr[1] === 10 ? '/' : fr[1]);
        const active = (frame - 1 === i && !ended) ? 'border-color:#f4dc8c; background:rgba(212,175,55,0.16);' : '';
        return `<div style="flex:1; padding:6px 8px; border-radius:8px; border:1px solid rgba(255,255,255,0.14); text-align:center; ${active}">
          <div style="font-size:10px; color:var(--muted);">${i + 1}F</div>
          <div style="font-size:15px; font-weight:900; color:#fff;">${r1} ${r2}</div>
        </div>`;
      }).join('');
    }

    function resetGame(key) {
      if (key) levelKey = key;
      frame = 1; rollInFrame = 1; frameRolls = [[], [], []]; totalScore = 0;
      phase = 'pos'; aimAngle = 0; aimDir = 1; ended = false; won = false;
      ball = { x: LANE_CX, y: 585, vx: 0, vy: 0, r: 22 };
      setupPins();
      renderShell();
      if (!rafId) { lastTime = performance.now(); rafId = requestAnimationFrame(loop); }
    }

    function launchBall() {
      if (phase !== 'pos' || ended) return;
      const speed = 760;
      ball.vx = Math.sin(aimAngle) * speed;
      ball.vy = -Math.cos(aimAngle) * speed;
      phase = 'rolling'; rollTimer = 0;
      playTone(190, 0.14, 'triangle', 0.14);
    }

    function endRoll() {
      const knocked = pins.filter(p => p.down && !p.cleared).length;
      pins.forEach(p => { if (p.down) p.cleared = true; });
      frameRolls[frame - 1].push(knocked);
      computeScore();
      updateScoreStrip();

      const standing = pins.filter(p => !p.cleared).length;
      if (rollInFrame === 1 && knocked === 10) {
        banner = '🔥 STRIKE!!'; bannerLife = 1.1;
        playTone(880, 0.14, 'sine', 0.16);
      } else if (rollInFrame === 2 && standing === 0) {
        banner = '✨ SPARE!!'; bannerLife = 1.1;
        playTone(740, 0.12, 'sine', 0.15);
      } else {
        banner = knocked > 0 ? `🎳 ${knocked}핀 쓰러뜨림!` : '💨 거터! 아쉽네요';
        bannerLife = 0.95;
      }

      const frameDone = (rollInFrame === 2) || (standing === 0);
      if (frameDone) {
        if (frame >= 3) {
          ended = true; won = totalScore >= cfg().goal;
          if (won) playWinFanfare();
          const box = root.querySelector('#bwResult');
          if (box) {
            box.innerHTML = `
              <div style="text-align:center; padding:14px; background:${won ? 'var(--gold-dim)' : 'rgba(217,72,88,0.16)'}; border:1px solid ${won ? 'var(--border-strong)' : 'rgba(217,72,88,0.45)'}; border-radius:12px; margin-top:12px;">
                <div style="font-size:17px; font-weight:900; color:${won ? 'var(--gold-light)' : '#ff9ca7'};">
                  ${won ? `🎳 볼링 ${cfg().name} 돌파! (최종 ${totalScore}점)` : `최종 ${totalScore}점 (목표 ${cfg().goal}점 미달)`}
                </div>
                ${won ? buildAwardBar(`네온 볼링 ${cfg().name} 클리어`) : ''}
                <button class="btn btn-primary btn-sm" id="bwRetry" style="margin-top:10px;">다시 도전</button>
              </div>
            `;
            box.querySelector('#bwRetry').onclick = () => resetGame(levelKey);
            bindAwardButtons(box);
          }
          return;
        }
        frame++; rollInFrame = 1;
        setupPins();
      } else {
        rollInFrame = 2;
      }
      ball = { x: LANE_CX, y: 585, vx: 0, vy: 0, r: 22 };
      phase = 'pos';
      updateScoreStrip();
    }

    function loop(now) {
      const dt = Math.min(0.03, (now - lastTime) / 1000);
      lastTime = now;
      if (!root.isConnected) { rafId = null; return; }
      if (!isPanelVisible(root)) { rafId = requestAnimationFrame(loop); return; }

      const cv = root.querySelector('#bwCanvas');
      if (!cv) { rafId = requestAnimationFrame(loop); return; }
      const c = cv.getContext('2d');
      const W = cv.width, H = cv.height;

      if (phase === 'pos' && !ended) {
        aimAngle += aimDir * cfg().aimSpeed * dt;
        if (aimAngle > 0.36) { aimAngle = 0.36; aimDir = -1; }
        if (aimAngle < -0.36) { aimAngle = -0.36; aimDir = 1; }
      } else if (phase === 'rolling') {
        rollTimer += dt;
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        // Gutter check
        if (ball.x - ball.r < LANE_L) { ball.x = LANE_L + ball.r * 0.4; ball.vx = 0; }
        if (ball.x + ball.r > LANE_R) { ball.x = LANE_R - ball.r * 0.4; ball.vx = 0; }

        // Ball-Pin collisions
        pins.forEach(p => {
          if (p.cleared) return;
          const dx = p.x - ball.x, dy = p.y - ball.y;
          const d = Math.hypot(dx, dy);
          if (d > 0 && d < ball.r + p.r) {
            const nx = dx / d, ny = dy / d;
            p.vx += nx * 520 + ball.vx * 0.45;
            p.vy += ny * 520 + ball.vy * 0.45;
            if (!p.down) { p.down = true; playTone(620 + Math.random() * 240, 0.05, 'triangle', 0.1); }
          }
        });

        // Pin-Pin collisions
        for (let i = 0; i < pins.length; i++) {
          const a = pins[i];
          if (a.cleared) continue;
          a.x += a.vx * dt; a.y += a.vy * dt;
          a.vx *= 0.94; a.vy *= 0.94;
          for (let j = i + 1; j < pins.length; j++) {
            const b = pins[j];
            if (b.cleared) continue;
            const dx = b.x - a.x, dy = b.y - a.y;
            const d = Math.hypot(dx, dy);
            if (d > 0 && d < a.r + b.r) {
              const nx = dx / d, ny = dy / d;
              const push = (a.r + b.r - d) * 0.5;
              a.x -= nx * push; a.y -= ny * push;
              b.x += nx * push; b.y += ny * push;
              const spd = Math.hypot(a.vx, a.vy) + Math.hypot(b.vx, b.vy);
              if (spd > 45) {
                b.vx += nx * spd * 0.48; b.vy += ny * spd * 0.48;
                a.vx -= nx * spd * 0.25; a.vy -= ny * spd * 0.25;
                if (!a.down) { a.down = true; playTone(740, 0.04, 'triangle', 0.08); }
                if (!b.down) { b.down = true; playTone(790, 0.04, 'triangle', 0.08); }
              }
            }
          }
        }

        if (ball.y < -40 || rollTimer > 1.85) {
          phase = 'settle';
          setTimeout(endRoll, 450);
        }
      }
      if (bannerLife > 0) bannerLife = Math.max(0, bannerLife - dt);

      // --- DRAW NEON BOWLING LANE ---
      c.fillStyle = '#070b15'; c.fillRect(0, 0, W, H);
      // Gutters
      c.fillStyle = '#0c1324';
      c.fillRect(LANE_L - 36, 40, 36, H - 60);
      c.fillRect(LANE_R, 40, 36, H - 60);
      // Neon gutter rails
      c.strokeStyle = '#38bdf8'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(LANE_L - 36, 40); c.lineTo(LANE_L - 36, H - 20); c.stroke();
      c.beginPath(); c.moveTo(LANE_R + 36, 40); c.lineTo(LANE_R + 36, H - 20); c.stroke();

      // Wood lane
      const wood = c.createLinearGradient(LANE_L, 0, LANE_R, 0);
      wood.addColorStop(0, '#c69352'); wood.addColorStop(0.5, '#e2b574'); wood.addColorStop(1, '#c69352');
      c.fillStyle = wood; c.fillRect(LANE_L, 40, LANE_R - LANE_L, H - 60);

      // Lane boards
      c.strokeStyle = 'rgba(110,65,20,0.16)'; c.lineWidth = 1.5;
      for (let x = LANE_L + 22; x < LANE_R; x += 22) {
        c.beginPath(); c.moveTo(x, 40); c.lineTo(x, H - 20); c.stroke();
      }
      // Foul line
      c.fillStyle = '#d94858'; c.fillRect(LANE_L, 535, LANE_R - LANE_L, 5);

      // Aiming arrows on lane
      c.fillStyle = 'rgba(80,40,10,0.45)';
      [-80, -40, 0, 40, 80].forEach(ox => {
        c.beginPath(); c.moveTo(LANE_CX + ox, 390); c.lineTo(LANE_CX + ox - 8, 412); c.lineTo(LANE_CX + ox + 8, 412); c.closePath(); c.fill();
      });

      // Aim arrow while positioning
      if (phase === 'pos' && !ended) {
        const ax = ball.x + Math.sin(aimAngle) * 145;
        const ay = ball.y - Math.cos(aimAngle) * 145;
        c.strokeStyle = '#ff4d6d'; c.lineWidth = 6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(ball.x, ball.y - 24); c.lineTo(ax, ay); c.stroke();
        c.fillStyle = '#ff4d6d';
        c.beginPath(); c.arc(ax, ay, 8, 0, Math.PI * 2); c.fill();
      }

      // Pins
      pins.forEach(p => {
        if (p.cleared) return;
        c.save();
        c.translate(p.x, p.y);
        if (p.down) { c.globalAlpha = 0.55; c.rotate(1.1); }
        c.fillStyle = '#ffffff';
        c.beginPath(); c.arc(0, 0, p.r, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#e63946'; c.lineWidth = 3.5;
        c.beginPath(); c.arc(0, 0, p.r * 0.58, 0, Math.PI * 2); c.stroke();
        c.restore();
      });

      // Bowling Ball
      c.save();
      c.translate(ball.x, ball.y);
      const bGrad = c.createRadialGradient(-7, -7, 3, 0, 0, ball.r);
      bGrad.addColorStop(0, '#c084fc'); bGrad.addColorStop(0.55, '#6d28d9'); bGrad.addColorStop(1, '#2e1065');
      c.fillStyle = bGrad;
      c.beginPath(); c.arc(0, 0, ball.r, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#090d1a';
      [[-5, -5], [5, -5], [0, 4]].forEach(([hx, hy]) => { c.beginPath(); c.arc(hx, hy, 3.2, 0, Math.PI * 2); c.fill(); });
      c.restore();

      if (bannerLife > 0) {
        c.fillStyle = 'rgba(8,11,20,0.82)';
        c.beginPath(); c.roundRect(70, 260, W - 140, 62, 14); c.fill();
        c.fillStyle = '#f4dc8c'; c.font = '900 30px sans-serif'; c.textAlign = 'center';
        c.fillText(banner, W / 2, 302);
      }

      rafId = requestAnimationFrame(loop);
    }

    function renderShell() {
      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${cfg().name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-bw-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          ${lvlUi}
          <div style="font-size:14px; font-weight:900; color:var(--gold-light);">🎳 <span id="bwScore">${totalScore} / ${cfg().goal}점</span></div>
        </div>
        <div id="bwFrames" style="display:flex; gap:8px; max-width:356px; margin:0 auto 10px;"></div>
        <div style="display:flex; flex-direction:column; align-items:center;">
          <canvas id="bwCanvas" width="560" height="650" style="width:100%; max-width:356px; height:auto; border-radius:14px; border:1.5px solid var(--border-strong); touch-action:none; box-shadow:0 12px 28px rgba(0,0,0,0.55);"></canvas>
          <div style="display:grid; grid-template-columns:1fr 2fr 1fr; gap:8px; width:100%; max-width:356px; margin-top:10px;">
            <button class="btn" id="bwLeft" style="padding:14px 6px;">◀ 왼쪽</button>
            <button class="btn btn-primary" id="bwRoll" style="padding:14px 6px; font-size:16px;">🎳 굴리기!</button>
            <button class="btn" id="bwRight" style="padding:14px 6px;">오른쪽 ▶</button>
          </div>
          <div id="bwResult" style="width:100%; max-width:356px;"></div>
        </div>
      `;
      updateScoreStrip();
      const cv = root.querySelector('#bwCanvas');
      cv.addEventListener('pointermove', e => {
        if (phase !== 'pos' || e.buttons === 0) return;
        const r = cv.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * cv.width;
        ball.x = Math.max(LANE_L + 26, Math.min(LANE_R - 26, x));
      });
      cv.addEventListener('pointerdown', e => {
        if (phase !== 'pos') return;
        const r = cv.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * cv.width;
        const y = ((e.clientY - r.top) / r.height) * cv.height;
        if (y > 490) ball.x = Math.max(LANE_L + 26, Math.min(LANE_R - 26, x));
        else launchBall();
      });
      root.querySelector('#bwLeft').onclick = () => { if (phase === 'pos') ball.x = Math.max(LANE_L + 26, ball.x - 28); };
      root.querySelector('#bwRight').onclick = () => { if (phase === 'pos') ball.x = Math.min(LANE_R - 26, ball.x + 28); };
      root.querySelector('#bwRoll').onclick = launchBall;
      root.querySelectorAll('[data-bw-lvl]').forEach(b => b.onclick = () => resetGame(b.dataset.bwLvl));
    }

    resetGame(levelKey);
  }

  // =========================================================================
  // GAME 4: 🏎️ 터보 자동차 레이싱 (4차선 네온 하이웨이 · 니트로 부스트 · 3실드)
  // =========================================================================
  function initRacing(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (600m)', goal: 600, baseSpd: 360, spawnInt: 0.92 },
      mid: { name: '중급 (1,000m)', goal: 1000, baseSpd: 440, spawnInt: 0.72 },
      hard: { name: '데스매치 (1,500m)', goal: 1500, baseSpd: 520, spawnInt: 0.56 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    const LANES = [140, 235, 330, 425];
    const RIVAL_COLS = ['#38bdf8', '#45d9a5', '#c084fc', '#fb923c', '#f472b6'];
    let lane = 1, carX = LANES[1], dist = 0, lives = 3, nitro = 0, invuln = 0;
    let running = false, ended = false, won = false;
    let roadOff = 0, spawnT = 0, obstacles = [], boosts = [], sparks = [], rafId = null, lastTime = 0;

    function cfg() { return LEVELS[levelKey]; }

    function resetGame(key) {
      if (key) levelKey = key;
      lane = 1; carX = LANES[1]; dist = 0; lives = 3; nitro = 0; invuln = 0;
      running = false; ended = false; won = false;
      obstacles = []; boosts = []; sparks = []; spawnT = 0;
      renderShell();
      if (!rafId) { lastTime = performance.now(); rafId = requestAnimationFrame(loop); }
    }

    function moveLane(dir) {
      if (ended) return;
      if (!running) running = true;
      const next = Math.max(0, Math.min(3, lane + dir));
      if (next !== lane) { lane = next; playTone(dir < 0 ? 480 : 540, 0.04, 'triangle', 0.09); }
    }

    function finishRace(isWin) {
      ended = true; running = false; won = isWin;
      if (Math.floor(dist) > gameRecords.racingBest) { gameRecords.racingBest = Math.floor(dist); saveRecords(); }
      if (isWin) playWinFanfare(); else playTone(150, 0.28, 'sawtooth', 0.14);
      const box = root.querySelector('#rcResult');
      if (box) {
        box.innerHTML = `
          <div style="text-align:center; padding:14px; background:${isWin ? 'var(--gold-dim)' : 'rgba(217,72,88,0.16)'}; border:1px solid ${isWin ? 'var(--border-strong)' : 'rgba(217,72,88,0.45)'}; border-radius:12px; margin-top:12px;">
            <div style="font-size:17px; font-weight:900; color:${isWin ? 'var(--gold-light)' : '#ff9ca7'};">
              ${isWin ? `🏁 ${cfg().goal}m 완주 성공! 체커기 통과!` : `💥 엔진 정지! (${Math.floor(dist)}m / ${cfg().goal}m)`}
            </div>
            ${isWin ? buildAwardBar(`터보 레이싱 ${cfg().name} 완주`) : ''}
            <button class="btn btn-primary btn-sm" id="rcRetry" style="margin-top:10px;">다시 달리기</button>
          </div>
        `;
        box.querySelector('#rcRetry').onclick = () => resetGame(levelKey);
        bindAwardButtons(box);
      }
    }

    function drawRaceCar(c, x, y, col, isPlayer) {
      c.save(); c.translate(x, y);
      if (isPlayer && invuln > 0 && Math.floor(invuln * 14) % 2 === 0) c.globalAlpha = 0.4;
      // Shadow
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.beginPath(); c.roundRect(-27, -42, 54, 92, 14); c.fill();
      // Tires
      c.fillStyle = '#090d16';
      [[-29, -32], [21, -32], [-29, 18], [21, 18]].forEach(([tx, ty]) => c.fillRect(tx, ty, 8, 20));
      // Body
      const g = c.createLinearGradient(-24, -44, 24, 44);
      g.addColorStop(0, col); g.addColorStop(1, isPlayer ? '#9e1925' : '#1e293b');
      c.fillStyle = g;
      c.beginPath(); c.roundRect(-24, -44, 48, 88, 14); c.fill();
      c.strokeStyle = isPlayer ? '#ffd166' : 'rgba(255,255,255,0.35)'; c.lineWidth = 2.2; c.stroke();
      // Windshield
      c.fillStyle = 'rgba(10,18,34,0.82)';
      c.beginPath(); c.roundRect(-16, -20, 32, 22, 6); c.fill();
      // Nitro flames
      if (isPlayer && (nitro > 0 || running)) {
        const fl = nitro > 0 ? 34 + Math.random() * 16 : 12 + Math.random() * 6;
        c.fillStyle = nitro > 0 ? '#38bdf8' : '#fb923c';
        c.beginPath(); c.moveTo(-10, 44); c.lineTo(0, 44 + fl); c.lineTo(10, 44); c.closePath(); c.fill();
      }
      c.restore();
    }

    function loop(now) {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;
      if (!root.isConnected) { rafId = null; return; }
      if (!isPanelVisible(root)) { rafId = requestAnimationFrame(loop); return; }

      const cv = root.querySelector('#rcCanvas');
      if (!cv) { rafId = requestAnimationFrame(loop); return; }
      const c = cv.getContext('2d');
      const W = cv.width, H = cv.height;

      carX += (LANES[lane] - carX) * Math.min(1, dt * 16);
      if (invuln > 0) invuln = Math.max(0, invuln - dt);
      if (nitro > 0) nitro = Math.max(0, nitro - dt);

      const spd = running && !ended ? (cfg().baseSpd + (dist / cfg().goal) * 140) * (nitro > 0 ? 1.55 : 1) : 0;
      if (running && !ended) {
        dist += spd * dt * 0.14;
        roadOff = (roadOff + spd * dt) % 64;
        spawnT += dt;
        if (spawnT >= cfg().spawnInt) {
          spawnT = 0;
          const pick = Math.floor(Math.random() * 4);
          obstacles.push({ lane: pick, x: LANES[pick], y: -60, spd: spd * (0.42 + Math.random() * 0.2), col: RIVAL_COLS[Math.floor(Math.random() * RIVAL_COLS.length)] });
          if (Math.random() < 0.22) {
            const bLane = (pick + 1 + Math.floor(Math.random() * 3)) % 4;
            boosts.push({ x: LANES[bLane], y: -120 });
          }
        }

        obstacles.forEach(o => { o.y += (spd - o.spd * 0.55) * dt; });
        obstacles = obstacles.filter(o => o.y < H + 80);
        boosts.forEach(b => { b.y += spd * dt; });
        boosts = boosts.filter(b => b.y < H + 50);

        // Nitro pickup
        for (let i = boosts.length - 1; i >= 0; i--) {
          if (Math.hypot(boosts[i].x - carX, boosts[i].y - 520) < 42) {
            boosts.splice(i, 1);
            nitro = 2.6;
            playTone(880, 0.12, 'sine', 0.14);
          }
        }
        // Crash check
        if (invuln <= 0 && nitro <= 0) {
          for (let i = obstacles.length - 1; i >= 0; i--) {
            if (Math.abs(obstacles[i].x - carX) < 40 && Math.abs(obstacles[i].y - 520) < 76) {
              obstacles.splice(i, 1);
              lives--; invuln = 1.4;
              playTone(160, 0.18, 'sawtooth', 0.15);
              for (let k = 0; k < 16; k++) sparks.push({ x: carX, y: 500, vx: (Math.random() - 0.5) * 280, vy: (Math.random() - 0.5) * 280, life: 0.7 });
              if (lives <= 0) finishRace(false);
              break;
            }
          }
        }

        const dEl = root.querySelector('#rcDist');
        const lEl = root.querySelector('#rcLives');
        if (dEl) dEl.textContent = `${Math.min(cfg().goal, Math.floor(dist))} / ${cfg().goal}m`;
        if (lEl) lEl.textContent = '🛡️'.repeat(Math.max(0, lives)) + '🖤'.repeat(Math.max(0, 3 - lives));
        if (dist >= cfg().goal) finishRace(true);
      }

      // --- DRAW NEON HIGHWAY ---
      c.fillStyle = '#070b15'; c.fillRect(0, 0, W, H);
      // Road asphalt
      c.fillStyle = '#121829'; c.fillRect(82, 0, 396, H);
      // Neon guardrails
      c.fillStyle = nitro > 0 ? '#38bdf8' : '#d4af37';
      c.fillRect(76, 0, 6, H); c.fillRect(478, 0, 6, H);
      // Lane dividers
      c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 4; c.setLineDash([32, 32]); c.lineDashOffset = -roadOff;
      [187, 282, 377].forEach(lx => { c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx, H); c.stroke(); });
      c.setLineDash([]);

      // Boost pads
      boosts.forEach(b => {
        c.fillStyle = 'rgba(56,189,248,0.25)';
        c.strokeStyle = '#38bdf8'; c.lineWidth = 3;
        c.beginPath(); c.arc(b.x, b.y, 22, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = '#fff'; c.font = '900 22px sans-serif'; c.textAlign = 'center';
        c.fillText('⚡', b.x, b.y + 8);
      });

      // Rival cars & Player car
      obstacles.forEach(o => drawRaceCar(c, o.x, o.y, o.col, false));
      drawRaceCar(c, carX, 520, '#e63946', true);

      // Sparks
      sparks = sparks.filter(s => s.life > 0);
      sparks.forEach(s => {
        s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 2;
        c.globalAlpha = Math.max(0, s.life); c.fillStyle = '#f4dc8c';
        c.beginPath(); c.arc(s.x, s.y, 4, 0, Math.PI * 2); c.fill();
      });
      c.globalAlpha = 1;

      // Progress bar at top
      const pct = Math.min(1, dist / cfg().goal);
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(92, 16, 376, 12);
      c.fillStyle = nitro > 0 ? '#38bdf8' : '#45d9a5'; c.fillRect(92, 16, 376 * pct, 12);
      if (nitro > 0) {
        c.fillStyle = '#38bdf8'; c.font = '900 24px sans-serif'; c.textAlign = 'center';
        c.fillText('⚡ NITRO 무적 부스트!', W / 2, 62);
      } else if (!running && !ended) {
        c.fillStyle = 'rgba(244,220,140,0.92)'; c.font = '900 24px sans-serif'; c.textAlign = 'center';
        c.fillText('◀ / ▶ 버튼을 눌러 출발하세요!', W / 2, 310);
      }

      rafId = requestAnimationFrame(loop);
    }

    function renderShell() {
      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${cfg().name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-rc-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          ${lvlUi}
          <div style="display:flex; gap:10px; font-size:13.5px; font-weight:900; color:var(--gold-light);">
            <span id="rcLives">🛡️🛡️🛡️</span>
            <span id="rcDist">0 / ${cfg().goal}m</span>
          </div>
        </div>
        <div style="display:flex; flex-direction:column; align-items:center;">
          <canvas id="rcCanvas" width="560" height="620" style="width:100%; max-width:356px; height:auto; border-radius:14px; border:1.5px solid var(--border-strong); touch-action:none; box-shadow:0 12px 28px rgba(0,0,0,0.55);"></canvas>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; width:100%; max-width:356px; margin-top:10px;">
            <button class="btn" id="rcLeft" style="padding:18px 8px; font-size:17px; border:2px solid #56ccf2; color:#9be7ff;">◀ 왼쪽 차선</button>
            <button class="btn btn-primary" id="rcRight" style="padding:18px 8px; font-size:17px;">오른쪽 차선 ▶</button>
          </div>
          <div id="rcResult" style="width:100%; max-width:356px;"></div>
        </div>
      `;
      root.querySelector('#rcLeft').addEventListener('pointerdown', e => { e.preventDefault(); moveLane(-1); });
      root.querySelector('#rcRight').addEventListener('pointerdown', e => { e.preventDefault(); moveLane(1); });
      const cv = root.querySelector('#rcCanvas');
      let swipeX = null;
      cv.addEventListener('pointerdown', e => { swipeX = e.clientX; if (!running && !ended) running = true; });
      cv.addEventListener('pointerup', e => {
        if (swipeX === null) return;
        const dx = e.clientX - swipeX;
        if (Math.abs(dx) > 22) moveLane(dx > 0 ? 1 : -1);
        swipeX = null;
      });
      root.querySelectorAll('[data-rc-lvl]').forEach(b => b.onclick = () => resetGame(b.dataset.rcLvl));
    }

    window.addEventListener('keydown', e => {
      if (!isPanelVisible(root)) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); moveLane(-1); }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); moveLane(1); }
    });

    resetGame(levelKey);
  }

  // =========================================================================
  // GAME 5: 🏅 미니 올림픽 3종 (100m 전력 질주 · 양궁 과녁 3발 · 멀리뛰기)
  // =========================================================================
  function initOlympics(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (180점 · 동메달)', goal: 180, aimSpd: 1.9, jumpSpd: 1.7 },
      mid: { name: '중급 (220점 · 은메달)', goal: 220, aimSpd: 2.5, jumpSpd: 2.2 },
      hard: { name: '데스매치 (255점 · 금메달)', goal: 255, aimSpd: 3.1, jumpSpd: 2.8 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    // ev: 0=100m sprint, 1=archery (3 arrows), 2=long jump, 3=podium
    let ev = 0, scores = [0, 0, 0], ended = false, won = false;
    // Event 1: Sprint
    let sprintDist = 0, sprintTime = 0, sprintStarted = false, lastFoot = '';
    // Event 2: Archery
    let arrows = [], archT = 0, archDone = false;
    // Event 3: Long jump
    let jumpPos = 0, jumpDir = 1, jumpAnim = 0, jumpDistM = 0, jumpDone = false;
    let rafId = null, lastTime = 0;

    function cfg() { return LEVELS[levelKey]; }
    function totalPts() { return scores[0] + scores[1] + scores[2]; }

    function resetGame(key) {
      if (key) levelKey = key;
      ev = 0; scores = [0, 0, 0]; ended = false; won = false;
      sprintDist = 0; sprintTime = 0; sprintStarted = false; lastFoot = '';
      arrows = []; archT = 0; archDone = false;
      jumpPos = 0; jumpDir = 1; jumpAnim = 0; jumpDistM = 0; jumpDone = false;
      renderShell();
      if (!rafId) { lastTime = performance.now(); rafId = requestAnimationFrame(loop); }
    }

    function tapFoot(foot) {
      if (ev !== 0) return;
      if (!sprintStarted) sprintStarted = true;
      const gain = (lastFoot && lastFoot !== foot) ? 4.6 : 2.1;
      lastFoot = foot;
      sprintDist = Math.min(100, sprintDist + gain);
      playTone(foot === 'L' ? 420 : 520, 0.04, 'triangle', 0.09);
      if (sprintDist >= 100) {
        // 8s = 100pts, 14s = 50pts
        const pts = Math.max(35, Math.min(100, Math.round(135 - sprintTime * 5.2)));
        scores[0] = pts;
        playTone(880, 0.14, 'sine', 0.15);
        ev = 1;
        renderShell();
      }
    }

    function shootArrow() {
      if (ev !== 1 || archDone) return;
      const cx = 280 + Math.sin(archT * cfg().aimSpd) * 140;
      const cy = 225 + Math.cos(archT * cfg().aimSpd * 1.35) * 95;
      const d = Math.hypot(cx - 280, cy - 225);
      const pts = Math.max(0, Math.round(34 * (1 - d / 160)));
      arrows.push({ x: cx, y: cy, pts });
      scores[1] = Math.min(100, arrows.reduce((a, b) => a + b.pts, 0));
      playTone(pts >= 28 ? 920 : 520, 0.1, 'sine', 0.14);
      if (arrows.length >= 3) {
        archDone = true;
        setTimeout(() => { ev = 2; renderShell(); }, 900);
      } else {
        const st = root.querySelector('#olStatus');
        if (st) st.textContent = `🏹 양궁 ${arrows.length}/3발 완료 (현재 ${scores[1]}점)`;
      }
    }

    function doJump() {
      if (ev !== 2 || jumpDone) return;
      jumpDone = true;
      // Sweet spot is 0.72..0.88
      const diff = Math.abs(jumpPos - 0.80);
      const accuracy = Math.max(0, 1 - diff * 2.1);
      jumpDistM = +(4.2 + accuracy * 4.8).toFixed(2);
      scores[2] = Math.max(25, Math.min(100, Math.round(accuracy * 100)));
      playTone(760, 0.14, 'sine', 0.15);
      setTimeout(() => {
        ev = 3; ended = true; won = totalPts() >= cfg().goal;
        if (won) playWinFanfare();
        renderShell();
      }, 1100);
    }

    function loop(now) {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;
      if (!root.isConnected) { rafId = null; return; }
      if (!isPanelVisible(root)) { rafId = requestAnimationFrame(loop); return; }

      const cv = root.querySelector('#olCanvas');
      if (!cv) { rafId = requestAnimationFrame(loop); return; }
      const c = cv.getContext('2d');
      const W = cv.width, H = cv.height;

      c.fillStyle = '#091022'; c.fillRect(0, 0, W, H);

      if (ev === 0) {
        if (sprintStarted) sprintTime += dt;
        // Track
        c.fillStyle = '#8b2635'; c.fillRect(0, 140, W, 220);
        c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 3;
        [140, 213, 286, 360].forEach(y => { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); });
        // Finish line
        c.fillStyle = '#fff'; c.fillRect(W - 55, 140, 12, 220);
        // Rival runner
        const rivalX = 45 + Math.min(1, sprintTime / 11.5) * (W - 105);
        c.font = '38px sans-serif'; c.textAlign = 'center';
        c.fillText('🏃', rivalX, 190);
        // Player runner
        const myX = 45 + (sprintDist / 100) * (W - 105);
        c.fillText('🏃‍♂️', myX, 265);
        // HUD
        c.fillStyle = '#f4dc8c'; c.font = '900 32px sans-serif';
        c.fillText(`1종목: 100m 질주 · ${Math.floor(sprintDist)}m`, W / 2, 72);
        c.fillStyle = '#8be4ff'; c.font = '800 22px sans-serif';
        c.fillText(`⏱ ${sprintTime.toFixed(2)}초  (왼발·오른발 번갈아 연타!)`, W / 2, 112);
      } else if (ev === 1) {
        if (!archDone) archT += dt;
        // Target rings
        const rings = [[155, '#f8fafc'], [122, '#1e293b'], [90, '#38bdf8'], [58, '#ef4444'], [26, '#facc15']];
        rings.forEach(([r, col]) => {
          c.fillStyle = col; c.beginPath(); c.arc(280, 225, r, 0, Math.PI * 2); c.fill();
        });
        // Shot arrows
        arrows.forEach(a => {
          c.fillStyle = '#090d1a'; c.beginPath(); c.arc(a.x, a.y, 7, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#45d9a5'; c.lineWidth = 3; c.stroke();
        });
        // Moving crosshair
        if (!archDone) {
          const cx = 280 + Math.sin(archT * cfg().aimSpd) * 140;
          const cy = 225 + Math.cos(archT * cfg().aimSpd * 1.35) * 95;
          c.strokeStyle = '#45d9a5'; c.lineWidth = 3.5;
          c.beginPath(); c.arc(cx, cy, 18, 0, Math.PI * 2); c.stroke();
          c.beginPath(); c.moveTo(cx - 26, cy); c.lineTo(cx + 26, cy); c.moveTo(cx, cy - 26); c.lineTo(cx, cy + 26); c.stroke();
        }
        c.fillStyle = '#f4dc8c'; c.font = '900 28px sans-serif'; c.textAlign = 'center';
        c.fillText(`2종목: 양궁 (${arrows.length}/3발) · ${scores[1]}점`, W / 2, 48);
      } else if (ev === 2) {
        if (!jumpDone) {
          jumpPos += jumpDir * cfg().jumpSpd * dt;
          if (jumpPos >= 1) { jumpPos = 1; jumpDir = -1; }
          if (jumpPos <= 0) { jumpPos = 0; jumpDir = 1; }
        } else {
          jumpAnim = Math.min(1, jumpAnim + dt * 1.4);
        }
        // Runway & Sandpit
        c.fillStyle = '#8b2635'; c.fillRect(0, 270, 200, 70);
        c.fillStyle = '#fff'; c.fillRect(195, 270, 10, 70);
        c.fillStyle = '#d4a359'; c.fillRect(205, 270, W - 205, 70);
        // Athlete leap
        const ax = jumpDone ? 185 + jumpAnim * (jumpDistM * 36) : 165;
        const ay = jumpDone ? 265 - Math.sin(jumpAnim * Math.PI) * 115 : 265;
        c.font = '44px sans-serif'; c.textAlign = 'center';
        c.fillText('🦘', ax, ay);
        // Power gauge
        c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.roundRect(60, 385, 440, 28, 10); c.fill();
        c.fillStyle = '#facc15'; c.fillRect(60 + 440 * 0.72, 385, 440 * 0.16, 28);
        const mx = 60 + jumpPos * 440;
        c.fillStyle = '#fff'; c.fillRect(mx - 5, 378, 10, 42);
        c.fillStyle = '#f4dc8c'; c.font = '900 28px sans-serif';
        c.fillText(jumpDone ? `기록: ${jumpDistM}m! (${scores[2]}점)` : '3종목: 멀리뛰기 · 황금 구간에서 점프!', W / 2, 72);
      } else {
        // Podium
        const tot = totalPts();
        const medal = tot >= 255 ? '🥇 금메달' : (tot >= 220 ? '🥈 은메달' : (tot >= 180 ? '🥉 동메달' : '🎖️ 완주'));
        c.fillStyle = '#f4dc8c'; c.font = '900 44px sans-serif'; c.textAlign = 'center';
        c.fillText(medal, W / 2, 130);
        c.fillStyle = '#fff'; c.font = '900 54px sans-serif';
        c.fillText(`${tot} / 300점`, W / 2, 210);
        c.fillStyle = '#9be7ff'; c.font = '700 22px sans-serif';
        c.fillText(`100m: ${scores[0]}점  ·  양궁: ${scores[1]}점  ·  멀리뛰기: ${scores[2]}점`, W / 2, 280);
      }

      rafId = requestAnimationFrame(loop);
    }

    function renderShell() {
      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${cfg().name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-ol-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      let ctrlHtml = '';
      if (ev === 0) {
        ctrlHtml = `<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; width:100%; max-width:356px; margin-top:10px;">
          <button class="btn" id="olFootL" style="padding:18px; font-size:17px; border:2px solid #56ccf2; color:#9be7ff;">🦶 왼발</button>
          <button class="btn btn-primary" id="olFootR" style="padding:18px; font-size:17px;">오른발 🦶</button>
        </div>`;
      } else if (ev === 1) {
        ctrlHtml = `<button class="btn btn-primary" id="olShoot" style="width:100%; max-width:356px; padding:18px; font-size:18px; margin-top:10px;">🏹 화살 발사!</button>`;
      } else if (ev === 2) {
        ctrlHtml = `<button class="btn btn-primary" id="olJump" style="width:100%; max-width:356px; padding:18px; font-size:18px; margin-top:10px;">⚡ 지금 점프!</button>`;
      } else {
        ctrlHtml = `
          <div style="width:100%; max-width:356px; text-align:center; padding:14px; background:${won ? 'var(--gold-dim)' : 'rgba(217,72,88,0.16)'}; border:1px solid ${won ? 'var(--border-strong)' : 'rgba(217,72,88,0.45)'}; border-radius:12px; margin-top:12px;">
            <div style="font-size:17px; font-weight:900; color:${won ? 'var(--gold-light)' : '#ff9ca7'};">
              ${won ? `🏅 미니 올림픽 메달 획득! (총 ${totalPts()}점)` : `총 ${totalPts()}점 (목표 ${cfg().goal}점 미달)`}
            </div>
            ${won ? buildAwardBar(`미니 올림픽 ${cfg().name} 클리어`) : ''}
            <button class="btn btn-primary btn-sm" id="olRetry" style="margin-top:10px;">다시 도전</button>
          </div>
        `;
      }

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          ${lvlUi}
          <div id="olStatus" style="font-size:13.5px; font-weight:900; color:var(--gold-light);">총점 ${totalPts()} / 목표 ${cfg().goal}점</div>
        </div>
        <div style="display:flex; flex-direction:column; align-items:center;">
          <canvas id="olCanvas" width="560" height="440" style="width:100%; max-width:356px; height:auto; border-radius:14px; border:1.5px solid var(--border-strong); touch-action:none; box-shadow:0 12px 28px rgba(0,0,0,0.55);"></canvas>
          ${ctrlHtml}
        </div>
      `;

      root.querySelectorAll('[data-ol-lvl]').forEach(b => b.onclick = () => resetGame(b.dataset.olLvl));
      if (root.querySelector('#olFootL')) root.querySelector('#olFootL').addEventListener('pointerdown', e => { e.preventDefault(); tapFoot('L'); });
      if (root.querySelector('#olFootR')) root.querySelector('#olFootR').addEventListener('pointerdown', e => { e.preventDefault(); tapFoot('R'); });
      if (root.querySelector('#olShoot')) root.querySelector('#olShoot').addEventListener('pointerdown', e => { e.preventDefault(); shootArrow(); });
      if (root.querySelector('#olJump')) root.querySelector('#olJump').addEventListener('pointerdown', e => { e.preventDefault(); doJump(); });
      if (root.querySelector('#olRetry')) root.querySelector('#olRetry').onclick = () => resetGame(levelKey);
      bindAwardButtons(root);
    }

    resetGame(levelKey);
  }

  // =========================================================================
  // GAME 6: 🌈 데블스 컬러링크 (6×6 초급 · 7×7 중급 · 8×8 데스매치)
  // =========================================================================
  function initColorLink(root, lockedDiff = '') {
    const PALETTE = ['#ff5268', '#38bdf8', '#45d9a5', '#f4d25c', '#c084fc', '#fb923c', '#f472b6', '#2dd4bf'];
    const LEVELS = { easy: '초급 (6×6)', mid: '중급 (7×7)', hard: '데스매치 (8×8)' };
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
    let puzzleIdx = 0, size = 6, endpoints = [], epMap = {}, paths = {}, draggingColor = -1, won = false;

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
      const rot = Math.floor(Math.random() * 4), flip = Math.random() < 0.5;
      endpoints = base.pairs.map((p, i) => ({
        color: i, a: transformPt(p[0][0], p[0][1], size, rot, flip), b: transformPt(p[1][0], p[1][1], size, rot, flip)
      }));
      epMap = {}; paths = {};
      endpoints.forEach(ep => { epMap[`${ep.a[0]},${ep.a[1]}`] = ep.color; epMap[`${ep.b[0]},${ep.b[1]}`] = ep.color; paths[ep.color] = []; });
      draggingColor = -1; won = false;
      renderShell(); drawBoard();
    }

    function sameCell(a, b) { return a && b && a[0] === b[0] && a[1] === b[1]; }
    function isAdj(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1; }
    function isColorConnected(ci) {
      const p = paths[ci]; if (!p || p.length < 2) return false;
      const ep = endpoints[ci];
      return (sameCell(p[0], ep.a) && sameCell(p[p.length - 1], ep.b)) || (sameCell(p[0], ep.b) && sameCell(p[p.length - 1], ep.a));
    }
    function countFilledCells() {
      const seen = new Set();
      endpoints.forEach(ep => { seen.add(`${ep.a[0]},${ep.a[1]}`); seen.add(`${ep.b[0]},${ep.b[1]}`); });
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
        } else if (!won) { winBox.dataset.shown = ''; winBox.innerHTML = ''; }
      }
    }

    function checkWin() {
      if (endpoints.every(ep => isColorConnected(ep.color)) && countFilledCells() === size * size && !won) {
        won = true; draggingColor = -1; playWinFanfare();
      }
      updateStatus();
    }

    function getCellFromPointer(cv, e) {
      const rect = cv.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * cv.width;
      const y = ((e.clientY - rect.top) / rect.height) * cv.height;
      const pad = 16, cell = (cv.width - pad * 2) / size;
      const c = Math.floor((x - pad) / cell), r = Math.floor((y - pad) / cell);
      return (r >= 0 && r < size && c >= 0 && c < size) ? [r, c] : null;
    }

    function drawBoard() {
      const cv = root.querySelector('#clCanvas'); if (!cv) return;
      const ctx = cv.getContext('2d');
      const W = cv.width, pad = 16, cell = (W - pad * 2) / size;
      ctx.fillStyle = '#070b15'; ctx.fillRect(0, 0, W, W);

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const x = pad + c * cell, y = pad + r * cell;
          const owner = findCellOwner(r, c);
          ctx.fillStyle = owner ? `${PALETTE[owner.color]}22` : '#0f1629';
          ctx.strokeStyle = 'rgba(212,175,55,0.2)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.roundRect(x + 2.5, y + 2.5, cell - 5, cell - 5, 8); ctx.fill(); ctx.stroke();
        }
      }
      endpoints.forEach(ep => {
        const p = paths[ep.color]; if (!p || p.length < 2) return;
        const col = PALETTE[ep.color];
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = col; ctx.lineWidth = cell * 0.34; ctx.shadowColor = col; ctx.shadowBlur = 14;
        ctx.beginPath();
        p.forEach(([r, c], i) => {
          const cx = pad + c * cell + cell / 2, cy = pad + r * cell + cell / 2;
          if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
        });
        ctx.stroke(); ctx.restore();
      });
      endpoints.forEach(ep => {
        const col = PALETTE[ep.color], connected = isColorConnected(ep.color);
        [ep.a, ep.b].forEach(([r, c]) => {
          const cx = pad + c * cell + cell / 2, cy = pad + r * cell + cell / 2;
          ctx.save();
          ctx.beginPath(); ctx.arc(cx, cy, cell * 0.32, 0, Math.PI * 2);
          ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = connected ? 18 : 8; ctx.fill();
          ctx.lineWidth = connected ? 3.5 : 2; ctx.strokeStyle = '#fff'; ctx.stroke();
          if (connected) {
            ctx.shadowBlur = 0; ctx.fillStyle = '#080b14';
            ctx.font = `900 ${Math.round(cell * 0.28)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('✓', cx, cy + 1);
          }
          ctx.restore();
        });
      });
    }

    function renderShell() {
      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${LEVELS[levelKey]}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-cl-lvl="${k}">${v}</button>`).join('')}</div>`;
      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          ${lvlUi}
          <div id="clStat" style="font-size:13px; font-weight:800; color:var(--gold-light);">연결 0/${endpoints.length} · 채움 0%</div>
        </div>
        <div id="clTip" style="font-size:12.5px; color:var(--muted); margin-bottom:10px; text-align:center;"></div>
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
      cv.addEventListener('pointerdown', e => {
        if (won) return; e.preventDefault(); cv.setPointerCapture(e.pointerId);
        const pt = getCellFromPointer(cv, e); if (!pt) return;
        const [r, c] = pt, key = `${r},${c}`;
        if (epMap[key] !== undefined) { draggingColor = epMap[key]; paths[draggingColor] = [[r, c]]; playTone(440 + draggingColor * 45, 0.05); drawBoard(); updateStatus(); return; }
        const owner = findCellOwner(r, c);
        if (owner) { draggingColor = owner.color; paths[owner.color] = paths[owner.color].slice(0, owner.idx + 1); drawBoard(); updateStatus(); }
      });
      cv.addEventListener('pointermove', e => {
        if (won || draggingColor < 0) return; e.preventDefault();
        const pt = getCellFromPointer(cv, e); if (!pt) return;
        const p = paths[draggingColor]; if (!p || !p.length) return;
        const last = p[p.length - 1]; if (sameCell(last, pt)) return;
        if (isColorConnected(draggingColor)) {
          if (p.length >= 2 && sameCell(p[p.length - 2], pt)) { p.pop(); drawBoard(); updateStatus(); }
          return;
        }
        if (!isAdj(last, pt)) return;
        if (p.length >= 2 && sameCell(p[p.length - 2], pt)) { p.pop(); drawBoard(); updateStatus(); return; }
        const [r, c] = pt, key = `${r},${c}`;
        if (epMap[key] !== undefined && epMap[key] !== draggingColor) return;
        const selfIdx = p.findIndex(x => sameCell(x, pt));
        if (selfIdx >= 0) { paths[draggingColor] = p.slice(0, selfIdx + 1); drawBoard(); updateStatus(); return; }
        const owner = findCellOwner(r, c);
        if (owner && owner.color !== draggingColor) paths[owner.color] = paths[owner.color].slice(0, owner.idx);
        p.push(pt);
        playTone(isColorConnected(draggingColor) ? 760 : 360 + p.length * 12, 0.04);
        drawBoard(); checkWin();
      });
      const endDrag = () => { draggingColor = -1; };
      cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
      root.querySelectorAll('[data-cl-lvl]').forEach(b => b.onclick = () => loadPuzzle(b.dataset.clLvl, false));
      root.querySelector('#clClear').onclick = () => { endpoints.forEach(ep => { paths[ep.color] = []; }); won = false; updateStatus(); drawBoard(); };
      root.querySelector('#clNew').onclick = () => loadPuzzle(levelKey, true);
      updateStatus();
    }

    loadPuzzle(levelKey, false);
  }

  // =========================================================================
  // GAME 7: 🏃‍♂️ 무한의 계단 PRO (난이도 1단계 하향: 50층 · 100층 · 150층)
  // =========================================================================
  function initStairs(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (50층)', goal: 50 },
      mid: { name: '중급 (100층)', goal: 100 },
      hard: { name: '데스매치 (150층)', goal: 150 }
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

    muteBtn.onclick = () => { soundMuted = !soundMuted; muteBtn.textContent = soundMuted ? '🔇' : '🔊'; };
    root.querySelectorAll('[data-st-lvl]').forEach(btn => {
      btn.addEventListener('click', () => {
        levelKey = btn.dataset.stLvl;
        goalFloor = LEVELS[levelKey].goal;
        goalEl.textContent = goalFloor;
        root.querySelectorAll('[data-st-lvl]').forEach(x => x.classList.toggle('active', x.dataset.stLvl === levelKey));
        resetStairs();
      });
    });

    let stairs = [], idx = 0, dir = 1, running = false, dead = false, energy = 100;
    let camX = 0, camY = 0, jumpAnim = 0, fallY = 0, legFlip = 0;
    let particles = [], popups = [], stars = [], rafId = null, lastTime = 0;
    for (let i = 0; i < 40; i++) stars.push({ x: Math.random() * 720, y: Math.random() * 650, r: 1 + Math.random() * 2.2, tw: Math.random() * 6 });

    function generateMore(count) {
      let last = stairs[stairs.length - 1];
      let d = stairs.length > 1 ? (stairs[stairs.length - 1].x - stairs[stairs.length - 2].x) : 1;
      for (let k = 0; k < count; k++) {
        if (stairs.length <= 3) d = 1;
        else if (Math.random() < 0.34) d *= -1;
        last = { x: last.x + d, y: last.y + 1 };
        stairs.push(last);
      }
    }

    function resetStairs() {
      stairs = [{ x: 0, y: 0 }]; generateMore(260);
      idx = 0; dir = 1; running = false; dead = false; energy = 100;
      camX = 0; camY = 0; jumpAnim = 0; fallY = 0; legFlip = 0;
      particles = []; popups = [];
      scoreEl.textContent = '0'; energyEl.style.width = '100%'; overBox.innerHTML = '';
      if (!rafId) { lastTime = performance.now(); rafId = requestAnimationFrame(loop); }
    }

    function die(reason) {
      dead = true; running = false;
      const cleared = idx >= goalFloor;
      if (cleared) playWinFanfare(); else playTone(170, 0.22, 'sawtooth', 0.14);
      if (idx > gameRecords.stairsBest) { gameRecords.stairsBest = idx; bestEl.textContent = idx; saveRecords(); }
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
      if (dir !== next.x - cur.x) { die('발을 헛디뎠습니다!'); return; }

      idx++; legFlip = 1 - legFlip; jumpAnim = 1;
      energy = Math.min(100, energy + 10.5);
      scoreEl.textContent = idx;
      const notes = [523, 587, 659, 698, 784, 880, 988, 1046];
      playTone(notes[idx % notes.length], 0.06, 'triangle', 0.12);
      for (let i = 0; i < 7; i++) particles.push({ x: 360, y: 560, vx: (Math.random() - 0.5) * 9, vy: -2 - Math.random() * 6, life: 1, color: '#f4dc8c' });
      if (idx % 10 === 0) popups.push({ text: `${idx}층! 🔥`, y: 470, life: 1.2, color: '#45d9a5' });
      if (idx > gameRecords.stairsBest) { gameRecords.stairsBest = idx; bestEl.textContent = idx; saveRecords(); }
      if (idx >= goalFloor && activeMission && activeMission.g === 'stairs') { die(`🎉 목표 ${goalFloor}층 돌파!`); return; }
      if (idx === goalFloor) popups.push({ text: `🏆 ${goalFloor}층 목표 달성!`, y: 410, life: 1.8, color: '#f4dc8c' });
      if (idx > stairs.length - 60) generateMore(140);
    }

    function loop(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!root.isConnected) { rafId = null; return; }
      if (!isPanelVisible(root)) { rafId = requestAnimationFrame(loop); return; }

      if (running && !dead) {
        const drain = (13 + Math.min(22, idx * 0.14)) * dt;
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
        c.fillStyle = `rgba(244,220,140,${0.25 + 0.55 * Math.abs(Math.sin(s.tw))})`;
        c.beginPath(); c.arc(s.x, (s.y + camY * 14) % 720, s.r, 0, Math.PI * 2); c.fill();
      });

      const originX = 360, originY = 590, stepW = 92, stepH = 54;
      for (let i = Math.max(0, idx - 4); i < Math.min(stairs.length, idx + 13); i++) {
        const st = stairs[i], sx = originX + (st.x - camX) * stepW, sy = originY - (st.y - camY) * stepH;
        const isM = i > 0 && i % 10 === 0, isG = i === goalFloor;
        c.fillStyle = isG ? '#992233' : (isM ? '#1e6e53' : '#18223d');
        c.beginPath(); c.roundRect(sx - 44, sy + 12, 88, 22, 6); c.fill();
        c.fillStyle = isG ? '#ff4d6d' : (i === idx ? '#f4dc8c' : (isM ? '#45d9a5' : '#324473'));
        c.beginPath(); c.roundRect(sx - 44, sy, 88, 18, 6); c.fill();
        if (isM || isG) {
          c.fillStyle = '#fff'; c.font = '900 20px sans-serif'; c.textAlign = 'center';
          c.fillText(isG ? `GOAL ${i}` : `${i}F`, sx, sy - 8);
        }
      }

      const px = originX + (cur.x - camX) * stepW, py = originY - (cur.y - camY) * stepH - 26 + fallY;
      c.save(); c.translate(px, py - Math.sin(jumpAnim * Math.PI) * 22); c.scale(dir, 1);
      c.fillStyle = '#d94858'; c.beginPath(); c.moveTo(-8, -14); c.lineTo(-28, 8); c.lineTo(-10, 12); c.closePath(); c.fill();
      c.fillStyle = '#1d2948'; c.strokeStyle = '#f4dc8c'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(-13, -16, 26, 28, 8); c.fill(); c.stroke();
      c.fillStyle = '#ffe0bd'; c.beginPath(); c.arc(2, -28, 15, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#d4af37'; c.beginPath(); c.arc(1, -32, 15, Math.PI, Math.PI * 2); c.fill(); c.fillRect(0, -34, 22, 6);
      c.fillStyle = '#0b0e17'; c.beginPath(); c.arc(9, -27, 3, 0, Math.PI * 2); c.fill();
      c.restore();

      particles = particles.filter(p => p.life > 0);
      particles.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.35; p.life -= dt * 2.4; c.globalAlpha = Math.max(0, p.life); c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, 4.5, 0, Math.PI * 2); c.fill(); });
      c.globalAlpha = 1;
      popups = popups.filter(p => p.life > 0);
      popups.forEach(p => { p.y -= dt * 65; p.life -= dt; c.globalAlpha = Math.min(1, p.life); c.fillStyle = p.color; c.font = '900 34px sans-serif'; c.textAlign = 'center'; c.fillText(p.text, 360, p.y); });
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(255,255,255,0.12)'; c.font = '900 84px sans-serif'; c.textAlign = 'center'; c.fillText(`${idx}`, 360, 110);

      rafId = requestAnimationFrame(loop);
    }

    root.querySelector('#btnTurnClimb').addEventListener('pointerdown', e => { e.preventDefault(); step(true); });
    root.querySelector('#btnClimb').addEventListener('pointerdown', e => { e.preventDefault(); step(false); });
    window.addEventListener('keydown', e => {
      if (!isPanelVisible(root)) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); step(false); }
      else if (e.code === 'ShiftLeft' || e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); step(true); }
    });
    resetStairs();
  }

  // =========================================================================
  // GAME 8: 💣 데블스 지뢰찾기 (난이도 1단계 하향: 6×6·5지뢰 / 7×7·8지뢰 / 9×9·12지뢰)
  // =========================================================================
  function initMinesweeper(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (6×6 · 5지뢰)', size: 6, mines: 5 },
      mid: { name: '중급 (7×7 · 8지뢰)', size: 7, mines: 8 },
      hard: { name: '데스매치 (9×9 · 12지뢰)', size: 9, mines: 12 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';
    let size = 6, mineCount = 5, board = [], revealed = [], flagged = [];
    let started = false, ended = false, won = false, flagMode = false, seconds = 0, timerId = null;

    function reset(key) {
      if (key) levelKey = key;
      size = LEVELS[levelKey].size; mineCount = LEVELS[levelKey].mines;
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
        const r = Math.floor(Math.random() * size), c = Math.floor(Math.random() * size);
        if (board[r][c] === -1 || (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1)) continue;
        board[r][c] = -1; placed++;
      }
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
        if (board[r][c] === -1) continue;
        let cnt = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === -1) cnt++;
        }
        board[r][c] = cnt;
      }
    }

    function revealCell(r, c) {
      if (ended || revealed[r][c] || flagged[r][c]) return;
      if (!started) {
        started = true; placeMines(r, c);
        timerId = setInterval(() => { seconds++; const tEl = root.querySelector('#msTimer'); if (tEl) tEl.textContent = `${seconds}초`; }, 1000);
      }
      if (board[r][c] === -1) {
        ended = true; won = false; clearInterval(timerId);
        for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) if (board[i][j] === -1) revealed[i][j] = true;
        playTone(160, 0.25, 'sawtooth', 0.14); render(); return;
      }
      const q = [[r, c]]; revealed[r][c] = true;
      while (q.length) {
        const [cr, cc] = q.shift();
        if (board[cr][cc] === 0) {
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            const nr = cr + dr, nc = cc + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && !revealed[nr][nc] && !flagged[nr][nc]) {
              revealed[nr][nc] = true; if (board[nr][nc] === 0) q.push([nr, nc]);
            }
          }
        }
      }
      let safeOpen = 0;
      for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) if (revealed[i][j] && board[i][j] !== -1) safeOpen++;
      if (safeOpen === size * size - mineCount) {
        ended = true; won = true; clearInterval(timerId); gameRecords.mineWins++; saveRecords(); playWinFanfare();
      } else playTone(520, 0.04, 'triangle', 0.08);
      render();
    }

    const NUM_COLORS = ['', '#56ccf2', '#45d9a5', '#f26680', '#c084fc', '#f4d25c', '#38bdf8', '#fff', '#aaa'];
    function render() {
      const flagCnt = flagged.flat().filter(Boolean).length;
      const cellPx = size >= 9 ? 34 : (size >= 7 ? 42 : 48);
      let gridHtml = `<div style="display:grid; grid-template-columns:repeat(${size}, ${cellPx}px); gap:4px; justify-content:center; margin:14px auto;">`;
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
        const isRev = revealed[r][c], isFlag = flagged[r][c], val = board[r][c];
        const bg = isRev ? (val === -1 ? '#7f1d2a' : '#0b1020') : '#1c2642';
        const border = isRev ? 'rgba(255,255,255,0.08)' : 'rgba(212,175,55,0.35)';
        const text = isRev ? (val === -1 ? '💣' : (val > 0 ? val : '')) : (isFlag ? '🚩' : '');
        const color = isRev && val > 0 ? NUM_COLORS[val] : '#fff';
        gridHtml += `<button data-r="${r}" data-c="${c}" style="width:${cellPx}px; height:${cellPx}px; border-radius:7px; border:1px solid ${border}; background:${bg}; color:${color}; font-weight:900; font-size:${cellPx > 38 ? 17 : 14}px; cursor:pointer; padding:0;">${text}</button>`;
      }
      gridHtml += '</div>';

      const banner = ended ? (won
        ? `<div style="text-align:center; padding:12px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px; margin-top:10px;"><div style="font-weight:900; color:var(--gold-light); font-size:16px;">🎉 지뢰찾기 ${LEVELS[levelKey].name} 클리어! (${seconds}초)</div>${buildAwardBar(`지뢰찾기 ${LEVELS[levelKey].name} 클리어`)}</div>`
        : `<div style="text-align:center; color:#ff9ca7; font-weight:800; margin-top:8px;">💥 지뢰를 밟았습니다! 다시 도전해 보세요.</div>`) : '';

      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${LEVELS[levelKey].name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          ${lvlUi}
          <div style="display:flex; gap:12px; font-size:13px; color:var(--gold-light); font-weight:800;">
            <span>💣 ${mineCount - flagCnt}</span><span>⏱ <span id="msTimer">${seconds}초</span></span>
          </div>
        </div>
        <div style="display:flex; justify-content:center; gap:8px; margin-bottom:8px;">
          <button class="btn btn-sm ${!flagMode ? 'btn-primary' : ''}" id="msModeOpen">🔍 칸 열기</button>
          <button class="btn btn-sm ${flagMode ? 'btn-primary' : ''}" id="msModeFlag">🚩 깃발 꽂기</button>
          <button class="btn btn-sm" id="msReset">새 판</button>
        </div>
        ${gridHtml}${banner}
      `;
      root.querySelectorAll('[data-lvl]').forEach(b => b.onclick = () => reset(b.dataset.lvl));
      root.querySelector('#msModeOpen').onclick = () => { flagMode = false; render(); };
      root.querySelector('#msModeFlag').onclick = () => { flagMode = true; render(); };
      root.querySelector('#msReset').onclick = () => reset(levelKey);
      root.querySelectorAll('[data-r]').forEach(btn => {
        const r = parseInt(btn.dataset.r, 10), c = parseInt(btn.dataset.c, 10);
        btn.onclick = () => flagMode ? (!ended && !revealed[r][c] && (flagged[r][c] = !flagged[r][c], render())) : revealCell(r, c);
        btn.oncontextmenu = e => { e.preventDefault(); if (!ended && !revealed[r][c]) { flagged[r][c] = !flagged[r][c]; render(); } };
      });
      bindAwardButtons(root);
    }
    reset(levelKey);
  }

  // =========================================================================
  // GAME 9: 🧠 데블스 숫자야구 (3자리 8회 · 3자리 6회 · 4자리 8회)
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
      for (let i = 0; i < digits; i++) secret.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      history = []; input = []; ended = false; won = false; render();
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
      if (s === digits) { ended = true; won = true; playWinFanfare(); }
      else if (history.length >= tries) { ended = true; won = false; playTone(180, 0.22, 'sawtooth', 0.12); }
      else playTone(540 + s * 110, 0.07, 'triangle', 0.11);
      render();
    }

    function render() {
      const { digits, tries, name } = curCfg();
      const slotW = digits === 4 ? 52 : 58;
      const slots = Array.from({ length: digits }, (_, i) => `<div style="width:${slotW}px; height:64px; border-radius:12px; background:#0b1020; border:2px solid ${input[i] !== undefined ? '#f4dc8c' : 'rgba(255,255,255,0.16)'}; display:grid; place-items:center; font-size:28px; font-weight:900; color:#fff;">${input[i] !== undefined ? input[i] : ''}</div>`).join('');
      const pad = [1,2,3,4,5,6,7,8,9,0].map(n => `<button class="btn" data-num="${n}" ${input.includes(n) || ended ? 'disabled' : ''} style="padding:14px 0; font-size:18px; opacity:${input.includes(n) ? 0.35 : 1};">${n}</button>`).join('');
      const rows = history.map(h => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:9px 14px; background:var(--panel-2); border:1px solid rgba(255,255,255,0.08); border-radius:10px;">
          <span style="font-size:12px; color:var(--muted);">#${h.turn}</span>
          <strong style="font-size:18px; letter-spacing:0.18em; color:#fff;">${h.guess}</strong>
          <div style="display:flex; gap:6px;">
            ${h.s === 0 && h.b === 0 ? '<span style="padding:3px 9px; border-radius:999px; background:rgba(217,72,88,0.2); color:#ff9ca7; font-size:12px; font-weight:800;">OUT</span>'
              : `<span style="padding:3px 9px; border-radius:999px; background:rgba(212,175,55,0.22); color:#f4dc8c; font-size:12px; font-weight:800;">${h.s}S</span><span style="padding:3px 9px; border-radius:999px; background:rgba(86,204,242,0.2); color:#8be4ff; font-size:12px; font-weight:800;">${h.b}B</span>`}
          </div>
        </div>`).join('');

      const banner = ended ? (won
        ? `<div style="text-align:center; padding:14px; background:var(--gold-dim); border:1px solid var(--border-strong); border-radius:12px; margin-bottom:12px;"><div style="font-size:17px; font-weight:900; color:var(--gold-light);">🎯 ${history.length}번 만에 정답(${secret.join('')}) 추리 성공!</div>${buildAwardBar(`숫자야구 ${name} 클리어`)}<button class="btn btn-sm" id="bbReset" style="margin-top:10px;">새 문제</button></div>`
        : `<div style="text-align:center; padding:12px; background:rgba(217,72,88,0.16); border:1px solid rgba(217,72,88,0.45); border-radius:12px; margin-bottom:12px;"><div style="font-weight:900; color:#ff9ca7;">기회 소진! 비밀 숫자는 ${secret.join('')} 이었습니다.</div><button class="btn btn-primary btn-sm" id="bbReset" style="margin-top:8px;">다시 도전</button></div>`) : '';

      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-bb-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
          ${lvlUi}<div style="font-size:13px; font-weight:800; color:var(--gold-light);">남은 기회: ${tries - history.length} / ${tries}</div>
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
  // GAME MISSION SHARE CARD (Dad Studio — 9종 게임 + 난이도 선택 후 전송!)
  // =========================================================================
  function buildMissionShareCard() {
    return `
      <div class="card" style="margin-bottom:18px; border-color:var(--border-strong); background:linear-gradient(155deg, #161f38, #0f1526);">
        <div class="section-title">
          <span>🎯 오늘의 게임 미션 보내기 (왓츠앱 공유)</span>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" id="btnPasteGameMission">클립보드 붙여넣기</button>
            <button class="btn btn-primary btn-sm" id="btnFillGameMission">자동 채우기</button>
          </div>
        </div>
        <div class="field">
          <textarea id="gmRawPaste" rows="2" placeholder="게임 미션 텍스트(게임/난이도/질문/정답)를 붙여넣고 [자동 채우기]를 누르거나 아래에서 직접 고르세요."></textarea>
        </div>
        <div class="row-2 field">
          <div>
            <label>미션 게임 (9종)</label>
            <select id="gmGame">
              <option value="basketball">🏀 농구 자유투 (스위시 슛)</option>
              <option value="soccer">⚽ 승부차기 축구 (PK 대전)</option>
              <option value="bowling">🎳 네온 볼링 (3프레임)</option>
              <option value="racing">🏎️ 터보 자동차 레이싱</option>
              <option value="olympics">🏅 미니 올림픽 (3종 경기)</option>
              <option value="colorlink">🌈 컬러링크 (100% 연결)</option>
              <option value="stairs">🏃‍♂️ 무한의 계단 (50~150층)</option>
              <option value="mines">💣 지뢰찾기 (6×6~9×9)</option>
              <option value="baseball">🧠 숫자야구 (숫자 추리)</option>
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
      if (/농구|자유투|basket/i.test(txt)) selGame.value = 'basketball';
      else if (/축구|승부차기|soccer|pk/i.test(txt)) selGame.value = 'soccer';
      else if (/볼링|bowling/i.test(txt)) selGame.value = 'bowling';
      else if (/레이싱|자동차|racing/i.test(txt)) selGame.value = 'racing';
      else if (/올림픽|olympic/i.test(txt)) selGame.value = 'olympics';
      else if (/컬러\s*링크|color\s*link/i.test(txt)) selGame.value = 'colorlink';
      else if (/계단|stairs/i.test(txt)) selGame.value = 'stairs';
      else if (/야구|baseball/i.test(txt)) selGame.value = 'baseball';
      else if (/지뢰|mines/i.test(txt)) selGame.value = 'mines';
      syncDiffOptions();

      if (/데스매치|상급|어려움|hard|금메달|150\s*층/i.test(txt)) selDiff.value = 'hard';
      else if (/중급|보통|mid|은메달|100\s*층/i.test(txt)) selDiff.value = 'mid';
      else if (/초급|쉬움|easy|동메달|50\s*층/i.test(txt)) selDiff.value = 'easy';

      const qMatch = txt.match(/(?:질문|제목|에피소드|미션)\s*[:：]\s*(.+)/);
      if (qMatch) inpEp.value = qMatch[1].replace(/\*\*/g, '').trim();
      const aMatch = txt.match(/(?:정답|장소|비밀)\s*[:：]\s*(.+)/);
      if (aMatch) inpLoc.value = aMatch[1].replace(/\*\*/g, '').trim();
      if (typeof showToast === 'function') showToast('게임 미션 자동 채우기 완료!');
    }

    window.appasAutoFillGameMission = function (txt) { rawPaste.value = txt; parseGamePaste(txt); };
    container.querySelector('#btnFillGameMission').addEventListener('click', () => parseGamePaste(rawPaste.value));
    container.querySelector('#btnPasteGameMission').addEventListener('click', async () => {
      try {
        const clip = await navigator.clipboard.readText();
        if (!clip) { if (typeof showToast === 'function') showToast('클립보드가 비어 있습니다.'); return; }
        rawPaste.value = clip; parseGamePaste(clip);
      } catch (e) { if (typeof showToast === 'function') showToast('칸을 길게 눌러 붙여넣기 후 [자동 채우기]를 누르세요.'); }
    });

    function makeLinkAndMsg() {
      const g = selGame.value;
      const diff = selDiff.value || 'mid';
      const diffLabel = (GAME_DIFFS[g] && GAME_DIFFS[g][diff]) || diff;
      const ep = inpEp.value.trim() || '오늘의 비밀 미션';
      const loc = inpLoc.value.trim() || '글로리아 정문 앞';
      const names = {
        basketball: `🏀 농구 자유투 [${diffLabel}]를 클리어하면`,
        soccer: `⚽ 승부차기 축구 [${diffLabel}]에서 승리하면`,
        bowling: `🎳 네온 볼링 [${diffLabel}]을 돌파하면`,
        racing: `🏎️ 터보 자동차 레이싱 [${diffLabel}]에 성공하면`,
        olympics: `🏅 미니 올림픽 [${diffLabel}]에서 메달을 따면`,
        colorlink: `🌈 컬러링크 [${diffLabel}]를 100% 연결해 클리어하면`,
        stairs: `🏃‍♂️ 무한의 계단 [${diffLabel}]에 성공하면`,
        mines: `💣 지뢰찾기 [${diffLabel}]를 클리어하면`,
        baseball: `🧠 숫자야구 [${diffLabel}] 추리에 성공하면`
      };
      const params = appendPieceParams({ g, diff, ep, loc });
      const url = `${getPlayBaseUrl()}?${new URLSearchParams(params).toString()}`;
      const msg = `[아빠스플랜 : 오늘은 게임 미션이다!]\n질문: ${ep}\n난이도: ${diffLabel}\n\n${names[g]} 정답이 공개된다!\n아래 링크를 눌러 바로 도전해라 👇\n${url}`;
      return { url, msg };
    }

    container.querySelector('#btnShareGameWA').addEventListener('click', () => {
      window.open(`https://wa.me/?text=${encodeURIComponent(makeLinkAndMsg().msg)}`, '_blank');
    });
    container.querySelector('#btnCopyGameLink').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(makeLinkAndMsg().msg); if (typeof showToast === 'function') showToast('게임 미션 링크를 복사했습니다!'); } catch (e) {}
    });
    container.querySelector('#btnTestGameLink').addEventListener('click', () => {
      window.open(makeLinkAndMsg().url, '_blank');
    });
  }

  // =========================================================================
  // MOUNT GAME LOUNGE (9 Games!)
  // =========================================================================
  window.initAppasGames = function () {
    const lounge = document.getElementById('gamesLounge');
    if (!lounge) return;

    const INIT_MAP = {
      basketball: initBasketball,
      soccer: initSoccer,
      bowling: initBowling,
      racing: initRacing,
      olympics: initOlympics,
      colorlink: initColorLink,
      stairs: initStairs,
      mines: initMinesweeper,
      baseball: initBaseball
    };

    if (window.APPAS_KIDS_MODE && activeMission) {
      const g = INIT_MAP[activeMission.g] ? activeMission.g : 'basketball';
      const mDiff = activeDiff || '';
      const diffLabel = mDiff && GAME_DIFFS[g] ? GAME_DIFFS[g][mDiff] : '';
      const titles = {
        basketball: '🏀 농구 자유투 미션',
        soccer: '⚽ 승부차기 축구 미션',
        bowling: '🎳 네온 볼링 미션',
        racing: '🏎️ 터보 자동차 레이싱 미션',
        olympics: '🏅 미니 올림픽 미션',
        colorlink: '🌈 컬러링크 미션',
        stairs: '🏃‍♂️ 무한의 계단 미션',
        mines: '💣 지뢰찾기 미션',
        baseball: '🧠 숫자야구 미션'
      };
      lounge.innerHTML = `
        <div class="card" style="margin-bottom:14px; border-color:var(--border-strong); background:linear-gradient(145deg, rgba(212,175,55,0.16), #101626);">
          <div style="font-size:12px; font-weight:800; color:var(--gold-light); letter-spacing:0.08em;">◆ APPA'S PLAN · GAME MISSION ◆</div>
          <div style="font-size:18px; font-weight:900; color:#fff; margin:4px 0;">${esc(activeMission.ep || titles[g])}</div>
          <div style="font-size:13px; color:var(--muted);">${titles[g]}${diffLabel ? ` (${diffLabel})` : ''}을 클리어하면 숨겨진 비밀 정답이 공개됩니다!</div>
        </div>
        <div class="card"><div id="missionMount" class="game-subpanel active"></div></div>
      `;
      INIT_MAP[g](lounge.querySelector('#missionMount'), mDiff);
      return;
    }

    const shareCard = window.APPAS_KIDS_MODE ? '' : buildMissionShareCard();
    lounge.innerHTML = `
      ${shareCard}
      <div class="card">
        <div class="section-title">
          <span>🎮 아빠스플랜 미니게임 라운지 (9종)</span>
          <div class="pills" id="gameSwitchPills">
            <button class="pill active" data-game="basketball">🏀 농구</button>
            <button class="pill" data-game="soccer">⚽ 축구</button>
            <button class="pill" data-game="bowling">🎳 볼링</button>
            <button class="pill" data-game="racing">🏎️ 레이싱</button>
            <button class="pill" data-game="olympics">🏅 미니올림픽</button>
            <button class="pill" data-game="colorlink">🌈 컬러링크</button>
            <button class="pill" data-game="stairs">🏃‍♂️ 무한의 계단</button>
            <button class="pill" data-game="mines">💣 지뢰찾기</button>
            <button class="pill" data-game="baseball">🧠 숫자야구</button>
          </div>
        </div>
        <div id="game-basketball" class="game-subpanel active"></div>
        <div id="game-soccer" class="game-subpanel" style="display:none;"></div>
        <div id="game-bowling" class="game-subpanel" style="display:none;"></div>
        <div id="game-racing" class="game-subpanel" style="display:none;"></div>
        <div id="game-olympics" class="game-subpanel" style="display:none;"></div>
        <div id="game-colorlink" class="game-subpanel" style="display:none;"></div>
        <div id="game-stairs" class="game-subpanel" style="display:none;"></div>
        <div id="game-mines" class="game-subpanel" style="display:none;"></div>
        <div id="game-baseball" class="game-subpanel" style="display:none;"></div>
      </div>
    `;

    if (!window.APPAS_KIDS_MODE) bindMissionShareCard(lounge);
    Object.entries(INIT_MAP).forEach(([k, fn]) => fn(lounge.querySelector('#game-' + k)));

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
