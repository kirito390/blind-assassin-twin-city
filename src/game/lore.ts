import type { MainChapterDef, ContractDef, ButtonSpecimen, SkillDef, EndingDef } from "./types";

export const DISCLAIMER_TEXT =
  "非官方文学致敬作品。灵感源自 Margaret Atwood《The Blind Assassin》（2000 年布克奖）的套层叙事、Zycron 设定与主题；本书仍在著作权保护期内，本作所有小说连载、剪报、回忆录、对白与诗行均为原创撰写（非小说原文摘录或翻译）。潜行跑酷机制致敬经典刺客动作游戏，不含其任何名称与素材。";

export function earthRiverZ(x: number): number {
  return -22 + Math.sin(x * 0.0085) * 12;
}

// Shared landmark coordinates used by world builders AND quest definitions
export const EARTH_LM = {
  spawn: { x: 0, z: 135 },
  startTypewriter: { x: -5.5, z: 138 },
  unionPrint: { x: -64, z: 150 },
  burnedMill: { x: -126, z: 98 },
  chaseFactory: { x: -190, z: 124 },
  craneView: { x: -222, z: 206 },
  avilion: { x: -172, z: -176 },
  avilionCoach: { x: -126, z: -148 },
  avilionGate: { x: -132, z: -112 },
  griffenHQ: { x: 124, z: -112 },
  griffenMill: { x: 168, z: -146 },
  bridgeRepair: { x: 54, z: earthRiverZ(54) },
  promenade: { z: -62 },
  railYards: { x: 214, z: 86 },
  waterTower: { x: 238, z: 48 },
  hooverville: { x: 272, z: 138 },
  bellaVista: { x: 40, z: -266 },
  riverWoods: { x: -92, z: -18 },
  cityHall: { x: -27, z: 81 },
};

export const ZYC_LM = {
  spawn: { x: -66, z: 186 },
  guild: { x: -70, z: 172 },
  guildHall: { x: -74, z: 172 },
  ziggurat: { x: 0, z: -100, baseY: 2 },
  regentSummit: { x: 0, z: -110 },
  sacrificeCourt: { x: 72, z: -74 },
  loomMain: { x: -118, z: 48 },
  bazaar: { x: 118, z: 34 },
  harbor: { x: -10, z: -282 },
  lighthouse: { x: -56, z: -294 },
  escapeShip: { x: -4, z: -312 },
  tombs: { x: -272, z: -40 },
  aqueduct: { x: 272, z: -15 },
};

export const MAIN_CHAPTERS: MainChapterDef[] = [
  {
    index: 0,
    numeral: "I",
    title: "火与纽扣的夜",
    titleEn: "Fire and Buttons",
    eraLabel: "1934 年秋 · 安大略港城",
    worldStart: 0,
    summary: "大萧条把纽扣厂推到悬崖边。工人罢工的那一夜厂房失火，工会组织者被指控纵火。你在雨里翻进废厂与地下印刷室，找到能证明火从何来的账页。",
    stages: [
      {
        title: "雨夜查厂",
        narrative: "港口的雨把煤灰冲进排水沟。厂门已经封了，墙是可以翻的。先找到旧工厂西侧烧毁的车间，再从后巷的印刷室取证。",
        objectives: [
          { id: "c0_s0_goto", kind: "goto", world: 0, x: EARTH_LM.burnedMill.x, z: EARTH_LM.burnedMill.z, r: 18, label: "前往被烧毁的纽扣车间废墟" },
        ],
        rewardCoins: 30, rewardXp: 60,
      },
      {
        title: "火场账页与三张传单",
        narrative: "保险公司说线路老化，可灰烬里不该留下崭新的采购账本。顺手把印刷室里还没发出去的工会传单也带走。",
        objectives: [
          { id: "c0_s1_ledger", kind: "interact", world: 0, tag: "m0_ledger", label: "在烧毁车间拾取采购账本", count: 1 },
          { id: "c0_s1_flyers", kind: "interact", world: 0, tag: "m0_flyer", label: "收集印刷室里的工会传单", count: 3 },
        ],
        rewardCoins: 50, rewardXp: 100,
      },
      {
        title: "按 Q 翻开另一页",
        narrative: "你攥紧那几页纸时，纸背忽然渗出另一种月光。世界开始像湿墨一样晕开——按 Q 翻到萨基尔-诺恩，再按 Q 回到雨夜。",
        objectives: [
          { id: "c0_s2_switch", kind: "interact", world: 0, tag: "tutorial_phase_switch", label: "按 Q 在两个世界之间翻页切换一次" },
        ],
        rewardCoins: 20, rewardXp: 50,
      },
      {
        title: "阁楼里的写作者",
        narrative: "阿维隆庄园旧马车房的阁楼上藏着一个人：工会演讲者、科幻小说作者亚历克斯·托马斯。雷妮让你把热汤和账本送上去。",
        objectives: [
          { id: "c0_s3_talk", kind: "talk", world: 0, tag: "alex", x: EARTH_LM.avilionCoach.x, z: EARTH_LM.avilionCoach.z, r: 10, label: "去阿维隆旧马车房阁楼见亚历克斯（也可按 V 灵视标记位置）" },
        ],
        rewardCoins: 60, rewardXp: 140,
      },
    ],
  },
  {
    index: 1,
    numeral: "II",
    title: "金色婚约与石阶神塔",
    titleEn: "A Golden Engagement",
    eraLabel: "1934 年冬 — 织书相初章",
    worldStart: 1,
    summary: "现实里，家族的纽扣厂被抵押给格里芬财团，一纸婚约被摆上谈判桌；而在书页深处，齐克隆星的萨基尔-诺恩城里，盲刺客行会正在挑选一名新学徒。",
    stages: [
      {
        title: "行会的触觉试炼",
        narrative: "织书相里的你不再是切斯家的女儿，而是一名黑布蒙眼的盲刺客。行会长者要你先证明：不靠眼睛，也能在屋脊之间找到路。",
        objectives: [
          { id: "c1_s0_talk", kind: "talk", world: 1, tag: "master", x: ZYC_LM.guild.x, z: ZYC_LM.guild.z, r: 18, label: "在盲刺客行会圣所见织针长者（按 Q 切换到织书相）" },
          { id: "c1_s0_climb", kind: "interact", world: 1, tag: "m1_trial_perch", label: "爬上南侧土坯高屋顶取得行会木梭信物（朝墙按 Space 或按住 Shift 自动攀爬，也可走侧面木梯）" },
        ],
        rewardCoins: 45, rewardXp: 100,
      },
      {
        title: "骨扣与心跳",
        narrative: "他递给你一袋骨扣磨成的飞镖，又指了指巴扎里戴铜面具的织机监工。行会不替神杀人，行会只替还债的人讨债。",
        objectives: [
          { id: "c1_s1_contract", kind: "kill", world: 1, tag: "contract_0", label: "接下并执行契约：刺杀青釉织机监工（契约 1）" },
        ],
        rewardCoins: 90, rewardXp: 180,
      },
      {
        title: "回港城签下的名字",
        narrative: "纸页翻回 1934 年。圣克莱尔钟楼下的市政厅灯火通明，格里芬财团的法律顾问正在核对你的家族资产。",
        objectives: [
          { id: "c1_s2_goto", kind: "goto", world: 0, x: EARTH_LM.cityHall.x, z: EARTH_LM.cityHall.z, r: 22, label: "回波特蒂科纳加市政厅广场" },
        ],
        rewardCoins: 40, rewardXp: 80,
      },
    ],
  },
  {
    index: 2,
    numeral: "III",
    title: "蒙面舞会与王冠祭典",
    titleEn: "Masquerade of Masks",
    eraLabel: "1935 年春 / 蒙面贵族的盛典",
    worldStart: 0,
    summary: "斯尼尔法德贵族戴着木雕金漆面具出席献祭预演，正如河对岸庄园里举杯庆贺订婚的宾客。当所有面孔都被遮住，刀只需要认出方向。",
    stages: [
      {
        title: "潜入格里芬总部",
        narrative: "格里芬纺织总部顶层的董事会露台放着收购契约的副本。你可以混进楼下宾客，也可以从消防梯一路爬上屋顶。",
        objectives: [
          { id: "c2_s0_doc", kind: "interact", world: 0, tag: "m2_contract", label: "取得格里芬总部顶层的抵押契约副本" },
          { id: "c2_s0_photo", kind: "interact", world: 0, tag: "m2_photo_target", label: "（可选）装备相机（按 4 再单击左键）拍下董事会窗内密会或正门招牌", required: false },
        ],
        rewardCoins: 80, rewardXp: 160,
      },
      {
        title: "盲织大工坊的囚笼",
        narrative: "织书相里，盲织童工正被赶进巴扎外的囚笼准备拍卖。把锁撬开，让织机大厅里的人看见外面还有路。",
        objectives: [
          { id: "c2_s1_cage", kind: "interact", world: 1, tag: "cage", label: "撬开萨基尔-诺恩任意 2 座囚笼解救织工", count: 2 },
        ],
        rewardCoins: 90, rewardXp: 180,
      },
      {
        title: "高台初遇无声之女",
        narrative: "行会接到一笔怪买卖：在献祭预演上取一名祭品的性命，佣金足够买下十条街。可当你摸到祭坛边，看见的是一双没有恐惧、只写着字的眼睛。",
        objectives: [
          { id: "c2_s2_goto", kind: "goto", world: 1, x: ZYC_LM.sacrificeCourt.x, z: ZYC_LM.sacrificeCourt.z, r: 16, label: "前往王庭东侧献祭庭院" },
          { id: "c2_s2_palm", kind: "palm", world: 1, tag: "maiden", x: ZYC_LM.sacrificeCourt.x, z: ZYC_LM.sacrificeCourt.z, label: "接近白纱祭女，与她进行「掌心写字」交流（按 E）" },
        ],
        rewardCoins: 110, rewardXp: 220,
      },
    ],
  },
  {
    index: 3,
    numeral: "IV",
    title: "雨巷尾随与暗房银盐",
    titleEn: "The Courier in the Rain",
    eraLabel: "1936–1941 · 都会阴影",
    worldStart: 0,
    summary: "河边的咖啡馆换了招牌，信使开始在两拨人之间传递密封信封。想知道密会地点，就得像影子一样跟在他身后，既不贴近，也不跟丢。",
    stages: [
      {
        title: "尾随灰呢帽信使",
        narrative: "信使会从格里芬总部南门出发，沿河北步道往西走。保持 7–24 米距离，躲进人群或树影；离太远会跟丢，凑太近会被回头看见。",
        objectives: [
          { id: "c3_s0_tail", kind: "tail", world: 0, tag: "courier", x: EARTH_LM.griffenHQ.x, z: EARTH_LM.promenade.z, r: 10, label: "到格里芬总部南门外跟上灰呢帽信使并完成尾随（保持距离条 100%）" },
        ],
        rewardCoins: 80, rewardXp: 170,
      },
      {
        title: "暗房里的密会底片",
        narrative: "信使最后停下的地方藏着一个死信箱。取出里面的会面记录，再用银盐相机拍下码头仓库上的走私货单。",
        objectives: [
          { id: "c3_s1_drop", kind: "interact", world: 0, tag: "m3_deadDrop", label: "取出信使死信箱里的密会记录" },
          { id: "c3_s1_intel", kind: "talk", world: 0, tag: "myra", x: -24, z: 126, r: 12, label: "回圣克莱尔街找雷妮的女儿迈拉打听风声" },
        ],
        rewardCoins: 70, rewardXp: 150,
      },
      {
        title: "暗中清除耳目",
        narrative: "两名私家侦探盯上了亚历克斯藏身区的出口。用吹口哨（F）把他们引进暗巷，从背后用袖刃解决（按 E），别让警铃响起来。",
        objectives: [
          { id: "c3_s2_guards", kind: "kill", world: 0, tag: "m3_stalker", label: "清除盯梢的私家侦探（0/2）", count: 2 },
          { id: "c3_s2_stash", kind: "interact", world: 0, tag: "m3_intel_cache", label: "（可选）在巷尾红邮筒后取得侦探的监视名册（额外赏金）", required: false },
        ],
        rewardCoins: 100, rewardXp: 200,
      },
    ],
  },
  {
    index: 4,
    numeral: "V",
    title: "无声者的礼赞",
    titleEn: "Litany of the Silenced",
    eraLabel: "Zycron · 齐克隆星动乱前夜",
    worldStart: 1,
    summary: "在行会的典籍里，盲刺客从不为自己的理由杀人；可这一回，整座萨基尔-诺恩的神庙都在逼你把刀对准一个不会呼救的女孩。",
    stages: [
      {
        title: "与掌心达成盟约",
        narrative: "祭女的舌头早被仪式夺走了。她把指尖放在你的掌心——那是一笔一划比任何宣誓都重的语言。",
        objectives: [
          { id: "c4_s0_palm", kind: "palm", world: 1, tag: "maiden", label: "再次与祭女掌心写字，约定祭祀夜出逃（前往祭女所在处按 E）" },
        ],
        rewardCoins: 80, rewardXp: 150,
      },
      {
        title: "三处警钟先哑",
        narrative: "祭祀大典一旦惊动全城，铜钟会把禁卫军从三座城门全调过来。趁夜摸进街巷，把通往王庭的三座警钟铃绳割断（靠近警钟按 E）。",
        objectives: [
          { id: "c4_s1_bells", kind: "interact", world: 1, tag: "bell", label: "破坏或消音王庭外围的警钟", count: 3 },
        ],
        rewardCoins: 90, rewardXp: 180,
      },
      {
        title: "石阶神塔之巅",
        narrative: "攀上王庭四阶大神塔的顶层露台（也可走南面的四段折返大台阶一路跑上去），白冠执政官正在神火旁检视他的献祭名册。",
        objectives: [
          { id: "c4_s2_boss", kind: "kill", world: 1, tag: "regent", label: "登上萨基尔-诺恩大神塔之巅，刺杀白冠执政官（善用灵视、烟幕与防反）" },
        ],
        rewardCoins: 200, rewardXp: 400,
      },
      {
        title: "信仰之跃与染血的布篷",
        narrative: "号角响了，整座城市都在找你们。别走台阶——到露台边缘纵身一跃（高处向前跳即可触发信仰之跃），落进预先停好的草车或布篷里，带她离开广场！",
        objectives: [
          { id: "c4_s3_leap", kind: "leap", world: 1, label: "从高处施展一次信仰之跃落入草堆/草车（神塔露台或屋顶边缘按 Space 前跃）" },
          { id: "c4_s3_escape", kind: "escape", world: 1, x: ZYC_LM.guild.x, z: ZYC_LM.guild.z + 4, r: 16, label: "甩开追捕，带祭女撤回盲刺客行会圣所院落" },
        ],
        rewardCoins: 130, rewardXp: 260,
      },
    ],
  },
  {
    index: 5,
    numeral: "VI",
    title: "贝拉维斯塔的白墙",
    titleEn: "The White Walls of Bella Vista",
    eraLabel: "1942 年冬 · 北岭疗养院",
    worldStart: 0,
    summary: "现实相的雪落在北岭疗养院的白墙上。有人说劳拉只是「需要静养」，可铁门、药单与不许探访的命令，都是替沉默砌起来的砖。",
    stages: [
      {
        title: "松林山道的潜入",
        narrative: "穿过北边的铁路货场和松林，找到坐落在山脊上的贝拉维斯塔疗养院。正门有守卫，后坡的排水管直通天台。",
        objectives: [
          { id: "c5_s0_goto", kind: "goto", world: 0, x: EARTH_LM.bellaVista.x, z: EARTH_LM.bellaVista.z + 28, r: 24, label: "抵达北岭贝拉维斯塔疗养院外墙" },
        ],
        rewardCoins: 50, rewardXp: 100,
      },
      {
        title: "档案室里的两册病历",
        narrative: "档案室的一楼西侧与里间各有一册锁进铁柜的病历副本。把属于劳拉的那几页带出来，让白纸黑字开口说话。",
        objectives: [
          { id: "c5_s1_records", kind: "interact", world: 0, tag: "m5_record", label: "在疗养院一楼档案室找到病历记录", count: 2 },
        ],
        rewardCoins: 110, rewardXp: 220,
      },
      {
        title: "带劳拉回家",
        narrative: "劳拉就在疗养院后庭的长廊尽头等你。护着她穿过松林小路，把她带回圣克莱尔街的咖啡馆（她受伤时走得慢，留意追兵）。",
        objectives: [
          { id: "c5_s2_talk", kind: "talk", world: 0, tag: "laura_clinic", label: "在疗养院后庭找到劳拉并与她交谈（按 V 灵视查看金色标记）" },
          { id: "c5_s2_escort", kind: "escape", world: 0, x: -22, z: 132, r: 11, label: "护送劳拉回到圣克莱尔街南口的咖啡馆门前（自动跟随，远离卫兵视线）" },
        ],
        rewardCoins: 120, rewardXp: 250,
      },
    ],
  },
  {
    index: 6,
    numeral: "VII",
    title: "紫海、陵墓与狼群",
    titleEn: "The Violet Sea and Wolves",
    eraLabel: "织书相 · 城门倾颓之日",
    worldStart: 1,
    summary: "书外的男人在远方的战场上死去，书里的萨基尔-诺恩也迎来了地平线上的黑帆。你牵着她的手穿过西方陵墓，城外有狼，海上有船。",
    stages: [
      {
        title: "穿过西方亡灵山",
        narrative: "往西北绕过崩塌的阶梯陵墓。荒原里的沙狼靠嗅觉狩猎——用骨扣镖射杀落单的狼，或按 3 切声源投掷引开它们，千万别硬闯狼群中央。",
        objectives: [
          { id: "c6_s0_tombs", kind: "goto", world: 1, x: ZYC_LM.tombs.x, z: ZYC_LM.tombs.z, r: 32, label: "抵达西方陵墓荒原的断柱碑林" },
        ],
        rewardCoins: 80, rewardXp: 170,
      },
      {
        title: "织工们的回应",
        narrative: "城外那些你救过的织工没有忘记你。如果你想让他们在码头替你挡住追兵，就得先去奴隶栏把剩下的人也放出来。",
        objectives: [
          { id: "c6_s1_cages", kind: "interact", world: 1, tag: "cage", label: "（可选）再解放至少 2 座囚笼（织工盟友会在码头参战）", count: 2, required: false },
          { id: "c6_s1_harbor", kind: "goto", world: 1, x: ZYC_LM.harbor.x, z: ZYC_LM.harbor.z + 26, r: 24, label: "抵达北面的紫海码头" },
        ],
        rewardCoins: 120, rewardXp: 240,
      },
      {
        title: "双月之下的告别",
        narrative: "紫海的黑帆船已经解开缆绳。拉着她的手跑上跳板，登上停泊在最外侧的那艘船——至于故事的结尾，这一次由你们两个人决定。",
        objectives: [
          { id: "c6_s2_ship", kind: "goto", world: 1, x: ZYC_LM.escapeShip.x, z: ZYC_LM.escapeShip.z, r: 11, label: "登上紫海最外侧的黑色帆船甲板" },
        ],
        rewardCoins: 140, rewardXp: 300,
      },
    ],
  },
  {
    index: 7,
    numeral: "VIII",
    title: "署名权：最后一页",
    titleEn: "The Right to Sign",
    eraLabel: "1945–1999 · 桥头与迟暮的书房",
    worldStart: 0,
    summary: "战争结束了。桥上的脚手架还没拆，电报已经先到。有人把练习本塞进抽屉，有人把名字借给死人。现在轮到你决定这本《盲刺客》封面上写谁的名字。",
    stages: [
      {
        title: "桥上的练习本",
        narrative: "去圣克莱尔河那座正在维修的大桥边。桥栏的黄黑路障旁、河峡旧步道和书报亭后院，留着劳拉藏起来的三叠练习本。",
        objectives: [
          { id: "c7_s0_notes", kind: "interact", world: 0, tag: "m7_notebook", label: "找回劳拉藏下的练习本笔记（桥畔与附近 3 处）", count: 3 },
        ],
        rewardCoins: 120, rewardXp: 250,
      },
      {
        title: "桥的真相与电报底稿",
        narrative: "报社资料柜里锁着当年被压下的电报底稿和警方询问记录。到格里芬报业楼前的书报亭后院把两只铁函撬开（按 E）。",
        objectives: [
          { id: "c7_s1_files", kind: "interact", world: 0, tag: "m7_chest", label: "打开报业楼外的两只档案铁函", count: 2 },
        ],
        rewardCoins: 130, rewardXp: 280,
      },
      {
        title: "打字机前的最终装订",
        narrative: "证据齐了，故事也有了血肉。回到任意一台绿色台灯下的打字机（或织梭圣所），按 E 选择「最终装订」——五种署名与结局，由你亲手选定。",
        objectives: [
          { id: "c7_s2_bind", kind: "interact", world: 0, tag: "bind_finale", label: "前往任一打字机/织梭台，按 E 选择「最终装订」" },
        ],
        rewardCoins: 200, rewardXp: 500,
      },
    ],
  },
];

export const CONTRACTS: ContractDef[] = [
  {
    id: 0, world: 1, name: "卡什·琉璃手", title: "青釉织机监工", archetype: "overseer", areaName: "巴扎西侧织毯卸货场",
    x: 84, z: 32, patrolRadius: 14,
    crime: "把织毯致盲的童工当残次品重新按斤出售，用铜算盘记每一笔「损耗」。",
    background: "他从不亲自碰织机，只碰算盘和皮鞭。行会把他列在骨牌名单的第一页。",
    monologue: "你也是个瞎子……那你应当懂，看不清东西的人，本来就该被人替他们算账。",
    rewardCoins: 120,
  },
  {
    id: 1, world: 0, name: "哈罗德·布林", title: "工贼纠察队长", archetype: "bruiser", areaName: "切斯纽扣厂北货场",
    x: -154, z: 116, patrolRadius: 12,
    crime: "收钱带领打手冲散罢工纠察线，在火场当夜锁死过西侧安全门。",
    background: "他的棍子上刻着工人名额。警察看见他的袖标就会转身走开。",
    monologue: "我只是替发薪水的人办事……那天门不是我锁的，钥匙在账房先生手里。",
    rewardCoins: 110,
  },
  {
    id: 2, world: 1, name: "萨鲁克", title: "骨市奴隶牙人", archetype: "noble", areaName: "骨扣大巴扎奴隶栏",
    x: 134, z: 48, patrolRadius: 14,
    crime: "垄断盲织者与失语少女的拍卖，靠把活生生的人写进账本发财。",
    background: "面具遮住了他的脸，却遮不住他身上昂贵的雪松香水味——盲刺客隔着半条街就能闻出他。",
    monologue: "价钱是我定的，可买主是你们城里那些体面的老爷……别装得只有我的手脏。",
    rewardCoins: 135,
  },
  {
    id: 3, world: 0, name: "埃德加·凯尔", title: "受贿港务警长", archetype: "police", areaName: "港口海关钟楼门廊",
    x: -176, z: 196, patrolRadius: 12,
    crime: "收受格里芬财团津贴，把工会名单提前交给私人侦探与打手。",
    background: "他的警徽擦得很亮，办案记录却永远只有半页。",
    monologue: "港城的水多深你不知道……我不签字，自然有别人坐这个位置。",
    rewardCoins: 115,
  },
  {
    id: 4, world: 1, name: "乌尔·金舌", title: "献祭司库", archetype: "priest", areaName: "大神塔东侧金库庭院",
    x: 64, z: -92, patrolRadius: 12,
    crime: "向每个拒绝献出女儿的家庭征收「赎神税」，再把税金铸成神像的眼珠。",
    background: "他高唱神名，却从不敢在献祭坑里久站。",
    monologue: "神并不在乎金子……可庙宇需要屋顶，祭司需要衣食，这有什么错？",
    rewardCoins: 145,
  },
  {
    id: 5, world: 0, name: "迈尔斯·昆特", title: "黑诊所掮客", archetype: "detective", areaName: "圣克莱尔老街当铺后巷",
    x: -48, z: 174, patrolRadius: 13,
    crime: "替有钱人安排「见不得光的出院证明」，把病历卖给温妮弗雷德的社交圈。",
    background: "他的手提箱里没有药，只有按页标价的秘密。",
    monologue: "那些小姐太太自己要把事情抹干净……纸是我写的，可绝望是她们自己带来的。",
    rewardCoins: 130,
  },
  {
    id: 6, world: 1, name: "贝尔-图库", title: "面具体税吏", archetype: "sniGuard", areaName: "东区干河谷石桥关卡",
    x: 238, z: -14, patrolRadius: 14,
    crime: "在干涸河谷设卡抽头，连抬尸回村的人也要按车轮数交税。",
    background: "他戴着行政官的素木面具，腰间挂着十二串钥匙。",
    monologue: "法令刻在砖上！我只是读砖上的字……你要找，去找烧砖的人。",
    rewardCoins: 150, difficult: true,
  },
  {
    id: 7, world: 0, name: "伦纳德·佩斯", title: "军火与假药走私商", archetype: "bruiser", areaName: "铁路编组站 3 号仓库外",
    x: 206, z: 124, patrolRadius: 13,
    crime: "把劣质磺胺药倒手卖给前线，再将军用罐头换给黑市酒商。",
    background: "火车每进一次站，他的皮夹就厚一圈。",
    monologue: "药是假的，标签是真的！前线的人只看标签——你不做生意，你不懂这个。",
    rewardCoins: 145,
  },
  {
    id: 8, world: 1, name: "纳布·白羽", title: "陵墓盗掘祭司", archetype: "priest", areaName: "西方亡灵山主墓道",
    x: -252, z: -36, patrolRadius: 12,
    crime: "掘开古王陵抢走陪葬金器，却对外宣称是「亡灵先动的手」。",
    background: "夜里在墓地走动的不全是死人，还有打着火把的活人。",
    monologue: "古人都死了三千年了！他们躺在金子上也是浪费……别跟鬼魂讲仁慈。",
    rewardCoins: 155,
  },
  {
    id: 9, world: 0, name: "塞西尔·沃德", title: "造谣小报主编", archetype: "detective", areaName: "圣克莱尔日报印刷楼天台",
    x: 77, z: 142, y: 16.25, patrolRadius: 5,
    crime: "用捏造的花边与讣告摧毁异议者名誉，替格里芬家族清洗舆论。",
    background: "他的头版标题比刀快，而且不用见血就能杀人。",
    monologue: "读者只爱看丑闻！真相登出去没人买报……你写你的小说，还不是一样编故事？",
    rewardCoins: 140,
  },
  {
    id: 10, world: 1, name: "伊什塔之影", title: "圣殿禁卫统领", archetype: "sniElite", areaName: "大神塔东侧第二高台露台",
    x: 54, z: -74, y: 14, patrolRadius: 6,
    crime: "亲手执行过四次宫廷清洗，把行会盲刺客的尸体挂在神塔台阶上示众。",
    background: "他穿着青铜重甲，脚步沉稳得像庙里的石兽——盲刺客能从石板震动里认出他。",
    monologue: "原来你也蒙着眼……好，很好。蒙住眼睛的人，才最清楚刀该往哪里送。",
    rewardCoins: 200, difficult: true,
  },
  {
    id: 11, world: 0, name: "罗兰·德雷克", title: "财团私人保安总监", archetype: "detectiveElite", areaName: "格里芬纺织厂东塔楼平台",
    x: 188, z: -146, y: 24.25, patrolRadius: 4,
    crime: "经营一套遍布全城的盯梢名单，把失业工人、诗人与同情者都登记成「危险分子」。",
    background: "他曾是军官，如今替老板看守账本，比看守火药库还上心。",
    monologue: "秩序总要有人守。你以为撕了我这张名单，明天就不会有人再写一份吗？",
    rewardCoins: 210, difficult: true,
  },
];

export const BUTTON_SPECIMENS: ButtonSpecimen[] = [
  { id: 0, name: "珍珠母贝四孔扣", nameEn: "Mother-of-pearl", material: "珍珠贝", era: "1890", color: "#e9e4da", rim: "#bdb4a2", holes: 4, story: "祖父本杰明创业时最得意的产品，光在贝面上会像河水一样转。诺瓦尔说，一颗好扣子得先学会反光，才能替西装遮羞。" },
  { id: 1, name: "牛骨素白扣", nameEn: "Bleached bone", material: "牛骨", era: "1902", color: "#e4d9c2", rim: "#b5a789", holes: 4, story: "骨扣最耐洗，煮三遍也不变形。年轻时雷妮把所有白衬衫上的扣子都换成这种，好让姐妹俩滚完泥地直接扔锅里煮。" },
  { id: 2, name: "黑檀木车纹扣", nameEn: "Ebony wood", material: "黑檀木", era: "1908", color: "#2b221d", rim: "#544236", holes: 4, story: "木扣是用脚踏车床一颗颗旋出来的。刀纹留下的同心圆像树的年轮，也像一个家族一圈一圈越欠越多的债。" },
  { id: 3, name: "第一次大战铜扣", nameEn: "1916 brass tunic", material: "黄铜", era: "1916", color: "#b8893a", rim: "#6b4d1c", holes: 4, story: "诺瓦尔从战壕回来时下摆只剩三颗扣。第四颗不知丢在法国哪条泥沟里，后来他一辈子都没让人补那第四颗。" },
  { id: 4, name: "丧服黑玻璃扣", nameEn: "Jet mourning button", material: "黑玻璃", era: "1919", color: "#16161b", rim: "#4c4b5a", holes: 4, story: "母亲下葬那年流行黑玻璃扣，黑得能照见半张脸。劳拉总爱把脸贴在扣子上看，好像那里面住着另一个妹妹。" },
  { id: 5, name: "海军锚纹绳结扣", nameEn: "Anchor toggle", material: "角质的棕角", era: "1921", color: "#7b5836", rim: "#4b331e", holes: 2, story: "大衣上的牛角扣要穿过一根皮绳圈才算扣紧。港口的水手说，绳结打得越紧，船越舍不得靠岸。" },
  { id: 6, name: "赛璐璐象牙纹扣", nameEn: "Celluloid ivory", material: "赛璐璐", era: "1924", color: "#f0e6cc", rim: "#c5b58c", holes: 2, story: "塑料时代的开端，便宜、雪白、看起来像象牙。雷妮说假货的好处是，穷姑娘也能戴得起干净的白。" },
  { id: 7, name: "工会罢工红胶木扣", nameEn: "Red bakelite", material: "酚醛胶木", era: "1934", color: "#a5242b", rim: "#631318", holes: 4, story: "1934 年罢工募捐时女工们缝在袖口上的红扣子，远远一看就知道谁是自己人。也是那年厂警第一次教人认扣子认人。" },
  { id: 8, name: "灰烬里捡出的焦扣", nameEn: "Fire-charred button", material: "烧焦的尿素树脂", era: "1934", color: "#3a2c27", rim: "#6b4a37", holes: 4, story: "失火车间废墟里捡到的扣子，边缘已经熔化。它证明那天夜里车间里确实堆着新到的化学树脂原料，而不是旧木料。" },
  { id: 9, name: "格里芬纺织厂金漆扣", nameEn: "Griffen gilt button", material: "镀金铜", era: "1935", color: "#d2a744", rim: "#87621e", holes: 4, story: "格里芬制服上的金扣，背面刻着盾形厂徽。艾丽丝订婚那天才发现，他们家的盾牌纹章跟婚戒内圈刻的是同一个。" },
  { id: 10, name: "裁缝顶针形包布扣", nameEn: "Fabric-covered", material: "细亚麻包木胎", era: "1928", color: "#c8bba6", rim: "#8f826e", holes: 2, story: "女装不露针脚，包布扣连孔都藏在内侧。雷妮说，好女红和好日子一样，讲究把线头藏在别人看不见的地方。" },
  { id: 11, name: "玻璃纸圣诞雪花扣", nameEn: "Snowflake novelty", material: "彩色玻璃", era: "1929", color: "#7fb6c9", rim: "#437888", holes: 4, story: "大萧条前最后一个圣诞节卖的儿童毛衣扣。那年冬天雪下得很大，父亲把最后一包存货送给了厂里的孩子。" },
  { id: 12, name: "盲文凸点触觉扣", nameEn: "Tactile guild token", material: "骨瓷刻点", era: "织书纪元", color: "#e6dcc4", rim: "#9c8e6e", holes: 2, story: "萨基尔-诺恩行会信物：两个穿孔旁用针尖戳出细密凸点。摸上去是一句话——「看清的人看不见」。这枚扣子的样式来自你写的故事。" },
  { id: 13, name: "织梭铜线缠绕扣", nameEn: "Wire-wrapped shuttle", material: "铜丝与椰壳", era: "织书纪元", color: "#b5733c", rim: "#633a1b", holes: 4, story: "盲刺客把废织梭上的铜丝拆下来绕成扣，既能束紧斗篷，也能在必要时拆下铜丝做绞索。" },
  { id: 14, name: "面罩金箔铆扣", nameEn: "Snilfard mask stud", material: "金箔与乌木", era: "萨基尔-诺恩", color: "#d8ad45", rim: "#704b15", holes: 2, story: "斯尼尔法德贵族长袍领口的饰扣，金箔薄得吹口气就会皱。蒙面的手总是先从衣领开始说谎。" },
  { id: 15, name: "青金石色琉璃扣", nameEn: "Lapis faience", material: "古埃及式彩陶釉", era: "齐克隆星", color: "#2453a6", rim: "#d4a842", holes: 4, story: "蓝得像齐克隆北面的紫海落进深夜。出土古墓里的扣子上刻着楔形点，符号的意思至今没人敢翻译。" },
  { id: 16, name: "祭袍素麻平扣", nameEn: "Linen offering", material: "粗麻与骨片", era: "祭仪之日", color: "#efe8d8", rim: "#c2b69b", holes: 4, story: "祭女白袍背后唯一的一枚扣。她从神殿台阶走上去以前，必须由专人替她把这一颗扣系好。" },
  { id: 17, name: "风袋细绳骨扣", nameEn: "Sailmaker's toggle", material: "象牙白骨与麻绳", era: "紫海船坞", color: "#ece3ce", rim: "#a89b7c", holes: 2, story: "紫海水手缝帆用的小骨扣，穿过绳眼一拉就紧。水手说船在海上全靠绳扣，人的命也一样。" },
  { id: 18, name: "旧军装橄榄绿扣", nameEn: "1942 utility", material: "染色酚醛塑料", era: "1942", color: "#4e5d3b", rim: "#2b3520", holes: 4, story: "战时配给制下的军扣，背面没有厂标。亚历克斯走后第三年，你收到一箱军需样品，里面混着这一颗。" },
  { id: 19, name: "军邮信封火漆扣", nameEn: "Wax-seal keepsake", material: "封蜡压模", era: "1943", color: "#8f1e24", rim: "#4e0e13", holes: 2, story: "少女把阵亡电报的信封火漆抠下来钻孔当扣子缝在衣里。有些消息太烫，隔一层布也会烫到心口。" },
  { id: 20, name: "练习册硬纸纽扣", nameEn: "Cardboard token", material: "硬纸板包线", era: "1945", color: "#a98f68", rim: "#6e593d", holes: 2, story: "劳拉抽屉里的练习本封皮上钉着一枚纸壳扣，用来扣住内页。里面一页也没有浪费，密密麻麻全是字。" },
  { id: 21, name: "白手套珍珠小扣", nameEn: "Kid-glove pearl", material: "微雕珍珠", era: "1945 春", color: "#f5efe6", rim: "#cbc2b1", holes: 2, story: "证人记得她从桥上开车穿过路障时戴了白手套。只有很少人注意到，左手那只手套腕口少了一粒小珍珠扣。" },
  { id: 22, name: "1947 年首版书扣", nameEn: "First edition token", material: "镀银铜", era: "1947", color: "#c8ccd2", rim: "#6e747d", holes: 4, story: "首版《盲刺客》限定装帧礼盒里随书附赠的书衣扣。买的人多是为了收藏那桩丑闻，很少有人真的读完它。" },
  { id: 23, name: "给萨布丽娜的纽扣盒扣", nameEn: "Sabrina's tin", material: "马口铁压花", era: "1999", color: "#9ba6ad", rim: "#586167", holes: 4, story: "装了一辈子纽扣的铁皮盒盖上就有一枚大铁扣。写下这一切的人知道，盒子终会交到一双从没见过纽扣厂的手里。" },
];

export const SKILLS: SkillDef[] = [
  // Shadow / stealth
  { id: "sh_1", tree: "shadow", tier: 0, name: "软底布鞋", nameEn: "Soft Soles", desc: "脚步声范围降低 40%，高处落地不再引起周围守卫警觉。", cost: 1 },
  { id: "sh_2", tree: "shadow", tier: 1, name: "双生袖刃", nameEn: "Twin Blades", desc: "解锁「双重刺杀」：同时标记两名距离 ≤4.5m 的敌人可一并击杀；潜杀回复少量生命。", cost: 1, requires: "sh_1" },
  { id: "sh_3", tree: "shadow", tier: 2, name: "轻如书页", nameEn: "Weightless", desc: "尸体可快速背起且移动不减慢；藏尸入草车返还 1 枚骨扣镖。", cost: 1, requires: "sh_2" },
  { id: "sh_4", tree: "shadow", tier: 3, name: "人群之影", nameEn: "Crowd Veil", desc: "混入人群时每秒消除 6 点注目度，且在人群中更不易被识破。", cost: 1, requires: "sh_3" },
  { id: "sh_5", tree: "shadow", tier: 4, name: "无声烟幕宗师", nameEn: "Master of Smoke", desc: "烟幕半径扩大 40%，烟幕内敌人彻底失去目标，烟幕刺杀伤害翻倍。", cost: 1, requires: "sh_4" },
  // Parkour
  { id: "pk_1", tree: "parkour", tier: 0, name: "攀附指力", nameEn: "Climber's Grip", desc: "攀爬速度提升 35%，横移窗台更快。", cost: 1 },
  { id: "pk_2", tree: "parkour", tier: 1, name: "飞跃猫步", nameEn: "Cat Leap", desc: "跳跃初速提升 14%，空中蹬墙跳距离提升 25%。", cost: 1, requires: "pk_1" },
  { id: "pk_3", tree: "parkour", tier: 2, name: "着地翻滚", nameEn: "Roll Landing", desc: "高处落地自带前滚翻缓冲，跌落伤害降低 55%。", cost: 1, requires: "pk_2" },
  { id: "pk_4", tree: "parkour", tier: 3, name: "飞檐连跑", nameEn: "Roof Runner", desc: "疾跑速度与屋顶冲刺加速度提升 20%，翻越障碍无需减速。", cost: 1, requires: "pk_3" },
  { id: "pk_5", tree: "parkour", tier: 4, name: "天穹织毯滑翔", nameEn: "Carpet Glider", desc: "织书相中空中按住 Shift 可展开织毯披风滑翔；上升热气流可助你重新爬升。", cost: 1, requires: "pk_4" },
  // Hunt / combat & senses
  { id: "hn_1", tree: "hunt", tier: 0, name: "敏锐听觉", nameEn: "Acute Hearing", desc: "灵视 / 盲感声呐范围扩大 40%，持续时间延长 6 秒，冷却缩短 30%。", cost: 1 },
  { id: "hn_2", tree: "hunt", tier: 1, name: "白羽防反", nameEn: "Counter Grace", desc: "招架反击判定窗口延长 60%，反击普通敌人立即致命并恢复 15 生命。", cost: 1, requires: "hn_1" },
  { id: "hn_3", tree: "hunt", tier: 2, name: "骨扣匠师", nameEn: "Dart Smith", desc: "骨扣镖携带上限 +6，飞镖伤害提高 50%，可一发打灭油灯或射断绳缆。", cost: 1, requires: "hn_2" },
  { id: "hn_4", tree: "hunt", tier: 3, name: "空中死神", nameEn: "Death from Above", desc: "空中刺杀落地范围扩大至 4.5m 且震晕周围敌人 2 秒，落地完全无声。", cost: 1, requires: "hn_3" },
  { id: "hn_5", tree: "hunt", tier: 4, name: "传奇织梭刃", nameEn: "Legendary Shuttle", desc: "袖刃与短刃伤害 +60%，正面连击第三击必定击退并破防重甲。", cost: 1, requires: "hn_4" },
];

export const ENDINGS: EndingDef[] = [
  {
    id: 0, key: "her-name", title: "以她的名字", titleEn: "Under Her Name", subtitle: "1947 · 借来的署名与复仇的畅销书",
    poem: ["封面上印着死者的姓名，", "活着的人在书页里写信。", "千万人读到一段虚构的私奔，", "只有凶手认出了那只递刀的手。"],
    poemEn: ["Her name on the spine, mine in the lines.", "A scandal sold as borrowed ink."],
    body: "你把那部写了三年的手稿送进了印厂，作者栏里敲下妹妹的名字。书在 1947 年春天上市，社交版骂它伤风败俗，年轻姑娘们却在枕头底下传阅。读过的人都在猜那个「无名女人」是谁——没人猜到真正拿笔的人正坐在签售会最后一排，替你死去的妹妹签她的名字。风波最终吞没了那个住在大宅子里的男人。书成了文学史上的谜案，而你欠劳拉的那句话，藏进了每一章的标点里。",
    epitaph: "真相借了一张死人的嘴说话，世界终于肯听。",
    color: "#b88c4a",
  },
  {
    id: 1, key: "my-own-name", title: "以我之名·实名证词", titleEn: "In My Own Hand", subtitle: "签名簿第一页写回自己的名字",
    poem: ["我不再借你的名字作盾，", "也不拿体面当缄默的押金。", "这一页写明执笔者是谁——", "要恨，就恨到署名的人这里。"],
    poemEn: ["No borrowed name. No borrowed grave.", "I sign what I could not save."],
    body: "你把小说和夹进书页的病历、账本影印件一并交给律师，坚持在作者栏里印上艾丽丝·切斯的名字。上市第一周你被三个社交圈子同时除名，书却登上了非虚构与文学评论的双榜。人们第一次把故事当证词来读，而不是当桃色流言。你失去了优渥的姓氏带来的最后一点余温，但从此每封读者来信，你都用真名回信。",
    epitaph: "名字一旦落到纸面上，就不再是谁家的附属物。",
    color: "#4e8fa8",
  },
  {
    id: 2, key: "chorus", title: "无名者的合唱", titleEn: "The Chorus of the Nameless", subtitle: "众手装订的书与街头的活页",
    poem: ["把作者栏撕成十二道窄条，", "分给织毯的手与摆渡口的人。", "故事在油印机下夜夜换脸，", "没有一个名字能独占这场黎明。"],
    poemEn: ["Many hands bind one book.", "No single name owns the dawn."],
    body: "你没有交给任何一家大出版社。雷妮、迈拉、缝纫车间的女工、码头夜校的学生和你一起在油印机上滚出第一批小册子——封面印着一只四孔骨扣。萨基尔-诺恩的故事被改写成了织工与哑女领着众人推开神庙大门的版本。这本没有定价的小书顺着渡船和铁路传遍了省里的工厂。历史书后来没有给它留章节，但那一年的工人报上，总有人引用里面的句子。",
    epitaph: "当沉默的人开始互相传抄，焚书的人就再也追不上页码。",
    color: "#4f9d74",
  },
  {
    id: 3, key: "violet-sea", title: "紫海逃生", titleEn: "Across the Violet Sea", subtitle: "为两个书页里的人改一个温柔结尾",
    poem: ["岸上的神庙正在落成废墟，", "船底的紫水把双月揉碎。", "你在她掌心写下「不怕」二字，", "她在你耳边笑出了没有舌头的声音。"],
    poemEn: ["The city burns behind us.", "Ahead, two moons on violet water."],
    body: "在书页的世界里，你把原本写好的「狼群」那一页整页撕掉，就着船舱的烛光重新写：黑帆船没有沉没，追着他们的狼群留在了岸上的芦苇荡里。清晨时分，紫海变成一片熔金的颜色。她坐在船舷边，用手指蘸了蘸海水，在你手心里写了一个很久以前的字。你不知道那是不是她的名字——你只知道，从这一夜起，讲故事的人不再有权替听故事的人安排死法。而在港城的现实里，你把这份结局抄进了给萨布丽娜的信封。",
    epitaph: "悲剧不是文学唯一的诚实。有时，仁慈也是一种准确。",
    color: "#9c63c4",
  },
  {
    id: 4, key: "left-hand", title: "折页之间·左手与右手", titleEn: "Between Two Folded Pages", subtitle: "隐藏真结局 · 给握笔的人递一支笔",
    poem: ["四重书页在这一夜彼此对齐，", "白纱少女与白发老妇隔桌相坐。", "你把右手握了一生的钢笔递过去，", "她用左手写下全书第一句自己的话。"],
    poemEn: ["Four pages folded into one.", "She takes the pen. She writes."],
    body: "因为你集齐了跨越两个世界的见证、十二处鸟瞰同步与足够的真相，最后一页发生了从未有过的事：打字机的墨带自己走动起来。书房那盏绿罩台灯旁不知何时多了一把椅子，白纱金冠的姑娘坐在那里，指尖沾着墨迹。你用晚年的手把自己的钢笔推到她面前。她握住笔的姿势一开始很生疏，像刚学会用织梭的孩子；接着她在雪白的稿纸上慢慢写下一行字——不是拉丁字母，也不是别人的语言，而是一串只属于她自己的、细长的符号。第二天清晨，有人在那间书房发现两本手稿叠放在一起，一本署名劳拉·切斯，另一本没有封面，每一页都画满了手工装订的扣眼。",
    epitaph: "被夺去舌头的人，一旦握住笔，就再没有人替她结尾。",
    color: "#e0b85c",
  },
];

export const SHOP_ITEMS = [
  { id: "buy_darts", name: "骨扣飞镖补给（补满）", desc: "装满你的骨扣镖袋，无声的远程刺杀与灭灯利器。", cost: 25, kind: "consumable" },
  { id: "buy_smoke", name: "墨烟弹补给（+2 枚）", desc: "释放浓密墨烟遮蔽守卫视线，便于逃生或烟中刺杀。", cost: 40, kind: "consumable" },
  { id: "buy_medkit", name: "雷妮的草药膏（回满携带）", desc: "按 G 使用草药膏恢复生命，也可补充你的随身药囊。", cost: 35, kind: "consumable" },
  { id: "up_weapon", name: "淬火织梭刃·锻造升级", desc: "永久提升近战攻击与刺杀伤害（可升 3 级）。", cost: 160, kind: "upgrade" },
  { id: "up_caps", name: "皮革大容量镖囊与药挂", desc: "永久提升骨扣镖、烟幕弹、草药膏和声诱器的携带上限。", cost: 140, kind: "upgrade" },
  { id: "up_cloak", name: "织毯披风·轻羽衬里", desc: "获得空中滑翔能力（在空中按住 Space 展翼缓降）并减免跌落伤害。", cost: 200, kind: "upgrade" },
  { id: "heal_full", name: "在灯下小憩整备", desc: "立即回满生命，保存当前进度并清除部分警戒。", cost: 0, kind: "service" },
];
