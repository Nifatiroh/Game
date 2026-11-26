$(function () {
  'use strict';

  //ด่านทั้งหมด
  const LEVELS = [
    { level: 1, cols: 8, rows: 8, time: 120, traps: 0, keys: 0, enemies: 0, darkMode: false, label: 'Easy 🌟' },
    { level: 2, cols: 11, rows: 11, time: 110, traps: 1, keys: 0, enemies: 0, darkMode: false, label: 'ระวังกับดัก ⚡' },
    { level: 3, cols: 13, rows: 13, time: 100, traps: 2, keys: 1, enemies: 0, darkMode: false, label: 'ค้นหากุญแจสีทอง 🔑' },
    { level: 4, cols: 15, rows: 15, time: 90, traps: 2, keys: 1, enemies: 1, darkMode: false, label: 'ผู้พิทักษ์เขาวงกต 👾' },
    { level: 5, cols: 17, rows: 17, time: 80, traps: 2, keys: 1, enemies: 1, darkMode: true, label: 'แสงไฟฉายในความมืด 🔦' },
  ];

  const state = {
    currentLevelIdx: 0,
    totalScore: 0,
    totalTimeUsed: 0,
    timeLeft: 0,
    timerInterval: null,
    enemyMoveInterval: null,
    running: false,
    player: { col: 0, row: 0 },
    playerAnimOffset: { x: 0, y: 0 },
    isMoving: false,
    maze: [],
    keys: [],
    collectedKeys: 0,
    traps: [],
    enemies: [],
    cellSize: 28,
    particles: [],
  };

  const canvas = document.getElementById('maze-canvas');
  const ctx = canvas.getContext('2d');
  const darkCanvas = document.getElementById('dark-overlay');
  const darkCtx = darkCanvas.getContext('2d');
  const pCanvas = document.getElementById('particle-canvas');
  const pCtx = pCanvas.getContext('2d');

  let animFrameId = null;

  function showScreen(id) {
    $('.screen').removeClass('active');
    setTimeout(() => $('#' + id).addClass('active'), 50);
  }

  function updateStartHighScore() {
    const hs = parseInt(localStorage.getItem('mazeAdventureHighScore') || localStorage.getItem('neonMazeHighScore') || '0');
    $('#start-highscore').text(hs.toLocaleString());
  }

  // เริ่มเกมใหม่
  function startGame() {
    state.currentLevelIdx = 0;
    state.totalScore = 0;
    state.totalTimeUsed = 0;

    showScreen('game-screen');
    loadLevel(0);
  }

  function loadLevel(idx) {
    state.currentLevelIdx = idx;
    const cfg = LEVELS[idx];

    stopGameIntervals();

    state.maze = generateMaze(cfg.cols, cfg.rows);

    const items = generateItems(cfg);
    state.traps = items.traps;
    state.keys = items.keys;
    state.enemies = items.enemies;

    state.player = { col: 0, row: 0 };
    state.playerAnimOffset = { x: 0, y: 0 };
    state.isMoving = false;
    state.collectedKeys = 0;
    state.timeLeft = cfg.time;
    state.particles = [];
    state.running = false;

    computeCellSize(cfg);
    canvas.width = cfg.cols * state.cellSize;
    canvas.height = cfg.rows * state.cellSize;
    darkCanvas.width = canvas.width;
    darkCanvas.height = canvas.height;
    darkCanvas.style.display = cfg.darkMode ? 'block' : 'none';

    updateStatusBar();

    showTransition(cfg.level, cfg.label, () => {
      state.running = true;
      startTimer();
      if (cfg.enemies > 0) startEnemyMovement(cfg);
      startRenderLoop();
    });
  }

  function generateItems(cfg) {
    const { cols, rows, traps: nT, keys: nK, enemies: nE } = cfg;
    const pool = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === 0 && c === 0) continue;
        if (r === rows - 1 && c === cols - 1) continue;
        if (r <= 1 && c <= 1) continue;
        pool.push({ col: c, row: r });
      }
    }
    shuffle(pool);

    return {
      traps: pool.slice(0, nT),
      keys: pool.slice(nT, nT + nK),
      enemies: pool.slice(nT + nK, nT + nK + nE).map(p => ({
        col: p.col,
        row: p.row,
        prevCol: p.col,
        prevRow: p.row,
        animProgress: 1
      }))
    };
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  function generateMaze(cols, rows) {
    const grid = [];
    for (let r = 0; r < rows; r++) {
      grid[r] = [];
      for (let c = 0; c < cols; c++) {
        grid[r][c] = { top: true, right: true, bottom: true, left: true, visited: false };
      }
    }

    const DIRS = [
      [-1, 0, 'top', 'bottom'],
      [0, 1, 'right', 'left'],
      [1, 0, 'bottom', 'top'],
      [0, -1, 'left', 'right']
    ];

    const stack = [{ r: 0, c: 0 }];
    grid[0][0].visited = true;
    let visited = 1;
    const total = cols * rows;

    while (visited < total) {
      const curr = stack[stack.length - 1];
      const shuffled = DIRS.slice().sort(() => Math.random() - 0.5);
      let moved = false;

      for (const [dr, dc, wC, wN] of shuffled) {
        const nr = curr.r + dr, nc = curr.c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !grid[nr][nc].visited) {
          grid[curr.r][curr.c][wC] = false;
          grid[nr][nc][wN] = false;
          grid[nr][nc].visited = true;
          stack.push({ r: nr, c: nc });
          visited++;
          moved = true;
          break;
        }
      }
      if (!moved) stack.pop();
    }
    return grid;
  }

  function computeCellSize(cfg) {
    const wrapper = document.getElementById('canvas-wrapper');
    const dpadRes = window.innerWidth <= 600 ? 155 : 180;
    const maxW = wrapper.clientWidth - 24;
    const maxH = wrapper.clientHeight - dpadRes;
    const byW = Math.floor(maxW / cfg.cols);
    const byH = Math.floor(maxH / cfg.rows);
    state.cellSize = Math.max(14, Math.min(byW, byH, 44));
  }

  function startTimer() {
    updateTimerDisplay();
    state.timerInterval = setInterval(() => {
      if (!state.running) return;
      state.timeLeft--;
      updateTimerDisplay();
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        triggerGameOver('time');
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    const $el = $('#timer-display');
    $el.text(state.timeLeft);
    if (state.timeLeft <= 15) {
      $el.addClass('warning');
    } else {
      $el.removeClass('warning');
    }
  }

  function updateStatusBar() {
    const cfg = LEVELS[state.currentLevelIdx];
    $('#level-badge').text(cfg.level);
    $('#score-display').text(state.totalScore.toLocaleString());
    updateTimerDisplay();

    if (cfg.keys > 0) {
      if (state.collectedKeys >= cfg.keys) {
        $('#key-display').text('ครบแล้ว 🔑').css('color', '#00ff88');
      } else {
        $('#key-display').text(state.collectedKeys + '/' + cfg.keys + ' 🔑').css('color', '#ffcc00');
      }
    } else {
      $('#key-display').text('–').css('color', 'var(--text-muted)');
    }
  }

  function movePlayer(dir) {
    if (!state.running || state.isMoving) return;

    const { col, row } = state.player;
    const cell = state.maze[row][col];
    const cfg = LEVELS[state.currentLevelIdx];

    let nc = col, nr = row;
    if (dir === 'up' && !cell.top) nr--;
    if (dir === 'down' && !cell.bottom) nr++;
    if (dir === 'left' && !cell.left) nc--;
    if (dir === 'right' && !cell.right) nc++;
    if (nc === col && nr === row) return;

    animatePlayerMove(col, row, nc, nr, () => {
      state.player.col = nc;
      state.player.row = nr;
      checkCellEvents(nc, nr, cfg);
    });
  }

  function animatePlayerMove(fromC, fromR, toC, toR, onDone) {
    const cs = state.cellSize;
    const dx = (toC - fromC) * cs;
    const dy = (toR - fromR) * cs;
    const dur = 100;
    const t0 = performance.now();

    state.isMoving = true;
    state.playerAnimOffset = { x: 0, y: 0 };

    function step(now) {
      const t = Math.min((now - t0) / dur, 1);
      const ease = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      state.playerAnimOffset = { x: dx * ease, y: dy * ease };

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        state.playerAnimOffset = { x: 0, y: 0 };
        state.isMoving = false;
        if (onDone) onDone();
      }
    }
    requestAnimationFrame(step);
  }

  function checkCellEvents(col, row, cfg) {
    const ki = state.keys.findIndex(k => k.col === col && k.row === row);
    if (ki !== -1) {
      state.keys.splice(ki, 1);
      state.collectedKeys++;
      updateStatusBar();
      spawnParticles(col, row, '#ffcc00', 16);
      flashScreen('rgba(255, 204, 0, 0.25)');
    }

    const ti = state.traps.findIndex(t => t.col === col && t.row === row);
    if (ti !== -1) {
      state.traps.splice(ti, 1);
      state.timeLeft = Math.max(0, state.timeLeft - 3);
      updateTimerDisplay();
      spawnParticles(col, row, '#ff6600', 12);
      flashScreen('rgba(255, 102, 0, 0.35)');
      if (state.timeLeft <= 0) {
        triggerGameOver('time');
        return;
      }
    }

    if (state.enemies.some(e => e.col === col && e.row === row)) {
      triggerGameOver('enemy');
      return;
    }

    if (col === cfg.cols - 1 && row === cfg.rows - 1) {
      if (state.collectedKeys < cfg.keys) {
        flashScreen('rgba(255, 204, 0, 0.3)');
        return;
      }
      triggerLevelClear();
    }
  }

  function flashScreen(color) {
    const $f = $('<div>').css({
      position: 'fixed',
      inset: 0,
      background: color,
      zIndex: 50,
      pointerEvents: 'none'
    }).appendTo('body');
    $f.animate({ opacity: 0 }, 400, () => $f.remove());
  }

  const CONFETTI_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

  function spawnParticles(col, row, defaultColor, count) {
    const cs = state.cellSize;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + (col + 0.5) * cs;
    const cy = rect.top + (row + 0.5) * cs;

    for (let i = 0; i < count; i++) {
      const color = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      state.particles.push({
        x: cx,
        y: cy,
        vx: (Math.random() - 0.5) * 5,
        vy: (Math.random() - 0.5) * 5,
        life: 1,
        color: defaultColor || color,
        size: Math.random() * 3 + 2.5
      });
    }
  }

  function updateParticles() {
    pCanvas.width = window.innerWidth;
    pCanvas.height = window.innerHeight;
    pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);

    state.particles = state.particles.filter(p => p.life > 0);
    state.particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.15;
      p.life -= 0.04;
      pCtx.globalAlpha = Math.max(0, p.life);
      pCtx.fillStyle = p.color;
      pCtx.beginPath();
      pCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      pCtx.fill();
    });
    pCtx.globalAlpha = 1;
  }

  function startEnemyMovement(cfg) {
    const DIRS = [
      { dr: -1, dc: 0, w: 'top' },
      { dr: 0, dc: 1, w: 'right' },
      { dr: 1, dc: 0, w: 'bottom' },
      { dr: 0, dc: -1, w: 'left' }
    ];

    state.enemyMoveInterval = setInterval(() => {
      if (!state.running) return;
      state.enemies.forEach(enemy => {
        const cell = state.maze[enemy.row][enemy.col];
        const shuffled = DIRS.slice().sort(() => Math.random() - 0.5);

        for (const d of shuffled) {
          const nr = enemy.row + d.dr, nc = enemy.col + d.dc;
          if (nr >= 0 && nr < cfg.rows && nc >= 0 && nc < cfg.cols && !cell[d.w]) {

            if (nr === state.player.row && nc === state.player.col) {
              continue;
            }

            enemy.prevCol = enemy.col;
            enemy.prevRow = enemy.row;
            enemy.col = nc;
            enemy.row = nr;
            enemy.animProgress = 0;
            break;
          }
        }
        if (enemy.col === state.player.col && enemy.row === state.player.row) {
          triggerGameOver('enemy');
        }
      });
    }, 1100);
  }

  function startRenderLoop() {
    function loop() {
      if (!state.running) return;
      animFrameId = requestAnimationFrame(loop);

      state.enemies.forEach(e => {
        if (e.animProgress < 1) {
          e.animProgress = Math.min(1, e.animProgress + 0.08);
        }
      });

      renderMaze();
      if (LEVELS[state.currentLevelIdx].darkMode) {
        renderDarkOverlay();
      }
      updateParticles();
    }
    loop();
  }

  function renderMaze() {
    const cfg = LEVELS[state.currentLevelIdx];
    const cs = state.cellSize;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(c * cs + 1, r * cs + 1, cs - 2, cs - 2);
      }
    }

    state.traps.forEach(t => drawTrap(t.col, t.row, cs));
    state.keys.forEach(k => drawKey(k.col, k.row, cs));
    drawExit(cfg.cols - 1, cfg.rows - 1, cs, cfg.keys);

    state.enemies.forEach(e => {
      const ex = (e.prevCol + (e.col - e.prevCol) * e.animProgress) * cs + cs / 2;
      const ey = (e.prevRow + (e.row - e.prevRow) * e.animProgress) * cs + cs / 2;
      drawEnemy(ex, ey, cs);
    });

    const px = state.player.col * cs + cs / 2 + state.playerAnimOffset.x;
    const py = state.player.row * cs + cs / 2 + state.playerAnimOffset.y;
    drawPlayer(px, py, cs);

    drawWalls(cfg.cols, cfg.rows, cs);
  }

  function drawWalls(cols, rows, cs) {
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(2.5, cs * 0.08);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowBlur = 0;
    ctx.beginPath();

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = state.maze[r][c];
        const x = c * cs, y = r * cs;
        if (cell.top) { ctx.moveTo(x, y); ctx.lineTo(x + cs, y); }
        if (cell.right) { ctx.moveTo(x + cs, y); ctx.lineTo(x + cs, y + cs); }
        if (cell.bottom) { ctx.moveTo(x, y + cs); ctx.lineTo(x + cs, y + cs); }
        if (cell.left) { ctx.moveTo(x, y); ctx.lineTo(x, y + cs); }
      }
    }
    ctx.stroke();
  }

  function drawPlayer(x, y, cs) {
    const r = cs * 0.35;

    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, cs * 0.07);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawExit(col, row, cs, keysNeeded) {
    const locked = state.collectedKeys < keysNeeded;
    const x = col * cs, y = row * cs;

    ctx.fillStyle = locked ? '#334155' : '#10b981';
    ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);

    ctx.strokeStyle = locked ? '#475569' : '#059669';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 2, y + 2, cs - 4, cs - 4);

    ctx.font = Math.max(10, cs * 0.52) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(locked ? '🔒' : '🚪', x + cs / 2, y + cs / 2);
  }

  function drawKey(col, row, cs) {
    const bob = Math.sin(Date.now() / 350) * 2;
    ctx.font = Math.max(10, cs * 0.55) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔑', col * cs + cs / 2, row * cs + cs / 2 + bob);
  }

  function drawTrap(col, row, cs) {
    ctx.fillStyle = 'rgba(249, 115, 22, 0.2)';
    ctx.fillRect(col * cs + 2, row * cs + 2, cs - 4, cs - 4);

    ctx.strokeStyle = 'rgba(249, 115, 22, 0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(col * cs + 2, row * cs + 2, cs - 4, cs - 4);

    ctx.font = Math.max(10, cs * 0.5) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡', col * cs + cs / 2, row * cs + cs / 2);
  }

  function drawEnemy(x, y, cs) {
    const r = cs * 0.35;

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, cs * 0.07);
    ctx.stroke();

    ctx.font = Math.max(9, cs * 0.42) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('👾', x, y + 1);
  }

  function renderDarkOverlay() {
    const cs = state.cellSize;
    const px = (state.player.col + 0.5) * cs + state.playerAnimOffset.x;
    const py = (state.player.row + 0.5) * cs + state.playerAnimOffset.y;
    const rad = cs * 3.8;

    darkCtx.clearRect(0, 0, darkCanvas.width, darkCanvas.height);
    darkCtx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    darkCtx.fillRect(0, 0, darkCanvas.width, darkCanvas.height);

    const grad = darkCtx.createRadialGradient(px, py, 0, px, py, rad);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.65, 'rgba(0,0,0,1)');
    grad.addColorStop(0.9, 'rgba(0,0,0,0.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    darkCtx.globalCompositeOperation = 'destination-out';
    darkCtx.fillStyle = grad;
    darkCtx.beginPath();
    darkCtx.arc(px, py, rad, 0, Math.PI * 2);
    darkCtx.fill();
    darkCtx.globalCompositeOperation = 'source-over';

    const mRect = canvas.getBoundingClientRect();
    const wRect = document.getElementById('canvas-wrapper').getBoundingClientRect();
    darkCanvas.style.top = (mRect.top - wRect.top) + 'px';
    darkCanvas.style.left = (mRect.left - wRect.left) + 'px';
  }

  function triggerLevelClear() {
    if (!state.running) return;
    state.running = false;
    stopGameIntervals();

    const cfg = LEVELS[state.currentLevelIdx];
    const secLeft = state.timeLeft;
    const timeUsed = cfg.time - secLeft;
    const timeBonus = secLeft * 10;
    const levelBonus = cfg.level * 100;
    const levelScore = timeBonus + levelBonus;

    state.totalScore += levelScore;
    state.totalTimeUsed += timeUsed;

    spawnParticles(cfg.cols / 2, cfg.rows / 2, null, 40);

    $('#clear-title').text(`ผ่านด่านที่ ${cfg.level} แล้ว! 🎉`);
    $('#clear-time-left').text(`+${timeBonus.toLocaleString()} (${secLeft} วิ)`);
    $('#clear-level-bonus').text(`+${levelBonus.toLocaleString()}`);
    $('#clear-level-score').text(`+${levelScore.toLocaleString()}`);
    $('#clear-total-score').text(state.totalScore.toLocaleString());

    const isLastLevel = state.currentLevelIdx >= LEVELS.length - 1;
    $('#btn-next-level').text(isLastLevel ? '🏆 สรุปผลชนะเกม' : '▶ ด่านต่อไป');

    $('#modal-clear').addClass('show');
  }

  function triggerGameOver(reason) {
    if (!state.running) return;
    state.running = false;
    stopGameIntervals();

    flashScreen('rgba(239, 68, 68, 0.25)');

    if (reason === 'enemy') {
      $('#over-icon').text('👾');
      $('#over-title').text('ถูกจับได้!');
      $('#over-reason').text('คุณเดินชนผู้พิทักษ์เขาวงกต');
    } else {
      $('#over-icon').text('⏰');
      $('#over-title').text('หมดเวลา!');
      $('#over-reason').text('เวลาในด่านนี้หมดลงแล้ว');
    }

    $('#over-score').text(state.totalScore.toLocaleString());

    setTimeout(() => {
      $('#modal-over').addClass('show');
    }, 350);
  }

  function showEndScreen() {
    stopGameIntervals();

    const prevHigh = parseInt(localStorage.getItem('mazeAdventureHighScore') || localStorage.getItem('neonMazeHighScore') || '0');
    const isNewRecord = state.totalScore > prevHigh;

    if (isNewRecord) {
      localStorage.setItem('mazeAdventureHighScore', state.totalScore.toString());
      localStorage.setItem('neonMazeHighScore', state.totalScore.toString());
      $('#end-new-record').removeClass('hidden');
    } else {
      $('#end-new-record').addClass('hidden');
    }

    $('#final-score').text(state.totalScore.toLocaleString() + ' คะแนน');
    $('#final-time').text(state.totalTimeUsed + ' วิ');
    $('#final-highscore').text(Math.max(prevHigh, state.totalScore).toLocaleString() + ' คะแนน');

    showScreen('end-screen');
  }

  function showTransition(levelNum, label, callback) {
    $('#transition-text').text('ด่านที่ ' + levelNum);
    $('#transition-sub').text(label);
    $('#level-transition').addClass('show');

    setTimeout(() => {
      $('#level-transition').removeClass('show');
      setTimeout(callback, 300);
    }, 1400);
  }

  function stopGameIntervals() {
    clearInterval(state.timerInterval);
    clearInterval(state.enemyMoveInterval);
    cancelAnimationFrame(animFrameId);
  }

  function goToMenu() {
    $('.modal-overlay').removeClass('show');
    state.running = false;
    stopGameIntervals();
    updateStartHighScore();
    showScreen('start-screen');
  }


  $('#btn-start').on('click', startGame);
  $('#btn-howto').on('click', () => showScreen('howto-screen'));
  $('#btn-back-from-howto').on('click', () => showScreen('start-screen'));

  $('#btn-next-level').on('click', () => {
    $('#modal-clear').removeClass('show');
    const isLastLevel = state.currentLevelIdx >= LEVELS.length - 1;
    setTimeout(() => {
      if (isLastLevel) {
        showEndScreen();
      } else {
        loadLevel(state.currentLevelIdx + 1);
      }
    }, 250);
  });

  $('#btn-retry').on('click', () => {
    $('#modal-over').removeClass('show');
    setTimeout(() => {
      loadLevel(state.currentLevelIdx);
    }, 250);
  });

  $('#btn-over-menu').on('click', goToMenu);

  $('#btn-play-again').on('click', startGame);
  $('#btn-back-to-menu').on('click', goToMenu);

  $('#quit-btn').on('click', () => {
    if (confirm('คุณต้องการออกจากเกมและกลับหน้าหลักหรือไม่?')) {
      goToMenu();
    }
  });

  $(document).on('keydown', function (e) {
    const map = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      w: 'up', W: 'up', s: 'down', S: 'down', a: 'left', A: 'left', d: 'right', D: 'right'
    };
    const dir = map[e.key];
    if (dir) {
      e.preventDefault();
      movePlayer(dir);
    }
  });

  $('#dpad').on('touchstart mousedown', '.dpad-btn[data-dir]', function (e) {
    e.preventDefault();
    const dir = $(this).data('dir');
    if (dir) {
      $(this).addClass('pressed');
      movePlayer(dir);
    }
  });

  $('#dpad').on('touchend mouseup mouseleave', '.dpad-btn', function () {
    $(this).removeClass('pressed');
  });

  let swX = 0, swY = 0;
  $('#canvas-wrapper')
    .on('touchstart', e => {
      swX = e.originalEvent.touches[0].clientX;
      swY = e.originalEvent.touches[0].clientY;
    })
    .on('touchend', e => {
      const dx = e.originalEvent.changedTouches[0].clientX - swX;
      const dy = e.originalEvent.changedTouches[0].clientY - swY;
      const MIN = 24;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > MIN) movePlayer('right');
        else if (dx < -MIN) movePlayer('left');
      } else {
        if (dy > MIN) movePlayer('down');
        else if (dy < -MIN) movePlayer('up');
      }
    });

  let resizeTimer;
  $(window).on('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.running) {
        const cfg = LEVELS[state.currentLevelIdx];
        computeCellSize(cfg);
        canvas.width = cfg.cols * state.cellSize;
        canvas.height = cfg.rows * state.cellSize;
        darkCanvas.width = canvas.width;
        darkCanvas.height = canvas.height;
      }
    }, 200);
  });

  function init() {
    updateStartHighScore();
    showScreen('start-screen');
  }

  init();

}); 