// game.js —— 《小尾巴 · 修炼模拟器》引擎 v1（Canvas 竖屏，纯端内，无外部请求）
// 2026-12-30 小W 实现。设计稿：素材题材包.md v2（小尾巴）。合规：无自由文本输入、无外链、按钮热区≥88。
(function () {
  'use strict';

  var D = window.GAME_DATA;
  var canvas, ctx, W, H, DPR;
  var whaleImg = new Image();
  whaleImg.src = 'whale.png';
  var coverImg = new Image();
  coverImg.src = 'cover.png';
  var bgImg = new Image();
  bgImg.src = 'title-bg.png';

  // ── 游戏状态 ─────────────────────────────────────────────
  var scene = 'title'; // title | birth | talent | main | ending
  var st = null;       // 运行时状态
  var hit = [];        // 本帧可点区域
  var wheel = null;    // 转盘覆盖层
  var toast = null;    // 结果弹字
  var modal = null;    // 事件弹窗
  var logScroll = 0;   // 日志滚动偏移（0=贴底）
  var dragY = null;
  var shake = 0;
  var floaters = [];   // 飘字特效 {t,x,y,vy,life,maxLife,c,size}
  var flash = null;    // 全屏闪 {c, life}
  var lastTs = 0;

  // ── 点击音效（WebAudio 合成，零文件；不支持的环境静默降级） ──
  var AC = null;
  function ac() {
    try {
      if (!window.AudioContext && !window.webkitAudioContext) return null;
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      return AC;
    } catch (e) { return null; }
  }
  function beep(freq, dur, type, gain, when) {
    var a = ac(); if (!a) return;
    try {
      var t0 = a.currentTime + (when || 0);
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* 静默 */ }
  }
  var SFX = {
    tap: function () { beep(660, 0.05, 'square', 0.07); },                          // 通用点击
    xiulian: function () { beep(440, 0.07, 'sine', 0.10); beep(550, 0.06, 'sine', 0.08, 0.06); }, // 修炼（双音）
    coin: function () { beep(880, 0.07, 'square', 0.10); beep(1320, 0.09, 'square', 0.08, 0.07); }, // 资源/收获
    brk: function () { [523, 659, 784, 1046].forEach(function (f, i) { beep(f, 0.13, 'triangle', 0.15, i * 0.08); }); }, // 突破成功
    fail: function () { beep(220, 0.2, 'sawtooth', 0.11); beep(165, 0.26, 'sawtooth', 0.09, 0.13); }, // 突破失败
  };

  function say(key) { // breeze 真声音效（离线 MP3）
    try {
      var a = new Audio('voice/' + key + '.mp3');
      a.volume = 0.92;
      var p3 = a.play(); if (p3 && p3.catch) p3.catch(function () {});
    } catch (e) {}
  }
  function addFloat(t, x, y, c, size) {
    floaters.push({ t: t, x: x, y: y, vy: -46, life: 1.1, maxLife: 1.1, c: c || '#ffd27a', size: size || 18 });
    if (floaters.length > 24) floaters.shift();
  }
  function addShake(n) { shake = Math.max(shake, n || 6); }
  function addFlash(c) { flash = { c: c || 'rgba(255,210,122,0.35)', life: 0.35 }; }

  function newState(worldIdx, originIdx) {
    var w = D.worlds[worldIdx];
    var o = w.origins[originIdx];
    var pills = {};
    var s = {
      wi: worldIdx, w: w, o: o,
      talent: null, talentDrawn: false,
      pills: pills, exp: 0, realm: 0,
      age: 0, round: 0, failStreak: 0, guide: 0, rings: 0,
      log: [], evQueue: shuffle(w.events.slice()),
    };
    (w.initialPills.slice()).forEach(function (n) { pills[n] = (pills[n] || 0) + 1; });
    if (o.pill) pills[o.pill] = (pills[o.pill] || 0) + 1;
    if (o.expPct) s.exp = Math.round(w.costs[0] * o.expPct / 100);
    if (o.ring) s.rings += o.ring;
    return s;
  }

  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function year() { return st.w.yearStart + st.age; }
  function cost() { return st.w.costs[st.realm]; }
  function expName() { return (st.w.ui && st.w.ui.expName) || '修为'; }
  function actName(k) { return (st.w.ui && st.w.ui[k]) || ({ kuxiu: '苦修', lianli: '历练', fudan: '服丹', tupo: '突破' })[k]; }
  function kuxiuSub() {
    var tiers = st.w.ui && st.w.ui.kuxiuTiers;
    if (!tiers) return '稳步提升修为';
    for (var i = 0; i < tiers.length; i++) if (st.realm <= tiers[i].rmax) return '修炼法：' + tiers[i].label;
    return '修炼法：苦修';
  }
  function speedMul() { return 1 + ((st.talent && st.talent.speed) || 0) / 100 + ((st.o && st.o.speed) || 0) / 100; }
  function brkBonus() { return ((st.talent && st.talent.brk) || 0) / 100; }
  // ⚔️ 战力：境界基数 × 修为饱满度 × 天赋品质系数
  var REALM_PWR = [8, 26, 75, 210, 580, 1550, 4200, 11000, 29000, 76000, 200000]; // 斗破 11 境
  function power() {
    var pct = Math.min(1, st.exp / cost());
    var base = REALM_PWR[Math.min(st.realm, REALM_PWR.length - 1)];
    var tr = st.talent ? (st.talent.r === 'SSR' ? 1.35 : st.talent.r === 'SR' ? 1.18 : st.talent.r === 'R' ? 1.05 : 1) : 1;
    return Math.round(base * (0.72 + 0.28 * pct) * tr);
  }
  function fmtPwr(v) { return v >= 10000 ? (v / 10000).toFixed(2) + ' 万' : String(v); }
  function pillNames() { return Object.keys(st.pills).filter(function (k) { return st.pills[k] > 0; }); }

  function log(text, color) {
    st.log.push({ t: text, c: color || '#dfe7ff' });
    if (st.log.length > 120) st.log.shift();
    logScroll = 0;
  }

  // ── 布局 ─────────────────────────────────────────────────
  var L = {};
  function layout() {
    var topH = Math.max(190, Math.min(212, Math.round(H * 0.205) + 38)); // v1.6：容纳战力行 + chips 不溢出
    var btnH = 88, gap = 10, toastH = 30;
    var bottomH = toastH + gap + btnH * 2 + gap + 14;
    L = {
      topH: topH, bottomH: bottomH,
      logY: topH + 6, logH: H - topH - bottomH - 14,
      pad: 12,
      btnW: Math.floor((W - 36) / 2),
    };
  }

  // ── 工具绘制 ─────────────────────────────────────────────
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
    ctx.strokeStyle = 'rgba(120,150,255,0.16)'; ctx.lineWidth = 1; ctx.stroke();
  }
  function txt(s, x, y, size, color, bold, maxW) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = color; ctx.textBaseline = 'top';
    if (maxW) { ctx.fillText(s, x, y, maxW); } else { ctx.fillText(s, x, y); }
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
    ctx.fillStyle = opts.disabled ? 'rgba(70,80,110,0.5)' : (opts.hot ? 'rgba(90,130,255,0.30)' : 'rgba(40,56,105,0.85)');
    rr(x, y, w2, h2, 12); ctx.fill();
    ctx.strokeStyle = opts.disabled ? 'rgba(120,130,160,0.3)' : 'rgba(140,170,255,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    txt(label, x + w2 / 2, y + (sub ? h2 * 0.20 : h2 * 0.32), 18, opts.disabled ? '#8b93b5' : '#eef3ff', true);
    if (sub) txt(sub, x + w2 / 2, y + h2 * 0.55, 11.5, '#93a4d6', false);
    if (!opts.disabled && !opts.noHit) hit.push({ x: x, y: y, w: w2, h: h2, cb: cb });
  }

  // ── 顶部数值面板 ─────────────────────────────────────────
  function drawTop() {
    var p = L.pad, y = 6;
    panel(p, y, W - p * 2, L.topH - 12);
    var w2 = W - p * 2 - 20;
    txt(st.w.icon + ' ' + st.w.name, p + 12, y + 10, 15, '#ffd27a', true);
    txt('第 ' + st.round + ' 回合', W - p - 12 - ctx.measureText('第 999 回合').width, y + 12, 12.5, '#93a4d6');
    // 三格小卡：境界 / 年龄 / 时间点 —— 布局为四格腾位
    var boxW = Math.floor(w2 / 3) - 6;
    var labels = [['境界', st.w.realms[st.realm]], ['年龄', st.age + ' 岁'], ['时间点', st.w.era + ' ' + year() + ' 年']];
    for (var i = 0; i < 3; i++) {
      var bx = p + 10 + i * (boxW + 9);
      ctx.fillStyle = 'rgba(16,24,52,0.85)'; rr(bx, y + 34, boxW, 42, 9); ctx.fill();
      txt(labels[i][0], bx + boxW / 2, y + 38, 10.5, '#7f90c0', false, boxW - 6);
      txt(labels[i][1], bx + boxW / 2, y + 52, 14, '#eef3ff', true, boxW - 4);
    }
    // ⚔️ 战力展示行（点击右侧按钮打开数据面板）
    var pv = power(), pvs = pv >= 10000 ? (pv / 10000).toFixed(2) + ' 万' : String(pv);
    txt('⚔️ 战力', p + 12, y + 88, 11.5, '#7f90c0');
    txt(pvs, p + 74, y + 80, 20, '#ffd27a', true);
    // 战力变动趋势（与上次对比）
    if (st.lastPwr !== undefined && st.lastPwr !== pv) {
      var dv = pv - st.lastPwr;
      txt(dv > 0 ? '▲ +' + (dv >= 10000 ? (dv / 10000).toFixed(1) + '万' : dv) : '▼ ' + (dv >= 10000 ? (dv / 10000).toFixed(1) + '万' : dv), p + 190, y + 90, 12, dv > 0 ? '#ff5a5a' : '#3ddc84', true);
    }
    st.lastPwr = pv;
    ctx.font = '12px "PingFang SC","Microsoft YaHei",sans-serif';
    var dbW = Math.max(ctx.measureText('📊 数据面板 ›').width + 22, 116);
    var dbX = W - p - 12 - dbW;
    ctx.fillStyle = 'rgba(30,44,88,0.92)'; rr(dbX, y + 80, dbW, 30, 15); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,122,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
    txt('📊 数据面板 ›', dbX + dbW / 2, y + 88, 12.5, '#ffd27a', true);
    hit.push({ x: dbX, y: y + 80, w: dbW, h: 30, cb: function () { modal = { stats: true }; SFX.tap(); } });
    // 修为进度条
    var by = y + 132, bw = w2 - 4, pct = Math.min(1, st.exp / cost());
    ctx.fillStyle = 'rgba(16,24,52,0.9)'; rr(p + 10, by, bw, 14, 7); ctx.fill();
    var g = ctx.createLinearGradient(p + 10, 0, p + 10 + bw * pct, 0);
    g.addColorStop(0, '#4f7dff'); g.addColorStop(1, '#9f6bff');
    if (pct > 0.02) { ctx.fillStyle = g; rr(p + 10, by, Math.max(8, bw * pct), 14, 7); ctx.fill(); }
    txt(expName() + ' ' + st.exp + ' / ' + cost() + (pct >= 1 ? '  ✨圆满，可晋升！' : ''), p + 12, by + 2, 11, '#c6d2ff');
    // chips
    var chipY = by + 22, cx = p + 10;
    var chips = ['身份: ' + st.o.name, '天赋: ' + (st.talent ? st.talent.r + ' ' + st.talent.name : '待判定')];
    if (st.w.ring) chips.push('魂环 ×' + st.rings);
    pillNames().forEach(function (n) { chips.push(n + ' ×' + st.pills[n]); });
    chips.forEach(function (c) {
      ctx.font = '11px "PingFang SC","Microsoft YaHei",sans-serif';
      var cw = Math.min(ctx.measureText(c).width + 14, W - p * 2 - cx - p - 10);
      if (cw < 30) return;
      ctx.fillStyle = 'rgba(30,44,88,0.9)'; rr(cx, chipY, cw, 20, 10); ctx.fill();
      txt(c, cx + 7, chipY + 4.5, 11, '#a9baff', false, cw - 10);
      cx += cw + 7;
    });
  }

  // ── 日志面板 ─────────────────────────────────────────────
  var LOGC = { sys: '#6fd3ff', story: '#e8ecff', good: '#ffe08a', bad: '#ff9aa5', gold: '#ffd27a' };
  function drawLog() {
    var p = L.pad, x = p, y = L.logY, w2 = W - p * 2, h2 = L.logH;
    panel(x, y, w2, h2);
    ctx.save();
    rr(x, y, w2, h2, 12); ctx.clip();
    var size = 13, lineH = 20, maxW = w2 - 24;
    // 组装所有行（从底往上排）
    var rows = [];
    st.log.forEach(function (e) {
      wrap(e.t, size, maxW).forEach(function (ln, i) { rows.push({ t: ln, c: e.c, first: i === 0 }); });
      rows.push({ gap: true });
    });
    var totalH = rows.length * lineH;
    var innerH = h2 - 20;
    var off = Math.max(0, Math.min(logScroll, Math.max(0, totalH - innerH)));
    var baseY = y + 10 - off + (totalH - innerH > 0 ? 0 : 0);
    var startY = y + 10 + Math.max(0, innerH - totalH);
    var yy = startY - off;
    rows.forEach(function (r) {
      if (r.gap) { yy += lineH * 0.4; return; }
      if (yy > y - lineH && yy < y + h2) txt(r.t, x + 12, yy, size, r.c, false, maxW);
      yy += lineH;
    });
    ctx.restore();
    // 新消息提示角标
    if (off < totalH - innerH - 8) {
      ctx.fillStyle = 'rgba(111,211,255,0.9)';
      ctx.beginPath(); ctx.arc(x + w2 - 14, y + 14, 4, 0, 7); ctx.fill();
    }
    hit.push({ x: x, y: y, w: w2, h: h2, scroll: true });
  }

  // ── 主场景 ───────────────────────────────────────────────
  var seenGuide = false; // 本次会话只引导一次
  function drawMain() {
    drawTop();
    drawLog();
    var bh = 88, gap = 10;
    var by = H - L.bottomH + 24;
    var bw = L.btnW, x1 = 12, x2 = 12 + bw + 12;
    var noPill = pillNames().length === 0;
    var full = st.exp >= cost();
    var g1 = st.guide === 1, g2 = st.guide === 2, g3 = st.guide === 3;
    var guideOn = g1 || g2 || g3;
    var needRing = st.w.ring && st.rings < 1;
    button(x1, by, bw, bh, actName('kuxiu'), kuxiuSub(), function () { spin('kuxiu'); }, { noHit: g3 });
    button(x2, by, bw, bh, actName('lianli'), '奇遇 / 贵人 / 意外', function () { spin('lianli'); }, { noHit: g1 || g3 });
    button(x1, by + bh + gap, bw, bh, actName('fudan'), noPill ? '没有丹药了，' + actName('lianli') + '可能捡到' : '消耗丹药涨' + expName(), function () { spin('fudan'); }, { disabled: noPill, noHit: g1 || g3 });
    var tupoSub = needRing ? '需魂环 ×1（' + actName('lianli') + '可得）'
      : full ? '冲击【' + st.w.realms[st.realm + 1] + '】！'
      : expName() + '未圆满';
    button(x2, by + bh + gap, bw, bh, actName('tupo'), tupoSub, function () { spin('tupo'); }, { disabled: !full || needRing, hot: full && !needRing, noHit: guideOn && !g3 });
    // 结果弹字条 / 小尾巴状态提示条
    if (toast) {
      var tw = ctx.measureText(toast.t).width + 40;
      var tx = Math.max(12, Math.min(W - tw - 12, (W - tw) / 2));
      ctx.fillStyle = 'rgba(255,210,122,0.14)'; rr(tx, by - 30, Math.max(tw, 180), 26, 13); ctx.fill();
      txt(toast.t, W / 2, by - 26, 14, '#ffd27a', true);
    } else if (!guideOn) {
      var hint = full && needRing ? '魂力圆满！还差一枚魂环，去【历练】猎取～'
        : full ? '✨ ' + expName() + '圆满！点【' + actName('tupo') + '】晋阶喵～'
        : (noPill ? '丹药空了～【' + actName('lianli') + '】说不定能捡到' : '');
      if (hint) txt(hint, W / 2, by - 26, 13, '#7f90c0');
    }
    if (guideOn) drawGuide(by, bh, bw, x1, x2, noPill, full);
  }

  // ── 三步新手引导（第一次进入主界面时） ───────────────────
  function drawGuide(by, bh, bw, x1, x2, noPill, full) {
    var g1 = st.guide === 1, g2 = st.guide === 2, g3 = st.guide === 3;
    var target;
    if (g1) target = { x: x1, y: by, w: bw, h: bh };
    else if (g3) target = { x: x2, y: by + bh + 10, w: bw, h: bh };
    else target = { x: 22, y: 90, w: W - 44, h: 40 }; // g2：修为进度条
    // 遮罩（高亮区挖洞）
    ctx.fillStyle = 'rgba(4,8,22,0.66)';
    ctx.fillRect(0, 0, W, target.y);
    ctx.fillRect(0, target.y, target.x, target.h);
    ctx.fillRect(target.x + target.w, target.y, W - target.x - target.w, target.h);
    ctx.fillRect(0, target.y + target.h, W, H - target.y - target.h);
    ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2.5;
    rr(target.x - 6, target.y - 6, target.w + 12, target.h + 12, 14); ctx.stroke();
    // 气泡
    var bubbleText = g1 ? '第一步：点【苦修】开始修炼喵！'
      : g2 ? '修为条满格就能【突破】升境界～继续攒！'
      : '修为圆满！点【突破】冲击【' + st.w.realms[st.realm + 1] + '】！';
    var bw2 = Math.min(W - 32, ctx.measureText(bubbleText).width + 36);
    var bx = Math.max(16, Math.min(W - bw2 - 16, W / 2 - bw2 / 2));
    var byy = target.y + target.h + 16;
    if (byy + 74 > by) byy = target.y - 86;
    panel(bx, byy, bw2, 44, 'rgba(28,40,80,0.97)');
    txt(bubbleText, bx + bw2 / 2, byy + 14, 13.5, '#ffd27a', true, bw2 - 24);
    // 跳过引导
    ctx.fillStyle = 'rgba(70,84,130,0.8)'; rr(W - 118, 10, 106, 30, 15); ctx.fill();
    txt('跳过引导 ›', W - 65, 19, 12.5, '#c6d2ff');
    hit.push({ x: W - 118, y: 10, w: 106, h: 30, cb: function () { st.guide = 0; seenGuide = true; } });
  }

  // ── 转盘 ─────────────────────────────────────────────────
  function pickWeighted(slices) {
    var total = 0; slices.forEach(function (s) { total += s.w; });
    var r = Math.random() * total;
    for (var i = 0; i < slices.length; i++) { r -= slices[i].w; if (r <= 0) return i; }
    return slices.length - 1;
  }
  function buildTupoSlices() {
    var chance = 0.66 + brkBonus() + (st.failStreak >= 2 ? 0.15 : 0);
    var big = 6;
    var ok = Math.round(Math.max(0.12, chance - big / 100) * 100);
    var fail = Math.max(4, 100 - big - ok);
    return [
      { t: '⚡ 大成功', brk: 'big', w: big },
      { t: '⚡ 突破成功', brk: 'ok', w: ok },
      { t: '💥 突破失败', brk: 'fail', w: fail },
    ];
  }
  // ── 奇遇二段轮盘：历练抽中奇遇后，再转一次，8 格对应 8 个具体奇遇 ──
  function startQiyuWheel() {
    var slices = st.w.events.map(function (e, i) {
      var short = e.title.split('·').pop().trim();
      return { t: short, ev2: i, w: 1 };
    });
    var idx = pickWeighted(slices);
    log('【奇遇】命运的齿轮开始转动……', 'sys');
    wheel = { kind: 'qiyu2', slices: slices, idx: idx, a0: Math.random() * 6.28, start: performance.now(), dur: 2200, done: false };
  }
  function spin(kind) {
    var slices;
    if (kind === 'kuxiu') slices = D.wheels.kuxiu.slices;
    else if (kind === 'lianli') slices = D.wheels.lianli.slices;
    else if (kind === 'fudan') slices = D.wheels.fudan.slices;
    else slices = buildTupoSlices();
    if (kind === 'lianli' && st.w.ring) {
      slices = slices.map(function (sl) {
        return sl.t.indexOf('采到灵药') >= 0 ? { t: '🏹 猎得魂环', ring: true, w: sl.w } : sl;
      });
    }
    var idx = pickWeighted(slices);
    wheel = { kind: kind, slices: slices, idx: idx, a0: Math.random() * 6.28, start: performance.now(), dur: 2000, done: false };
  }
  function drawWheel(ts) {
    var r = Math.min(W, H) * 0.36, cx = W / 2, cy = H * 0.46;
    ctx.fillStyle = 'rgba(4,8,22,0.78)'; ctx.fillRect(0, 0, W, H);
    var t = Math.min(1, (ts - wheel.start) / wheel.dur);
    var ease = 1 - Math.pow(1 - t, 3);
    var slices = wheel.slices, n = slices.length;
    var seg = Math.PI * 2 / n;
    // 让命中的格子最终停在正上方：angle = -PI/2 - idx*seg - seg/2
    var target = -Math.PI / 2 - wheel.idx * seg - seg / 2;
    var ang = wheel.a0 + (target + Math.PI * 6 - wheel.a0) * ease;
    var colors = ['#5a3ba8', '#2c4fb8', '#7a2f8f', '#264a9e', '#8a4a2f', '#2f6a52', '#5a2f4a'];
    var labelR = r * 0.62;
    for (var i = 0; i < n; i++) {
      var a0 = ang + i * seg, a1 = a0 + seg;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a0, a1); ctx.closePath();
      ctx.fillStyle = colors[i % colors.length]; ctx.fill();
      ctx.strokeStyle = 'rgba(255,215,130,0.85)'; ctx.lineWidth = 2; ctx.stroke();
      var mid = a0 + seg / 2;
      ctx.save();
      ctx.translate(cx + Math.cos(mid) * labelR, cy + Math.sin(mid) * labelR);
      ctx.rotate(mid + Math.PI / 2);
      txt(slices[i].t, 0, -9, 13, '#fff', true, r * 0.9);
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.16, 0, 7);
    ctx.fillStyle = '#101830'; ctx.fill();
    ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 3; ctx.stroke();
    // 指针（正上方）
    ctx.beginPath();
    ctx.moveTo(cx, cy - r - 14); ctx.lineTo(cx - 10, cy - r + 8); ctx.lineTo(cx + 10, cy - r + 8);
    ctx.closePath(); ctx.fillStyle = '#ffd27a'; ctx.fill();
    txt('点击任意处可跳过', W / 2, cy + r + 16, 12, '#8fa3d9', false);
    if (t >= 1) { var done = wheel; wheel = null; finishWheel(done); }
  }
  function finishWheel(wv) {
    var s = wv.slices[wv.idx], kind = wv.kind;
    if (kind === 'fudan') { applyFudan(s); return; }
    if (kind === 'tupo') { applyBreak(s); return; }
    if (kind === 'qiyu2') {
      log('【奇遇】命运的轮盘停在「' + s.t + '」！', 'sys');
      openEvent(s.ev2);
      return;
    }
    // 苦修 / 历练
    if (s.ev) { startQiyuWheel(); return; } // 历练抽中奇遇 → 进入奇遇二段轮盘
    var gain = Math.round(cost() * s.p / 100 * speedMul());
    st.exp = Math.max(0, st.exp + gain);
    if (s.ring) { st.rings += 1; log('【猎魂】搏杀得胜，猎得一枚魂环！', 'good'); }
    if (s.pill) giveRandomPill();
    var tag = kind === 'kuxiu' ? '苦修' : '历练';
    afterAction('【' + tag + '】' + s.t, gain, s.p < 0);
  }
  function afterAction(logText, gain, bad) {
    if (st.guide === 1) { st.guide = 2; log('【小尾巴系统】看到顶上那条修为条了吗？满了就能突破喵～', 'sys'); }
    log(logText + (gain ? '（修为 ' + (gain > 0 ? '+' : '') + gain + '）' : ''), bad ? 'bad' : 'gold');
    if (gain) {
      addFloat((gain > 0 ? '+' : '') + gain + ' 修为', W / 2 + (Math.random() * 80 - 40), L.topH - 6, gain > 0 ? '#ffd27a' : '#ff9aa5', gain > 0 ? 20 : 16);
      if (gain > 0 && st.exp >= cost()) addFlash('rgba(255,210,122,0.4)');
      if (gain < 0) addShake(9);
    }
    bump();
  }
  function bump() {
    st.round++;
    st.age += st.age < 6 ? 3 : 1;
    if (st.age < 6) log('【幼年】' + st.w.childLines[Math.floor(Math.random() * st.w.childLines.length)], 'story');
    var tiers = st.w.ui && st.w.ui.kuxiuTiers;
    if (tiers) {
      var cur = null, prev = null;
      tiers.forEach(function (t2) { if (st.realm <= t2.rmax && !cur) cur = t2; });
      tiers.forEach(function (t2) { if (st.realm - 1 <= t2.rmax && !prev) prev = t2; });
      if (cur && prev && cur.label !== prev.label) log('【修炼法进阶】解锁新修炼法——' + cur.label + '！', 'sys');
    }
    checkFull();
  }
  function checkFull() {
    if (st.exp >= cost() && st.realm < st.w.realms.length - 1) {
      log('【小尾巴系统】✨ 修为已至圆满！可以冲击【' + st.w.realms[st.realm + 1] + '】了！', 'sys');
      if (!st.fullAnnounced) { st.fullAnnounced = true; say('full'); }
      if (st.guide === 2) st.guide = 3;
    }
  }
  function giveRandomPill() {
    var pool = st.w.pills.filter(function (p2) { return p2.v <= 400; });
    var p2 = pool[Math.floor(Math.random() * pool.length)];
    st.pills[p2.name] = (st.pills[p2.name] || 0) + 1;
    log('【收获】' + p2.name + ' ×1', 'good');
  }
  function applyFudan(s) {
    var names = pillNames();
    var name = names[Math.floor(Math.random() * names.length)];
    var base = (st.w.pills.find(function (p2) { return p2.name === name; }) || {}).v || 0;
    var gain = Math.round(base * s.mul * speedMul() * (1 + ((st.talent && st.talent.pillBoost) || 0) / 100));
    st.pills[name]--;
    st.exp = Math.max(0, st.exp + gain);
    log('【服丹】' + s.t + '：' + name + ' 药力化开，修为 +' + gain, 'gold');
    bump();
  }
  function applyBreak(s) {
    var from = st.w.realms[st.realm];
    if (s.brk === 'fail') {
      st.exp = Math.floor(st.exp / 2);
      st.failStreak++;
      log('【突破】💥 ' + s.t + '！气血翻涌，修为折损过半。', 'bad');
      say('brk_fail'); SFX.fail();
      addShake(14); addFlash('rgba(255,90,90,0.35)');
      if (st.failStreak >= 2) log('【小尾巴系统】别灰心嘛～再试一次，本系统偷偷给你加了把劲（成功率↑）', 'sys');
      afterAction('', 0, true);
      return;
    }
    st.failStreak = 0;
    if (st.guide === 3) { st.guide = 0; seenGuide = true; }
    if (st.w.ring && st.rings > 0) st.rings--; // 斗罗：晋阶必吸一枚魂环
    st.fullAnnounced = false;
    if (st.talent && st.talent.regrow && st.w.ring) {
      st.rings++;
      log('【魂环生长】环上年限自行增长——魂环没有离体，反而更亮了！', 'sys');
    }
    st.realm++;
    var to = st.w.realms[st.realm];
    st.exp = s.brk === 'big' ? Math.round(cost() * 0.25) : 0;
    var flavor = st.w.ring ? '魂环融入武魂，' : '';
    log((s.brk === 'big' ? '【晋阶】⚡⚡ 天地异象！大成功！' : '【晋阶】⚡ 水到渠成！') + flavor + '晋入【' + to + '】！', 'gold');
    say(s.brk === 'big' ? 'brk_big' : 'brk_ok'); SFX.brk();
    addShake(s.brk === 'big' ? 16 : 10);
    addFlash(s.brk === 'big' ? 'rgba(255,215,130,0.55)' : 'rgba(159,107,255,0.4)');
    addFloat('⬆ ' + to + '！', W / 2, H * 0.4, '#ffd27a', 26);
    if (st.realm >= st.w.realms.length - 1) { endGame(true); return; }
    bump();
  }

  // ── 事件弹窗 ─────────────────────────────────────────────
  function openEvent(idx) {
    if (idx !== undefined && idx !== null) { modal = st.w.events[idx]; return; } // 奇遇二段轮盘：直达指定奇遇
    if (!st.evQueue.length) st.evQueue = shuffle(st.w.events.slice());
    modal = st.evQueue.shift();
  }
  // ── 数据面板弹窗（📊） ────────────────────────────────────
  function drawStatsModal() {
    ctx.fillStyle = 'rgba(4,8,22,0.8)'; ctx.fillRect(0, 0, W, H);
    var w2 = W - 44, x = 22, h2 = Math.min(520, H - 120), y = Math.max(20, (H - h2) / 2);
    panel(x, y, w2, h2, 'rgba(22,32,64,0.97)');
    txt('📊 宿主数据面板', x + 16, y + 16, 17, '#ffd27a', true, w2 - 70);
    var pct = Math.min(1, st.exp / cost());
    var chance = 0.66 + brkBonus() + (st.failStreak >= 2 ? 0.15 : 0);
    var brkPct = Math.round(Math.max(0.12, chance - 0.06) * 100);
    var sp = speedMul();
    var rows = [
      ['⚔️ 战力', fmtPwr(power())],
      ['🏛️ 境界', st.w.realms[st.realm] + '（第 ' + (st.realm + 1) + '/' + st.w.realms.length + ' 境）'],
      ['📈 ' + expName(), st.exp + ' / ' + cost() + '（' + Math.round(pct * 100) + '%）'],
      ['🚀 修炼速度', '×' + sp.toFixed(2) + '（天赋+出身加成）'],
      ['🎯 突破成功率', brkPct + '%' + (st.failStreak >= 2 ? '（连败补偿中↑）' : '')],
      ['🍀 天赋', st.talent ? st.talent.r + ' · ' + st.talent.name : '待判定'],
      ['👤 出身', st.o.name],
      ['⏳ 年龄 / 回合', st.age + ' 岁 · 第 ' + st.round + ' 回合'],
    ];
    var ry = y + 52;
    rows.forEach(function (r) {
      txt(r[0], x + 16, ry, 12.5, '#7f90c0');
      txt(String(r[1]), x + 118, ry - 1.5, 13, '#eef3ff', true, w2 - 140);
      ry += 34;
    });
    // 丹药库存
    var pills = pillNames();
    txt('💊 丹药', x + 16, ry + 2, 12.5, '#7f90c0');
    if (pills.length) {
      var px = x + 118, py = ry;
      pills.forEach(function (n) {
        ctx.font = '11.5px "PingFang SC","Microsoft YaHei",sans-serif';
        var pw = ctx.measureText(n + ' ×' + st.pills[n]).width + 14;
        if (px + pw > x + w2 - 14) { px = x + 118; py += 26; }
        ctx.fillStyle = 'rgba(30,44,88,0.9)'; rr(px, py, pw, 20, 10); ctx.fill();
        txt(n + ' ×' + st.pills[n], px + 7, py + 4.5, 11.5, '#a9baff', false, pw - 10);
        px += pw + 6;
      });
      ry = py + 26;
    } else {
      txt('空空如也，去历练碰碰运气吧', x + 118, ry, 12, '#5f6c96');
      ry += 26;
    }
    ry += 10;
    if (ry + 40 < y + h2 - 12) {
      txt('💡 小提示：战力 = 境界基数 × 修为饱满度 × 天赋系数', x + 16, ry, 11.5, '#5f6c96', false, w2 - 32);
    }
    // 关闭
    ctx.fillStyle = 'rgba(70,84,130,0.85)'; rr(x + w2 - 92, y - 14, 80, 30, 15); ctx.fill();
    txt('关闭 ✕', x + w2 - 52, y - 6, 13, '#c6d2ff');
    hit.push({ x: x + w2 - 92, y: y - 14, w: 80, h: 30, cb: function () { modal = null; SFX.tap(); } });
    hit.push({ x: x, y: y, w: w2, h: h2, noHit: true });
  }

  function drawModal() {
    if (modal && modal.stats) { drawStatsModal(); return; }
    var m = modal;
    ctx.fillStyle = 'rgba(4,8,22,0.8)'; ctx.fillRect(0, 0, W, H);
    var w2 = W - 48, x = 24, y = H * 0.30, h2 = 250;
    panel(x, y, w2, h2, 'rgba(22,32,64,0.97)');
    txt('🎲 ' + m.title, x + 16, y + 16, 16, '#ffd27a', true, w2 - 32);
    var rows = wrap(m.text, 13.5, w2 - 32);
    rows.forEach(function (ln, i) { txt(ln, x + 16, y + 48 + i * 20, 13.5, '#dfe7ff'); });
    var bh = 62, by = y + h2 - bh * 2 - 18;
    m.choices.forEach(function (c, i) {
      button(x + 16, by + i * (bh + 10), w2 - 32, bh, c.label, '', function () { resolveEvent(c); }, { hot: i === 0 });
    });
  }
  function resolveEvent(c) {
    var m = modal; modal = null;
    var gain = 0;
    if (c.expPct) {
      gain = Math.round(cost() * c.expPct / 100 * speedMul());
      st.exp = Math.max(0, st.exp + gain);
    }
    if (c.pill) { st.pills[c.pill] = (st.pills[c.pill] || 0) + 1; log('【收获】' + c.pill + ' ×1', 'good'); }
    if (c.ring) { st.rings += c.ring; log('【收获】魂环 ×' + c.ring + '，融入武魂！', 'good'); }
    log('【' + m.title.replace(' · ', '·') + '】你选择了「' + c.label + '」。', 'story');
    afterAction('', gain, false);
  }

  // ── 标题 / 降生 / 天赋 / 结局 ─────────────────────────────
  function drawTitle() {
    // ComfyUI 星空仙山背景铺底（cover-fit）+ 暗化，提高画面感
    if (bgImg.complete && bgImg.naturalWidth) {
      var sc = Math.max(W / 768, H / 1024), bw2 = 768 * sc, bh0 = 1024 * sc;
      ctx.drawImage(bgImg, (W - bw2) / 2, (H - bh0) / 2, bw2, bh0);
      ctx.fillStyle = 'rgba(6,10,26,0.52)'; ctx.fillRect(0, 0, W, H);
    }
    // 自适应：矮屏自动缩封面/压卡片，保证三个世界按钮永远在屏内
    var bh2 = H < 720 ? 70 : 88, gap2 = 10;
    var headerH = 64;
    var avail = H - 8 - headerH - 30;
    var maxCover = Math.max(110, Math.min(H * 0.32, avail - (bh2 + gap2) * 3 + gap2));
    var ch = Math.min((W - 24) * 800 / 1200, maxCover);
    var cw2 = Math.min(W - 24, ch * 1.5);
    if (coverImg.complete && coverImg.naturalWidth) {
      ctx.save();
      rr((W - cw2) / 2, 8, cw2, ch, 14); ctx.clip();
      ctx.drawImage(coverImg, (W - cw2) / 2, 8, cw2, ch);
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,150,255,0.25)'; ctx.lineWidth = 1;
      rr((W - cw2) / 2, 8, cw2, ch, 14); ctx.stroke();
    } else {
      var iw0 = Math.min(W * 0.52, 240);
      if (whaleImg.complete && whaleImg.naturalWidth) ctx.drawImage(whaleImg, (W - iw0) / 2, 16, iw0, iw0);
    }
    var yTitle = 8 + ch + 8;
    ctx.fillStyle = 'rgba(6,10,26,0.55)'; rr(12, yTitle - 4, W - 24, 58, 10); ctx.fill();
    txt('🌙 天赋异禀 · 选手模拟器 🐋', W / 2, yTitle + 2, H < 720 ? 18 : 21, '#ffd27a', true);
    txt('穿越斗气大陆，从婴儿一路修炼到巅峰', W / 2, yTitle + 30, 13, '#c6d2ff');
    var y = yTitle + headerH - 10;
    D.worlds.forEach(function (w2, i) {
      button(24, y + i * (bh2 + gap2), W - 48, bh2, w2.icon + ' ' + w2.name, '穿越降生 · ' + w2.realms.length + ' 大境界', function () {
        st = { pickWorld: i };
        scene = 'birth';
      }, { hot: true });
    });
    txt('纯单机 · 无需联网 · 点按即可游玩', W / 2, H - 26, 11, '#5f6c96');
  }

  function drawBirth() {
    var w2 = D.worlds[st.pickWorld];
    txt('🌙 你穿越了 · ' + w2.icon + ' ' + w2.name, W / 2, 20, 18, '#ffd27a', true);
    var y = 58;
    panel(12, y, W - 24, 110);
    wrap(w2.birthText, 13.5, W - 48).forEach(function (ln, i) { txt(ln, 24, y + 12 + i * 20, 13.5, '#dfe7ff'); });
    y += 128;
    txt('—— 选择你的出身 ——', W / 2, y, 13, '#93a4d6');
    y += 26;
    var oh = H < 720 ? 74 : 92;
    w2.origins.forEach(function (o, i) {
      var h2 = oh;
      panel(16, y, W - 32, h2, 'rgba(28,40,80,0.9)');
      txt(o.name, 30, y + 10, 15.5, '#9fc0ff', true);
      wrap(o.desc + extraDesc(o), 12, W - 64).forEach(function (ln, j) { txt(ln, 30, y + 36 + j * 18, 12, '#a9b6dd'); });
      hit.push({ x: 16, y: y, w: W - 32, h: h2, cb: function () { chooseOrigin(i); } });
      y += h2 + 12;
    });
  }
  function extraDesc(o) {
    var s = [];
    if (o.speed) s.push('修炼速度 +' + o.speed + '%');
    if (o.expPct) s.push('起始修为 +' + o.expPct + '%');
    if (o.pill) s.push('初始「' + o.pill + '」×1');
    return s.length ? '（' + s.join('，') + '）' : '';
  }
  function chooseOrigin(i) {
    var wi = st.pickWorld;
    st = newState(wi, i);
    st._talentPhase = 0; // 抽卡阶段：0=悬念 1=揭晓
    st.talent = pickTalent();
    log(st.w.birthText, 'story');
    log('【出身】' + st.o.name + ' —— ' + st.o.desc + extraDesc(st.o), 'gold');
    log('【小尾巴系统】宿主你好，本系统已上线～ 正在判定天赋……', 'sys');
    scene = 'talent';
  }
  function pickTalent() {
    var pool = st.w.talents;
    if (Math.random() < 0.25) { // 首抽加权：25% 直出 SSR
      var ssr = pool.filter(function (x) { return x.r === 'SSR'; });
      return ssr[Math.floor(Math.random() * ssr.length)];
    }
    return pool[pickWeighted(pool)];
  }

  function drawTalent() {
    // 全屏抽卡界面（v1.6）：点开命格档案 → 翻卡揭晓 → 携带天赋入场
    ctx.fillStyle = 'rgba(6,10,26,0.97)'; ctx.fillRect(0, 0, W, H);
    var ph = st._talentPhase || 0;
    if (ph === 0) {
      // 悬念期：呼吸的金球
      var tt = performance.now() / 1000;
      var pulse = 0.5 + 0.5 * Math.sin(tt * 2.4);
      var r0 = 66 + pulse * 12;
      var cx = W / 2, cy = H * 0.36;
      var g = ctx.createRadialGradient(cx, cy, 10, cx, cy, r0 * 1.7);
      g.addColorStop(0, 'rgba(255,210,122,0.8)');
      g.addColorStop(1, 'rgba(159,107,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r0 * 1.7, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, r0, 0, 7);
      ctx.fillStyle = '#1a2450'; ctx.fill();
      ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 3; ctx.stroke();
      txt('🔮', cx, cy - 26, 42, '#ffe8c8', true);
      txt('小尾巴系统正在翻找你的命格档案……', W / 2, cy + r0 + 26, 13.5, '#8fa3d9');
      txt('👇 点击金球，翻开你的初始天赋', W / 2, cy + r0 + 54, 14.5, '#ffd27a', true);
      txt('首抽有 25% 概率直出 SSR', W / 2, cy + r0 + 80, 11, '#5f6c96');
      hit.push({ x: 0, y: 0, w: W, h: H, cb: function () {
        if ((st._talentPhase || 0) !== 0) return;
        st._talentPhase = 1;
        if (!st.talent) st.talent = pickTalent();
        if (st.talent.r === 'SSR') { say('talen_ssr'); addFlash('rgba(255,215,130,0.55)'); addShake(10); }
        else { SFX.coin(); addFlash('rgba(159,107,255,0.35)'); }
      } });
    } else {
      // 揭晓期：天赋卡
      var t = st.talent;
      var col = t.r === 'SSR' ? '#ffd27a' : t.r === 'SR' ? '#c79fff' : '#9fc0ff';
      var cw = W - 56, cx0 = 28, cy0 = H * 0.22, chh = 246;
      panel(cx0, cy0, cw, chh, 'rgba(22,32,64,0.97)');
      ctx.strokeStyle = col; ctx.lineWidth = 2.5;
      rr(cx0, cy0, cw, chh, 12); ctx.stroke();
      txt('✦ 初始天赋 ✦', W / 2, cy0 + 16, 12.5, '#8fa3d9');
      txt(t.r, W / 2, cy0 + 40, 36, col, true);
      txt(t.name, W / 2, cy0 + 96, 20, '#ffe8c8', true, cw - 32);
      var lines = [];
      if (t.speed) lines.push('修炼速度 +' + t.speed + '%');
      if (t.brk) lines.push('突破成功率 +' + t.brk + '%');
      if (t.pillBoost) lines.push('服丹效果 +' + t.pillBoost + '%');
      if (t.regrow) lines.push('魂环不灭，晋阶自行生长');
      lines.forEach(function (ln, i) { txt(ln, W / 2, cy0 + 132 + i * 22, 13.5, '#9fc0ff'); });
      button(40, cy0 + chh + 24, W - 80, 78, '携带天赋 · 踏入' + st.w.name, '点此开始你的一生', function () {
        log('【初始天赋】' + t.r + ' · ' + t.name + ' —— ' + (lines.join('，') || '平平无奇'), t.r === 'SSR' ? 'gold' : t.r === 'SR' ? 'good' : 'story');
        log('【小尾巴系统】才 0 岁，先慢慢长大吧。点下面的按钮开始修炼，会先转个盘再出结果喵～修为满了记得去突破！', 'sys');
        scene = 'main';
        if (!seenGuide) st.guide = 1; // 三步新手引导
      }, { hot: true });
    }
  }

  function endGame() {
    scene = 'ending';
  }
  function drawEnding() {
    ctx.fillStyle = 'rgba(6,10,26,0.96)'; ctx.fillRect(0, 0, W, H);
    var finalRealm = st.w.realms[st.realm];
    var title = st.round <= 40 ? '天命证道者' : st.round <= 70 ? '一世证道' : '大器晚成';
    if (whaleImg.complete && whaleImg.naturalWidth) {
      var iw = 110; ctx.drawImage(whaleImg, (W - iw) / 2, 26, iw, iw);
    }
    txt('🏆 证道成功', W / 2, 148, 24, '#ffd27a', true);
    txt(finalRealm + ' · ' + title, W / 2, 186, 17, '#9fc0ff', true);
    var y = 226;
    panel(24, y, W - 48, 190);
    var rows = [
      ['世界', st.w.name], ['最终境界', finalRealm], ['天赋', st.talent.r + ' ' + st.talent.name],
      ['出身', st.o.name], ['总回合', st.round + ' 回合'], ['享年', st.age + ' 岁'],
    ].concat(st.w.ring ? [['猎得魂环', st.rings + ' 枚']] : []);
    rows.forEach(function (r, i) {
      txt(r[0], 40, y + 14 + i * 28, 12.5, '#7f90c0');
      txt(String(r[1]), 150, y + 12 + i * 28, 14, '#eef3ff', true, W - 190);
    });
    txt('长按或截图，晒出你的证道战绩！', W / 2, y + 204, 13, '#ffd27a', true);
    button(24, H - 110, W - 48, 88, '再修一世', '换个世界 / 换个出身', function () { scene = 'title'; st = null; }, { hot: true });
  }

  // ── 主循环 ───────────────────────────────────────────────
  function frame(ts) {
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    hit = [];
    ctx.clearRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a1026'); g.addColorStop(1, '#131b3a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (shake > 0) { shake -= dt * 40; ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); }
    if (scene === 'title') drawTitle();
    else if (scene === 'birth') drawBirth();
    else if (scene === 'talent') drawTalent();
    else if (scene === 'main') drawMain();
    else if (scene === 'ending') drawEnding();
    if (wheel) drawWheel(ts);
    else if (modal) drawModal();
    // 飘字
    for (var i = floaters.length - 1; i >= 0; i--) {
      var f = floaters[i];
      f.y += f.vy * dt; f.life -= dt;
      if (f.life <= 0) { floaters.splice(i, 1); continue; }
      var al = Math.max(0, Math.min(1, f.life / f.maxLife * 1.6));
      ctx.globalAlpha = al;
      txt(f.t, f.x, f.y, f.size, f.c, true);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (flash) {
      flash.life -= dt;
      if (flash.life <= 0) flash = null;
      else { ctx.globalAlpha = Math.min(1, flash.life / 0.35); ctx.fillStyle = flash.c; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    }
    requestAnimationFrame(frame);
  }

  // ── 输入 ─────────────────────────────────────────────────
  function toLocal(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  function bindInput() { // canvas 在 window load 后才存在，绑定必须延后（否则顶层即崩）
    canvas.addEventListener('pointerdown', function (e) {
      var p2 = toLocal(e);
      if (wheel) { var wv = wheel; wheel = null; SFX.tap(); finishWheel(wv); return; } // 跳过转盘（先取引用再置空）
      for (var i = hit.length - 1; i >= 0; i--) {
        var h2 = hit[i];
        if (p2.x >= h2.x && p2.x <= h2.x + h2.w && p2.y >= h2.y && p2.y <= h2.y + h2.h) {
          if (h2.cb) { SFX.tap(); h2.cb(); }
          return;
        }
      }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (e.buttons !== 1 || scene !== 'main') return;
      var p2 = toLocal(e);
      var inLog = hit.find(function (h2) { return h2.scroll; });
      if (!inLog) return;
      if (p2.y >= inLog.y && p2.y <= inLog.y + inLog.h) {
        if (dragY !== null) { logScroll += dragY - p2.y; }
        dragY = p2.y;
      }
    });
    canvas.addEventListener('pointerup', function () { dragY = null; });
  }

  // ── 启动 ─────────────────────────────────────────────────
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    // 竖屏游戏锁宽 460：手机全屏；桌面宽屏居中成竖列，避免元素被拉飞出屏
    W = Math.min(window.innerWidth, 460);
    H = window.innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    layout();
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
