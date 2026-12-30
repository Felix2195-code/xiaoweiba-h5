// game.js —— 《小尾巴 · 2027 游资暴富模拟器》引擎 v2（Canvas 竖屏，纯端内，无外部请求）
// v2 新增：7 板块筛选 chips / 行情-持仓双 tab / 持仓面板（成本价+盈亏）/ 加仓按钮 / WebAudio 合成音效 / 12 只谐音股
(function () {
  'use strict';

  var D = window.GAME_DATA;
  var canvas, ctx, W, H, DPR;

  var scene = 'title'; // title | main | end
  var st = null;
  var hit = [];
  var modal = null;
  var toast = null;
  var dragY = null;
  var floaters = [];
  var lastTs = 0;
  var modalHitStart = 0; // 弹窗层命中区起点（弹窗开着时只响应弹窗内点击）

  // ── 音效（WebAudio 合成，零音频文件；不支持的环境静默降级） ──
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
      g.gain.setValueAtTime(gain || 0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* 静默 */ }
  }
  var SFX = {
    tap: function () { beep(660, 0.05, 'square', 0.08); },
    coin: function () { beep(880, 0.07, 'square', 0.10); beep(1320, 0.09, 'square', 0.08, 0.07); },
    sell: function () { beep(520, 0.08, 'square', 0.10); beep(390, 0.10, 'square', 0.08, 0.08); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { beep(f, 0.14, 'triangle', 0.16, i * 0.09); }); },
    fail: function () { beep(220, 0.22, 'sawtooth', 0.12); beep(165, 0.28, 'sawtooth', 0.10, 0.14); },
    limitUp: function () { [440, 554, 659, 880].forEach(function (f, i) { beep(f, 0.10, 'square', 0.12, i * 0.07); }); },
    limitDown: function () { [330, 262, 196].forEach(function (f, i) { beep(f, 0.14, 'sawtooth', 0.10, i * 0.10); }); },
    tick: function () { beep(1200, 0.025, 'square', 0.04); },
  };

  // ── 工具 ────────────────────────────────────────────────
  function fmt(n) {
    var neg = n < 0; n = Math.abs(Math.round(n));
    var s = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-¥' : '¥') + s;
  }
  function fmtP(n) { return '¥' + n.toFixed(2); }
  function pctStr(r) { return (r >= 0 ? '+' : '') + (r * 100).toFixed(1) + '%'; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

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
    ctx.fillStyle = opts.disabled ? 'rgba(70,80,110,0.5)' : (opts.hot ? 'rgba(90,130,255,0.30)' : 'rgba(40,56,105,0.85)');
    rr(x, y, w2, h2, 10); ctx.fill();
    ctx.strokeStyle = opts.disabled ? 'rgba(120,130,160,0.3)' : 'rgba(140,170,255,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    txt(label, x + w2 / 2, y + (sub ? h2 * 0.16 : h2 * 0.30), 15.5, opts.disabled ? '#8b93b5' : '#eef3ff', true);
    if (sub) txt(sub, x + w2 / 2, y + h2 * 0.55, 10.5, '#93a4d6', false, w2 - 10);
    if (!opts.disabled && !opts.noHit) hit.push({ x: x, y: y, w: w2, h: h2, cb: cb });
  }
  function chip(x, y, w2, h2, label, on, cb) {
    ctx.fillStyle = on ? 'rgba(255,210,122,0.22)' : 'rgba(30,44,88,0.9)';
    rr(x, y, w2, h2, h2 / 2); ctx.fill();
    ctx.strokeStyle = on ? 'rgba(255,210,122,0.7)' : 'rgba(110,130,190,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    txt(label, x + w2 / 2, y + h2 / 2 - 8, 12, on ? '#ffd27a' : '#9fb2e6', on);
    hit.push({ x: x, y: y, w: w2, h: h2, cb: cb });
  }
  function addFloat(t, x, y, c, size) {
    floaters.push({ t: t, x: x, y: y, vy: -46, life: 1.0, maxLife: 1.0, c: c || '#ffd27a', size: size || 16 });
    if (floaters.length > 20) floaters.shift();
  }

  // ── 状态 ────────────────────────────────────────────────
  function newState(wishIdx) {
    var wish = D.wishes[wishIdx];
    return {
      wish: wish, target: wish.target,
      cash: D.startCash, day: 1,
      sector: '全部', tab: 'market', scroll: 0,
      stocks: D.stocks.map(function (s2) { return { name: s2.name, nick: s2.nick, sector: s2.sector, tag: s2.tag, vol: s2.vol, price: s2.p0, prev: s2.p0, bias: 0, r: 0 }; }),
      pos: D.stocks.map(function () { return { sh: 0, cost: 0 }; }),
      newsText: '【小尾巴财经台】2027 年第一个交易日，祝你旗开得胜喵～',
      events: shuffle(D.newsPool.slice()),
      failStreak: 0,
    };
  }
  function assets() {
    var a = st.cash;
    for (var i = 0; i < st.stocks.length; i++) a += st.pos[i].sh * st.stocks[i].price;
    return a;
  }
  function posValue() {
    var v = 0;
    for (var i = 0; i < st.stocks.length; i++) v += st.pos[i].sh * st.stocks[i].price;
    return v;
  }

  // ── 布局 ────────────────────────────────────────────────
  var L = {};
  function layout() {
    L = {
      topH: 122, newsH: 62,
      chipY: 0, chipH: 30,
      tabY: 0, tabH: 34,
      pad: 12, rowH: 50, btnH: 84,
    };
    L.chipY = L.topH + L.newsH + 6;
    var catCount = 1 + D.sectors.length;            // 全部 + 7 板块 = 8
    L.chipRows = Math.ceil(catCount / 4);           // 每行 4 个
    L.tabY = L.chipY + L.chipRows * (L.chipH + 4) + 8;
    L.listY = L.tabY + L.tabH + 6;
    L.listH = H - L.listY - L.btnH - 34;
  }

  // ── 顶部 ────────────────────────────────────────────────
  function drawTop() {
    var p = L.pad, y = 6, w2 = W - p * 2;
    panel(p, y, w2, L.topH - 12);
    var a = assets();
    txt('🗓 2027 · 第 ' + st.day + '/' + D.maxDay + ' 交易日', p + 12, y + 8, 13.5, '#ffd27a', true);
    txt('愿望：' + st.wish.t, W - p - 12, y + 10, 12, '#93a4d6', false, w2 * 0.42);
    txt('总资产', p + 12, y + 32, 11, '#7f90c0');
    txt(fmt(a), p + 100, y + 30, 20, a >= st.target ? '#3ddc84' : '#eef3ff', true);
    var pct = Math.max(0.01, Math.min(1, a / st.target));
    var byy = y + 78, bw = w2 - 24;
    ctx.fillStyle = 'rgba(16,24,52,0.9)'; rr(p + 12, byy, bw, 13, 6.5); ctx.fill();
    var g = ctx.createLinearGradient(p + 12, 0, p + 12 + bw * pct, 0);
    g.addColorStop(0, '#e8b23a'); g.addColorStop(1, '#ff7a45');
    if (pct > 0.02) { ctx.fillStyle = g; rr(p + 12, byy, Math.max(8, bw * pct), 13, 6.5); ctx.fill(); }
    txt('目标 ' + Math.round(pct * 100) + '% · 现金 ' + fmt(st.cash) + ' · 持仓 ' + fmt(posValue()), p + 14, byy + 1.5, 10.5, '#c6d2ff');
  }

  // ── 新闻 ────────────────────────────────────────────────
  function drawNews() {
    var p = L.pad, y = L.topH + 2, w2 = W - p * 2;
    panel(p, y, w2, L.newsH - 8, 'rgba(30,44,88,0.6)');
    var rows = wrap(st.newsText, 12, w2 - 24);
    rows.slice(0, 3).forEach(function (ln, i) { txt(ln, p + 12, y + 6 + i * 16, 12, '#9fc0ff'); });
  }

  // ── 板块筛选 chips ──────────────────────────────────────
  function drawChips() {
    var cats = ['全部'].concat(D.sectors);
    var p = L.pad, y = L.chipY;
    var per = 4, cw = Math.floor((W - p * 2 - 18) / 4);
    cats.forEach(function (c, i) {
      var row = Math.floor(i / 4), col = i % 4;
      chip(p + col * (cw + 6), y + row * (L.chipH + 4), cw, L.chipH, c, st.sector === c, (function (name) { return function () { st.sector = name; st.scroll = 0; SFX.tap(); }; })(c));
    });
  }

  // ── 行情 / 持仓 tab ─────────────────────────────────────
  function drawTabs() {
    var p = L.pad, y = L.tabY;
    var tw = Math.floor((W - p * 2 - 8) / 2);
    ['market', 'hold'].forEach(function (t2, i) {
      var on = st.tab === t2;
      var label = t2 === 'market' ? '📋 行情（' + D.stocks.length + ' 只）' : '💼 持仓（' + heldCount() + ' 只）';
      ctx.fillStyle = on ? 'rgba(255,210,122,0.18)' : 'rgba(30,44,88,0.9)';
      rr(p + i * (tw + 8), y, tw, L.tabH, 10); ctx.fill();
      ctx.strokeStyle = on ? 'rgba(255,210,122,0.6)' : 'rgba(110,130,190,0.3)'; ctx.lineWidth = 1; ctx.stroke();
      txt(label, p + i * (tw + 8) + tw / 2, y + 8, 13, on ? '#ffd27a' : '#9fb2e6', on);
      hit.push({ x: p + i * (tw + 8), y: y, w: tw, h: L.tabH, cb: function () { st.tab = t2; st.scroll = 0; SFX.tap(); } });
    });
  }
  function heldCount() {
    var n = 0;
    for (var i = 0; i < st.pos.length; i++) if (st.pos[i].sh > 0) n++;
    return n;
  }

  // ── 行情列表（板块过滤 + 滚动） ─────────────────────────
  function filteredIdx() {
    var out = [];
    for (var i = 0; i < st.stocks.length; i++) {
      if (st.sector === '全部' || st.stocks[i].sector === st.sector) out.push(i);
    }
    return out;
  }
  function drawMarket() {
    var p = L.pad, x = p, y = L.listY, w2 = W - p * 2;
    var idxs = filteredIdx();
    ctx.save();
    rr(x, y, w2, L.listH, 10); ctx.clip();
    var totalH = idxs.length * L.rowH;
    var innerH = L.listH - 8;
    var off = Math.max(0, Math.min(st.scroll, Math.max(0, totalH - innerH)));
    idxs.forEach(function (i, k) {
      var s2 = st.stocks[i], py = y + 4 + k * L.rowH - off;
      if (py + L.rowH < y || py > y + L.listH) return;
      panel(x + 2, py, w2 - 4, L.rowH - 6, 'rgba(24,34,66,0.72)');
      var up = s2.r >= 0;
      txt(s2.name, x + 12, py + 6, 15, '#eef3ff', true);
      txt(s2.sector + ' · ' + s2.nick + (st.pos[i].sh > 0 ? ' · 持 ' + st.pos[i].sh + ' 股' : ''), x + 12, py + 28, 10.5, '#7f90c0', false, w2 * 0.52);
      txt(fmtP(s2.price), x + w2 * 0.55, py + 8, 14, '#c6d2ff', true);
      txt(pctStr(s2.r), x + w2 * 0.55, py + 30, 12.5, up ? '#ff5a5a' : '#3ddc84', true);
      ctx.fillStyle = up ? 'rgba(255,90,90,0.16)' : 'rgba(61,220,132,0.16)';
      rr(x + w2 - 82, py + 10, 68, 28, 8); ctx.fill();
      txt(up ? '▲ ' + pctStr(s2.r) : '▼ ' + pctStr(s2.r), x + w2 - 48, py + 17, 12, up ? '#ff5a5a' : '#3ddc84', true);
      hit.push({ x: x + 2, y: py, w: w2 - 4, h: L.rowH - 6, cb: (function (idx) { return function () { modal = idx; SFX.tap(); }; })(i) });
    });
    if (totalH > innerH) {
      txt('↑ 上下拖动查看全部 ' + idxs.length + ' 只 ↑', x + w2 / 2, y + L.listH - 18, 10.5, '#5f6c96');
      hit.push({ x: x, y: y, w: w2, h: L.listH, scroll: true });
    }
    ctx.restore();
  }

  // ── 持仓面板（券商 App 风格：资产汇总 + 列表头 + 四列明细 + 快捷操作） ──
  function sellAll(mode) { // mode: null 全清 / 1 只卖盈利 / -1 只卖亏损
    var total = 0, n = 0;
    for (var i = 0; i < st.stocks.length; i++) {
      var po = st.pos[i];
      if (!po.sh) continue;
      var s2 = st.stocks[i];
      var pl = s2.price * po.sh - po.cost;
      if (mode === 1 && pl <= 0) continue;
      if (mode === -1 && pl >= 0) continue;
      total += s2.price * po.sh;
      st.cash += s2.price * po.sh;
      po.cost = 0; po.sh = 0;
      n++;
    }
    if (!n) { toast = { t: mode === 1 ? '没有盈利的持仓喵' : mode === -1 ? '没有亏损的持仓喵' : '当前空仓喵' }; return; }
    SFX.sell();
    toast = { t: '已卖出 ' + n + ' 只，回笼 ' + fmt(total) };
    modal = null;
  }
  function drawHold() {
    var p = L.pad, x = p, y = L.listY, w2 = W - p * 2;
    var holds = [];
    var mv = 0, pl = 0, dayPl = 0, costAll = 0, dayBase = 0;
    for (var i = 0; i < st.stocks.length; i++) {
      var s3 = st.stocks[i], po0 = st.pos[i];
      if (!po0.sh) continue;
      holds.push(i);
      mv += po0.sh * s3.price;
      pl += po0.sh * s3.price - po0.cost;
      costAll += po0.cost;
      dayPl += po0.sh * (s3.price - s3.prev);
      dayBase += po0.sh * s3.prev;
    }
    ctx.save();
    rr(x, y, w2, L.listH, 10); ctx.clip();
    if (!holds.length) {
      txt('暂无持仓', W / 2, y + 34, 15, '#5f6c96');
      txt('去「行情」点一只股票，梭哈就完事了喵', W / 2, y + 62, 12.5, '#7f90c0');
      ctx.restore(); return;
    }
    // ── 资产汇总区（两行三列，券商风） ──
    var total = assets();
    var pos = Math.round(mv / Math.max(1, total) * 100);
    var s1 = [
      ['总盈亏', (pl >= 0 ? '+' : '') + fmt(pl), pl >= 0 ? '#ff5a5a' : '#3ddc84', costAll > 0 ? ((pl / costAll) * 100).toFixed(2) + '%' : '--'],
      ['今日盈亏', (dayPl >= 0 ? '+' : '') + fmt(dayPl), dayPl >= 0 ? '#ff5a5a' : '#3ddc84', dayBase > 0 ? ((dayPl / dayBase) * 100).toFixed(2) + '%' : '--'],
      ['持仓市值', fmt(mv), '#c6d2ff', '仓位 ' + pos + '%'],
      ['可用现金', fmt(st.cash), '#eef3ff', ''],
      ['持仓只数', holds.length + ' / ' + st.stocks.length, '#eef3ff', ''],
      ['持仓股数', String(holds.reduce(function (a, i2) { return a + st.pos[i2].sh; }, 0)), '#eef3ff', ''],
    ];
    var cw3 = w2 / 3;
    for (var r = 0; r < 2; r++) {
      for (var c = 0; c < 3; c++) {
        var cell = s1[r * 3 + c], cx0 = x + 4 + c * cw3;
        txt(cell[0], cx0 + 8, y + 8 + r * 30, 10, '#7f90c0');
        txt(cell[1], cx0 + 8, y + 20 + r * 30, 12.5, cell[2], true, cw3 - 12);
        if (cell[3]) txt(cell[3], cx0 + 8 + ctx.measureText(cell[1]).width + 26, y + 22 + r * 30, 9.5, '#7f90c0');
      }
    }
    // ── 列表头 ──
    var hy = y + 66;
    txt('名称 / 市值', x + 12, hy, 10, '#5f6c96');
    txt('盈亏', x + w2 * 0.46, hy, 10, '#5f6c96');
    txt('持仓/可用', x + w2 * 0.68, hy, 10, '#5f6c96');
    txt('成本/现价', x + w2 - 12 - ctx.measureText('成本/现价').width, hy, 10, '#5f6c96');
    var upCol = '#ff5a5a', dnCol = '#3ddc84';
    // ── 逐股明细（可滚动区） ──
    var ry0 = hy + 18, avail = L.listH - (hy + 18 - y) - 46;
    var rowH2 = 48;
    var off = Math.max(0, Math.min(st.scroll, Math.max(0, holds.length * rowH2 - avail)));
    holds.forEach(function (i2, k) {
      var s4 = st.stocks[i2], po = st.pos[i2];
      var v = po.sh * s4.price, pnl = v - po.cost, avg = po.cost / po.sh;
      var py = ry0 + k * rowH2 - off;
      if (py + rowH2 < ry0 || py > y + L.listH - 46) return;
      var up = pnl >= 0;
      txt(s4.name, x + 12, py + 4, 14, '#eef3ff', true, w2 * 0.40);
      txt(fmt(v), x + 12, py + 25, 11.5, '#9fb2e6');
      txt((pnl >= 0 ? '+' : '') + fmt(pnl), x + w2 * 0.46, py + 4, 12.5, up ? upCol : dnCol, true, w2 * 0.2);
      txt((pnl >= 0 ? '+' : '') + (avg > 0 ? (pnl / po.cost * 100).toFixed(2) : '0.00') + '%', x + w2 * 0.46, py + 25, 11.5, up ? upCol : dnCol);
      txt(String(po.sh), x + w2 * 0.68, py + 4, 12.5, '#c6d2ff', true);
      txt('可用 ' + po.sh, x + w2 * 0.68, py + 25, 10.5, '#7f90c0');
      txt(s4.price.toFixed(2), x + w2 - 12 - ctx.measureText(s4.price.toFixed(2)).width, py + 4, 12.5, up ? upCol : dnCol, true);
      txt('成本 ' + avg.toFixed(2), x + w2 - 12 - ctx.measureText('成本 ' + avg.toFixed(2)).width, py + 25, 10.5, '#7f90c0');
      hit.push({ x: x + 2, y: py, w: w2 - 4, h: rowH2, cb: (function (idx) { return function () { modal = idx; SFX.tap(); }; })(i2) });
    });
    if (holds.length * rowH2 > avail) {
      txt('↑ 上下拖动查看全部持仓 ↑', x + w2 / 2, ry0 + avail + 2, 10.5, '#5f6c96');
      hit.push({ x: x, y: ry0, w: w2, h: avail, scroll: true });
    }
    // ── 快捷操作栏 ──
    var qy = y + L.listH - 42;
    var qw = Math.floor((w2 - 16) / 3);
    [['⚡ 一键清仓', function () { sellAll(null); }, true], ['📈 只卖盈利', function () { sellAll(1); }, false], ['📉 只卖亏损', function () { sellAll(-1); }, false]].forEach(function (b, j) {
      var qx = x + 4 + j * (qw + 4);
      ctx.fillStyle = b[2] ? 'rgba(90,130,255,0.28)' : 'rgba(30,44,88,0.9)';
      rr(qx, qy, qw, 34, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(140,170,255,0.4)'; ctx.lineWidth = 1; ctx.stroke();
      txt(b[0], qx + qw / 2, qy + 9, 12.5, b[2] ? '#eef3ff' : '#9fb2e6', true, qw - 8);
      hit.push({ x: qx, y: qy, w: qw, h: 34, cb: b[1] });
    });
    ctx.restore();
    // 总浮盈一行
    txt('总浮盈 ' + (pl >= 0 ? '+' : '') + fmt(pl) + '（成本 ' + fmt(costAll) + '）', W / 2, y + L.listH + 2, 12.5, pl >= 0 ? '#ff5a5a' : '#3ddc84', true);
  }

  // ── 主场景 ──────────────────────────────────────────────
  function drawMain() {
    drawTop();
    drawNews();
    drawChips();
    drawTabs();
    if (st.tab === 'market') drawMarket(); else drawHold();
    var by = H - L.btnH - 26;
    button(12, by, W - 24, L.btnH, '开盘 · 第 ' + st.day + ' 个交易日', '点一下，见证今天的行情', function () { advanceDay(); }, { hot: true });
    if (toast) {
      var tw = Math.min(W - 24, ctx.measureText(toast.t).width + 40);
      ctx.fillStyle = 'rgba(255,210,122,0.14)'; rr((W - tw) / 2, by - 30, tw, 26, 13); ctx.fill();
      txt(toast.t, W / 2, by - 26, 13.5, '#ffd27a', true, tw - 20);
    }
  }

  // ── 交易弹窗（买入 / 加仓 / 卖出） ──────────────────────
  function drawModal() {
    var i = modal, s2 = st.stocks[i], po = st.pos[i];
    ctx.fillStyle = 'rgba(4,8,22,0.82)'; ctx.fillRect(0, 0, W, H);
    var w2 = W - 40, x = 20;
    var hold = po.sh > 0;
    var h2 = hold ? 400 : 300;
    var y = Math.max(10, Math.min(H * 0.5 - h2 / 2, H - h2 - 16));
    panel(x, y, w2, h2, 'rgba(22,32,64,0.97)');
    txt(s2.name + '（' + s2.nick + '）', x + 16, y + 12, 16, '#ffd27a', true, w2 - 80);
    txt(s2.sector + ' · ' + s2.tag + ' · 现价 ' + fmtP(s2.price) + ' · 今日 ' + pctStr(s2.r), x + 16, y + 38, 11.5, s2.r >= 0 ? '#ff5a5a' : '#3ddc84');
    var pl = hold ? s2.price * po.sh - po.cost : 0;
    txt(hold ? '持仓 ' + po.sh + ' 股 · 成本价 ' + (po.cost / po.sh).toFixed(2) + ' · 市值 ' + fmt(s2.price * po.sh) + ' · 浮盈 ' + (pl >= 0 ? '+' : '') + fmt(pl)
             : '未持仓 · 可用现金 ' + fmt(st.cash), x + 16, y + 60, 11.5, hold ? (pl >= 0 ? '#3ddc84' : '#ff9aa5') : '#93a4d6');
    var bh = 52, cy = y + 90;
    // 买入三连（1成 / 半仓 / 梭哈）
    txt('—— 买入 ——', x + 16, cy, 11, '#7f90c0'); cy += 18;
    var bw3 = Math.floor((w2 - 32 - 12) / 3);
    [['试探仓 · 1成', 0.1], ['半仓', 0.5], ['梭哈', 1.0]].forEach(function (b, j) {
      var amt = Math.floor(st.cash * b[1]);
      var can = amt >= s2.price;
      button(x + 16 + j * (bw3 + 6), cy, bw3, bh, b[0], can ? Math.floor(amt / s2.price) + ' 股' : '现金不足',
        can ? (function (frac) { return function () { buyStock(i, frac); }; })(b[1]) : null, { hot: j === 2 && can, disabled: !can });
    });
    cy += bh + 10;
    // 加仓（持仓时）：追买与当前持仓同等金额
    if (hold) {
      var addAmt = Math.min(st.cash, po.cost);
      var canAdd = addAmt >= s2.price;
      button(x + 16, cy, w2 - 32, bh, '加仓 · 追买同等金额（摊薄成本）',
        canAdd ? '再投 ' + fmt(addAmt) + ' → ' + Math.floor(addAmt / s2.price) + ' 股' : '现金不足，去割别的肉吧',
        canAdd ? function () { addStock(i, addAmt); } : null, { hot: canAdd, disabled: !canAdd });
      cy += bh + 10;
    }
    // 卖出（持仓时）
    if (hold) {
      txt('—— 卖出 ——', x + 16, cy, 11, '#7f90c0'); cy += 18;
      var bw2c = Math.floor((w2 - 32 - 8) / 2);
      var half = Math.floor(po.sh / 2);
      button(x + 16, cy, bw2c, bh, '卖出一半', half > 0 ? '回笼 ' + fmt(half * s2.price) : '持股太少', half > 0 ? function () { sellStock(i, half); } : null, { disabled: !(half > 0) });
      button(x + 16 + bw2c + 8, cy, bw2c, bh, '清仓离场', '回笼 ' + fmt(po.sh * s2.price), function () { sellStock(i, po.sh); }, { hot: true });
      cy += bh + 10;
    }
    ctx.fillStyle = 'rgba(70,84,130,0.85)'; rr(x + w2 - 92, y - 14, 80, 30, 15); ctx.fill();
    txt('关闭 ✕', x + w2 - 52, y - 6, 13, '#c6d2ff');
    hit.push({ x: x + w2 - 92, y: y - 14, w: 80, h: 30, cb: function () { modal = null; SFX.tap(); } });
  }
  function buyStock(i, frac) {
    var s2 = st.stocks[i], po = st.pos[i];
    var amt = Math.floor(st.cash * frac);
    var sh = Math.floor(amt / s2.price);
    if (sh < 1) { toast = { t: '现金不够买一股喵' }; return; }
    var spend = sh * s2.price;
    st.cash -= spend;
    po.cost += spend;
    po.sh += sh;
    SFX.coin();
    addFloat('买入 ' + sh + ' 股', W / 2, H * 0.3, '#ffd27a');
    toast = { t: '已买入 ' + s2.name + ' ' + sh + ' 股（' + fmt(spend) + '）' };
    modal = null;
  }
  function addStock(i, amt) {
    var s2 = st.stocks[i], po = st.pos[i];
    amt = Math.min(amt, Math.floor(st.cash));
    var sh = Math.floor(amt / s2.price);
    if (sh < 1) { toast = { t: '现金不够加仓一股喵' }; return; }
    var spend = sh * s2.price;
    st.cash -= spend;
    po.cost += spend;
    po.sh += sh;
    SFX.coin();
    addFloat('加仓 ' + sh + ' 股', W / 2, H * 0.3, '#9fc0ff');
    toast = { t: '加仓成功：' + s2.name + ' 再进 ' + sh + ' 股（' + fmt(spend) + '）' };
    modal = null;
  }
  function sellStock(i, sh) {
    var s2 = st.stocks[i], po = st.pos[i];
    sh = Math.min(sh, po.sh);
    if (sh < 1) { toast = { t: '没有可卖的持股喵' }; return; }
    var proceeds = sh * s2.price;
    var avg = po.cost / po.sh;
    po.cost -= avg * sh;
    po.sh -= sh;
    st.cash += proceeds;
    var pl = proceeds - avg * sh;
    SFX.sell();
    addFloat((pl >= 0 ? '落袋 +' : '割肉 -') + fmt(Math.abs(pl)), W / 2, H * 0.3, pl >= 0 ? '#3ddc84' : '#ff9aa5');
    toast = { t: '已卖出 ' + s2.name + ' ' + sh + ' 股，' + (pl >= 0 ? '落袋 ' + fmt(pl) : '割肉 ' + fmt(-pl)) };
    if (pl < 0 && Math.random() < 0.4) toast = { t: D.memes.limitDown[Math.floor(Math.random() * D.memes.limitDown.length)] };
    modal = null;
  }

  // ── 开盘：推进一天 ──────────────────────────────────────
  function advanceDay() {
    st.stocks.forEach(function (s2) {
      var r = Math.max(-0.12, Math.min(0.20, (Math.random() * 2 - 1) * s2.vol + s2.bias));
      s2.prev = s2.price;
      s2.price = Math.max(0.5, s2.price * (1 + r));
      s2.r = s2.price / s2.prev - 1;
      s2.bias = 0;
      if (s2.r >= 0.09) { toast = { t: s2.name + ' ' + D.memes.limitUp[Math.floor(Math.random() * D.memes.limitUp.length)] }; SFX.limitUp(); }
      else if (s2.r <= -0.09) { toast = { t: s2.name + ' ' + D.memes.limitDown[Math.floor(Math.random() * D.memes.limitDown.length)] }; SFX.limitDown(); }
    });
    if (Math.random() < 0.45 && st.events.length) {
      var n = st.events.shift();
      if (!st.events.length) st.events = shuffle(D.newsPool.slice());
      st.newsText = n.t;
      if (n.s === null || n.s === undefined) st.stocks.forEach(function (s2) { s2.bias += n.bias; });
      else for (var si = 0; si < st.stocks.length; si++) if (st.stocks[si].name === n.s) { st.stocks[si].bias += n.bias; break; }
    } else if (Math.random() < 0.3) {
      st.newsText = '【小尾巴财经台】' + D.systemLines[Math.floor(Math.random() * D.systemLines.length)];
    }
    st.day++;
    if (assets() >= st.target) { endGame('win'); return; }
    if (assets() < 12000 && st.day > 5) { endGame('broke'); return; }
    if (st.day > D.maxDay) { endGame(assets() >= st.target ? 'win' : 'yearend'); return; }
  }

  // ── 结局 ────────────────────────────────────────────────
  var endType = null;
  function endGame(type) {
    endType = type; scene = 'end';
    if (type === 'win') SFX.win();
    else if (type === 'broke') SFX.fail();
    else SFX.fail();
  }
  function drawEnd() {
    var a = assets();
    var win = endType === 'win';
    var broke = endType === 'broke';
    var title, honor, meme;
    if (win) {
      title = '🏆 2027 · 愿望达成！';
      honor = a >= st.target * 5 ? '新一代游资之王' : '龙虎榜常客';
      meme = '龙虎榜上有了你的席位，群里都喊你 X 老师。';
    } else if (broke) {
      title = '🕯 爆仓 · 关灯吃面';
      honor = '关灯吃面·大户';
      meme = '账户剩个位数，面里没加蛋。';
    } else {
      title = '📅 2027 年终总结';
      honor = a >= D.startCash ? '稳中向好·明年再来' : '关灯吃面（但明天继续）';
      meme = a >= D.startCash ? '没到目标，但跑赢了大多数韭菜。' : '今年吃面，明年接着战。';
    }
    txt(title, W / 2, 40, 22, win ? '#ffd27a' : '#c6d2ff', true);
    txt('「' + st.wish.t + '」 · ' + honor, W / 2, 78, 15, '#9fc0ff', true);
    var y = 116;
    panel(24, y, W - 48, 180);
    var rows = [
      ['最终资产', fmt(a)], ['目标', fmt(st.target)],
      ['交易日', Math.min(st.day - 1, D.maxDay) + ' 天'], ['初始本金', fmt(D.startCash)],
      ['收益率', ((a / D.startCash - 1) * 100).toFixed(1) + '%'],
    ];
    rows.forEach(function (r, i) {
      txt(r[0], 40, y + 14 + i * 30, 12.5, '#7f90c0');
      txt(String(r[1]), 150, y + 12 + i * 30, 14, '#eef3ff', true, W - 190);
    });
    txt(meme, W / 2, y + 196, 12.5, '#93a4d6', false, W - 60);
    txt('长按或截图，晒出你的 2027 战绩！（纯属虚构，不构成投资建议）', W / 2, y + 224, 11, '#5f6c96', false, W - 40);
    button(24, H - 110, W - 48, 88, '再来一年', '换个愿望 / 换个打法', function () { scene = 'title'; st = null; }, { hot: true });
  }

  // ── 标题 ────────────────────────────────────────────────
  function drawTitle() {
    txt('🎆 2027 · 游资暴富模拟器 🐋', W / 2, 22, 21, '#ffd27a', true);
    txt('元旦零点，你在朋友圈立下了今年的 flag……', W / 2, 58, 13, '#93a4d6');
    var y = 96;
    txt('—— 选择你的新年愿望（决定通关目标）——', W / 2, y, 12.5, '#7f90c0');
    y += 28;
    D.wishes.forEach(function (w2, i) {
      var h2 = 96;
      panel(16, y, W - 32, h2, 'rgba(28,40,80,0.9)');
      txt('🧨 ' + w2.t + '（目标 ' + fmt(w2.target) + '）', 30, y + 12, 15.5, '#9fc0ff', true, W - 64);
      txt(w2.sub, 30, y + 40, 12, '#a9b6dd');
      txt('本金 ' + fmt(D.startCash) + ' · ' + D.maxDay + ' 个交易日 · ' + D.stocks.length + ' 只谐音股 · 7 大板块', 30, y + 62, 11, '#7f90c0');
      hit.push({ x: 16, y: y, w: W - 32, h: h2, cb: (function (idx) { return function () { st = newState(idx); SFX.coin(); scene = 'main'; }; })(i) });
      y += h2 + 12;
    });
    txt('纯虚构谐音股 · 涨红跌绿 · 不构成投资建议', W / 2, H - 26, 10.5, '#5f6c96');
  }

  // ── 主循环 / 输入 ───────────────────────────────────────
  function frame(ts) {
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    hit = [];
    ctx.clearRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a1026'); g.addColorStop(1, '#1a1426');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (scene === 'title') drawTitle();
    else if (scene === 'main') drawMain();
    else if (scene === 'end') drawEnd();
    if (modal !== null && scene === 'main') { modalHitStart = hit.length; drawModal(); }
    // 飘字
    for (var i = floaters.length - 1; i >= 0; i--) {
      var f = floaters[i];
      f.y += f.vy * dt; f.life -= dt;
      if (f.life <= 0) { floaters.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / f.maxLife * 1.6));
      txt(f.t, f.x, f.y, f.size, f.c, true);
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }
  function toLocal(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  function bindInput() {
    // 点按 vs 拖动：列表行先登记滚动层，倒序查找会被它挡住。
    // 改为：按下时同时记住滚动层与命中的行回调，松手时位移 <12px 才算点按。
    var downInfo = null; // { y, cb }
    canvas.addEventListener('pointerdown', function (e) {
      var p2 = toLocal(e);
      dragY = null; downInfo = null;
      var cbHit = null, scrollHit = false;
      var lo = (modal !== null && scene === 'main') ? modalHitStart : 0; // 弹窗开着：只看弹窗层
      for (var i = hit.length - 1; i >= lo; i--) {
        var h2 = hit[i];
        if (p2.x >= h2.x && p2.x <= h2.x + h2.w && p2.y >= h2.y && p2.y <= h2.y + h2.h) {
          if (h2.scroll) { scrollHit = true; }
          else if (h2.cb) { cbHit = h2.cb; break; }
        }
      }
      if (scrollHit) dragY = p2.y;
      if (cbHit) {
        if (scrollHit) downInfo = { y: p2.y, cb: cbHit }; // 在可滚动列表上：等松手判定
        else cbHit();
      }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (e.buttons !== 1 || !st) return;
      var p2 = toLocal(e);
      if (dragY !== null) {
        st.scroll += dragY - p2.y;
        dragY = p2.y;
        if (downInfo && Math.abs(p2.y - downInfo.y) > 12) downInfo = null; // 拖动了，取消点按
      }
    });
    canvas.addEventListener('pointerup', function (e) {
      if (downInfo && dragY !== null) {
        var p2 = toLocal(e);
        if (Math.abs(p2.y - downInfo.y) <= 12) downInfo.cb();
      }
      dragY = null; downInfo = null;
    });
    canvas.addEventListener('pointercancel', function () { dragY = null; downInfo = null; });
  }
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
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
