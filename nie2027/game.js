// game.js —— 《捏一捏 · 解压美食铺》v4（Canvas 竖屏，纯端内）
// v4：5帧取帧画面 + WebAudio 纯物体拟音 + 图片瘦身(11.8MB→0.97MB) + 加载转圈提示 + 音频预热消延迟
(function () {
  'use strict';

  var canvas, ctx, W, H, DPR;
  var FOODS = [
    { id: 'bread', name: '巧克力夹心面包', burst: '巧克力夹心流出来了！', drip: '#5a3a22', drip2: '#7a4d2c', mode: 'crisp' },
    { id: 'shu', name: '烤红薯', burst: '红薯爆开流蜜了！', drip: '#ffb347', drip2: '#e89020', mode: 'wet' },
    { id: 'duck', name: '咸鸭蛋', burst: '咸鸭蛋流油了！', drip: '#e8641e', drip2: '#c9500f', mode: 'wet' },
    { id: 'puff', name: '酥皮泡芙', burst: '奶油炸出来了！', drip: '#fff6ea', drip2: '#f0dfc8', mode: 'crisp' },
    { id: 'leg', name: '香酥鸡腿', burst: '肉汁四溅！', drip: '#c88a4a', drip2: '#a86e33', mode: 'crisp' },
    { id: 'ice', name: '草莓冰淇淋', burst: '冰淇淋化了！', drip: '#ffb7c9', drip2: '#f291ab', mode: 'wet' },
  ];
  var TALK = {
    bread: '巧克力夹心都捏出来了，主人你还我面包！',
    shu: '烤红薯的蜜全流光了……好浪费，但是好香',
    duck: '咸鸭蛋流油的样子，配粥刚刚好喵',
    puff: '奶油炸我一脸！这泡芙跟本系统有仇！',
    leg: '肉汁都溅出来了，蘸一下不许浪费！',
    ice: '冰淇淋化了就要马上吃掉，冻回去就没那个味了喵',
  };

  var hit = [];
  var st = null;
  var floaters = [];
  var drops = [];   // 流心滴落粒子
  var pressing = false;
  var lastSquish = 0;
  var pendingTalk = null;

  // ── 物体拟音引擎 v3：WebAudio 程序合成，纯捏物声，零人声零音频文件 ──
  // 湿黏=噪声带通扫频（噗叽），酥脆=高频噪声颗粒（咔嚓），弹性=正弦扫频（duang）
  var AC = null, NOISE = null;
  function ac() {
    try {
      if (!window.AudioContext && !window.webkitAudioContext) return null;
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      return AC;
    } catch (e) { return null; }
  }
  function noiseBuf(a) {
    if (NOISE) return NOISE;
    var len = Math.floor(a.sampleRate * 1.2), b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    NOISE = b; return b;
  }
  function squelch(a, t0, f1, f2, dur, gain, q) { // 湿黏「噗叽」：噪声→带通扫频→包络
    var src = a.createBufferSource(); src.buffer = noiseBuf(a);
    var bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q || 2.5;
    bp.frequency.setValueAtTime(f1, t0);
    bp.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    var g = a.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(bp); bp.connect(g); g.connect(a.destination);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }
  function crunchTick(a, t0, f, dur, gain) { // 酥脆「咔」：高频短噪声颗粒
    var src = a.createBufferSource(); src.buffer = noiseBuf(a);
    var hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = f;
    var g = a.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(hp); hp.connect(g); g.connect(a.destination);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }
  function bloop(a, t0, f1, f2, dur, gain) { // 弹性「duang」：正弦扫频
    var o = a.createOscillator(), g = a.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f1, t0);
    o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  // 每样食材的音色：mode 湿黏(wet)/酥脆(crisp)，f 主频段
  function squishSfx(f, stage) {
    var a = ac(); if (!a) return;
    var t0 = a.currentTime;
    var wet = f.mode === 'wet';
    bloop(a, t0, 240 - stage * 30, 90, 0.14, 0.14); // 按压弹性，越捏越低沉
    if (wet) {
      squelch(a, t0 + 0.01, 700 + stage * 120, 220 - stage * 30, 0.16 + stage * 0.05, 0.30, 2.0);
      squelch(a, t0 + 0.07, 500, 160, 0.12, 0.16, 3.0); // 拖尾的黏
    } else {
      var n = 2 + Math.floor(Math.random() * 2) + stage;
      for (var i = 0; i < n; i++) {
        crunchTick(a, t0 + 0.01 + i * (0.03 + Math.random() * 0.045), 1400 + Math.random() * 1600, 0.035, 0.22);
      }
      squelch(a, t0 + 0.05, 900, 300, 0.10, 0.12, 2.5); // 酥皮下的一点馅声
    }
  }
  function burstSfx(f) {
    var a = ac(); if (!a) return;
    var t0 = a.currentTime;
    var wet = f.mode === 'wet';
    bloop(a, t0, 170, 45, 0.22, 0.35);            // 爆开低频「砰」
    squelch(a, t0 + 0.02, 950, 160, 0.42, 0.42, 1.8); // 大团内馅涌出
    if (wet) {
      squelch(a, t0 + 0.12, 600, 140, 0.30, 0.24, 2.2);
      squelch(a, t0 + 0.24, 420, 120, 0.26, 0.16, 2.6); // 滴落
    } else {
      for (var i = 0; i < 7; i++) {
        crunchTick(a, t0 + 0.02 + i * (0.028 + Math.random() * 0.05), 1200 + Math.random() * 2200, 0.04, 0.26);
      }
      squelch(a, t0 + 0.18, 700, 200, 0.24, 0.18, 2.2);
    }
  }

  function rank() {
    var b = 0; for (var i = 0; i < 6; i++) if (st.burst[i]) b++;
    if (b >= 6) return '美食征服者';
    if (b >= 4) return '解压大师';
    if (b >= 2) return '捏爆熟手';
    return '捏爆萌新';
  }
  function burstCount() { var b = 0; for (var i = 0; i < 6; i++) if (st.burst[i]) b++; return b; }

  function newState() {
    return { cur: -1, taps: 0, burstAt: 0, stage: 0, burst: [false, false, false, false, false, false], total: 0, sy: 1, sx: 1, vy: 0, vx: 0 };
  }

  // ── 绘制工具 ────────────────────────────────────────────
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
    ctx.fillStyle = fill || 'rgba(40,30,20,0.78)';
    rr(x, y, w2, h2, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,120,0.25)'; ctx.lineWidth = 1; ctx.stroke();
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
    ctx.fillStyle = opts.disabled ? 'rgba(90,80,70,0.5)' : (opts.hot ? 'rgba(255,150,80,0.30)' : 'rgba(90,60,40,0.85)');
    rr(x, y, w2, h2, 12); ctx.fill();
    ctx.strokeStyle = opts.disabled ? 'rgba(150,130,110,0.3)' : 'rgba(255,190,120,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
    txt(label, x + w2 / 2, y + (sub ? h2 * 0.20 : h2 * 0.32), 17, opts.disabled ? '#a89c8f' : '#fff4e8', true);
    if (sub) txt(sub, x + w2 / 2, y + h2 * 0.55, 11, '#d8b896', false);
    if (!opts.disabled && !opts.noHit) hit.push({ x: x, y: y, w: w2, h: h2, cb: cb });
  }

  // ── 场景：选美食 ────────────────────────────────────────
  function drawSelect() {
    txt('🥐 捏一捏 · 解压美食铺 🍞', W / 2, 20, 20, '#ffd8a8', true);
    txt('挑一样，一下一下捏开它 · 已捏爆 ' + burstCount() + '/6', W / 2, 52, 12.5, '#d8b896');
    var cols = 2, cw = Math.floor((W - 48) / 2), ch = 130;
    FOODS.forEach(function (f, i) {
      var col = i % 2, row = Math.floor(i / 2);
      var x = 16 + col * (cw + 12), y = 84 + row * (ch + 12);
      var burst = st.burst[i];
      panel(x, y, cw, ch, burst ? 'rgba(60,40,28,0.6)' : 'rgba(52,36,24,0.9)');
      var img = frames[f.id][burst ? 4 : 0];
      var isz = Math.min(cw - 16, ch - 36);
      if (img && img.complete && img.naturalWidth) {
        ctx.drawImage(img, x + (cw - isz) / 2, y + 6, isz, isz);
      }
      txt(f.name, x + cw / 2, y + ch - 30, 12.5, burst ? '#8a7a6a' : '#ffd8a8', true, cw - 12);
      txt(burst ? '✓ 已捏爆' : '点它 → 开捏', x + cw / 2, y + ch - 14, 10.5, burst ? '#8a7a6a' : '#e8a05a');
      if (!burst) hit.push({ x: x, y: y, w: cw, h: ch, cb: (function (idx) { return function () { startSquish(idx); }; })(i) });
    });
    txt('段位【' + rank() + '】 · 累计捏爆 ' + st.total + ' 次', W / 2, H - 30, 12, '#d8b896');
  }

  // ── 帧序列：s0 完整 / s1~s3 渐进破开 / s4 爆开 ──────────
  var frames = {};
  function loadImgs() {
    FOODS.forEach(function (f) {
      frames[f.id] = [
        new Image(), new Image(), new Image(), new Image(), new Image(),
      ];
      var srcs = ['img/' + f.id + '.jpg', 'img/' + f.id + '_s1.jpg', 'img/' + f.id + '_s2.jpg', 'img/' + f.id + '_s3.jpg', 'img/' + f.id + '2.jpg'];
      frames[f.id].forEach(function (im, k) { im.src = srcs[k]; });
    });
  }
  function startSquish(idx) {
    st.cur = idx;
    st.taps = 0;
    st.stage = 0;
    st.burstAt = Math.random() < 0.25 ? 3 : 4; // 大多 4 捏爆，偶尔第 3 捏就破防
    st.sy = 1; st.sx = 1; st.vy = 0; st.vx = 0;
    scene = 'squish';
    squishNow();
  }
  function squishNow() {
    st.taps++;
    st.total++;
    var f = FOODS[st.cur];
    st.sy = 0.70; st.sx = 1.26;
    if (st.taps >= st.burstAt) {
      st.stage = 4;
      burst();
      return;
    }
    st.stage = st.taps; // 1→s1 裂纹, 2→s2 破开, 3→s3 流心
    squishSfx(f, st.stage);
    spawnDrops(f, st.stage);
    addFloat('咔' + ['咔','嚓','嚓!'][Math.min(2, st.taps - 1)], W / 2 + (Math.random() - 0.5) * 120, H * 0.40 - 40);
  }
  function spawnDrops(f, intensity) {
    var cx = W / 2, cy = H * 0.42, n = 4 + intensity * 4;
    for (var i = 0; i < n; i++) {
      drops.push({
        x: cx + (Math.random() - 0.5) * 150,
        y: cy + (Math.random() - 0.5) * 110,
        vx: (Math.random() - 0.5) * 90,
        vy: -60 - Math.random() * 110,
        r: 3 + Math.random() * 5,
        life: 1.5 + Math.random() * 0.8,
        color: Math.random() < 0.5 ? f.drip : f.drip2,
      });
    }
  }
  function burst() {
    var f = FOODS[st.cur];
    burstSfx(f);
    st.burst[st.cur] = true;
    scene = 'result';
    pendingTalk = { id: st.cur, text: TALK[f.id], burstText: f.burst };
    spawnDrops(f, 5);
    var cx = W / 2, cy = H * 0.40;
    for (var i = 0; i < 16; i++) {
      drops.push({
        x: cx + (Math.random() - 0.5) * 180, y: cy,
        vx: (Math.random() - 0.5) * 260, vy: -160 - Math.random() * 180,
        r: 3 + Math.random() * 7, life: 1.4, color: Math.random() < 0.5 ? f.drip : f.drip2,
      });
    }
    addFloat('💥 爆了！', cx, cy - 90);
  }
  function addFloat(t, x, y) { floaters.push({ t: t, x: x, y: y, vy: -46, life: 0.9 }); }

  function drawSquish(ts) {
    var f = FOODS[st.cur];
    txt('🥐 ' + f.name, W / 2, 20, 18, '#ffd8a8', true);
    var hint = st.stage === 0 ? ' · 使劲捏！' : st.stage === 1 ? ' · 裂开了！' : st.stage === 2 ? ' · 破开了！' : ' · 马上爆了！';
    txt('第 ' + st.taps + ' 下' + hint, W / 2, 48, 13, '#d8b896');
    // 摇晃（越接近爆越抖）
    var shake = st.stage * 2.4;
    var jx = (Math.random() - 0.5) * shake, jy = (Math.random() - 0.5) * shake;
    var isz = Math.min(W * 0.74, 340);
    var iw = isz * st.sx, ih = isz * st.sy;
    var img = frames[f.id][st.stage];
    var cx = W / 2 + jx, cy = H * 0.42 + jy;
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, cx - iw / 2, cy - ih / 2, iw, ih);
    } else {
      // 图片未到位：虚线框 + 转圈加载提示（不再显示灰块）
      ctx.setLineDash([9, 7]);
      ctx.strokeStyle = 'rgba(255,190,120,0.45)'; ctx.lineWidth = 2;
      rr(cx - iw / 2, cy - ih / 2, iw, ih, 24); ctx.stroke();
      ctx.setLineDash([]);
      var sp = (ts || 0) / 300, sa = sp % (Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,210,122,0.9)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, 22, sa, sa + Math.PI * 1.3); ctx.stroke();
      ctx.lineCap = 'butt';
      txt('图片加载中…', cx, cy + 40, 13, '#d8b896');
    }
    // 阶段进度点（5 帧）
    for (var i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(W / 2 - 44 + i * 22, H - 70, 5, 0, Math.PI * 2);
      ctx.fillStyle = i <= st.stage ? f.drip : 'rgba(255,220,180,0.22)';
      ctx.fill();
    }
    txt('👆 一下一下点它（长按连捏）', W / 2, H - 50, 13, '#d8b896');
  }

  // ── 场景：捏爆结果 ──────────────────────────────────────
  function drawResult() {
    var f = FOODS[pendingTalk.id];
    var img = frames[f.id][4];
    var isz = Math.min(W * 0.62, 280);
    var cx = W / 2, cy = H * 0.30;
    if (img && img.complete && img.naturalWidth) ctx.drawImage(img, cx - isz / 2, cy - isz / 2, isz, isz);
    txt('💥 ' + pendingTalk.burstText, W / 2, cy + isz / 2 + 14, 17, '#ffd8a8', true);
    var byy = cy + isz / 2 + 50;
    panel(20, byy, W - 40, 84, 'rgba(60,40,28,0.85)');
    txt('—— 小尾巴说 ——', W / 2, byy + 8, 11, '#b89878');
    wrap(TALK[f.id], 13.5, W - 72).forEach(function (ln, i) { txt(ln, W / 2, byy + 28 + i * 19, 13.5, '#ffe8c8', true, W - 72); });
    button(24, H - 110, W - 48, 88, burstCount() >= 6 ? '领取总结卡' : '回到美食铺', burstCount() >= 6 ? '六样全捏爆了！' : '换一样继续捏', function () {
      scene = burstCount() >= 6 ? 'done' : 'select';
    }, { hot: true });
  }

  // ── 场景：总结卡 ────────────────────────────────────────
  function drawDone() {
    txt('🏆 美食征服者 · 总结卡', W / 2, 40, 21, '#ffd8a8', true);
    var y = 90;
    panel(24, y, W - 48, 190);
    var rows = [
      ['捏爆总数', burstCount() + ' / 6 样'],
      ['总捏数', st.total + ' 捏'],
      ['称号', '美食征服者'],
      ['解压指数', '★★★★★'],
      ['本系统评价', '主人的手劲，本系统服了'],
    ];
    rows.forEach(function (r, i) {
      txt(r[0], 40, y + 14 + i * 32, 12.5, '#b89878');
      txt(String(r[1]), 150, y + 12 + i * 32, 14, '#ffe8c8', true, W - 190);
    });
    txt('长按或截图，晒出你的解压战绩！', W / 2, y + 206, 12.5, '#ffd8a8');
    button(24, H - 110, W - 48, 88, '再捏一轮', '美食铺重新开张', function () { st = newState(); scene = 'select'; }, { hot: true });
  }

  // ── 主循环 ──────────────────────────────────────────────
  var scene = 'select';
  var lastTs = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    hit = [];
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#241408'); g.addColorStop(1, '#3a2010');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 果冻弹簧
    if (st) {
      st.vy += (1 - st.sy) * 90 * dt;
      st.vy *= (1 - 6 * dt);
      st.sy += st.vy * dt;
      st.vx += (1 - st.sx) * 90 * dt;
      st.vx *= (1 - 6 * dt);
      st.sx += st.vx * dt;
    }
    if (scene === 'select') drawSelect();
    else if (scene === 'squish') drawSquish(ts);
    else if (scene === 'result') drawResult();
    else if (scene === 'done') drawDone();
    // 长按连捏（限 squish 场景）
    if (pressing && scene === 'squish' && ts - lastSquish > 320) { lastSquish = ts; squishNow(); }
    // 流心滴落粒子
    for (var i = drops.length - 1; i >= 0; i--) {
      var p2 = drops[i];
      p2.x += p2.vx * dt; p2.y += p2.vy * dt; p2.vy += 420 * dt; p2.life -= dt;
      if (p2.life <= 0 || p2.y > H + 20) { drops.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, Math.min(1, p2.life));
      ctx.fillStyle = p2.color;
      ctx.beginPath();
      ctx.arc(p2.x, p2.y, p2.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 飘字
    for (var j = floaters.length - 1; j >= 0; j--) {
      var f2 = floaters[j];
      f2.y += f2.vy * dt; f2.life -= dt;
      if (f2.life <= 0) { floaters.splice(j, 1); continue; }
      ctx.globalAlpha = Math.max(0, Math.min(1, f2.life / 0.9 * 1.5));
      txt(f2.t, f2.x, f2.y, 18, '#ffd8a8', true);
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }
  function toLocal(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  function bindInput() {
    // 首次触摸即预热音频引擎（消掉第一声的启动延迟）
    document.addEventListener('pointerdown', function () { ac(); }, { once: true, capture: true });
    canvas.addEventListener('pointerdown', function (e) {
      var p2 = toLocal(e);
      for (var i = hit.length - 1; i >= 0; i--) {
        var h2 = hit[i];
        if (p2.x >= h2.x && p2.x <= h2.x + h2.w && p2.y >= h2.y && p2.y <= h2.y + h2.h) {
          if (h2.cb) h2.cb();
          return;
        }
      }
      if (scene === 'squish') { pressing = true; lastSquish = performance.now(); squishNow(); }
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
    st = newState();
    loadImgs();
    requestAnimationFrame(frame);
  });
})();
