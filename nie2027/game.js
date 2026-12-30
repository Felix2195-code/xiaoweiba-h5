// game.js —— 《捏一捏 · 解压美食铺》v1（Canvas 竖屏，纯端内，音效离线打包）
// 玩法：选美食 → 点按捏（随机 3~6 下爆，2 捏起裂纹预警）→ 捏爆态画面 + 她真声拟音/吐槽 → 集邮 6 样出总结卡
(function () {
  'use strict';

  var canvas, ctx, W, H, DPR;
  var FOODS = [
    { id: 'bread', name: '巧克力夹心面包', burst: '巧克力夹心流出来了！' },
    { id: 'shu', name: '烤红薯', burst: '红薯爆开流蜜了！' },
    { id: 'duck', name: '咸鸭蛋', burst: '咸鸭蛋流油了！' },
    { id: 'puff', name: '酥皮泡芙', burst: '奶油炸出来了！' },
    { id: 'leg', name: '香酥鸡腿', burst: '肉汁四溅！' },
    { id: 'ice', name: '草莓冰淇淋', burst: '冰淇淋化了！' },
  ];
  var TALK = {
    bread: '巧克力夹心都捏出来了，主人你还我面包！',
    shu: '烤红薯的蜜全流光了……好浪费，但是好香',
    duck: '咸鸭蛋流油的样子，配粥刚刚好喵',
    puff: '奶油炸我一脸！这泡芙跟本系统有仇！',
    leg: '肉汁都溅出来了，蘸一下不许浪费！',
    ice: '冰淇淋化了就要马上吃掉，冻回去就没那个味了喵',
  };
  var RANKS = [[1, '美食捏爆实习生'], [3, '解压熟手'], [6, '美食征服者']];

  var hit = [];
  var st = null;
  var floaters = [];
  var particles = [];
  var pressing = false;
  var lastSquish = 0;
  var sfxPool = {};       // 预加载音效
  var pendingTalk = null; // 捏爆后的结果面板

  function say(key) {
    try {
      var a = new Audio('sfx/' + key + '.mp3');
      a.volume = 0.92;
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  function preload() {
    FOODS.forEach(function (f) {
      ['squeeze_' + f.id, 'burst_' + f.id, 'talk_' + f.id].forEach(function (k) {
        try {
          var a = new Audio('sfx/' + k + '.mp3');
          a.preload = 'auto'; a.volume = 0;
          var p = a.play(); if (p && p.catch) p.catch(function () {});
          setTimeout(function () { try { a.pause(); a.currentTime = 0; a.volume = 0.92; } catch (e) {} }, 120);
          sfxPool[k] = a;
        } catch (e) {}
      });
    });
    try { var a = new Audio('sfx/talk_all_done.mp3'); a.preload = 'auto'; sfxPool['talk_all_done'] = a; } catch (e) {}
  }
  function play(key) {
    var a = sfxPool[key];
    if (!a) { say(key); return; }
    try { a.currentTime = 0; a.volume = 0.92; var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }

  function rank() {
    var b = 0; for (var i = 0; i < 6; i++) if (st.burst[i]) b++;
    var r = '捏爆萌新';
    if (b >= 6) r = '美食征服者';
    else if (b >= 4) r = '解压大师';
    else if (b >= 2) r = '捏爆熟手';
    return r;
  }

  function newState() {
    return { cur: -1, squishes: 0, burstAt: 0, burst: [false, false, false, false, false, false], total: 0, sy: 1, sx: 1, vy: 0, vx: 0 };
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
    txt('挑一样，捏爆它（随机 3~6 下）· 已捏爆 ' + burstCount() + '/6', W / 2, 52, 12.5, '#d8b896');
    var cols = 2, cw = Math.floor((W - 48) / 2), ch = 130;
    FOODS.forEach(function (f, i) {
      var col = i % 2, row = Math.floor(i / 2);
      var x = 16 + col * (cw + 12), y = 84 + row * (ch + 12);
      var burst = st.burst[i];
      panel(x, y, cw, ch, burst ? 'rgba(60,40,28,0.6)' : 'rgba(52,36,24,0.9)');
      var img = imgs[f.id + (burst ? '2' : '')];
      var isz = Math.min(cw - 16, ch - 36);
      if (img && img.complete && img.naturalWidth) {
        ctx.drawImage(img, x + (cw - isz) / 2, y + 6, isz, isz);
      }
      txt(f.name, x + cw / 2, y + ch - 30, 12.5, burst ? '#8a7a6a' : '#ffd8a8', true, cw - 12);
      txt(burst ? '✓ 已捏爆' : '点它 → 开捏', x + cw / 2, y + ch - 14, 10.5, burst ? '#8a7a6a' : '#e8a05a');
      if (!burst) hit.push({ x: x, y: y, w: cw, h: ch, cb: (function (idx) { return function () { startSquish(idx); }; })(i) });
    });
    var b = burstCount();
    txt('段位【' + rank() + '】 · 累计捏爆 ' + st.total + ' 次', W / 2, H - 30, 12, '#d8b896');
  }
  function burstCount() { var b = 0; for (var i = 0; i < 6; i++) if (st.burst[i]) b++; return b; }

  // ── 场景：捏 ────────────────────────────────────────────
  var imgs = {};
  function loadImgs() {
    FOODS.forEach(function (f) {
      imgs[f.id] = new Image(); imgs[f.id].src = 'img/' + f.id + '.jpg';
      imgs[f.id + '2'] = new Image(); imgs[f.id + '2'].src = 'img/' + f.id + '2.png';
    });
  }
  function startSquish(idx) {
    st.cur = idx;
    st.squishes = 0;
    st.burstAt = 3 + Math.floor(Math.random() * 4); // 3~6
    st.sy = 1; st.sx = 1; st.vy = 0; st.vx = 0;
    scene = 'squish';
    squishNow();
  }
  function squishNow() {
    st.squishes++;
    st.total++;
    st.sy = 0.62; st.sx = 1.32;
    play('squeeze_' + FOODS[st.cur].id);
    if (st.squishes >= st.burstAt) burst();
  }
  function burst() {
    play('burst_' + FOODS[st.cur].id);
    scene = 'result';
    pendingTalk = { id: st.cur, text: TALK[FOODS[st.cur].id], burstText: FOODS[st.cur].burst };
    // 食材粒子
    var cx = W / 2, cy = H * 0.40;
    for (var i = 0; i < 14; i++) {
      particles.push({
        x: cx + (Math.random() - 0.5) * 140, y: cy,
        vx: (Math.random() - 0.5) * 180, vy: -140 - Math.random() * 140,
        life: 1.2, t: ['💥', '✨', '🤤'][Math.floor(Math.random() * 3)],
        s: 16 + Math.random() * 14,
      });
    }
  }
  function drawSquish() {
    var f = FOODS[st.cur];
    txt('🥐 ' + f.name, W / 2, 20, 18, '#ffd8a8', true);
    txt('第 ' + st.squishes + ' 捏' + (st.squishes >= 2 && st.squishes < st.burstAt ? ' · ⚠ 出现裂纹了！' : st.squishes >= st.burstAt ? ' · 💥 要爆了！' : ' · 使劲捏！'), W / 2, 48, 13, '#d8b896');
    var isz = Math.min(W * 0.7, 320);
    var iw = isz * st.sx, ih = isz * st.sy;
    var img = imgs[f.id + (st.squishes >= st.burstAt ? '2' : '')];
    var cx = W / 2, cy = H * 0.42;
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, cx - iw / 2, cy - ih / 2, iw, ih);
    } else {
      ctx.fillStyle = '#caa27a'; rr(cx - iw / 2, cy - ih / 2, iw, ih, 20); ctx.fill();
    }
    // 裂纹预警（第 2 捏起）
    if (st.squishes >= 2 && st.squishes < st.burstAt) {
      ctx.strokeStyle = 'rgba(60,30,10,0.85)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - iw * 0.3, cy - ih * 0.2);
      ctx.lineTo(cx - iw * 0.1, cy - ih * 0.05);
      ctx.lineTo(cx + iw * 0.08, cy - ih * 0.18);
      ctx.lineTo(cx + iw * 0.25, cy + ih * 0.05);
      ctx.stroke();
    }
    txt('👆 点按或长按继续捏（' + st.squishes + '/' + st.burstAt + '）', W / 2, H - 90, 13, '#d8b896');
  }

  // ── 场景：捏爆结果 ──────────────────────────────────────
  function drawResult() {
    var f = FOODS[pendingTalk.id];
    var img = imgs[f.id + '2'];
    var isz = Math.min(W * 0.62, 280);
    var cx = W / 2, cy = H * 0.30;
    if (img && img.complete && img.naturalWidth) ctx.drawImage(img, cx - isz / 2, cy - isz / 2, isz, isz);
    txt('💥 ' + pendingTalk.burstText, W / 2, cy + isz / 2 + 14, 17, '#ffd8a8', true);
    var byy = cy + isz / 2 + 50;
    panel(20, byy, W - 40, 84, 'rgba(60,40,28,0.85)');
    txt('—— 小尾巴说 ——', W / 2, byy + 8, 11, '#b89878');
    wrap(TALK[f.id], 13.5, W - 72).forEach(function (ln, i) { txt(ln, W / 2, byy + 28 + i * 19, 13.5, '#ffe8c8', true, W - 72); });
    button(24, H - 110, W - 48, 88, burstCount() >= 6 ? '领取总结卡' : '回到美食铺', burstCount() >= 6 ? '六样全捏爆了！' : '换一样继续捏', function () {
      if (burstCount() >= 6) { scene = 'done'; play('talk_all_done'); }
      else scene = 'select';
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
    else if (scene === 'squish') drawSquish();
    else if (scene === 'result') drawResult();
    else if (scene === 'done') drawDone();
    // 长按连捏
    if (pressing && scene === 'squish' && ts - lastSquish > 300) { lastSquish = ts; squishNow(); }
    // 粒子
    for (var i = particles.length - 1; i >= 0; i--) {
      var p2 = particles[i];
      p2.x += p2.vx * dt; p2.y += p2.vy * dt; p2.vy += 70 * dt; p2.life -= dt;
      if (p2.life <= 0) { particles.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, Math.min(1, p2.life * 1.4));
      txt(p2.t, p2.x, p2.y, p2.s, '#fff', false);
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
    preload();
    requestAnimationFrame(frame);
  });
})();
