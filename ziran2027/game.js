// game.js —— 《小尾巴 · 2027 游资暴富模拟器》引擎 v1（Canvas 竖屏，纯端内，无外部请求）
// 玩法：元旦立 flag → 40 个交易日 → 谐音股海当游资（点股票弹窗交易：1成/半仓/梭哈/清仓）
// 合规：无自由文本输入、无外网请求、无真实证券名称（纯虚构谐音）、结局含"纯属虚构"声明。
(function () {
  'use strict';

  var D = window.GAME_DATA;
  var canvas, ctx, W, H, DPR;

  var scene = 'title'; // title | main | end
  var st = null;
  var hit = [];
  var modal = null;    // 交易弹窗（股票下标）
  var toast = null;
  var dragY = null;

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
    rr(x, y, w2, h2, 12); ctx.fill();
    ctx.strokeStyle = opts.disabled ? 'rgba(120,130,160,0.3)' : 'rgba(140,170,255,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    txt(label, x + w2 / 2, y + (sub ? h2 * 0.20 : h2 * 0.32), 18, opts.disabled ? '#8b93b5' : '#eef3ff', true);
    if (sub) txt(sub, x + w2 / 2, y + h2 * 0.55, 11.5, '#93a4d6', false);
    if (!opts.disabled && !opts.noHit) hit.push({ x: x, y: y, w: w2, h: h2, cb: cb });
  }

  // ── 状态 ────────────────────────────────────────────────
  function newState(wishIdx) {
    var wish = D.wishes[wishIdx];
    return {
      wish: wish, target: wish.target,
      cash: D.startCash, day: 1,
      stocks: D.stocks.map(function (s2) { return { name: s2.name, nick: s2.nick, vol: s2.vol, price: s2.p0, prev: s2.p0, bias: 0, r: 0 }; }),
      pos: D.stocks.map(function () { return { sh: 0, cost: 0 }; }),
      newsText: '【小尾巴财经台】2027 年第一个交易日，祝你旗开得胜喵～',
      events: shuffle(D.newsPool.slice()),
      moves: [], // 当日涨跌幅（渲染用）
      streakUp: 0,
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
    var topH = 128, newsH = 64, rowH = 56;
    L = {
      topH: topH, newsH: newsH, rowH: rowH,
      listY: topH + newsH + 8,
      listH: H - topH - newsH - 8 - 128,
      pad: 12, btnH: 88,
    };
  }

  // ── 顶部面板 ────────────────────────────────────────────
  function drawTop() {
    var p = L.pad, y = 6, w2 = W - p * 2;
    panel(p, y, w2, L.topH - 12);
    var a = assets();
    txt('🗓 2027 · 第 ' + st.day + '/' + D.maxDay + ' 交易日', p + 12, y + 10, 13.5, '#ffd27a', true);
    txt('愿望：' + st.wish.t + '（' + fmt(st.target) + '）', W - p - 12, y + 12, 12, '#93a4d6', false, w2 * 0.5);
    txt('总资产', p + 12, y + 34, 11, '#7f90c0');
    txt(fmt(a), p + 12, y + 48, 22, a >= st.target ? '#3ddc84' : '#eef3ff', true);
    var pct = Math.max(0.01, Math.min(1, a / st.target));
    var byy = y + 84, bw = w2 - 24;
    ctx.fillStyle = 'rgba(16,24,52,0.9)'; rr(p + 12, byy, bw, 14, 7); ctx.fill();
    var g = ctx.createLinearGradient(p + 12, 0, p + 12 + bw * pct, 0);
    g.addColorStop(0, '#e8b23a'); g.addColorStop(1, '#ff7a45');
    if (pct > 0.02) { ctx.fillStyle = g; rr(p + 12, byy, Math.max(8, bw * pct), 14, 7); ctx.fill(); }
    txt('目标进度 ' + Math.round(pct * 100) + '% · 现金 ' + fmt(st.cash) + ' · 持仓市值 ' + fmt(posValue()), p + 14, byy + 2, 11, '#c6d2ff');
  }

  // ── 新闻条 ──────────────────────────────────────────────
  function drawNews() {
    var p = L.pad, y = L.topH + 4, w2 = W - p * 2;
    panel(p, y, w2, L.newsH - 8, 'rgba(30,44,88,0.6)');
    var rows = wrap(st.newsText, 12.5, w2 - 24);
    rows.slice(0, 3).forEach(function (ln, i) { txt(ln, p + 12, y + 8 + i * 17, 12.5, '#9fc0ff'); });
  }

  // ── 行情列表 ────────────────────────────────────────────
  function drawMarket() {
    var p = L.pad, x = p, y = L.listY, w2 = W - p * 2;
    for (var i = 0; i < st.stocks.length; i++) {
      var s2 = st.stocks[i], py = y + i * L.rowH;
      if (py > y + L.listH) break;
      panel(x, py, w2, L.rowH - 6, 'rgba(24,34,66,0.72)');
      var up = s2.r >= 0;
      txt(s2.name, x + 14, py + 8, 16, '#eef3ff', true);
      txt(s2.nick + (st.pos[i].sh > 0 ? ' · 持有 ' + st.pos[i].sh + ' 股' : ''), x + 14, py + 30, 11, '#7f90c0');
      txt(fmtP(s2.price), x + w2 * 0.52, py + 12, 15, '#c6d2ff', true);
      txt(pctStr(s2.r), x + w2 * 0.52, py + 32, 13, up ? '#ff5a5a' : '#3ddc84', true);
      ctx.fillStyle = up ? 'rgba(255,90,90,0.16)' : 'rgba(61,220,132,0.16)';
      rr(x + w2 - 84, py + 12, 70, 30, 8); ctx.fill();
      txt(up ? '▲ ' + pctStr(s2.r) : '▼ ' + pctStr(s2.r), x + w2 - 49, py + 20, 12.5, up ? '#ff5a5a' : '#3ddc84', true);
      hit.push({ x: x, y: py, w: w2, h: L.rowH - 6, cb: (function (idx) { return function () { modal = idx; }; })(i) });
    }
    var pv = posValue();
    txt('持仓 ' + fmt(pv) + ' · 现金 ' + fmt(st.cash), p + 12, y + st.stocks.length * L.rowH + 4, 11.5, '#7f90c0');
  }

  // ── 主场景 ──────────────────────────────────────────────
  function drawMain() {
    drawTop();
    drawNews();
    drawMarket();
    var by = H - L.btnH - 26;
    var label = '开盘 · 第 ' + st.day + ' 个交易日';
    button(12, by, W - 24, L.btnH, label, '点一下，见证今天的行情', function () { advanceDay(); }, { hot: true });
    if (toast) {
      var tw = Math.min(W - 24, ctx.measureText(toast.t).width + 40);
      ctx.fillStyle = 'rgba(255,210,122,0.14)'; rr((W - tw) / 2, by - 30, tw, 26, 13); ctx.fill();
      txt(toast.t, W / 2, by - 26, 13.5, '#ffd27a', true, tw - 20);
    }
  }

  // ── 交易弹窗 ────────────────────────────────────────────
  function drawModal() {
    var i = modal, s2 = st.stocks[i], po = st.pos[i];
    ctx.fillStyle = 'rgba(4,8,22,0.82)'; ctx.fillRect(0, 0, W, H);
    var w2 = W - 40, x = 20, y = H * 0.22, h2 = 330;
    panel(x, y, w2, h2, 'rgba(22,32,64,0.97)');
    txt(s2.name + '（' + s2.nick + '）', x + 16, y + 14, 16.5, '#ffd27a', true, w2 - 60);
    txt('现价 ' + fmtP(s2.price) + ' · 今日 ' + pctStr(s2.r), x + 16, y + 40, 13, s2.r >= 0 ? '#ff5a5a' : '#3ddc84');
    var hold = po.sh > 0;
    var pl = hold ? (s2.price * po.sh - po.cost) : 0;
    txt(hold ? '持仓 ' + po.sh + ' 股 · 市值 ' + fmt(s2.price * po.sh) + ' · 浮盈 ' + fmt(pl)
             : '未持仓 · 可用现金 ' + fmt(st.cash), x + 16, y + 64, 12.5, hold ? (pl >= 0 ? '#3ddc84' : '#ff9aa5') : '#93a4d6');
    var bh = 58, byy = y + 96;
    if (!hold) {
      var buys = [['试探仓 · 1 成', 0.1], ['半仓', 0.5], ['梭哈 · 全部', 1.0]];
      buys.forEach(function (b, j) {
        var amt = Math.floor(st.cash * b[1]);
        var can = amt >= s2.price;
        button(x + 16, byy + j * (bh + 10), w2 - 32, bh, b[0], can ? '买入 ' + Math.floor(amt / s2.price) + ' 股（约 ' + fmt(amt) + '）' : '现金不足',
          can ? (function (frac) { return function () { buyStock(i, frac); }; })(b[1]) : null, { hot: j === 2 && can, disabled: !can });
      });
    } else {
      var half = Math.floor(po.sh / 2);
      button(x + 16, byy, w2 - 32, bh, '卖出一半', half > 0 ? '回笼 ' + fmt(half * s2.price) : '持股太少，直接清仓吧', half > 0 ? function () { sellStock(i, half); } : null, { disabled: !(half > 0) });
      button(x + 16, byy + bh + 10, w2 - 32, bh, '清仓离场', '回笼 ' + fmt(po.sh * s2.price), function () { sellStock(i, po.sh); }, { hot: true });
    }
    ctx.fillStyle = 'rgba(70,84,130,0.85)'; rr(x + w2 - 92, y - 14, 80, 30, 15); ctx.fill();
    txt('关闭 ✕', x + w2 - 52, y - 6, 13, '#c6d2ff');
    hit.push({ x: x + w2 - 92, y: y - 14, w: 80, h: 30, cb: function () { modal = null; } });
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
    toast = { t: '已买入 ' + s2.name + ' ' + sh + ' 股（' + fmt(spend) + '）' };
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
    toast = { t: '已卖出 ' + s2.name + ' ' + sh + ' 股，' + (pl >= 0 ? '落袋 ' + fmt(pl) : '割肉 ' + fmt(-pl)) };
    logMeme(pl < 0);
    modal = null;
  }
  function logMeme(bad) {
    if (bad && Math.random() < 0.4) toast = { t: D.memes.limitDown[Math.floor(Math.random() * D.memes.limitDown.length)] };
  }

  // ── 开盘：推进一天 ──────────────────────────────────────
  function advanceDay() {
    st.moves = [];
    st.stocks.forEach(function (s2, i) {
      var r = Math.max(-0.12, Math.min(0.20, (Math.random() * 2 - 1) * s2.vol + s2.bias));
      s2.prev = s2.price;
      s2.price = Math.max(0.5, s2.price * (1 + r));
      s2.r = s2.price / s2.prev - 1;
      s2.bias = 0;
      st.moves.push(r);
      if (s2.r >= 0.09) toast = { t: s2.name + ' ' + D.memes.limitUp[Math.floor(Math.random() * D.memes.limitUp.length)] };
      else if (s2.r <= -0.09) toast = { t: s2.name + ' ' + D.memes.limitDown[Math.floor(Math.random() * D.memes.limitDown.length)] };
    });
    // 新闻：45% 概率放一条，作为次日 bias
    if (Math.random() < 0.45 && st.events.length) {
      var n = st.events.shift();
      if (!st.events.length) st.events = shuffle(D.newsPool.slice());
      st.newsText = n.t;
      if (n.s === null || n.s === undefined) st.stocks.forEach(function (s2) { s2.bias += n.bias; });
      else st.stocks[n.s].bias += n.bias;
    } else if (Math.random() < 0.3) {
      st.newsText = '【小尾巴财经台】' + D.systemLines[Math.floor(Math.random() * D.systemLines.length)];
    }
    st.day++;
    // 结局判定
    if (assets() >= st.target) { endGame('win'); return; }
    if (assets() < 12000 && st.day > 5) { endGame('broke'); return; }
    if (st.day > D.maxDay) { endGame(assets() >= st.target ? 'win' : 'yearend'); return; }
  }

  // ── 结局 ────────────────────────────────────────────────
  var endType = null;
  function endGame(type) { endType = type; scene = 'end'; }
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

  // ── 标题（元旦立 flag） ─────────────────────────────────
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
      txt('本金 ' + fmt(D.startCash) + ' · ' + D.maxDay + ' 个交易日 · 谐音股海任你梭哈', 30, y + 62, 11, '#7f90c0');
      hit.push({ x: 16, y: y, w: W - 32, h: h2, cb: (function (idx) { return function () { st = newState(idx); scene = 'main'; }; })(i) });
      y += h2 + 12;
    });
    txt('6 只纯虚构谐音股 · 涨红跌绿 · 纯属虚构不构成投资建议', W / 2, H - 26, 10.5, '#5f6c96');
  }

  // ── 主循环 / 输入 ───────────────────────────────────────
  function frame() {
    hit = [];
    ctx.clearRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a1026'); g.addColorStop(1, '#1a1426');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (scene === 'title') drawTitle();
    else if (scene === 'main') drawMain();
    else if (scene === 'end') drawEnd();
    if (modal !== null && scene === 'main') drawModal();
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
    });
    canvas.addEventListener('pointerup', function () { dragY = null; });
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
