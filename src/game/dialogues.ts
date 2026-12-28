import type { DialogueNode } from "./types";
import { ART } from "./config";

/**
 * All dialogues are original writing inspired by the themes of Atwood's novel.
 * No lines are taken from the novel.
 */

const nodes: Record<string, DialogueNode> = {
  // ---- Alex Thomas (Earth attic) ----
  "alex:0": {
    speaker: "亚历克斯·托马斯", role: "工会组织者 · 科幻连载作者 · 阁楼栖身者", portrait: ART.alex,
    text: "别把窗推开太大，街对面修鞋铺的阁楼能看见这边的光。你手里拿的是火场账页？……太好了。西区门的钥匙卡簧印还在上头，他们连做假账都舍不得换纸。雷妮说你最近总往河边跑——替我看好劳拉，那姑娘看事情太直，直得像针，容易扎着自己。",
    choices: [
      { label: "「烧厂的证据我会留着。你在阁楼缺什么？」", next: "alex:1", effect: "alex_help" },
      { label: "「报纸上说你是外地来的赤色鼓动者。」", next: "alex:2" },
      { label: "「那你讲个新故事抵这碗热汤吧。」", next: "alex:3", effect: "give_page_hint" },
    ],
  },
  "alex:1": {
    speaker: "亚历克斯·托马斯", role: "工会组织者 · 科幻连载作者", portrait: ART.alex,
    text: "缺蜡纸，缺不会漏雨的屋顶，最缺能把真话印出去的那台滚筒机。下城工会的印刷室我进不去了，你们女孩子挎着菜篮反倒走得进去。还有——替我留意格里芬总部的船运单，他们在把纽扣厂的机器拆去南边抵押。我把骨扣飞镖的打法教给你吧，比枪安静。",
    choices: [
      { label: "（获得：骨扣镖 ×4 与 20 点经验）【收下并离开】", close: true, effect: "gift_darts" },
    ],
  },
  "alex:2": {
    speaker: "亚历克斯·托马斯", role: "工会组织者 · 科幻连载作者", portrait: ART.alex,
    text: "我是个在神学院里念过两年书、后来跑去码头发小册子的笨蛋。报纸说我信了外国的神，其实我连本地的上帝都怀疑——哪个正经上帝会让小孩织地毯织到眼睛瞎掉？我写点外星人的故事，只是因为写地球人，审查的人一眼就看懂要封哪一页。",
    choices: [
      { label: "「那就把外星人也写得像我们一点。」", next: "alex:3", effect: "alex_trust" },
      { label: "「先活下去，故事以后再说。」【离开】", close: true },
    ],
  },
  "alex:3": {
    speaker: "亚历克斯·托马斯", role: "科幻连载作者", portrait: ART.alex,
    text: "行啊。齐克隆星，不在望远镜够得着的方向，在另一层空间。那儿的北面是一片紫得发暗的海，西面山上全是塌了一半的坟。城里最讲究的贵人戴金漆木面具——因为他们觉得，把脸藏起来以后，干起脏事就不必跟自己商量了。",
    choices: [
      { label: "「继续讲。」（解锁手稿残页线索 + 经验）", close: true, effect: "lore_alex_story" },
    ],
  },

  // ---- Laura (street / cafe / home) ----
  "laura:0": {
    speaker: "劳拉·切斯", role: "妹妹 · 十九岁 · 随身带着练习本", portrait: ART.laura,
    text: "姐，你有没有想过，人为什么要给故事起名字？没有名字的故事就像河里漂的木头，谁捞起来都能说是自己的。今天工厂那边的人看我的眼神，像在估一匹布能剪几件衣裳。如果我把它记下来，是不是就没人能把它改掉了？",
    choices: [
      { label: "「写吧。我把我的本子分你一半。」（姐妹信任 +2）", close: true, effect: "trust_up" },
      { label: "「别写太直白，先保护好自己。」（谨慎劝告）", close: true, effect: "trust_small" },
      { label: "「你还是多想想茶会请柬怎么写。」", close: true, effect: "trust_down" },
    ],
  },

  // ---- Laura at clinic (Act 6) ----
  "laura_clinic:0": {
    speaker: "劳拉·切斯", role: "北岭疗养院后庭 · 被「静养」的妹妹", portrait: ART.laura,
    text: "你终于来了。他们把出院通知压在抽屉里，说只要我签了字承认那些事是我记岔了，明天就能回家。我没签。姐，疗养院走廊的油漆味跟学校医务室一模一样——他们都说为我们好，可没有一个人问过我疼不疼。带我出去吧，这次别走正门。",
    choices: [
      { label: "「跟我走。这次谁拦着都不行。」", close: true, effect: "laura_follow" },
    ],
  },

  // ---- Myra Sturgess ----
  "myra:0": {
    speaker: "迈拉·斯特吉斯", role: "雷妮的女儿 · 街区杂货铺与消息铺主", portrait: ART.myra,
    text: "哟，艾丽丝小姐，今儿这身衣裳可不像来买糖蒜的。想听什么？这条街上没有我不知道的事——谁家换了锁、哪个警长又收了港务局的黑信封，全靠我这柜台上一包一包的茶叶传话。你需要什么补给？看在妈的面子上给你算便宜些。",
    choices: [
      { label: "打听最近的盯梢与工厂消息（获得情报与经验）", close: true, effect: "myra_intel" },
      { label: "补给关怀：请帮我包扎（花费 15 银扣回满生命）", close: true, effect: "myra_heal" },
      { label: "「替我看好店，我先走了。」【离开】", close: true },
    ],
  },

  // ---- Reenie ----
  "reenie:0": {
    speaker: "雷妮", role: "切斯家老管家 · 像母亲一样的人", portrait: ART.reenie,
    text: "你这孩子，又把袖口磨破了。坐下，喝口热汤再说话。你妈临走前拉着你，让你照看劳拉——可没人规定照看妹妹的人就不能喊累、不能疼、不能有自己的心。那些大人物把道理讲得比唱诗班还好听，到头来不过是让别人替他们端盘子。",
    choices: [
      { label: "「雷妮，给我讲讲妈妈留下的扣子盒吧。」", next: "reenie:1" },
      { label: "「给我盛碗热汤吧。」（免费回满全队生命）", close: true, effect: "reenie_soup" },
    ],
  },
  "reenie:1": {
    speaker: "雷妮", role: "切斯家老管家", portrait: ART.reenie,
    text: "一盒子扣子，珍珠的、牛骨的、黑玻璃的。你妈在的时候说，扣子这东西，正面越是光溜体面，背面那几道线脚就越得使劲拽紧，不然一扯就开。做人何尝不是。你爸老讲什么经济学，我看扣子比经济学实在——少了哪一颗，门襟就歪了。",
    choices: [
      { label: "（收下雷妮缝好的护心布：生命上限 +15）【谢谢雷妮】", close: true, effect: "reenie_bless" },
    ],
  },

  // ---- Captain Norval Chase ----
  "norval:0": {
    speaker: "诺瓦尔·切斯", role: "父亲 · 退伍上尉 · 纽扣厂主", portrait: ART.norval,
    text: "你知道一颗扣子卖几分钱，一批扣子抵多少船运费吗？我跟你讲最简单的经济：有人造扣子，就得有人缝扣子；缝扣子的人要是买不起衣裳，做衣裳的厂子就得裁人；裁了人，就更没人买衣裳。这不是账算错了，这是有人在桌子底下把桌腿锯了。",
    choices: [
      { label: "「我会想办法保住厂子，爸。」", close: true, effect: "norval_warm" },
      { label: "「你为什么偏偏信格里芬能救厂？」", close: true, effect: "norval_truth" },
    ],
  },

  // ---- Guild Master (Zycron) ----
  "master:0": {
    speaker: "织针长者", role: "盲梭行会掌梭人 · 失明四十五年的刺客", portrait: ART.assassin,
    text: "脚步放轻——你的鞋底太硬，进门时把我的水盆都震出圈了。看不见，不是你的短处；急着证明自己看得见，才是。在我的城邦里，贵人用眼睛看衣裳的缎面，奴隶用手背记住缎子背面的疙瘩。把你的心贴到石头上去，小子或丫头，刀只负责最后那一寸。",
    choices: [
      { label: "「请教我行会怎么对付戴金面具的人。」", next: "master:1" },
      { label: "「给我一副更利的袖刃吧。」（花费 80 银扣锻造升级）", close: true, effect: "guild_upgrade" },
    ],
  },
  "master:1": {
    speaker: "织针长者", role: "盲梭行会掌梭人", portrait: ART.assassin,
    text: "金面具挡不住从背后来的手。他们的本事在鼓声、面具和号角上，把你的披风浸过松烟墨，混进暗廊里；听清了，如果他们喊号子冲锋，别硬接他们的重刀，看准出手那一瞬用刀背磕回去（轻点右键或按 K 防反），青铜重甲也会跪在你面前。去吧，屋顶上的木梭信物在等你。",
    choices: [
      { label: "（获得行会祝福：烟幕弹 +1）【遵命】", close: true, effect: "guild_smoke" },
    ],
  },
};

const CITIZEN_PORTRAIT = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150">
    <defs>
      <radialGradient id="lamp" cx="50%" cy="38%" r="62%">
        <stop offset="0%" stop-color="#f2d58e"/><stop offset="65%" stop-color="#b08d54"/><stop offset="100%" stop-color="#5b4630"/>
      </radialGradient>
    </defs>
    <rect width="120" height="150" fill="url(#lamp)"/>
    <rect x="5" y="5" width="110" height="140" fill="none" stroke="#e8c77a" stroke-width="2"/>
    <path d="M18 132 Q24 90 60 88 Q96 90 102 132 Z" fill="#3a2f26"/>
    <path d="M42 92 Q60 102 78 92 L74 112 Q60 106 46 112 Z" fill="#8f3b32"/>
    <ellipse cx="60" cy="60" rx="21" ry="26" fill="#d8c4a2"/>
    <path d="M34 48 Q36 26 60 26 Q84 26 86 48 Z" fill="#4a3a2c"/>
    <path d="M26 47 Q60 38 94 47 L90 52 Q60 45 30 52 Z" fill="#382c22"/>
  </svg>`,
);

export function getDialogueNode(key: string): DialogueNode {
  return nodes[key] || {
    speaker: "港城居民", role: "路人", portrait: CITIZEN_PORTRAIT,
    text: "这阵子风声紧，天黑前早些回去吧。",
    choices: [{ label: "【点头离开】", close: true }],
  };
}

export function resolveDialogueKey(tag: string, stateFlags: Record<string, number>): string {
  if (tag === "laura_clinic") return "laura_clinic:0";
  if (tag === "alex") {
    if (stateFlags.alex_met_once) return "alex:1";
    return "alex:0";
  }
  if (tag === "laura") return "laura:0";
  if (tag === "myra") return "myra:0";
  if (tag === "reenie") return "reenie:0";
  if (tag === "norval") return "norval:0";
  if (tag === "master") return "master:0";
  return "laura:0";
}

/**
 * Palm-writing interactive scripts with the tongueless maiden.
 * Original symbolic micro-narrative — tactile, non-graphic.
 */
export interface PalmStep {
  strokes: [number, number][][]; // shapes drawn on palm canvas: normalized point paths per stroke
  writtenLabel: string; // what the traced shape spells (player-interpreted)
  sheMeans: string; // inner meaning text
  yourLine: string; // player's response spoken or traced back
}

const mkPts = (pts: [number, number][]) => pts;

export const PALM_SCRIPTS: PalmStep[][] = [
  // Script 0: first meeting in Act 3
  [
    {
      strokes: [mkPts([[0.3, 0.35], [0.7, 0.35]]), mkPts([[0.5, 0.35], [0.5, 0.72]]), mkPts([[0.32, 0.72], [0.68, 0.72]])],
      writtenLabel: "三笔：一横、一竖、一横（织机底线纹的起针）",
      sheMeans: "指尖很轻，像怕碰碎什么。她先在你掌心画了一根底轴，又画了两只按住轴的手。你忽然明白：她问的是——你跟他们是一边的吗？",
      yourLine: "你反过手腕，在她掌心慢慢写了一个「不」字，又把她的手轻轻拉到自己耳边，让她摸你说话时胸腔的震动：「我替你听，也替你说。」",
    },
    {
      strokes: [mkPts([[0.28, 0.62], [0.5, 0.32], [0.72, 0.62]]), mkPts([[0.5, 0.32], [0.5, 0.75]])],
      writtenLabel: "门形与一竖（门闩）",
      sheMeans: "她又画了一扇门，门外是一条竖线。她的指尖在竖线上停住发抖：那是祭坛前不能跨过的白线。她在求你，也已经在决定陪你赌一次。",
      yourLine: "你把掌心摊开平放在她面前，表示一条路。这一次你一个字也没写，只把手留在那里，等她自己放上来。",
    },
    {
      strokes: [mkPts([[0.35, 0.3], [0.35, 0.68]]), mkPts([[0.65, 0.3], [0.65, 0.68]]), mkPts([[0.35, 0.49], [0.65, 0.49]])],
      writtenLabel: "工字形：两台并肩的织机（或两扇门并排）",
      sheMeans: "她画了两个并排的方框，中间留了一条窄窄的通道。过了很久，她的指尖在通道中间点了一下，又点了一下，像叩门。",
      yourLine: "你在那条窄通道里画了一个小小的圆——月亮、扣子，或者一盏灯。你告诉她：「从这里出去。」",
    },
  ],
  // Script 1: pact before ziggurat assault (Act 5)
  [
    {
      strokes: [mkPts([[0.3, 0.3], [0.7, 0.68]]), mkPts([[0.7, 0.3], [0.3, 0.68]])],
      writtenLabel: "交叉的两笔（割断铃绳 / 交叉的织梭）",
      sheMeans: "她的指尖比上次稳了许多。交叉的两笔利落干脆——她记得你教她的：铜钟不会哭，是拉绳的人叫它响。她已经准备好亲手剪掉那些绳子。",
      yourLine: "你在交叉的笔画旁边写了一个「先」字：「先断钟，再上台。跟在我影子里走。」",
    },
    {
      strokes: [mkPts([[0.32, 0.52], [0.46, 0.36], [0.54, 0.68], [0.68, 0.36]])],
      writtenLabel: "起伏的折线（台阶 / 心跳）",
      sheMeans: "指尖一顿一顿地画着高高低低的折线，画到最后一笔忽然往下狠狠一勾。你明白她在说：如果她掉下去，或者跑不动了——别松手。",
      yourLine: "你把她的手整个握住，合上自己的手指包住，停了三息才松开。有些回答不用写在掌纹上。",
    },
    {
      strokes: [mkPts([[0.28, 0.66], [0.5, 0.3], [0.72, 0.66]]), mkPts([[0.38, 0.52], [0.62, 0.52]])],
      writtenLabel: "带横梁的屋顶（家？）",
      sheMeans: "这一次她画的不再是神庙的方框，而是一个带斜顶的小屋子。画完她偏过头「听」你脸上的动静——她在问：出了这座城，有没有这样的屋檐？",
      yourLine: "你在屋顶底下添了一盏小灯的形状：「会有灯。哪怕先是船舱里的一盏。」",
    },
  ],
  // Script 2: post-game / optional extra talk
  [
    {
      strokes: [mkPts([[0.5, 0.28], [0.5, 0.72]]), mkPts([[0.35, 0.45], [0.65, 0.45]]), mkPts([[0.5, 0.72], [0.68, 0.6]])],
      writtenLabel: "一把小小的笔与向外的挑钩",
      sheMeans: "她画的不再是织纹，而是一支笔，笔尖挑出去像一帆小船。她学你的动作，用食指在你掌心点了点，意思是「轮到你了，写给我听」。",
      yourLine: "你拿她的名字——那个你在心里给她起的名字——在她掌心慢慢写了一遍。她怔了许久，第一次无声地笑了。",
    },
  ],
];
