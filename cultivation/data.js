// data.js —— 《小尾巴 · 修炼模拟器》世界配置（v1，2026-12-30）
// 专名架空化对照：乌坦城→青岚城｜萧家旁支→没落世家旁支｜米特尔→拍卖行学徒｜筑基灵液→碧髓灵液
// 三纹青灵丹→紫心破障丹｜菩提大还丹→九转还魂丹｜史莱克→怪物学院｜圣魂村→青云村
// 卡塞尔学院→狮心学院｜楚子航→黑发金瞳的学长｜君焰→炽焰｜镰鼬→风刃｜蓝银草→青藤
// 原则：体系词（斗气/武魂/言灵/魂环）保留，专有地名/人名/物品名替换。

window.GAME_DATA = {
  pillIcons: { default: '💊' },
  worlds: [
    {
      id: 'doupo',
      icon: '🔥',
      name: '斗气大陆',
      era: '斗气历',
      yearStart: 1024,
      ui: {
        expName: '修为', kuxiu: '苦修', lianli: '历练', fudan: '服丹', tupo: '突破',
        kuxiuTiers: [
          { rmax: 1, label: '吐纳聚气' },
          { rmax: 4, label: '练体斗技' },
          { rmax: 7, label: '斗技精进' },
          { rmax: 99, label: '异火焚诀' },
        ],
      },
      birthText: '【婴儿降生】一阵剧烈的天旋地转，你听见了此生的第一声啼哭。眼前是陌生的木屋梁柱。你穿越了，穿越到斗气大陆，成了青岚城一个普通人家刚出生的婴儿。斗之气，要从娘胎里算起了。',
      childLines: [
        '摇篮里挥着小拳头，一吸一吐都是斗气',
        '趴在门槛上看表哥练拳，偷偷学着比划',
        '在院子里晒太阳，梦见自己一拳打出了火',
      ],
      realms: ['斗之气', '斗者', '斗师', '大斗师', '斗灵', '斗王', '斗皇', '斗宗', '斗尊', '斗圣', '斗帝'],
      costs: [40, 120, 280, 520, 900, 1500, 2500, 4000, 6500, 10000],
      origins: [
        { name: '没落世家旁支·少爷', desc: '有个当族长的远房叔伯，家里还留点底子', pill: '聚气散', expPct: 10 },
        { name: '猎户之子', desc: '在魔兽山脉边长大，皮糙肉厚', speed: 10 },
        { name: '拍卖行外姓学徒', desc: '在拍卖行打杂，见多识广、认得几味药', pill: '碧髓灵液', expPct: 5 },
        { name: '刚被退婚的少年', desc: '婚书被当众撕碎，你立下了三年之约', speed: 15 },
      ],
      talents: [
        { r: 'SSR', name: '异火亲和', speed: 30, w: 4 },
        { r: 'SSR', name: '灵魂天赋·强', speed: 5, brk: 10, w: 4 },
        { r: 'SSR', name: '吞噬之体', speed: 28, brk: 5, w: 4 },
        { r: 'SR', name: '老药师眷顾', speed: 10, brk: 4, w: 18 },
        { r: 'SR', name: '焚诀残页', speed: 22, w: 12 },
        { r: 'R', name: '斗气亲和', speed: 20, w: 24 },
        { r: 'R', name: '皮糙肉厚', speed: 10, w: 20 },
        { r: 'R', name: '炼药师手感', speed: 8, pillBoost: 30, w: 14 },
      ],
      pills: [
        { name: '聚气散', v: 80 },
        { name: '碧髓灵液', v: 160 },
        { name: '紫心破障丹', v: 400 },
        { name: '九转还魂丹', v: 1200 },
      ],
      initialPills: ['聚气散', '碧髓灵液'],
      events: [
        {
          title: '奇遇 · 山洞残卷',
          text: '山洞深处，一具枯骨抱着一卷残卷。拿，还是不拿？',
          choices: [
            { label: '拿走残卷', expPct: 25 },
            { label: '先安葬枯骨', expPct: 5, pill: '九转还魂丹' },
          ],
        },
        {
          title: '贵人 · 戒指里的老人家',
          text: '捡到的旧戒指里，住着一位飘出来的老人家。',
          choices: [
            { label: '恭敬行礼', expPct: 15, pill: '聚气散' },
            { label: '无视走开', expPct: 5 },
          ],
        },
        {
          title: '危机 · 魔兽拦路',
          text: '回城的林子里，一头魔兽堵住了路。',
          choices: [
            { label: '硬拼', expPct: 20 },
            { label: '绕路', expPct: 8, pill: '聚气散' },
          ],
        },
        {
          title: '羞辱 · 三年之约',
          text: '婚书上盖了章，也当众撕了个干净。三年之约，立还是不立？',
          choices: [
            { label: '莫欺少年穷', expPct: 18 },
            { label: '一笑而过', expPct: 10, pill: '聚气散' },
          ],
        },
        {
          title: '奇遇 · 陨落火种',
          text: '塔底封着一枚陨落的火种，隔着石壁都在发烫。',
          choices: [
            { label: '炼化火种', expPct: 28 },
            { label: '带去换赏钱', pill: '紫心破障丹' },
          ],
        },
      ],
    },
    {
      id: 'douluo',
      icon: '🌀',
      name: '武魂大陆',
      era: '魂历',
      yearStart: 2610,
      ring: { name: '魂环' },
      ui: {
        expName: '魂力', kuxiu: '修炼', lianli: '历练', fudan: '吸收', tupo: '猎环晋阶',
        kuxiuTiers: [
          { rmax: 1, label: '冥想聚魂' },
          { rmax: 4, label: '冥想炼体' },
          { rmax: 7, label: '魂技演练' },
          { rmax: 99, label: '神念淬炼' },
        ],
      },
      birthText: '【婴儿降生】你穿越到了武魂大陆，成了青云村一个刚出生的婴儿。村里人人都有武魂，六岁的觉醒仪式是每个孩子的大日子——而那一切，要从长大开始。',
      childLines: [
        '村里的大黄狗追着你跑了半个村子',
        '蹲在田埂上发呆，隐约听见武魂的低语',
        '追着村口的魂师大人问东问西，被摸了摸头',
      ],
      realms: ['魂士', '魂师', '大魂师', '魂尊', '魂宗', '魂王', '魂帝', '魂圣', '魂斗罗', '封号斗罗', '神'],
      costs: [40, 120, 280, 520, 900, 1500, 2500, 4000, 6500, 10000],
      origins: [
        { name: '青云村农家娃', desc: '村里人都说，穷人的孩子早当家', speed: 10 },
        { name: '魂师世家旁系子弟', desc: '家里供着聚魂丹，就等你觉醒', pill: '聚魂丹', expPct: 5 },
        { name: '怪物学院预备生', desc: '名额是买来的，但也算数', speed: 5, expPct: 10 },
        { name: '武殿养子', desc: '长老殿的大人物亲自把你抱回去养的', expPct: 8, ring: 1 },
      ],
      talents: [
        { r: 'SSR', name: '双生武魂', speed: 35, w: 4 },
        { r: 'SSR', name: '先天满魂力', speed: 10, brk: 10, w: 5 },
        { r: 'SSR', name: '魂环生长', speed: 18, regrow: 1, w: 4 },
        { r: 'SR', name: '严厉的老师指点', speed: 20, brk: 3, w: 20 },
        { r: 'SR', name: '天赋词条·如意', speed: 15, brk: 3, w: 10 },
        { r: 'R', name: '器武魂·青藤', speed: 15, w: 26 },
        { r: 'R', name: '兽武魂·银霜虎', speed: 10, w: 20 },
        { r: 'R', name: '玄天功·内功', speed: 14, w: 11 },
      ],
      pills: [
        { name: '聚魂丹', v: 80 },
        { name: '仙草·碧心兰', v: 160 },
        { name: '万年魂环结晶', v: 400 },
        { name: '神赐魂环', v: 1200 },
      ],
      initialPills: ['聚魂丹', '仙草·碧心兰'],
      events: [
        {
          title: '奇遇 · 千年魂环',
          text: '林中一头千年魂兽寿尽而亡，魂环悬在原地，微微发亮。',
          choices: [
            { label: '吸收魂环', expPct: 25, ring: 1 },
            { label: '让它安息', expPct: 5, pill: '仙草·碧心兰' },
          ],
        },
        {
          title: '贵人 · 戴眼镜的先生',
          text: '路边一位戴眼镜的先生看了你三眼，问你愿不愿修行。',
          choices: [
            { label: '拜他为师', expPct: 15, pill: '聚魂丹' },
            { label: '礼貌婉拒', expPct: 8 },
          ],
        },
        {
          title: '奇遇 · 冰火灵泉',
          text: '山缝里一眼灵泉，半边冰蓝半边炽金。',
          choices: [
            { label: '直接喝下', expPct: 22 },
            { label: '小心带走', pill: '仙草·碧心兰' },
          ],
        },
        {
          title: '试炼 · 猎魂森林',
          text: '大队在林子外围扎营，深处传来魂兽的低吼。',
          choices: [
            { label: '深入腹地', expPct: 15, ring: 1 },
            { label: '随队围猎', ring: 1 },
          ],
        },
        {
          title: '签到 · 第七天',
          text: '你坚持在觉醒石前签到，今天是第七天。',
          choices: [
            { label: '连续签到奖励', expPct: 20 },
            { label: '领首签礼包', pill: '万年魂环结晶' },
          ],
        },
      ],
    },
    {
      id: 'longzu',
      icon: '🐉',
      name: '龙族世界',
      era: '公历',
      yearStart: 2006,
      ui: {
        expName: '血统纯度', kuxiu: '特训', lianli: '任务', fudan: '注射', tupo: '血统晋升',
        kuxiuTiers: [
          { rmax: 1, label: '基础剂适应训练' },
          { rmax: 3, label: '言灵开发' },
          { rmax: 5, label: '血统冲刺' },
          { rmax: 99, label: '龙王血淬炼' },
        ],
      },
      birthText: '【婴儿降生】多年以后，你会收到一封狮心学院的录取通知书，附着一小瓶龙血试剂。但此刻，你只是一个刚出生的婴儿，哭声嘹亮，血统未明。',
      childLines: [
        '课本底下藏着刀谱，被老师没收过三次',
        '在天台上吹风，总觉得云层后面有什么在看你',
        '把那封还没寄到的通知书，在梦里读了十遍',
      ],
      realms: ['E级混血种', 'D级', 'C级', 'B级', 'A级', 'S级', '超S级·龙裔'],
      costs: [60, 180, 400, 800, 1600, 3000],
      origins: [
        { name: '普通高中毕业生', desc: '成绩平平，运气未知', speed: 10 },
        { name: '狮心学院新生', desc: '通知书已到手，试剂已入库', pill: '龙血试剂', expPct: 5 },
        { name: '混血种世家子弟', desc: '家训第一条：藏好你的言灵', pill: '言灵笔记', expPct: 10 },
        { name: '狮心会候补生', desc: '名单上有你，但考核才刚刚开始', speed: 12, pill: '炼金药剂' },
      ],
      talents: [
        { r: 'SSR', name: '言灵·炽焰', speed: 30, brk: 5, w: 4 },
        { r: 'SSR', name: '言灵·风刃', speed: 25, brk: 5, w: 4 },
        { r: 'SSR', name: '言灵·镇魂', speed: 22, brk: 8, w: 4 },
        { r: 'SR', name: '血统 A 级', speed: 20, brk: 4, w: 15 },
        { r: 'SR', name: '隐藏评测·S', speed: 24, w: 12 },
        { r: 'R', name: '血统 B 级', speed: 10, w: 30 },
        { r: 'R', name: '苦练的刀术', speed: 15, w: 19 },
        { r: 'R', name: '执行部勤务', speed: 12, w: 12 },
      ],
      pills: [
        { name: '龙血试剂', v: 80 },
        { name: '言灵笔记', v: 150 },
        { name: '炼金药剂', v: 350 },
        { name: '龙王血结晶', v: 1000 },
      ],
      initialPills: ['龙血试剂', '言灵笔记'],
      events: [
        {
          title: '奇遇 · 尼伯龙根',
          text: '地铁隧道尽头的门虚掩着，里面传来古老的心跳。',
          choices: [
            { label: '往里走', expPct: 22 },
            { label: '原路退回', expPct: 5, pill: '龙血试剂' },
          ],
        },
        {
          title: '贵人 · 黑发金瞳的学长',
          text: '学院的走廊上，一位黑发金瞳的学长拦住了你，递来一瓶试剂。',
          choices: [
            { label: '当场喝掉', expPct: 15 },
            { label: '收进怀里', pill: '龙血试剂' },
          ],
        },
        {
          title: '危机 · 言灵失控',
          text: '血统在夜里发烫，言灵在骨头里爬。',
          choices: [
            { label: '强行压制', expPct: 20 },
            { label: '干脆释放', expPct: 12, pill: '言灵笔记' },
          ],
        },
        {
          title: '任务 · 大江龙潮',
          text: '江面下有大东西在游，学舰队已就位，等你的决断。',
          choices: [
            { label: '逆流而上', expPct: 25 },
            { label: '配合学舰队', expPct: 12, pill: '炼金药剂' },
          ],
        },
        {
          title: '奇遇 · 青铜王座',
          text: '地底裂开一道缝，王座就在下面等着——它好像已经等了很久。',
          choices: [
            { label: '坐上去', expPct: 30 },
            { label: '烧掉王座', pill: '龙王血结晶' },
          ],
        },
      ],
    },
  ],

  // ── 转盘配置 ─────────────────────────────────────────────
  wheels: {
    kuxiu: {
      label: '苦修',
      slices: [
        { t: '🧘 略有精进', p: 10, w: 30 },
        { t: '🌤️ 渐入佳境', p: 14, w: 30 },
        { t: '💡 灵光一闪', p: 20, w: 25 },
        { t: '🌟 顿悟', p: 26, w: 10 },
        { t: '🌠 天地异象', p: 40, w: 5 },
      ],
    },
    lianli: {
      label: '历练',
      slices: [
        { t: '🗺️ 奇遇', ev: true, w: 16 },
        { t: '🤝 贵人相助', p: 13, pill: true, w: 16 },
        { t: '⚔️ 苦战得悟', p: 16, w: 20 },
        { t: '🌿 采到灵药', p: 8, pill: true, w: 16 },
        { t: '🐟 空手而归', p: 3, w: 18 },
        { t: '🩸 大意受伤', p: -6, w: 14 },
      ],
    },
    fudan: {
      label: '服丹',
      slices: [
        { t: '✨ 药力全开', mul: 1.5, w: 25 },
        { t: '🌡️ 药力化开', mul: 1.0, w: 50 },
        { t: '☠️ 吸收不佳', mul: 0.6, w: 25 },
      ],
    },
    tupo: {
      label: '突破',
      slices: [
        { t: '⚡ 大成功', brk: 'big', w: 6 },
        { t: '⚡ 突破成功', brk: 'ok', w: 64 },
        { t: '💥 突破失败', brk: 'fail', w: 30 },
      ],
    },
  },

  systemLines: [
    '宿主你好，本系统已上线～',
    '别灰心嘛，休整一下再来！',
    '别怕，按自己的节奏来喵～',
    '修为满了记得去突破，别憋着！',
    '今天也是适合修炼的一天呢～',
  ],
};
