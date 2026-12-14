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

  // =========================================================================
  // THREE.JS DYNAMIC LOADER (Real WebGL 3D Engine for Racing & Basketball)
  // =========================================================================
  let threeLoadPromise = null;
  function ensureThree() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (!threeLoadPromise) {
      threeLoadPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
        s.async = true;
        s.onload = () => window.THREE ? resolve(window.THREE) : reject(new Error('THREE unavailable'));
        s.onerror = () => reject(new Error('Failed to load Three.js'));
        document.head.appendChild(s);
      });
    }
    return threeLoadPromise;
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
  // GAME 1: 🏀 NBA CLUTCH 3D (Real Three.js WebGL 3D 아레나 농구 · 수비수 · 핫존 · ON FIRE)
  // =========================================================================
  function initBasketball(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (6점)', goal: 6, time: 45, moveAmp: 0, moveSpd: 0, defender: false, rimTol: 0.44 },
      mid: { name: '중급 (10점)', goal: 10, time: 45, moveAmp: 0.85, moveSpd: 1.35, defender: true, rimTol: 0.39 },
      hard: { name: '데스매치 (15점)', goal: 15, time: 45, moveAmp: 1.35, moveSpd: 2.0, defender: true, rimTol: 0.35 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';

    // Court spots (x, z) around the 3-point arc facing hoop at (0, 3.05, 0)
    const SPOTS = [
      { x: 0, z: 6.4, label: 'TOP OF KEY' },
      { x: -2.4, z: 5.8, label: 'LEFT WING' },
      { x: 2.4, z: 5.8, label: 'RIGHT WING' },
      { x: -3.5, z: 4.5, label: 'LEFT CORNER' },
      { x: 3.5, z: 4.5, label: 'RIGHT CORNER' }
    ];

    let score = 0, streak = 0, shots = 0, timeLeft = 45;
    let running = false, ended = false, won = false, buzzerWaiting = false;
    let spotIdx = 0, hotSpotIdx = 1, isMoneyball = false;
    let hoopT = 0, hoopX = 0, netWave = 0, camShake = 0, boardFlash = 0;
    let defX = 0, defDir = 1, defJumpY = 0, defJumpVy = 0, defCool = 1.2;

    const RIM_Y = 3.05, RIM_R = 0.46, BALL_R = 0.24, GRAV = 11.8;
    let bState = {
      x: 0, y: 1.45, z: 6.4,
      vx: 0, vy: 0, vz: 0,
      flying: false, scored: false, touchedRim: false, touchedBoard: false, blocked: false,
      deadT: 0, contested: false
    };
    let swipe = null;
    let rafId = null, lastTime = 0, destroyed = false;

    // Three.js objects (created once, reused cleanly)
    let THREE_REF = null, renderer = null, scene = null, camera = null;
    let ballMesh = null, shadowMesh = null, hoopGroup = null, netMesh = null, boardBorderMat = null;
    let defenderGroup = null, hotZoneMesh = null, arcDots = [], fireParts = [];
    let ballTexNormal = null, ballTexMoney = null, ballTexFire = null;

    function cfg() { return LEVELS[levelKey]; }

    function makeBallTexture(mode) {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 256;
      const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 256);
      if (mode === 'money') {
        gr.addColorStop(0, '#fef08a'); gr.addColorStop(0.5, '#eab308'); gr.addColorStop(1, '#854d0e');
      } else if (mode === 'fire') {
        gr.addColorStop(0, '#fef08a'); gr.addColorStop(0.4, '#f97316'); gr.addColorStop(1, '#991b1b');
      } else {
        gr.addColorStop(0, '#fb923c'); gr.addColorStop(0.5, '#ea580c'); gr.addColorStop(1, '#9a3412');
      }
      g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
      // Leather pebbles
      g.fillStyle = 'rgba(0,0,0,0.08)';
      for (let i = 0; i < 650; i++) {
        g.fillRect((i * 73) % 512, (i * 41) % 256, 2, 2);
      }
      // Classic basketball seams
      g.strokeStyle = mode === 'money' ? '#422006' : '#1c0f0a';
      g.lineWidth = 7;
      g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128); g.stroke();
      g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(384, 0); g.lineTo(384, 256); g.stroke();
      g.beginPath(); g.arc(128, 128, 92, -Math.PI * 0.45, Math.PI * 0.45); g.stroke();
      g.beginPath(); g.arc(384, 128, 92, Math.PI * 0.55, Math.PI * 1.45); g.stroke();
      const tex = new THREE_REF.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    function makeCourtTexture() {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 1024;
      const g = c.getContext('2d');
      // Rich hardwood planks
      for (let y = 0; y < 1024; y += 32) {
        const shade = (y / 32) % 2 === 0 ? '#b4621e' : '#a45416';
        g.fillStyle = shade;
        g.fillRect(0, y, 1024, 32);
        for (let x = 0; x < 1024; x += 128) {
          g.fillStyle = ((x + y) % 256 === 0) ? 'rgba(255,220,160,0.07)' : 'rgba(40,15,0,0.07)';
          g.fillRect(x, y, 128, 30);
        }
      }
      // Dark navy painted key
      g.fillStyle = 'rgba(15, 23, 42, 0.78)';
      g.fillRect(362, 120, 300, 420);
      g.strokeStyle = '#f8fafc';
      g.lineWidth = 10;
      g.strokeRect(362, 120, 300, 420);
      // Free throw circle
      g.beginPath(); g.arc(512, 540, 120, 0, Math.PI * 2); g.stroke();
      // 3-point arc
      g.strokeStyle = '#fde047';
      g.lineWidth = 10;
      g.beginPath(); g.arc(512, 220, 440, 0.14 * Math.PI, 0.86 * Math.PI); g.stroke();
      // Center brand text
      g.fillStyle = 'rgba(253, 224, 71, 0.25)';
      g.font = '900 44px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText("APPA'S PLAN ARENA", 512, 345);
      const tex = new THREE_REF.CanvasTexture(c);
      tex.anisotropy = 4;
      return tex;
    }

    function showToast(text, color = '#fde047', big = false) {
      const el = root.querySelector('#bkToast');
      if (!el) return;
      el.textContent = text;
      el.style.color = color;
      el.style.fontSize = big ? '24px' : '18px';
      el.style.opacity = '1';
      el.style.transform = 'translate(-50%, -8px) scale(1.08)';
      clearTimeout(el._tid);
      el._tid = setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translate(-50%, 6px) scale(0.95)';
      }, 950);
    }

    function spawnFireParticles(pos, colorHex, count = 24) {
      if (!scene) return;
      const geo = new THREE_REF.SphereGeometry(0.085, 8, 8);
      for (let i = 0; i < count; i++) {
        const mat = new THREE_REF.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
        const m = new THREE_REF.Mesh(geo, mat);
        m.position.copy(pos);
        const a = Math.random() * Math.PI * 2;
        const sp = 1.6 + Math.random() * 3.8;
        m.userData = {
          vx: Math.cos(a) * sp,
          vy: 1.2 + Math.random() * 4.2,
          vz: Math.sin(a) * sp,
          life: 0.55 + Math.random() * 0.45
        };
        scene.add(m);
        fireParts.push(m);
      }
    }

    function buildScene(canvas) {
      const T = THREE_REF;
      renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(canvas.width, canvas.height, false);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;

      scene = new T.Scene();
      scene.background = new T.Color(0x070b18);
      scene.fog = new T.FogExp2(0x070b18, 0.022);

      camera = new T.PerspectiveCamera(48, canvas.width / canvas.height, 0.1, 80);
      camera.position.set(0, 2.55, 9.6);
      camera.lookAt(0, 2.75, 0);

      // Arena dramatic lighting
      scene.add(new T.AmbientLight(0x94a3b8, 0.65));
      const keyLight = new T.DirectionalLight(0xfff7ed, 1.55);
      keyLight.position.set(5, 13, 8);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      scene.add(keyLight);

      const rimLight = new T.PointLight(0x38bdf8, 1.8, 22);
      rimLight.position.set(-5, 6, -3);
      scene.add(rimLight);

      const warmLight = new T.PointLight(0xf97316, 1.5, 22);
      warmLight.position.set(5, 6, -2);
      scene.add(warmLight);

      // Glossy Hardwood Court
      const floorGeo = new T.PlaneGeometry(18, 18);
      const floorMat = new T.MeshStandardMaterial({
        map: makeCourtTexture(),
        roughness: 0.24,
        metalness: 0.08
      });
      const floor = new T.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, 3.6);
      floor.receiveShadow = true;
      scene.add(floor);

      // Arena Crowd Stands & LED Ribbon Backdrop
      const standMat = new T.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
      for (let t = 0; t < 4; t++) {
        const tier = new T.Mesh(new T.BoxGeometry(24, 1.1, 1.2), standMat);
        tier.position.set(0, 0.8 + t * 1.15, -4.2 - t * 1.1);
        scene.add(tier);
      }
      // Glowing stadium LED strip
      const ledMat = new T.MeshBasicMaterial({ color: 0x0284c7 });
      const ledBar = new T.Mesh(new T.BoxGeometry(22, 0.28, 0.12), ledMat);
      ledBar.position.set(0, 2.2, -3.5);
      scene.add(ledBar);

      // Overhead arena light fixtures
      for (let i = -2; i <= 2; i++) {
        const lamp = new T.Mesh(new T.BoxGeometry(1.1, 0.16, 0.5), new T.MeshBasicMaterial({ color: 0xe0f2fe }));
        lamp.position.set(i * 3.4, 8.2, -1.5);
        scene.add(lamp);
      }

      // Hot Zone glowing floor ring
      const hzGeo = new T.RingGeometry(0.62, 0.82, 32);
      const hzMat = new T.MeshBasicMaterial({ color: 0xfacc15, side: T.DoubleSide, transparent: true, opacity: 0.85 });
      hotZoneMesh = new T.Mesh(hzGeo, hzMat);
      hotZoneMesh.rotation.x = -Math.PI / 2;
      hotZoneMesh.position.set(SPOTS[hotSpotIdx].x, 0.02, SPOTS[hotSpotIdx].z);
      scene.add(hotZoneMesh);

      // Hoop Assembly (Stanchion + Tempered Glass Backboard + LED Frame + Breakaway Rim + Net)
      hoopGroup = new T.Group();
      const pole = new T.Mesh(
        new T.CylinderGeometry(0.14, 0.18, 3.5, 16),
        new T.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
      );
      pole.position.set(0, 1.75, -0.95);
      hoopGroup.add(pole);

      const arm = new T.Mesh(
        new T.BoxGeometry(0.22, 0.22, 0.65),
        new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 })
      );
      arm.position.set(0, 3.35, -0.68);
      hoopGroup.add(arm);

      // Tempered glass backboard
      const board = new T.Mesh(
        new T.BoxGeometry(1.92, 1.18, 0.06),
        new T.MeshStandardMaterial({
          color: 0xe0f2fe, transparent: true, opacity: 0.34,
          roughness: 0.08, metalness: 0.25
        })
      );
      board.position.set(0, 3.42, -0.42);
      hoopGroup.add(board);

      // Glowing LED backboard frame
      boardBorderMat = new T.MeshBasicMaterial({ color: 0xf8fafc });
      const topF = new T.Mesh(new T.BoxGeometry(1.98, 0.06, 0.08), boardBorderMat);
      topF.position.set(0, 4.01, -0.42); hoopGroup.add(topF);
      const botF = new T.Mesh(new T.BoxGeometry(1.98, 0.06, 0.08), boardBorderMat);
      botF.position.set(0, 2.83, -0.42); hoopGroup.add(botF);
      const leftF = new T.Mesh(new T.BoxGeometry(0.06, 1.22, 0.08), boardBorderMat);
      leftF.position.set(-0.96, 3.42, -0.42); hoopGroup.add(leftF);
      const rightF = new T.Mesh(new T.BoxGeometry(0.06, 1.22, 0.08), boardBorderMat);
      rightF.position.set(0.96, 3.42, -0.42); hoopGroup.add(rightF);

      // Red inner shooter's square
      const sqMat = new T.MeshBasicMaterial({ color: 0xef4444 });
      const sqT = new T.Mesh(new T.BoxGeometry(0.64, 0.04, 0.07), sqMat); sqT.position.set(0, 3.56, -0.40); hoopGroup.add(sqT);
      const sqB = new T.Mesh(new T.BoxGeometry(0.64, 0.04, 0.07), sqMat); sqB.position.set(0, 3.08, -0.40); hoopGroup.add(sqB);
      const sqL = new T.Mesh(new T.BoxGeometry(0.04, 0.50, 0.07), sqMat); sqL.position.set(-0.30, 3.32, -0.40); hoopGroup.add(sqL);
      const sqR = new T.Mesh(new T.BoxGeometry(0.04, 0.50, 0.07), sqMat); sqR.position.set(0.30, 3.32, -0.40); hoopGroup.add(sqR);

      // Metallic orange breakaway rim
      const rim = new T.Mesh(
        new T.TorusGeometry(RIM_R, 0.036, 14, 36),
        new T.MeshStandardMaterial({ color: 0xff4500, metalness: 0.72, roughness: 0.25, emissive: 0x551100 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, RIM_Y, 0);
      hoopGroup.add(rim);

      // 3D Wireframe Mesh Net
      const netGeo = new T.CylinderGeometry(RIM_R * 0.96, RIM_R * 0.62, 0.62, 14, 5, true);
      const netMat = new T.MeshBasicMaterial({ color: 0xf8fafc, wireframe: true, transparent: true, opacity: 0.85 });
      netMesh = new T.Mesh(netGeo, netMat);
      netMesh.position.set(0, RIM_Y - 0.32, 0);
      hoopGroup.add(netMesh);
      scene.add(hoopGroup);

      // 3D Jumping Defender (Mid / Hard)
      defenderGroup = new T.Group();
      const dBodyMat = new T.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4, metalness: 0.2, emissive: 0x3b0714 });
      const dSkinMat = new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
      const torso = new T.Mesh(new T.CapsuleGeometry(0.24, 0.72, 8, 12), dBodyMat);
      torso.position.y = 1.38; defenderGroup.add(torso);
      const head = new T.Mesh(new T.SphereGeometry(0.2, 14, 14), dSkinMat);
      head.position.y = 2.04; defenderGroup.add(head);
      // Raised blocking arms
      [-0.28, 0.28].forEach(ax => {
        const armM = new T.Mesh(new T.CapsuleGeometry(0.08, 0.68, 6, 8), dSkinMat);
        armM.position.set(ax, 2.08, 0);
        armM.rotation.z = ax < 0 ? 0.18 : -0.18;
        defenderGroup.add(armM);
      });
      defenderGroup.position.set(0, 0, 2.35);
      defenderGroup.visible = false;
      scene.add(defenderGroup);

      // 3D Basketball + Shadow
      ballTexNormal = makeBallTexture('normal');
      ballTexMoney = makeBallTexture('money');
      ballTexFire = makeBallTexture('fire');
      ballMesh = new T.Mesh(
        new T.SphereGeometry(BALL_R, 28, 28),
        new T.MeshStandardMaterial({ map: ballTexNormal, roughness: 0.42, metalness: 0.08 })
      );
      ballMesh.castShadow = true;
      scene.add(ballMesh);

      shadowMesh = new T.Mesh(
        new T.CircleGeometry(0.32, 24),
        new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 })
      );
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = 0.015;
      scene.add(shadowMesh);

      // 3D Aim Preview Arc Dots
      arcDots = [];
      const dotGeo = new T.SphereGeometry(0.055, 8, 8);
      for (let i = 0; i < 12; i++) {
        const dm = new T.Mesh(dotGeo, new T.MeshBasicMaterial({
          color: 0x38bdf8, transparent: true, opacity: Math.max(0.15, 0.9 - i * 0.065)
        }));
        dm.visible = false;
        scene.add(dm);
        arcDots.push(dm);
      }
    }

    function spawnBall(advanceSpot) {
      if (advanceSpot) {
        spotIdx = (spotIdx + 1 + Math.floor(Math.random() * 3)) % SPOTS.length;
        if (shots % 5 === 0) hotSpotIdx = Math.floor(Math.random() * SPOTS.length);
      } else {
        spotIdx = 0;
        hotSpotIdx = 1;
      }
      isMoneyball = ((shots + 1) % 4 === 0);
      const sp = SPOTS[spotIdx];
      bState = {
        x: sp.x, y: 1.48, z: sp.z,
        vx: 0, vy: 0, vz: 0,
        flying: false, scored: false, touchedRim: false, touchedBoard: false, blocked: false,
        deadT: 0, contested: false
      };
      if (ballMesh) {
        ballMesh.material.map = streak >= 3 ? ballTexFire : (isMoneyball ? ballTexMoney : ballTexNormal);
        ballMesh.material.emissive.setHex(streak >= 3 ? 0x7c2d12 : (isMoneyball ? 0x422006 : 0x000000));
        ballMesh.material.needsUpdate = true;
      }
      if (hotZoneMesh) {
        hotZoneMesh.position.set(SPOTS[hotSpotIdx].x, 0.02, SPOTS[hotSpotIdx].z);
      }
    }

    function computeShot3D(sw) {
      const dx = sw.curX - sw.startX;
      const dy = sw.startY - sw.curY;
      const clampedDy = Math.max(40, Math.min(340, dy));
      // Sweet spot around dy = 185px
      const pwr = clampedDy / 185;
      const sp = SPOTS[spotIdx];
      const flightT = 0.96;
      // Aim toward hoopX with player swipe horizontal correction
      const targetX = hoopX + (dx / 155) * 2.15;
      const targetZ = (1 - pwr) * 1.85; // pwr=1 lands dead-center on z=0!
      const vx = (targetX - sp.x) / flightT;
      const vz = (targetZ - sp.z) / flightT;
      const vy = (RIM_Y - sp.y + 0.5 * GRAV * flightT * flightT) / flightT + (pwr - 1) * 1.65;
      const isGreen = Math.abs(pwr - 1.0) < 0.14 && Math.abs(dx) < 38;
      return { vx, vy, vz, isGreen, pwr };
    }

    function updateHud() {
      const scEl = root.querySelector('#bkScore');
      const tmEl = root.querySelector('#bkTime');
      const stEl = root.querySelector('#bkStreak');
      const spEl = root.querySelector('#bkSpotBadge');
      if (scEl) scEl.textContent = `${score} / ${cfg().goal}점`;
      if (tmEl) tmEl.textContent = `⏱️ ${Math.max(0, timeLeft).toFixed(1)}s`;
      if (stEl) stEl.textContent = streak >= 3 ? `🔥 ON FIRE x${streak}` : (streak > 0 ? `✨ ${streak}연속` : `🏆 최고 ${gameRecords.basketBest}점`);
      if (spEl) {
        const isHot = spotIdx === hotSpotIdx;
        spEl.textContent = `${SPOTS[spotIdx].label}${isHot ? ' · 🔥 2X HOT ZONE' : ''}${isMoneyball ? ' · 🌟 MONEYBALL' : ''}`;
      }
    }

    function finishGame(isWin) {
      ended = true; running = false; won = isWin; buzzerWaiting = false;
      if (score > gameRecords.basketBest) { gameRecords.basketBest = score; saveRecords(); }
      if (isWin) playWinFanfare(); else playTone(160, 0.3, 'sawtooth', 0.14);
      const box = root.querySelector('#bkResult');
      if (box) {
        box.innerHTML = `
          <div style="text-align:center; padding:14px; background:${isWin ? 'var(--gold-dim)' : 'rgba(217,72,88,0.16)'}; border:1px solid ${isWin ? 'var(--border-strong)' : 'rgba(217,72,88,0.45)'}; border-radius:12px; margin-top:12px;">
            <div style="font-size:17px; font-weight:900; color:${isWin ? 'var(--gold-light)' : '#ff9ca7'};">
              ${isWin ? `🏆 ${score}점 클리어! NBA 클러치 마스터!` : `⏱️ 버저 비터 종료! (${score} / ${cfg().goal}점)`}
            </div>
            ${isWin ? buildAwardBar(`NBA 클러치 3D 농구 ${cfg().name} 클리어`) : ''}
            <button class="btn btn-primary btn-sm" id="bkRetry" style="margin-top:10px;">다시 도전하기</button>
          </div>
        `;
        box.querySelector('#bkRetry').onclick = () => resetGame(levelKey);
        bindAwardButtons(box);
      }
    }

    function step(dt) {
      if (ended || !scene) return;
      if (running && !buzzerWaiting) {
        timeLeft -= dt;
        if (timeLeft <= 0) {
          timeLeft = 0;
          if (bState.flying && !bState.scored) {
            buzzerWaiting = true;
            showToast('🚨 BUZZER BEATER?!', '#f87171', true);
          } else {
            updateHud();
            finishGame(score >= cfg().goal);
            return;
          }
        }
      }

      // Move hoop
      if (cfg().moveAmp > 0) {
        hoopT += dt * cfg().moveSpd;
        hoopX = Math.sin(hoopT) * cfg().moveAmp;
      } else {
        hoopX = 0;
      }
      if (hoopGroup) hoopGroup.position.x = hoopX;

      // Defender AI on Mid / Hard
      if (defenderGroup) {
        defenderGroup.visible = cfg().defender;
        if (cfg().defender) {
          defX += defDir * dt * (levelKey === 'hard' ? 2.5 : 1.7);
          if (Math.abs(defX) > 1.55) defDir *= -1;
          defCool -= dt;
          if (bState.flying && bState.z < 3.6 && bState.z > 1.8 && defJumpY === 0 && defCool <= 0) {
            defJumpVy = 4.6;
            defCool = 1.6;
          }
          if (defJumpY > 0 || defJumpVy !== 0) {
            defJumpY += defJumpVy * dt;
            defJumpVy -= 13.5 * dt;
            if (defJumpY <= 0) { defJumpY = 0; defJumpVy = 0; }
          }
          defenderGroup.position.set(defX, defJumpY, 2.35);
        }
      }

      // Smooth 3D camera orbit to current shooting spot!
      const sp = SPOTS[spotIdx];
      const desiredCamX = sp.x * 1.22;
      const desiredCamZ = sp.z + 3.05;
      camera.position.x += (desiredCamX - camera.position.x) * Math.min(1, dt * 4.5);
      camera.position.z += (desiredCamZ - camera.position.z) * Math.min(1, dt * 4.5);
      camera.position.y += (2.55 - camera.position.y) * Math.min(1, dt * 4.5);
      if (camShake > 0.01) {
        camera.position.x += (Math.random() - 0.5) * camShake;
        camera.position.y += (Math.random() - 0.5) * camShake;
        camShake = Math.max(0, camShake - dt * 1.4);
      }
      camera.lookAt(hoopX * 0.5, 2.75, 0);

      // Animate hot zone pulse & net wave & board flash
      if (hotZoneMesh) {
        const s = 1 + Math.sin(performance.now() * 0.006) * 0.08;
        hotZoneMesh.scale.set(s, s, 1);
      }
      if (netWave > 0 && netMesh) {
        netWave = Math.max(0, netWave - dt * 2.0);
        netMesh.scale.set(1 + Math.sin(netWave * 18) * netWave * 0.25, 1 + netWave * 0.22, 1 + Math.cos(netWave * 18) * netWave * 0.25);
        netMesh.rotation.z = Math.sin(netWave * 22) * netWave * 0.22;
      } else if (netMesh) {
        netMesh.scale.set(1, 1, 1);
        netMesh.rotation.z = 0;
      }
      if (boardFlash > 0 && boardBorderMat) {
        boardFlash = Math.max(0, boardFlash - dt * 2.2);
        boardBorderMat.color.setHex(boardFlash > 0.1 ? (streak >= 3 ? 0xf97316 : 0xfacc15) : 0xf8fafc);
      }

      // Aim preview arc dots while dragging
      if (swipe && !bState.flying) {
        const { vx, vy, vz, isGreen } = computeShot3D(swipe);
        for (let i = 0; i < arcDots.length; i++) {
          const t = (i + 1) * 0.075;
          const dm = arcDots[i];
          dm.visible = true;
          dm.position.set(
            bState.x + vx * t,
            bState.y + vy * t - 0.5 * GRAV * t * t,
            bState.z + vz * t
          );
          dm.material.color.setHex(isGreen ? 0x4ade80 : (isMoneyball ? 0xfacc15 : 0x38bdf8));
        }
      } else {
        arcDots.forEach(d => d.visible = false);
      }

      // Ball 3D Physics
      if (bState.flying) {
        const prevY = bState.y;
        const prevZ = bState.z;
        bState.vy -= GRAV * dt;
        bState.x += bState.vx * dt;
        bState.y += bState.vy * dt;
        bState.z += bState.vz * dt;
        if (ballMesh) {
          ballMesh.rotation.x -= dt * 10;
          ballMesh.rotation.z += bState.vx * dt * 0.8;
        }

        // Fire trail when ON FIRE
        if (streak >= 3 && Math.random() < 0.65 && ballMesh) {
          spawnFireParticles(ballMesh.position, 0xf97316, 1);
        }

        // Defender block check
        if (cfg().defender && !bState.blocked && !bState.scored && Math.abs(bState.z - 2.35) < 0.36) {
          const dReach = 2.48 + defJumpY;
          if (Math.abs(bState.x - defX) < 0.55 && bState.y < dReach && bState.y > 1.2) {
            bState.blocked = true;
            bState.vz = Math.abs(bState.vz) * 0.45 + 1.5;
            bState.vx += (Math.random() - 0.5) * 3.5;
            bState.vy = 2.2;
            camShake = 0.25;
            playTone(150, 0.16, 'sawtooth', 0.15);
            showToast('🚫 BLOCKED!', '#fb7185', true);
          } else if (Math.abs(bState.x - defX) < 0.85 && bState.y >= dReach) {
            bState.contested = true;
          }
        }

        // Backboard glass collision (z = -0.39)
        if (!bState.scored && prevZ > -0.39 + BALL_R && bState.z <= -0.39 + BALL_R) {
          if (Math.abs(bState.x - hoopX) < 0.96 && bState.y > 2.8 && bState.y < 4.05) {
            bState.z = -0.39 + BALL_R;
            bState.vz = Math.abs(bState.vz) * 0.46;
            bState.vx *= 0.72;
            bState.vy *= 0.82;
            bState.touchedBoard = true;
            playTone(300, 0.06, 'square', 0.09);
          }
        }

        // Rim & Score Check
        if (!bState.scored && bState.vy < 0 && prevY >= RIM_Y && bState.y <= RIM_Y) {
          const d = Math.hypot(bState.x - hoopX, bState.z - 0);
          if (d < cfg().rimTol) {
            // SCORE!!
            bState.scored = true;
            bState.vx *= 0.18; bState.vz *= 0.18; bState.vy = -2.2;
            netWave = 1.0;
            boardFlash = 1.0;
            streak += 1;
            const isSwish = !bState.touchedRim && !bState.touchedBoard;
            const isHot = spotIdx === hotSpotIdx;
            let pts = 1;
            if (isMoneyball) pts += 1;
            if (isHot) pts += 1;
            if (isSwish || streak >= 3) pts += 1;
            if (bState.contested) pts += 1;
            score += pts;

            const burstPos = new THREE_REF.Vector3(hoopX, RIM_Y, 0);
            if (buzzerWaiting) {
              camShake = 0.35;
              spawnFireParticles(burstPos, 0xfacc15, 36);
              showToast(`🚨 BUZZER BEATER!! +${pts}`, '#fde047', true);
            } else if (streak >= 3) {
              camShake = 0.28;
              spawnFireParticles(burstPos, 0xf97316, 30);
              spawnFireParticles(burstPos, 0xfacc15, 18);
              showToast(`🔥 ON FIRE x${streak}! +${pts}`, '#fde047', true);
            } else if (isHot) {
              camShake = 0.2;
              spawnFireParticles(burstPos, 0xfacc15, 24);
              showToast(`🌟 HOT ZONE SWISH! +${pts}`, '#fde047', true);
            } else if (isSwish) {
              camShake = 0.16;
              spawnFireParticles(burstPos, 0x38bdf8, 22);
              showToast(`💚 PERFECT SWISH! +${pts}`, '#4ade80', true);
            } else {
              spawnFireParticles(burstPos, 0x6ee7b7, 16);
              showToast(bState.touchedBoard ? `💎 BANK SHOT! +${pts}` : `🏀 GOAL! +${pts}`, '#6ee7b7', false);
            }
            playTone(streak >= 3 ? 740 : 620, 0.08, 'sine', 0.14);
            setTimeout(() => playTone(streak >= 3 ? 1120 : 940, 0.16, 'triangle', 0.14), 70);

            if (score >= cfg().goal) {
              updateHud();
              setTimeout(() => { if (!ended) finishGame(true); }, 420);
            }
          } else if (d < RIM_R + BALL_R * 0.92) {
            bState.touchedRim = true;
            camShake = 0.14;
            const nx = (bState.x - hoopX) / Math.max(0.01, d);
            const nz = bState.z / Math.max(0.01, d);
            bState.vx = nx * 2.4 + (Math.random() - 0.5) * 0.5;
            bState.vz = nz * 2.2;
            bState.vy = Math.abs(bState.vy) * 0.45 + 1.8;
            playTone(215, 0.09, 'sawtooth', 0.11);
          }
        }

        // Floor bounce
        if (bState.y < BALL_R) {
          bState.y = BALL_R;
          bState.vy = Math.abs(bState.vy) * 0.52;
          bState.vx *= 0.8; bState.vz *= 0.8;
          if (bState.vy > 1.2) playTone(135, 0.06, 'sine', 0.09);
        }

        bState.deadT += dt;
        if (bState.deadT > 1.85 || (bState.scored && bState.y < 0.7) || bState.z < -3.5) {
          if (buzzerWaiting) {
            updateHud();
            finishGame(score >= cfg().goal);
            return;
          }
          if (!bState.scored) {
            streak = 0;
            if (!bState.blocked) showToast('MISS', '#fda4af', false);
          }
          shots += 1;
          spawnBall(true);
        }
      } else {
        // Gentle idle dribble bob
        bState.y = 1.48 + Math.sin(performance.now() * 0.005) * 0.05;
      }

      if (ballMesh) ballMesh.position.set(bState.x, bState.y, bState.z);
      if (shadowMesh) {
        shadowMesh.position.set(bState.x, 0.015, bState.z);
        const s = Math.max(0.35, 1.15 - bState.y * 0.18);
        shadowMesh.scale.set(s, s, 1);
      }

      // Update 3D particles
      for (let i = fireParts.length - 1; i >= 0; i--) {
        const m = fireParts[i];
        m.userData.life -= dt;
        if (m.userData.life <= 0) {
          scene.remove(m);
          m.material.dispose();
          fireParts.splice(i, 1);
        } else {
          m.position.x += m.userData.vx * dt;
          m.position.y += m.userData.vy * dt;
          m.position.z += m.userData.vz * dt;
          m.userData.vy -= 8.5 * dt;
          m.material.opacity = Math.min(1, m.userData.life * 1.8);
          m.scale.setScalar(Math.max(0.2, m.userData.life * 1.4));
        }
      }

      updateHud();
      renderer.render(scene, camera);
    }

    function loop(now) {
      if (destroyed) return;
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;
      if (isPanelVisible(root)) step(dt);
      rafId = requestAnimationFrame(loop);
    }

    function resetGame(key) {
      if (key) levelKey = key;
      score = 0; streak = 0; shots = 0; timeLeft = cfg().time;
      running = false; ended = false; won = false; buzzerWaiting = false;
      hoopT = 0; hoopX = 0; netWave = 0; camShake = 0; boardFlash = 0;
      defX = 0; defJumpY = 0; defJumpVy = 0; swipe = null;
      const res = root.querySelector('#bkResult');
      if (res) res.innerHTML = '';
      root.querySelectorAll('[data-bk-lvl]').forEach(b => b.classList.toggle('active', b.dataset.bkLvl === levelKey));
      spawnBall(false);
      updateHud();
    }

    function renderShell() {
      const lvlUi = isLocked
        ? `<span style="font-size:12px; font-weight:800; color:#f4dc8c; padding:4px 10px; border-radius:999px; background:rgba(212,175,55,0.14); border:1px solid rgba(212,175,55,0.4);">🔒 ${cfg().name}</span>`
        : `<div class="pills">${Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === levelKey ? 'active' : ''}" data-bk-lvl="${k}">${v.name}</button>`).join('')}</div>`;

      root.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          ${lvlUi}
          <div style="display:flex; gap:10px; font-size:13.5px; font-weight:900; color:var(--gold-light);">
            <span id="bkScore">0 / ${cfg().goal}점</span>
            <span id="bkTime">⏱️ ${cfg().time}.0s</span>
            <span id="bkStreak" style="color:#7dd3fc;">🏆 최고 ${gameRecords.basketBest}점</span>
          </div>
        </div>
        <div style="display:flex; flex-direction:column; align-items:center;">
          <div style="position:relative; width:100%; max-width:410px; border-radius:16px; overflow:hidden; border:1.5px solid var(--border-strong); box-shadow:0 18px 40px rgba(0,0,0,0.7); background:#070b18;">
            <canvas id="bkCanvas" width="720" height="820" style="display:block; width:100%; height:auto; touch-action:none; cursor:grab;"></canvas>
            <div id="bkSpotBadge" style="position:absolute; top:10px; left:50%; transform:translateX(-50%); background:rgba(6,10,24,0.78); border:1px solid rgba(250,204,21,0.45); color:#fef08a; font-size:11.5px; font-weight:900; padding:4px 12px; border-radius:999px; white-space:nowrap; pointer-events:none;">TOP OF KEY</div>
            <div id="bkToast" style="position:absolute; top:38%; left:50%; transform:translate(-50%, 0); font-weight:900; text-shadow:0 3px 12px rgba(0,0,0,0.95); pointer-events:none; opacity:0; transition:all 0.22s ease; white-space:nowrap;"></div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; width:100%; max-width:410px; margin-top:8px;">
            <span style="font-size:12px; color:var(--muted);">👆 초록 궤적 맞춰 위로 스와이프 · 3연속 🔥 ON FIRE</span>
            <button class="btn btn-sm" id="bkRestartBtn">다시 시작</button>
          </div>
          <div id="bkResult" style="width:100%; max-width:410px;"></div>
        </div>
      `;

      const cv = root.querySelector('#bkCanvas');
      const ptOf = e => {
        const r = cv.getBoundingClientRect();
        return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height };
      };
      cv.addEventListener('pointerdown', e => {
        if (ended || bState.flying) return;
        e.preventDefault();
        if (!running) running = true;
        const p = ptOf(e);
        swipe = { startX: p.x, startY: p.y, curX: p.x, curY: p.y };
        cv.setPointerCapture(e.pointerId);
      });
      cv.addEventListener('pointermove', e => {
        if (!swipe) return;
        e.preventDefault();
        const p = ptOf(e);
        swipe.curX = p.x; swipe.curY = p.y;
      });
      const releaseShot = () => {
        if (!swipe) return;
        const dy = swipe.startY - swipe.curY;
        if (dy > 32) {
          const { vx, vy, vz } = computeShot3D(swipe);
          bState.vx = vx; bState.vy = vy; bState.vz = vz;
          bState.flying = true;
          playTone(360, 0.08, 'triangle', 0.13);
        }
        swipe = null;
      };
      cv.addEventListener('pointerup', releaseShot);
      cv.addEventListener('pointercancel', releaseShot);
      root.querySelectorAll('[data-bk-lvl]').forEach(b => b.onclick = () => resetGame(b.dataset.bkLvl));
      root.querySelector('#bkRestartBtn').onclick = () => resetGame(levelKey);
    }

    renderShell();
    ensureThree().then(T => {
      THREE_REF = T;
      const cv = root.querySelector('#bkCanvas');
      if (!cv) return;
      buildScene(cv);
      resetGame(levelKey);
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    }).catch(() => {
      const box = root.querySelector('#bkResult');
      if (box) box.innerHTML = '<div style="padding:12px; color:#fda4af; text-align:center;">3D 엔진 로딩에 실패했어요. 인터넷 연결을 확인 후 새로고침해 주세요.</div>';
    });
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
  // GAME 4: 🏎️ APEX TURBO 3D (Real Three.js WebGL 3D 슈퍼카 레이싱 · 점프대 · 드리프트 · 테이크다운)
  // =========================================================================
  function initRacing(root, lockedDiff = '') {
    const LEVELS = {
      easy: { name: '초급 (600m)', goal: 600, maxSpd: 270, spawnRate: 1.05, rivalSpd: 145 },
      mid: { name: '중급 (1,000m)', goal: 1000, maxSpd: 325, spawnRate: 0.78, rivalSpd: 175 },
      hard: { name: '데스매치 (1,500m)', goal: 1500, maxSpd: 380, spawnRate: 0.56, rivalSpd: 210 }
    };
    const isLocked = Boolean(normDiff(lockedDiff));
    let levelKey = normDiff(lockedDiff) || 'easy';

    const ROAD_HALF = 5.4;
    const LANES = [-3.6, -1.2, 1.2, 3.6];
    const RIVAL_COLORS = [0x38bdf8, 0x10b981, 0xa855f7, 0xf97316, 0xec4899];

    let playerX = 0, playerY = 0, playerVy = 0, steerVel = 0, steerInput = 0;
    let speed = 0, dist = 0, lives = 3, nitroGauge = 55, nitroActive = 0, invuln = 0;
    let nearMissCombo = 0, takedowns = 0, camShake = 0;
    let running = false, ended = false, won = false;
    let spawnT = 0.6, rampT = 2.8, orbT = 1.4;
    let holdLeft = false, holdRight = false, touchDragX = null;
    let rafId = null, lastTime = 0;

    // Three.js objects
    let THREE_REF = null, renderer = null, scene = null, camera = null;
    let playerCar = null, flameL = null, flameR = null, underLight = null;
    let roadTex = null, roadMesh = null;
    let arches = [], buildings = [], rivals = [], ramps = [], orbs = [], sparks = [];

    function cfg() { return LEVELS[levelKey]; }

    function showBanner(text, color = '#38bdf8') {
      const el = root.querySelector('#rcBanner');
      if (!el) return;
      el.textContent = text;
      el.style.color = color;
      el.style.opacity = '1';
      el.style.transform = 'translate(-50%, -6px) scale(1.08)';
      clearTimeout(el._tid);
      el._tid = setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translate(-50%, 8px) scale(0.95)';
      }, 950);
    }

    function makeRoadTexture() {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const g = c.getContext('2d');
      g.fillStyle = '#111827'; g.fillRect(0, 0, 512, 512);
      // Subtle wet asphalt grain
      for (let i = 0; i < 900; i++) {
        g.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
        g.fillRect((i * 89) % 512, (i * 53) % 512, 3, 18);
      }
      // Red/white racing curbs
      for (let y = 0; y < 512; y += 64) {
        g.fillStyle = (y / 64) % 2 === 0 ? '#f43f5e' : '#f8fafc';
        g.fillRect(0, y, 22, 64);
        g.fillRect(490, y, 22, 64);
      }
      // Neon cyan inner edge lines
      g.fillStyle = '#38bdf8';
      g.fillRect(24, 0, 6, 512);
      g.fillRect(482, 0, 6, 512);
      // 4-lane dashed dividers
      g.fillStyle = 'rgba(248, 250, 252, 0.62)';
      [138, 256, 374].forEach(lx => {
        for (let y = 16; y < 512; y += 96) {
          g.fillRect(lx - 4, y, 8, 52);
        }
      });
      const tex = new THREE_REF.CanvasTexture(c);
      tex.wrapS = THREE_REF.RepeatWrapping;
      tex.wrapT = THREE_REF.RepeatWrapping;
      tex.repeat.set(1, 14);
      tex.anisotropy = 4;
      return tex;
    }

    function buildSupercarMesh(bodyColor, isPlayer) {
      const T = THREE_REF;
      const g = new T.Group();
      const bodyMat = new T.MeshStandardMaterial({
        color: bodyColor, metalness: 0.78, roughness: 0.2,
        emissive: isPlayer ? 0x2a1a00 : 0x050814
      });
      const darkMat = new T.MeshStandardMaterial({ color: 0x0b1120, metalness: 0.5, roughness: 0.35 });
      const glassMat = new T.MeshStandardMaterial({ color: 0x020617, metalness: 0.95, roughness: 0.08 });

      // Main sculpted chassis
      const base = new T.Mesh(new T.BoxGeometry(1.78, 0.44, 3.85), bodyMat);
      base.position.y = 0.44; base.castShadow = true; g.add(base);

      // Sleek nose wedge
      const nose = new T.Mesh(new T.BoxGeometry(1.66, 0.28, 1.15), bodyMat);
      nose.position.set(0, 0.36, -2.05); nose.rotation.x = 0.14; g.add(nose);

      // Cockpit canopy
      const cabin = new T.Mesh(new T.BoxGeometry(1.32, 0.42, 1.72), glassMat);
      cabin.position.set(0, 0.80, -0.15); g.add(cabin);

      // Carbon GT Spoiler Wing
      const wing = new T.Mesh(new T.BoxGeometry(1.88, 0.08, 0.38), darkMat);
      wing.position.set(0, 0.98, 1.76); g.add(wing);
      [-0.62, 0.62].forEach(sx => {
        const strut = new T.Mesh(new T.BoxGeometry(0.08, 0.36, 0.16), darkMat);
        strut.position.set(sx, 0.78, 1.72); g.add(strut);
      });

      // Glowing LED Taillight bar
      const tailMat = new T.MeshBasicMaterial({ color: isPlayer ? 0xff1e56 : 0xf43f5e });
      const tailL = new T.Mesh(new T.BoxGeometry(0.56, 0.12, 0.08), tailMat);
      tailL.position.set(-0.52, 0.52, 1.93); g.add(tailL);
      const tailR = new T.Mesh(new T.BoxGeometry(0.56, 0.12, 0.08), tailMat);
      tailR.position.set(0.52, 0.52, 1.93); g.add(tailR);

      // Headlights
      const headMat = new T.MeshBasicMaterial({ color: 0xe0f2fe });
      [-0.55, 0.55].forEach(hx => {
        const hl = new T.Mesh(new T.BoxGeometry(0.36, 0.1, 0.08), headMat);
        hl.position.set(hx, 0.44, -2.52); g.add(hl);
      });

      // 4 Wide Wheels with Neon Rims
      const wheelGeo = new T.CylinderGeometry(0.34, 0.34, 0.30, 14);
      const wheelMat = new T.MeshStandardMaterial({ color: 0x090d16, roughness: 0.8 });
      const rimMat = new T.MeshBasicMaterial({ color: isPlayer ? 0x38bdf8 : bodyColor });
      [[-0.88, 1.2], [0.88, 1.2], [-0.88, -1.25], [0.88, -1.25]].forEach(([wx, wz]) => {
        const w = new T.Mesh(wheelGeo, wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.34, wz);
        g.add(w);
        const rm = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 0.32, 10), rimMat);
        rm.rotation.z = Math.PI / 2;
        rm.position.set(wx, 0.34, wz);
        g.add(rm);
      });

      // Twin Plasma Exhaust Flames for player
      if (isPlayer) {
        const fGeo = new T.ConeGeometry(0.16, 1.25, 10);
        const fMat = new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
        flameL = new T.Mesh(fGeo, fMat);
        flameL.rotation.x = Math.PI / 2;
        flameL.position.set(-0.36, 0.32, 2.48);
        flameL.visible = false;
        g.add(flameL);

        flameR = new T.Mesh(fGeo, fMat.clone());
        flameR.rotation.x = Math.PI / 2;
        flameR.position.set(0.36, 0.32, 2.48);
        flameR.visible = false;
        g.add(flameR);
      }
      return g;
    }

    function spawnSparks(x, y, z, colorHex, count = 14) {
      if (!scene) return;
      const sGeo = new THREE_REF.BoxGeometry(0.14, 0.14, 0.28);
      for (let i = 0; i < count; i++) {
        const mat = new THREE_REF.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
        const m = new THREE_REF.Mesh(sGeo, mat);
        m.position.set(x, y, z);
        m.userData = {
          vx: (Math.random() - 0.5) * 14,
          vy: 2 + Math.random() * 8,
          vz: 4 + Math.random() * 12,
          life: 0.4 + Math.random() * 0.35
        };
        scene.add(m);
        sparks.push(m);
      }
    }

    function buildScene(canvas) {
      const T = THREE_REF;
      renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(canvas.width, canvas.height, false);
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.2;

      scene = new T.Scene();
      scene.background = new T.Color(0x0c0622);
      scene.fog = new T.FogExp2(0x160936, 0.0095);

      camera = new T.PerspectiveCamera(64, canvas.width / canvas.height, 0.1, 220);
      camera.position.set(0, 3.6, 8.2);
      camera.lookAt(0, 1.2, -16);

      // Dramatic Cyber-Sunset Lighting
      scene.add(new T.HemisphereLight(0xf472b6, 0x1e1b4b, 0.95));
      const dir = new T.DirectionalLight(0xfef08a, 1.45);
      dir.position.set(6, 18, 12);
      scene.add(dir);

      underLight = new T.PointLight(0x38bdf8, 2.2, 10);
      underLight.position.set(0, 0.5, 0);
      scene.add(underLight);

      // Glowing Retro Sunset Sun on the horizon
      const sun = new T.Mesh(
        new T.CircleGeometry(24, 36),
        new T.MeshBasicMaterial({ color: 0xf97316, fog: false })
      );
      sun.position.set(0, 18, -165);
      scene.add(sun);

      // Ground plane outside road
      const ground = new T.Mesh(
        new T.PlaneGeometry(240, 260),
        new T.MeshStandardMaterial({ color: 0x0e0824, roughness: 0.95 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(0, -0.05, -90);
      scene.add(ground);

      // Reflective 3D Highway Asphalt
      roadTex = makeRoadTexture();
      roadMesh = new T.Mesh(
        new T.PlaneGeometry(ROAD_HALF * 2, 240),
        new T.MeshStandardMaterial({ map: roadTex, roughness: 0.35, metalness: 0.18 })
      );
      roadMesh.rotation.x = -Math.PI / 2;
      roadMesh.position.set(0, 0, -95);
      scene.add(roadMesh);

      // Overhead Neon Highway Gantries/Arches rushing past!
      arches = [];
      const pillarMat = new T.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 });
      for (let i = 0; i < 8; i++) {
        const ag = new T.Group();
        const neonCol = i % 2 === 0 ? 0x38bdf8 : 0xe879f9;
        const pL = new T.Mesh(new T.BoxGeometry(0.45, 7.2, 0.45), pillarMat);
        pL.position.set(-ROAD_HALF - 0.6, 3.6, 0); ag.add(pL);
        const pR = new T.Mesh(new T.BoxGeometry(0.45, 7.2, 0.45), pillarMat);
        pR.position.set(ROAD_HALF + 0.6, 3.6, 0); ag.add(pR);
        const topBeam = new T.Mesh(new T.BoxGeometry(ROAD_HALF * 2 + 1.8, 0.36, 0.45), new T.MeshBasicMaterial({ color: neonCol }));
        topBeam.position.set(0, 7.1, 0); ag.add(topBeam);
        ag.position.z = -i * 28;
        scene.add(ag);
        arches.push(ag);
      }

      // Roadside Cyber City Skyscrapers
      buildings = [];
      for (let i = 0; i < 26; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const bw = 4 + (i * 3) % 7;
        const bh = 10 + (i * 11) % 28;
        const bd = 6 + (i * 5) % 8;
        const bMat = new T.MeshStandardMaterial({
          color: 0x120e2b, roughness: 0.7,
          emissive: i % 3 === 0 ? 0x1e1b4b : 0x0b1229
        });
        const b = new T.Mesh(new T.BoxGeometry(bw, bh, bd), bMat);
        // Neon roofline trim
        const trim = new T.Mesh(
          new T.BoxGeometry(bw + 0.15, 0.28, bd + 0.15),
          new T.MeshBasicMaterial({ color: i % 2 === 0 ? 0x38bdf8 : 0xf472b6 })
        );
        trim.position.y = bh / 2;
        b.add(trim);
        b.position.set(side * (ROAD_HALF + 5.5 + (i % 4) * 2.5), bh / 2 - 0.1, -i * 8.5);
        scene.add(b);
        buildings.push(b);
      }

      // Hero Player Supercar
      playerCar = buildSupercarMesh(0xfacc15, true);
      scene.add(playerCar);
    }

    function activateNitro() {
      if (ended || nitroActive > 0 || nitroGauge < 30) return;
      if (!running) running = true;
      nitroActive = 2.6 + (nitroGauge / 100) * 1.4;
      nitroGauge = 0;
      camShake = 0.25;
      playTone(260, 0.08, 'sawtooth', 0.14);
      setTimeout(() => playTone(520, 0.14, 'triangle', 0.15), 65);
      setTimeout(() => playTone(820, 0.22, 'sine', 0.15), 130);
      showBanner('🔥 HYPER NITRO!!', '#38bdf8');
    }

    function updateHud() {
      const lEl = root.querySelector('#rcLives');
      const dEl = root.querySelector('#rcDist');
      const spEl = root.querySelector('#rcSpeedHud');
      const nBar = root.querySelector('#rcNitroBar');
      const nBtn = root.querySelector('#rcNitroBtn');
      if (lEl) lEl.textContent = lives > 0 ? '🛡️'.repeat(lives) : '💥';
      if (dEl) dEl.textContent = `${Math.floor(dist)} / ${cfg().goal}m`;
      if (spEl) spEl.textContent = `${Math.round(speed)} KM/H`;
      if (nBar) {
        const pct = nitroActive > 0 ? Math.min(100, (nitroActive / 3.8) * 100) : nitroGauge;
        nBar.style.width = `${pct}%`;
        nBar.style.background = nitroActive > 0 ? 'linear-gradient(90deg,#38bdf8,#e0f2fe)' : 'linear-gradient(90deg,#f59e0b,#fde047)';
      }
      if (nBtn) {
        const ready = nitroGauge >= 30 && nitroActive <= 0;
        nBtn.disabled = !ready && nitroActive <= 0;
        nBtn.style.opacity = (ready || nitroActive > 0) ? '1' : '0.45';
        nBtn.textContent = nitroActive > 0
          ? `🔥 NITRO (${nitroActive.toFixed(1)}s)`
          : (ready ? `⚡ NITRO 발사!` : `⚡ 충전 ${Math.floor(nitroGauge)}%`);
      }
    }

    function finishRace(isWin) {
      ended = true; running = false; won = isWin;
      if (Math.floor(dist) > gameRecords.racingBest) { gameRecords.racingBest = Math.floor(dist); saveRecords(); }
      if (isWin) playWinFanfare(); else playTone(140, 0.3, 'sawtooth', 0.15);
      const box = root.querySelector('#rcResult');
      if (box) {
        box.innerHTML = `
          <div style="text-align:center; padding:14px; background:${isWin ? 'var(--gold-dim)' : 'rgba(217,72,88,0.16)'}; border:1px solid ${isWin ? 'var(--border-strong)' : 'rgba(217,72,88,0.45)'}; border-radius:12px; margin-top:12px;">
            <div style="font-size:17px; font-weight:900; color:${isWin ? 'var(--gold-light)' : '#ff9ca7'};">
              ${isWin ? `🏁 ${cfg().goal}m 체커기 통과! (테이크다운 ${takedowns}회)` : `💥 엔진 정지! (${Math.floor(dist)}m / ${cfg().goal}m)`}
            </div>
            ${isWin ? buildAwardBar(`APEX TURBO 3D ${cfg().name} 완주`) : ''}
            <button class="btn btn-primary btn-sm" id="rcRetry" style="margin-top:10px;">다시 달리기</button>
          </div>
        `;
        box.querySelector('#rcRetry').onclick = () => resetGame(levelKey);
        bindAwardButtons(box);
      }
    }

    function clearDynamicObjects() {
      if (!scene) return;
      [...rivals, ...ramps, ...orbs, ...sparks].forEach(item => scene.remove(item.mesh || item));
      rivals = []; ramps = []; orbs = []; sparks = [];
    }

    function resetGame(key) {
      if (key) levelKey = key;
      clearDynamicObjects();
      playerX = 0; playerY = 0; playerVy = 0; steerVel = 0; steerInput = 0;
      speed = 0; dist = 0; lives = 3; nitroGauge = 55; nitroActive = 0; invuln = 0;
      nearMissCombo = 0; takedowns = 0; camShake = 0;
      running = false; ended = false; won = false;
      spawnT = 0.5; rampT = 2.6; orbT = 1.4;
      holdLeft = false; holdRight = false; touchDragX = null;
      const res = root.querySelector('#rcResult');
      if (res) res.innerHTML = '';
      root.querySelectorAll('[data-rc-lvl]').forEach(b => b.classList.toggle('active', b.dataset.rcLvl === levelKey));
      if (playerCar) { playerCar.position.set(0, 0, 0); playerCar.rotation.set(0, 0, 0); }
      updateHud();
    }

    function step(dt) {
      if (ended || !scene) return;
      const T = THREE_REF;

      if (running) {
        const targetSpd = nitroActive > 0 ? cfg().maxSpd * 1.42 : cfg().maxSpd;
        speed += (targetSpd - speed) * Math.min(1, dt * (nitroActive > 0 ? 4.5 : 1.9));

        const dir = (holdRight ? 1 : 0) - (holdLeft ? 1 : 0);
        if (dir !== 0) steerInput = dir;
        else if (touchDragX === null) steerInput = 0;

        steerVel += (steerInput * 12.5 - steerVel) * Math.min(1, dt * 12);
        playerX += steerVel * dt;
        playerX = Math.max(-ROAD_HALF + 1.15, Math.min(ROAD_HALF - 1.15, playerX));

        // Jump physics!
        if (playerY > 0 || playerVy !== 0) {
          playerY += playerVy * dt;
          playerVy -= 24 * dt;
          if (playerY <= 0) {
            playerY = 0; playerVy = 0;
            camShake = 0.14;
            spawnSparks(playerX, 0.2, 1.4, 0x38bdf8, 10);
          }
        }

        // Drift sparks on sharp steering
        if (playerY === 0 && Math.abs(steerVel) > 7.5 && speed > 180 && Math.random() < 0.65) {
          spawnSparks(playerX - Math.sign(steerVel) * 0.75, 0.15, 1.6, 0xfde047, 2);
        }

        const worldDz = (speed / 3.6) * dt * 0.85;
        dist += worldDz * 0.75;
        if (roadTex) roadTex.offset.y += worldDz * 0.055;

        // Scroll arches & buildings
        arches.forEach(a => {
          a.position.z += worldDz;
          if (a.position.z > 14) a.position.z -= 8 * 28;
        });
        buildings.forEach(b => {
          b.position.z += worldDz;
          if (b.position.z > 16) b.position.z -= 26 * 8.5;
        });

        if (nitroActive > 0) nitroActive = Math.max(0, nitroActive - dt);
        else nitroGauge = Math.min(100, nitroGauge + dt * 5.8);
        if (invuln > 0) invuln = Math.max(0, invuln - dt);

        if (dist >= cfg().goal) {
          dist = cfg().goal;
          updateHud();
          finishRace(true);
          return;
        }

        // Spawn 3D Rival Supercars
        spawnT -= dt;
        if (spawnT <= 0) {
          spawnT = cfg().spawnRate * (0.72 + Math.random() * 0.52);
          const lx = LANES[Math.floor(Math.random() * LANES.length)];
          const col = RIVAL_COLORS[Math.floor(Math.random() * RIVAL_COLORS.length)];
          const mesh = buildSupercarMesh(col, false);
          mesh.position.set(lx, 0, -145);
          scene.add(mesh);
          rivals.push({
            mesh, x: lx, z: -145,
            spd: cfg().rivalSpd * (0.8 + Math.random() * 0.35),
            passed: false, smashed: false, vx: 0, vy: 0, vz: 0
          });
        }

        // Spawn 3D Glowing Jump Ramps!
        rampT -= dt;
        if (rampT <= 0) {
          rampT = 4.2 + Math.random() * 3.0;
          const lx = LANES[Math.floor(Math.random() * LANES.length)];
          const rMesh = new T.Mesh(
            new T.BoxGeometry(2.1, 0.55, 5.2),
            new T.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, roughness: 0.25, metalness: 0.6 })
          );
          rMesh.rotation.x = 0.14;
          rMesh.position.set(lx, 0.22, -145);
          scene.add(rMesh);
          ramps.push({ mesh: rMesh, x: lx, z: -145, used: false });
        }

        // Spawn Floating 3D Nitro Orbs
        orbT -= dt;
        if (orbT <= 0) {
          orbT = 2.0 + Math.random() * 1.8;
          const lx = LANES[Math.floor(Math.random() * LANES.length)];
          const oMesh = new T.Mesh(
            new T.OctahedronGeometry(0.55, 0),
            new T.MeshBasicMaterial({ color: 0x38bdf8 })
          );
          oMesh.position.set(lx, 0.9, -145);
          scene.add(oMesh);
          orbs.push({ mesh: oMesh, x: lx, z: -145, taken: false });
        }

        // Update Rivals
        for (let i = rivals.length - 1; i >= 0; i--) {
          const r = rivals[i];
          if (r.smashed) {
            r.mesh.position.x += r.vx * dt;
            r.mesh.position.y += r.vy * dt;
            r.mesh.position.z += r.vz * dt;
            r.vy -= 18 * dt;
            r.mesh.rotation.x += dt * 7;
            r.mesh.rotation.z += dt * 9;
            if (r.mesh.position.y < -4 || r.mesh.position.z > 20) {
              scene.remove(r.mesh);
              rivals.splice(i, 1);
            }
            continue;
          }
          const relDz = Math.max(12, (speed - r.spd) / 3.6) * dt * 0.95;
          r.z += relDz;
          r.mesh.position.z = r.z;

          // Collision / Near-Miss check near player z = 0
          if (r.z > -3.1 && r.z < 2.9 && playerY < 1.35) {
            const dx = Math.abs(r.x - playerX);
            if (dx < 1.55) {
              if (nitroActive > 0) {
                // TAKEDOWN!!
                r.smashed = true;
                r.vx = (r.x >= playerX ? 1 : -1) * 18;
                r.vy = 11;
                r.vz = -14;
                takedowns += 1;
                dist = Math.min(cfg().goal, dist + 20);
                camShake = 0.32;
                playTone(620, 0.08, 'square', 0.14);
                spawnSparks(r.x, 0.8, r.z, 0x38bdf8, 22);
                showBanner('💥 TAKEDOWN! +20m', '#38bdf8');
              } else if (invuln <= 0) {
                lives -= 1;
                invuln = 1.6;
                nearMissCombo = 0;
                speed *= 0.52;
                camShake = 0.42;
                r.z = 25;
                playTone(130, 0.22, 'sawtooth', 0.16);
                spawnSparks(playerX, 0.7, -1, 0xfb7185, 24);
                showBanner('💥 CRASH!', '#fda4af');
                if (lives <= 0) {
                  updateHud();
                  finishRace(false);
                  return;
                }
              }
            } else if (!r.passed && dx < 2.85 && r.z > 0.5) {
              r.passed = true;
              nearMissCombo += 1;
              const gain = Math.min(35, 16 + nearMissCombo * 4);
              nitroGauge = Math.min(100, nitroGauge + gain);
              playTone(680 + nearMissCombo * 55, 0.07, 'sine', 0.12);
              showBanner(`⚡ NEAR MISS x${nearMissCombo}! +${gain}%`, '#fde047');
            }
          }
          if (r.z > 16) { scene.remove(r.mesh); rivals.splice(i, 1); }
        }

        // Update Jump Ramps
        for (let i = ramps.length - 1; i >= 0; i--) {
          const rp = ramps[i];
          rp.z += worldDz;
          rp.mesh.position.z = rp.z;
          if (!rp.used && rp.z > -2.5 && rp.z < 2.2 && Math.abs(rp.x - playerX) < 1.65 && playerY < 0.8) {
            rp.used = true;
            playerVy = 11.2;
            nitroGauge = Math.min(100, nitroGauge + 32);
            speed = Math.min(cfg().maxSpd * 1.3, speed + 45);
            playTone(540, 0.08, 'triangle', 0.14);
            setTimeout(() => playTone(880, 0.14, 'sine', 0.14), 70);
            showBanner('🚀 MEGA JUMP! +32% NITRO', '#7dd3fc');
          }
          if (rp.z > 16) { scene.remove(rp.mesh); ramps.splice(i, 1); }
        }

        // Update Nitro Orbs
        for (let i = orbs.length - 1; i >= 0; i--) {
          const o = orbs[i];
          o.z += worldDz;
          o.mesh.position.z = o.z;
          o.mesh.rotation.y += dt * 4.5;
          if (!o.taken && o.z > -2.2 && o.z < 2.2 && Math.abs(o.x - playerX) < 1.65) {
            o.taken = true;
            nitroGauge = Math.min(100, nitroGauge + 26);
            playTone(900, 0.08, 'sine', 0.13);
            spawnSparks(o.x, 0.9, o.z, 0x38bdf8, 12);
            showBanner('⚡ NITRO +26%', '#38bdf8');
            scene.remove(o.mesh);
            orbs.splice(i, 1);
            continue;
          }
          if (o.z > 16) { scene.remove(o.mesh); orbs.splice(i, 1); }
        }
      }

      // Update Player Supercar Transform & Flames
      if (playerCar) {
        playerCar.position.set(playerX, playerY, 0);
        playerCar.rotation.y = -steerVel * 0.022;
        playerCar.rotation.z = -steerVel * 0.018;
        playerCar.rotation.x = playerY > 0 ? Math.max(-0.22, Math.min(0.28, playerVy * 0.032)) : 0;
        playerCar.visible = !(invuln > 0 && Math.floor(invuln * 16) % 2 === 0);
        if (flameL && flameR) {
          const showF = running && (nitroActive > 0 || speed > 210);
          flameL.visible = showF; flameR.visible = showF;
          if (showF) {
            const sc = nitroActive > 0 ? (1.4 + Math.random() * 0.9) : (0.45 + Math.random() * 0.35);
            flameL.scale.set(1, sc, 1); flameR.scale.set(1, sc, 1);
            const fCol = nitroActive > 0 ? 0x38bdf8 : 0xfbbf24;
            flameL.material.color.setHex(fCol); flameR.material.color.setHex(fCol);
          }
        }
      }
      if (underLight) {
        underLight.position.set(playerX, 0.6 + playerY, 0.2);
        underLight.color.setHex(nitroActive > 0 ? 0x38bdf8 : 0xfacc15);
      }

      // Dynamic Chase Camera with FOV Warp & Banking!
      const targetFov = nitroActive > 0 ? 86 : (64 + (speed / 380) * 10);
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
      camera.position.x += (playerX * 0.72 - camera.position.x) * Math.min(1, dt * 7);
      camera.position.y += (3.55 + playerY * 0.65 - camera.position.y) * Math.min(1, dt * 7);
      if (camShake > 0.01) {
        camera.position.x += (Math.random() - 0.5) * camShake;
        camera.position.y += (Math.random() - 0.5) * camShake;
        camShake = Math.max(0, camShake - dt * 1.6);
      }
      camera.lookAt(playerX * 0.42, 1.15 + playerY * 0.35, -18);

      // Update 3D Sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.userData.life -= dt;
        if (s.userData.life <= 0) {
          scene.remove(s);
          s.material.dispose();
          sparks.splice(i, 1);
        } else {
          s.position.x += s.userData.vx * dt;
          s.position.y += s.userData.vy * dt;
          s.position.z += s.userData.vz * dt;
          s.userData.vy -= 18 * dt;
          s.material.opacity = Math.min(1, s.userData.life * 2);
        }
      }

      updateHud();
      renderer.render(scene, camera);
    }

    function loop(now) {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;
      if (isPanelVisible(root)) step(dt);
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
          <div style="position:relative; width:100%; max-width:410px; border-radius:16px; overflow:hidden; border:1.5px solid var(--border-strong); box-shadow:0 18px 40px rgba(0,0,0,0.7); background:#0c0622;">
            <canvas id="rcCanvas" width="720" height="820" style="display:block; width:100%; height:auto; touch-action:none;"></canvas>
            <div style="position:absolute; top:10px; left:12px; right:12px; display:flex; justify-content:space-between; align-items:center; pointer-events:none;">
              <div id="rcSpeedHud" style="background:rgba(6,10,24,0.8); border:1px solid rgba(56,189,248,0.45); color:#fef08a; font-size:14px; font-weight:900; padding:4px 11px; border-radius:999px;">0 KM/H</div>
              <div style="width:128px; background:rgba(6,10,24,0.8); border:1px solid rgba(250,204,21,0.45); border-radius:999px; padding:3px;">
                <div id="rcNitroBar" style="height:10px; width:55%; border-radius:999px; background:linear-gradient(90deg,#f59e0b,#fde047); transition:width 0.1s;"></div>
              </div>
            </div>
            <div id="rcBanner" style="position:absolute; top:38%; left:50%; transform:translate(-50%,0); font-size:22px; font-weight:900; text-shadow:0 3px 14px rgba(0,0,0,0.95); pointer-events:none; opacity:0; transition:all 0.2s ease; white-space:nowrap;"></div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1.25fr 1fr; gap:8px; width:100%; max-width:410px; margin-top:10px;">
            <button class="btn" id="rcLeft" style="padding:16px 6px; font-size:16px; border:2px solid #56ccf2; color:#9be7ff; user-select:none; -webkit-user-select:none;">◀ 좌회전</button>
            <button class="btn btn-primary" id="rcNitroBtn" style="padding:16px 6px; font-size:14px; font-weight:900; user-select:none; -webkit-user-select:none;">⚡ NITRO 발사!</button>
            <button class="btn" id="rcRight" style="padding:16px 6px; font-size:16px; border:2px solid #56ccf2; color:#9be7ff; user-select:none; -webkit-user-select:none;">우회전 ▶</button>
          </div>
          <div id="rcResult" style="width:100%; max-width:410px;"></div>
        </div>
      `;

      const bindHold = (el, setter) => {
        el.addEventListener('pointerdown', e => {
          e.preventDefault();
          if (!running && !ended) running = true;
          setter(true);
        });
        const release = () => setter(false);
        el.addEventListener('pointerup', release);
        el.addEventListener('pointerleave', release);
        el.addEventListener('pointercancel', release);
      };
      bindHold(root.querySelector('#rcLeft'), v => { holdLeft = v; });
      bindHold(root.querySelector('#rcRight'), v => { holdRight = v; });
      root.querySelector('#rcNitroBtn').addEventListener('pointerdown', e => { e.preventDefault(); activateNitro(); });

      const cv = root.querySelector('#rcCanvas');
      cv.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!running && !ended) running = true;
        touchDragX = e.clientX;
        cv.setPointerCapture(e.pointerId);
      });
      cv.addEventListener('pointermove', e => {
        if (touchDragX === null) return;
        const dx = e.clientX - touchDragX;
        steerInput = Math.max(-1, Math.min(1, dx / 44));
      });
      const endDrag = () => { touchDragX = null; steerInput = 0; };
      cv.addEventListener('pointerup', endDrag);
      cv.addEventListener('pointercancel', endDrag);

      root.querySelectorAll('[data-rc-lvl]').forEach(b => b.onclick = () => resetGame(b.dataset.rcLvl));
    }

    window.addEventListener('keydown', e => {
      if (!isPanelVisible(root)) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); if (!running && !ended) running = true; holdLeft = true; }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); if (!running && !ended) running = true; holdRight = true; }
      else if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); activateNitro(); }
    });
    window.addEventListener('keyup', e => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') holdLeft = false;
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') holdRight = false;
    });

    renderShell();
    ensureThree().then(T => {
      THREE_REF = T;
      const cv = root.querySelector('#rcCanvas');
      if (!cv) return;
      buildScene(cv);
      resetGame(levelKey);
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    }).catch(() => {
      const box = root.querySelector('#rcResult');
      if (box) box.innerHTML = '<div style="padding:12px; color:#fda4af; text-align:center;">3D 엔진 로딩에 실패했어요. 인터넷 연결을 확인 후 새로고침해 주세요.</div>';
    });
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
