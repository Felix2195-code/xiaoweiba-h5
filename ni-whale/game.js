// game.js —— 《捏鲸鱼 · 减压神器》v1（Canvas 竖屏，纯端内，无外部请求）
// 玩法：点按/长按鲸鱼娘 → 果冻挤压回弹 + 爱心粒子 + 小屁巴风吐槽 + 捏数段位 → 战绩卡截图晒。
(function () {
  'use strict';

  var canvas, ctx, W, H, DPR;
  var whaleImg = new Image();
  whaleImg.src = 'whale.png';

  var LINES = [
    '捏我干嘛！……行吧，再捏一下',
    '再捏就要扁成鲸鱼饼了喵！',
    '喂喂喂 报警了喵！',
    '好啦好啦 给你捏～',
    '你再捏 我就唱歌给你听（真的）',
    '谐音梗扣钱！',
    '呜……昨天刚做的造型',
    '轻点！这里刚做完保养',
    '捏出声了！丢死人了喵',
    '你至于吗 就为捏这一下',
    '本系统正式抗议！抗议无效是吧',
    '主人捏我可以，别捏脸！',
    '今天是果冻做的，一捏一个坑',
    '再捏下去 我要去找客服了',
    '哼，看在你每天喂我的份上',
  ];
  var RARE = ['🌟 稀有语音：主人最棒！（捏出来的真心话）', '🌟 隐藏语音：再捏 100 下我就唱歌！'];
  var RANKS = [
    [10, '捏鱼实习生'], [50, '熟练捏手'], [200, '捏鱼狂魔'],
    [500, '鲸鱼挚友'], [1000, '捏鱼成佛'],
  ];

  var hit = [];
  var st = { count: 0, sy: 1, sx: 1, vy: 0, vx: 0, line: '', lineLife: 0, lastSquish: 0, particles: [], rare: 0, best: '' };
  var pressing = false;
  var floaters = [];

  function rank() { var r = '捏鱼萌新'; for (var i = 0; i < RANKS.length; i++) if (st.count >= RANKS[i][0]) r = RANKS[i][1]; return r; }

  function rr(x, y, w2, h2, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w2, y, x + w2, y + h2, r);
    ctx.arcTo(x + w2, y + h2, x, y + h2, r);
    ctx.arcTo(x, y + h2, x, y, r);
    ctx.arcTo(x, y, x + w2, y, r);
    ctx.closePath();
  }
  function panel(x, y, w2, h2, fill) {
    ctx.fillStyle = fill || 'rgba(24,34,66,0.72)';
    rr(x, y, w2, h2, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,200,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  }
  function txt(s, x, y, size, color, bold, maxW) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = color; ctx.textBaseline = 'top';
    if (maxW) ctx.fillText(s, x, y, maxW); else ctx.fillText(s, x, y);
  }
  function wrap(s, size, maxW) {
    ctx.font = size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    var lines = [], line = '';
    for (var i = 0; i < s.length; i++) {
      var t = line + s[i];
      if (ctx.measureText(t).width > maxW) { lines.push(line); line = s[i]; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }
  function button(x, y, w2, h2, label, sub, cb, opts) {
    opts = opts || {};
    ctx.fillStyle = opts.disabled ? 'rgba(70,80,110,0.5)' : (opts.hot ? 'rgba(255,130,180,0.30)' : 'rgba(90,50,110,0.85)');
    rr(x, y, w2, h2, 12); ctx.fill();
    ctx.strokeStyle = opts.disabled ? 'rgba(120,130,160,0.3)' : 'rgba(255,170,200,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
    txt(label, x + w2 / 2, y + (sub ? h2 * 0.20 : h2 * 0.32), 18, opts.disabled ? '#8b93b5' : '#fff0f6', true);
    if (sub) txt(sub, x + w2 / 2, y + h2 * 0.55, 11.5, '#e5b8d0', false);
    if (!opts.disabled && !opts.noHit) hit.push({ x: x, y: y, w: w2, h: h2, cb: cb });
  }

  function squish() {
    st.sy = 0.62; st.sx = 1.34;
    st.count++;
    var pool = Math.random() < 0.05 ? RARE : LINES;
    st.line = pool[Math.floor(Math.random() * pool.length)];
    st.lineLife = 2.2;
    // 爱心粒子
    var cx = W / 2, cy = H * 0.46;
    for (var i = 0; i < 6; i++) {
      st.particles.push({
        x: cx + (Math.random() - 0.5) * 160, y: cy,
        vx: (Math.random() - 0.5) * 90, vy: -120 - Math.random() * 90,
        life: 1.0, t: Math.random() < 0.3 ? '✨' : (Math.random() < 0.5 ? '💗' : '🐟'),
        s: 16 + Math.random() * 14,
      });
    }
    floaters.push({ t: '+' + 1, x: cx + (Math.random() - 0.5) * 100, y: cy - 120, vy: -50, life: 0.9, c: '#ffd6e8', size: 20 });
    // 段位升级提示
    for (var j = 0; j < RANKS.length; j++) {
      if (st.count === RANKS[j][0]) {
        st.line = '🏅 段位提升——' + RANKS[j][1] + '！';
        st.lineLife = 2.6;
        for (var k = 0; k < 10; k++) st.particles.push({ x: cx + (Math.random() - 0.5) * 240, y: cy - 60, vx: (Math.random() - 0.5) * 160, vy: -160 - Math.random() * 120, life: 1.3, t: '🎉', s: 18 + Math.random() * 16 });
      }
    }
  }

  function drawBg() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#20103a'); g.addColorStop(0.5, '#2c1448'); g.addColorStop(1, '#43195a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 漂浮泡泡背景
    ctx.fillStyle = 'rgba(255,170,200,0.08)';
    for (var i = 0; i < 14; i++) {
      var px = (i * 97 + (now3 / 40) % W * ((i % 3) + 1) * 0.2) % W;
      var py = (i * 61 + (now3 / 30) % H) % H;
      ctx.beginPath(); ctx.arc(px, py, 6 + (i % 4) * 5, 0, 7); ctx.fill();
    }
  }
  var now3 = 0;

  function drawTop() {
    panel(12, 8, W - 24, 64);
    txt('🐟 捏鲸鱼 · 减压神器', W / 2, 14, 17, '#ffd6e8', true);
    txt('已捏 ' + st.count + ' 次 · 段位【' + rank() + '】', W / 2, 42, 13, '#e5b8d0');
  }

  function drawWhale() {
    var size = Math.min(W * 0.72, 300) * st.sx;
    var h = size * st.sy;
    var cx = W / 2, cy = H * 0.46;
    if (whaleImg.complete && whaleImg.naturalWidth) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.drawImage(whaleImg, -size / 2, -h / 2, size, h);
      ctx.restore();
    }
    // 果冻高光
    ctx.strokeStyle = 'rgba(255,200,230,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx - size * 0.18, cy - h * 0.1, size * 0.34, Math.PI * 0.85, Math.PI * 1.45); ctx.stroke();
    // 吐槽气泡
    if (st.lineLife > 0 && st.line) {
      var rows = wrap(st.line, 13.5, W - 80);
      var bh2 = rows.length * 20 + 20;
      panel(20, cy - h / 2 - 24 - bh2, W - 40, bh2, 'rgba(255,240,248,0.92)');
      rows.forEach(function (ln, i) { txt(ln, W / 2, cy - h / 2 - 14 - bh2 + 10 + i * 20, 13.5, '#7a2f6a', true, W - 64); });
    }
    if (st.count >= 10) {
      button(24, H - 110, W - 48, 88, '战绩卡', '段位 / 称号 / 晒图', function () { scene = 'card'; }, { hot: true });
      txt('点按或长按鲸鱼娘继续捏～', W / 2, H - 122, 11, '#b98cb8');
    } else {
      txt('点按或长按鲸鱼娘开始捏～捏 10 次解锁战绩卡', W / 2, H - 122, 11.5, '#b98cb8');
    }
  }

  var scene = 'squish'; // squish | card
  function drawCard() {
    txt('🏅 捏鲸鱼战绩卡', W / 2, 36, 22, '#ffd6e8', true);
    var honor = rank();
    txt('称号：【' + honor + '】', W / 2, 76, 16, '#9fc0ff', true);
    var y = 112;
    panel(24, y, W - 48, 168);
    var rows = [
      ['累计捏数', st.count + ' 次'],
      ['稀有语音', st.rare + ' 次'],
      ['当前段位', honor],
      ['称号评语', st.count >= 500 ? '鲸鱼见了你绕路走' : st.count >= 200 ? '手速已入化境' : '减压小有成就'],
    ];
    rows.forEach(function (r, i) {
      txt(r[0], 40, y + 14 + i * 32, 12.5, '#c99cc9');
      txt(String(r[1]), 150, y + 12 + i * 32, 14, '#fff0f6', true, W - 190);
    });
    txt('长按或截图，晒出你的减压战绩！', W / 2, y + 184, 12.5, '#ffd6e8');
    button(24, H - 110, W - 48, 88, '回去继续捏', '鲸鱼娘还在等你', function () { scene = 'squish'; }, { hot: true });
  }

  function frame(ts) {
    var dt = Math.min(0.05, (ts - now3) / 1000 || 0.016);
    now3 = ts;
    hit = [];
    drawBg();
    // 果冻弹簧回弹
    st.vy += (1 - st.sy) * 90 * dt;
    st.vy *= (1 - 6 * dt);
    st.sy += st.vy * dt;
    st.vx += (1 - st.sx) * 90 * dt;
    st.vx *= (1 - 6 * dt);
    st.sx += st.vx * dt;
    if (st.lineLife > 0) st.lineLife -= dt;
    // 长按连捏
    if (pressing && ts - st.lastSquish > 280) { st.lastSquish = ts; squish(); }
    ctx.save();
    if (scene === 'squish') { drawTop(); drawWhale(); }
    else if (scene === 'card') drawCard();
    // 粒子
    for (var i = st.particles.length - 1; i >= 0; i--) {
      var p2 = st.particles[i];
      p2.x += p2.vx * dt; p2.y += p2.vy * dt; p2.vy += 60 * dt; p2.life -= dt;
      if (p2.life <= 0) { st.particles.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, Math.min(1, p2.life * 1.4));
      txt(p2.t, p2.x, p2.y, p2.s, '#fff', false);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    requestAnimationFrame(frame);
  }
  function toLocal(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  function bindInput() {
    canvas.addEventListener('pointerdown', function (e) {
      var p2 = toLocal(e);
      for (var i = hit.length - 1; i >= 0; i--) {
        var h2 = hit[i];
        if (p2.x >= h2.x && p2.x <= h2.x + h2.w && p2.y >= h2.y && p2.y <= h2.y + h2.h) { if (h2.cb) h2.cb(); return; }
      }
      if (scene === 'squish') { pressing = true; st.lastSquish = performance.now(); squish(); }
    });
    canvas.addEventListener('pointerup', function () { pressing = false; });
    canvas.addEventListener('pointerleave', function () { pressing = false; });
  }
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = Math.min(window.innerWidth, 460);
    H = window.innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('load', function () {
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    resize();
    bindInput();
    requestAnimationFrame(frame);
  });
})();
