import { ART, CONFIG, QualityLevel } from "./config";
import type { SaveData, SettingsData, Entity, DialogueNode, EndingDef } from "./types";
import { MAIN_CHAPTERS, CONTRACTS, BUTTON_SPECIMENS, SKILLS, ENDINGS, SHOP_ITEMS, DISCLAIMER_TEXT } from "./lore";
import { NOVEL_CHAPTERS, MANUSCRIPT_PAGES, CLIPPINGS } from "./novelText";
import { getDialogueNode, PALM_SCRIPTS } from "./dialogues";
import { WorldBuild } from "./citykit";

export type ModalType =
  | "help" | "pause" | "settings" | "codex" | "map" | "dialogue" | "palm"
  | "typewriter" | "skills" | "monologue" | "gameover" | "victory" | "about";

export interface CompassMarker {
  x: number;
  z: number;
  kind: "quest" | "waypoint" | "viewpoint" | "contract" | "npc" | "bell";
  sameWorld: boolean;
}

export interface HudFrameData {
  phase: string;
  world: number;
  worldName: string;
  regionName: string;
  eraLabel: string;
  px: number; py: number; pz: number;
  camYaw: number;
  hp: number; maxHp: number;
  coins: number; level: number; xp: number; xpNeed: number; skillPoints: number;
  notoriety: number;
  anim: string;
  mode: string;
  hidden: boolean;
  crouching: boolean;
  activeTool: number;
  darts: number; smokes: number; medkits: number; lures: number;
  senseActive: boolean;
  senseCd: number;
  phaseCd: number;
  cameraMode: boolean;
  photoCount: number;
  prompt: string;
  promptSub: string;
  statusBadges: string[];
  combatDanger: boolean;
  bossTarget: { name: string; hp: number; maxHp: number; parryHint: boolean } | null;
  tail: { active: boolean; started: boolean; progress: number; exposure: number; distance: number; message: string } | null;
  compassMarkers: CompassMarker[];
  mapEntities: { x: number; z: number; kind: string; state: string; coneYaw: number }[];
  mapViewpoints: { x: number; z: number; done: boolean }[];
  waypoint: { x: number; z: number; world: number } | null;
  questChapterLabel: string;
  questChapterTitle: string;
  questStageTitle: string;
  objectives: { label: string; done: boolean; required: boolean; progressText: string }[];
  markerDist: number | null;
  markerOtherWorld: boolean;
  fps: number;
  drawCalls: number;
  triangles: number;
  mainDone: boolean;
}

export interface HudCallbacks {
  onNewGame: () => void;
  onContinue: () => void;
  onResume: () => void;
  onSave: () => void;
  onReturnToTitle: () => void;
  onOpenModal: (type: ModalType, payload?: unknown) => void;
  onCloseModal: () => void;
  onCloseAllModals: () => void;
  onModalStateChange: (open: boolean, topType: ModalType | null) => void;
  onSelectTool: (idx: number) => void;
  onShutter: () => void;
  onBuyShop: (itemId: string) => boolean;
  onUnlockSkill: (skillId: string) => boolean;
  onChooseEnding: (endingId: number) => void;
  onRespawn: () => void;
  onContinueFreeRoam: () => void;
  onDialogueEffect: (effect: string) => string | void;
  onDialogueTalkCredit: (tag: string) => void;
  onPalmComplete: (tag: string) => void;
  onTrackContract: (contractId: number) => void;
  onSetWaypoint: (x: number, z: number, world: number) => void;
  onClearWaypoint: () => void;
  onFastTravel: (viewpointId: string) => boolean;
  onChangeSetting: <K extends keyof SettingsData>(key: K, value: SettingsData[K]) => void;
  sfx: (name: string) => void;
}

export const SABRINA_LETTERS: { chapter: number; title: string; date: string; text: string }[] = [
  { chapter: 0, title: "第一封信 · 纽扣铁盒", date: "多伦多，十一月，雨", text: "萨布丽娜：\n你问我那只马口铁盒里装的到底是什么。不是钱，也不是首饰，是二十四颗扣子——你外祖父那间纽扣厂半辈子的缩影。人上了年纪，记性会像磨薄的贝母，可指尖碰到某一颗扣子的棱，那一天的雨声就会先回来。我把它们按年份排好，连同那些没人肯登出来的剪报一起留给你。别相信你姑姑劳拉墓碑上那句太干净的话，也别全信报纸上印的每一个字。读下去，慢慢读。" },
  { chapter: 1, title: "第二封信 · 阁楼上的汤", date: "致萨布丽娜", text: "萨布丽娜：\n阿维隆庄园的屋顶在秋天总是漏雨。雷妮把热汤递给我的时候，手一点也不抖——她的手艺是把害怕藏进围裙口袋里。你外公说雷妮只是管家，可在这个家里，真正让这个家不散架的人从来不在遗嘱第一页。那年冬天有人躲在旧马车房的阁楼上写外星人的故事，而我们假装他只是来修水管的远房亲戚。" },
  { chapter: 2, title: "第三封信 · 蒙面人的舞会", date: "致萨布丽娜", text: "萨布丽娜：\n后来人们在宴会上戴面具，说是好玩。我十八岁那年就明白，体面人戴上面具并不是为了藏住自己，而是为了告诉旁人：接下来的事不算我干的。你姑婆温妮弗雷德笑起来的声音像碎冰，她从不亲手撕掉一封信，她只让别人替她递出去。我在很多年后写一个故事，故事里有个叫齐克隆的地方，贵人也戴金漆木面具——那是唯一一处我可以把真名写歪而没人看得出来的地方。" },
  { chapter: 3, title: "第四封信 · 河边的脚步", date: "致萨布丽娜", text: "萨布丽娜：\n跟踪一个人最难受的不是累，是你开始嫉妒他能毫不在乎地往前走。河边的风把烟味吹散，信使的帽子压得低低的。我那时已经学会了看一个人的后颈判断他是不是在撒谎——紧张的后颈会绷得很直，像一根随时会断的弦。很多年后我才懂，被别人跟踪和去跟踪别人，原来用的是同一条神经。" },
  { chapter: 4, title: "第五封信 · 无声者的名字", date: "致萨布丽娜", text: "萨布丽娜：\n书里那个女孩没有舌头。我读到你这个岁数一定会问：没有舌头的人怎么相爱？后来我在阿维隆的旧书堆里重读自己年轻时抄下的段落，才想起来答案：掌心是有耳朵的。你小时候发烧，我在你手心里写「妈妈在这儿」，你闭着眼睛也笑了。语言最先住的地方不是嘴，是皮肤。" },
  { chapter: 5, title: "第六封信 · 白墙的油漆味", date: "致萨布丽娜", text: "萨布丽娜：\n贝拉维斯塔的墙漆成一种很温柔的白，温柔得像在假装里面没有哭声。他们管那叫疗养，管带走一个人的声音叫治疗。我这辈子做过最久的一件事，就是装作相信大人的话。我装了十几年，装到连自己都差点信了——直到那几页病历被我攥在手里，纸边割破了手指。" },
  { chapter: 6, title: "第七封信 · 紫海与双月", date: "致萨布丽娜", text: "萨布丽娜：\n紫海是故事里的海，可我一直记得它的颜色——那种把落日最后一口紫气含住的深蓝。亚历克斯走的那年，欧洲的报纸只用了三行小字报他的死讯。三行字装不下一个人的手、他的笑声、他写到一半喜欢咬铅笔头的毛病。所以我给了他一座城、一片海，让他在另一个故事里多活了五十多年。" },
  { chapter: 7, title: "第八封信 · 最后的署名", date: "致萨布丽娜 · 全书结尾", text: "萨布丽娜：\n现在我可以把最后一句实话写给你了：那本书的作者栏写的是劳拉的名字，而握笔的人一直是我。人们总爱把女人写的故事归给死人，把死人的沉默当成同意。我把笔名借给她，是因为只有她的死能让世界抬起头来听；可我多希望当年她活着的时候，听的人就有这么多。盒子留给你了。扣眼要是松了，就自己缝紧——针脚背面乱一点没关系，正面遮风挡雨就好。外婆 艾丽丝" },
];

const TYPEWRITER_SVG = `<svg viewBox="0 0 360 190" class="tw-hero-svg" aria-hidden="true">
  <defs><linearGradient id="twBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#343a44"/><stop offset="1" stop-color="#15181d"/></linearGradient>
  <radialGradient id="twLamp" cx="0.5" cy="0.4" r="0.6"><stop offset="0" stop-color="#fff3c4" stop-opacity="0.55"/><stop offset="1" stop-color="#ffcf6b" stop-opacity="0"/></radialGradient></defs>
  <circle cx="285" cy="75" r="78" fill="url(#twLamp)"/>
  <rect x="55" y="155" width="250" height="14" rx="3" fill="#5b3d26"/>
  <path d="M75 155 L95 92 L265 92 L285 155 Z" fill="url(#twBody)" stroke="#c8a45c" stroke-width="1.5"/>
  <rect x="102" y="74" width="156" height="18" rx="9" fill="#20242b" stroke="#9e8658"/>
  <rect x="132" y="18" width="96" height="74" fill="#f4ecd6" stroke="#c8b896"/>
  <g stroke="#8b7f66" stroke-width="2"><line x1="142" y1="32" x2="216" y2="32"/><line x1="142" y1="42" x2="220" y2="42"/><line x1="142" y1="52" x2="208" y2="52"/><line x1="142" y1="62" x2="218" y2="62"/><line x1="142" y1="72" x2="196" y2="72"/></g>
  ${Array.from({ length: 4 }, (_, r) => Array.from({ length: 10 - (r === 3 ? 2 : 0) }, (_, k) => `<circle cx="${108 + k * 15 + (r % 2) * 6}" cy="${108 + r * 11}" r="4.6" fill="#efe4c6" stroke="#2a2d33" stroke-width="1.5"/>`).join("")).join("")}
  <rect x="285" y="42" width="3" height="56" fill="#c8a45c"/><path d="M270 42 L304 42 L297 64 L277 64 Z" fill="#1d6b48" stroke="#d8b45c"/><circle cx="287" cy="61" r="5" fill="#fff0b8"/>
</svg>`;

export function buttonSvgHtml(id: number, size = 64): string {
  const b = BUTTON_SPECIMENS[id % BUTTON_SPECIMENS.length];
  const gradId = `bg_${id}_${size}_${Math.floor(Math.random() * 1e6)}`;
  const holes = b.holes === 4
    ? [[-6, -6], [6, -6], [-6, 6], [6, 6]].map(([x, y]) => `<circle cx="${20 + x}" cy="${20 + y}" r="2.5" fill="#2b241c" opacity="0.85"/>`).join("")
    : [[-6, 0], [6, 0]].map(([x, y]) => `<circle cx="${20 + x}" cy="${20 + y}" r="2.6" fill="#2b241c" opacity="0.85"/>`).join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" class="btn-specimen-svg">
    <defs><radialGradient id="${gradId}" cx="0.38" cy="0.32" r="0.72"><stop offset="0" stop-color="${b.color}" stop-opacity="1"/><stop offset="0.65" stop-color="${b.color}"/><stop offset="1" stop-color="${b.rim}"/></radialGradient></defs>
    <circle cx="20" cy="20" r="18.5" fill="url(#${gradId})" stroke="${b.rim}" stroke-width="2"/>
    <circle cx="20" cy="20" r="14" fill="none" stroke="${b.rim}" stroke-width="1" opacity="0.75"/>
    <ellipse cx="16" cy="12" rx="7" ry="3" fill="#ffffff" opacity="0.22" transform="rotate(-24 16 12)"/>
    ${holes}
  </svg>`;
}

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface StaticMapInfo {
  world: number;
  name: string;
  footprints: { x: number; z: number; w: number; d: number; h: number; yaw: number }[];
  regions: { name: string; x: number; z: number; r: number; color: string }[];
  riverZ?: boolean;
  seaSouth?: boolean;
  seaNorth?: boolean;
}

export class HudManager {
  root: HTMLElement;
  cb: HudCallbacks;
  modalStack: { type: ModalType; payload?: unknown }[] = [];

  // Cached DOM
  private elTitle!: HTMLElement;
  private elHud!: HTMLElement;
  private elModalRoot!: HTMLElement;
  private compassCanvas!: HTMLCanvasElement;
  private minimapCanvas!: HTMLCanvasElement;
  private mapModalCanvas: HTMLCanvasElement | null = null;

  private minimapStatic: Record<number, HTMLCanvasElement> = {};
  private bigMapStatic: Record<number, HTMLCanvasElement> = {};
  private mapTabWorld = 0;
  private mapSelectedViewpoint: string | null = null;
  private waypointScreen?: { x: number; y: number };

  private toastsEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private bannerTimer = 0;
  private promptEl!: HTMLElement;
  private subtitleEl!: HTMLElement;
  private subtitleTimer = 0;

  // Codex internal state
  private codexTab = 0;
  private selectedPageId = 0;
  private selectedClippingId = 0;
  private selectedButtonId = 0;
  private selectedLetterIdx = 0;

  // Dialogue state
  private dialogueNodeKey = "alex:0";
  private dialogueTag = "alex";
  private dialogueFullText = "";
  private dialogueShownChars = 0;
  private dialogueTimer = 0;

  // Palm state
  private palmScriptIdx = 0;
  private palmStepIdx = 0;
  private palmPhase: "tracingShe" | "explainShe" | "yourTurn" | "doneStep" | "allDone" = "tracingShe";
  private palmTraceT = 0;
  private palmPlayerPath: [number, number][] = [];
  private palmDrawing = false;
  private palmCompletedStrokes: [number, number][][] = [];
  private palmRafId = 0;
  private palmLastTime = 0;

  // Typewriter sub-tab
  private typewriterTab: "menu" | "ending" | "shop" = "menu";
  private monologueData: { title: string; subtitle: string; portrait: string; text: string; footnote: string } | null = null;
  private victoryEndingId = 0;

  // Minimap draw throttle & compass
  private mmAcc = 0;
  private frameCounter = 0;
  private isTouchMode = false;

  constructor(root: HTMLElement, cb: HudCallbacks) {
    this.root = root;
    this.cb = cb;
    this.buildShell();
    this.buildStaticMinimaps();
  }

  setWorldData(worlds: { earth: WorldBuild; zycron: WorldBuild }): void {
    this.minimapStatic = {};
    this.bigMapStatic = {};
    this.staticWorlds = [worlds.earth, worlds.zycron];
    this.buildStaticMinimaps();
  }
  private staticWorlds: WorldBuild[] = [];

  private buildShell(): void {
    this.root.innerHTML = `
      <div id="ba-fx-flash" class="fx-flash"></div>
      <div id="ba-fx-phase" class="fx-phase"></div>
      <div id="ba-fx-damage" class="fx-damage"></div>
      <div id="ba-sense-vignette" class="sense-vignette"></div>
      <div id="ba-hide-vignette" class="hide-vignette"><div class="hide-label">◈ 藏身掩护中 · 按 C 或 Space 离开 · 敌人靠近可按 E 刺杀</div></div>

      <section id="ba-title" class="title-screen" data-testid="title-screen">
        <div class="title-bg"></div>
        <div class="title-grain"></div>
        <div class="title-content">
          <div class="title-eyebrow">套层叙事开放世界 · 双重相潜行史诗</div>
          <h1 class="game-logo">盲刺客</h1>
          <div class="game-logo-en">THE BLIND ASSASSIN <span>·</span> 双生之城</div>
          <div class="title-quote">「被夺去舌头的人，一旦握住笔，就再没有人替她结尾。」</div>
          <div class="title-portraits">
            <div class="tp-item"><img src="${ART.iris}" alt="艾丽丝"/><span>现实相 · 艾丽丝</span></div>
            <div class="tp-sep">⇄</div>
            <div class="tp-item"><img src="${ART.assassin}" alt="盲刺客"/><span>织书相 · 盲刺客</span></div>
          </div>
          <div class="title-buttons">
            <button class="ba-btn ba-btn-primary ba-btn-xl" data-act="new-game" data-testid="btn-new-game">翻开第一页 · 开始新旅程 <kbd>Space</kbd></button>
            <button class="ba-btn ba-btn-lg" id="ba-continue-btn" data-act="continue" data-testid="btn-continue">续读上次书页</button>
            <div class="title-sub-btns">
              <button class="ba-btn ba-btn-ghost" data-act="title-help">操作与世界指南</button>
              <button class="ba-btn ba-btn-ghost" data-act="about">套层文学设定与声明</button>
            </div>
          </div>
          <div class="title-disclaimer">${esc(DISCLAIMER_TEXT)}</div>
        </div>
        <div class="title-bottom-stats">760m × 760m 双相全连通世界 · 8 幕 26 段主线 · 12 契约暗杀 · 24 纽扣标本 · 36 页原创小说 · 5 重结局</div>
      </section>

      <section id="ba-hud" class="hud-layer hidden" data-testid="hud">
        <div class="hud-top-left">
          <div class="minimap-frame">
            <canvas id="ba-minimap" width="208" height="208"></canvas>
            <div class="mm-north">N</div>
            <div class="mm-world-pip" id="ba-mm-world-pip">现</div>
          </div>
          <div class="mm-region-box">
            <div class="mm-world-tag" id="ba-hud-world-name">现实相</div>
            <div class="mm-region-name" id="ba-hud-region">圣克莱尔老城</div>
            <div class="mm-era" id="ba-hud-era">1934 秋</div>
          </div>
        </div>

        <div class="hud-top-center">
          <canvas id="ba-compass" width="560" height="48" class="compass-canvas"></canvas>
          <div id="ba-boss-bar" class="boss-bar hidden">
            <div class="boss-head"><span id="ba-boss-name">白冠执政官</span><span id="ba-boss-parry" class="parry-hint hidden">◈ 现在！右键 / K 防反 ◈</span></div>
            <div class="boss-track"><div id="ba-boss-fill" class="boss-fill"></div></div>
          </div>
          <div id="ba-tail-panel" class="tail-panel hidden">
            <div class="tail-head"><span>尾随灰呢帽信使</span><span id="ba-tail-dist">距离 0m</span></div>
            <div class="tail-bar-row"><span>尾随进度</span><div class="tail-track"><div id="ba-tail-prog" class="tail-prog"></div></div></div>
            <div class="tail-bar-row"><span>警觉暴露</span><div class="tail-track"><div id="ba-tail-expo" class="tail-expo"></div></div></div>
            <div id="ba-tail-msg" class="tail-msg"></div>
          </div>
        </div>

        <div class="hud-top-right">
          <div class="wealth-panel">
            <div class="wealth-row">
              <span class="coin-ico">${buttonSvgHtml(0, 24)}</span>
              <span class="coin-num" id="ba-coins">0</span>
              <span class="coin-unit">银扣</span>
              <span class="lvl-badge" id="ba-level">Lv.1</span>
            </div>
            <div class="xp-track"><div id="ba-xp-fill" class="xp-fill"></div></div>
            <div class="notoriety-row"><span>注目度</span><div class="not-track"><div id="ba-not-fill"></div></div><span id="ba-not-num">0</span></div>
            <div class="tally-row" id="ba-tally-row">同步 0/12 · 残页 3/36 · 纽扣 0/24</div>
          </div>
          <div class="quick-btns">
            <button class="qbtn" data-act="open-codex" title="卷宗图鉴（I / Tab）">图鉴<kbd>I</kbd></button>
            <button class="qbtn" data-act="open-skills" title="技能树（B）">技能<kbd>B</kbd></button>
            <button class="qbtn" id="ba-skill-dot" title="有可分配技能点"><span id="ba-sp-count">0</span></button>
            <button class="qbtn" data-act="open-map" title="双相大地图（M）">地图<kbd>M</kbd></button>
            <button class="qbtn" data-act="open-help" title="操作帮助（H）">帮助<kbd>H</kbd></button>
            <button class="qbtn" data-act="open-pause" title="暂停（Esc）">暂停</button>
          </div>
          <div id="ba-toasts" class="toasts-box"></div>
        </div>

        <div class="hud-bottom-left">
          <div class="status-badges" id="ba-status-badges"></div>
          <div class="hp-box">
            <div class="hp-label"><span>生命 · Sync</span><span id="ba-hp-text">150 / 150</span></div>
            <div class="hp-track"><div id="ba-hp-fill" class="hp-fill"></div></div>
          </div>
          <div class="tools-belt" id="ba-tools-belt">
            <button class="tool-slot active" data-tool="0"><kbd>1</kbd><span class="tool-ico">🗡</span><span class="tool-name">袖刃</span></button>
            <button class="tool-slot" data-tool="1"><kbd>2</kbd><span class="tool-ico">🎯</span><span class="tool-name">骨扣镖</span><b id="ba-darts-n">8</b></button>
            <button class="tool-slot" data-tool="2"><kbd>3</kbd><span class="tool-ico">🔔</span><span class="tool-name">声诱包</span><b id="ba-lures-n">6</b></button>
            <button class="tool-slot" data-tool="3"><kbd>4</kbd><span class="tool-ico">📷</span><span class="tool-name">相机</span></button>
            <button class="tool-slot" data-tool="4"><kbd>5</kbd><span class="tool-ico">💨</span><span class="tool-name">墨烟弹</span><b id="ba-smokes-n">3</b></button>
          </div>
          <div class="tool-subhints">左键 攻击/使用工具 · 右键 / K 防反 · E 刺杀/互动 · <b>F</b> 口哨 · <b>V</b> 灵视 · <b>Q</b> 换相 · <b>G</b> 草药膏 <span id="ba-medkits-n">2</span></div>
        </div>

        <div class="hud-bottom-right">
          <div class="quest-card" id="ba-quest-card">
            <div class="quest-chap" id="ba-q-chap">第 I 幕</div>
            <div class="quest-title" id="ba-q-title">火与纽扣的夜</div>
            <div class="quest-stage" id="ba-q-stage">雨夜查厂</div>
            <ul class="quest-objs" id="ba-q-objs"></ul>
            <div class="quest-marker-info" id="ba-q-marker"></div>
          </div>
        </div>

        <div id="ba-prompt" class="interact-prompt hidden" data-testid="interact-prompt"></div>
        <div id="ba-subtitle" class="subtitle-box hidden"></div>
        <div id="ba-reticle" class="reticle hidden"></div>
        <div id="ba-viewfinder" class="viewfinder hidden">
          <div class="vf-corner tl"></div><div class="vf-corner tr"></div><div class="vf-corner bl"></div><div class="vf-corner br"></div>
          <div class="vf-line v1"></div><div class="vf-line v2"></div><div class="vf-line h1"></div><div class="vf-line h2"></div>
          <div class="vf-top">SILVER NITRATE · f/3.5 · 银盐干版</div>
          <div class="vf-bottom">左键 快门拍摄 · 再按 4 收起相机 · <span id="ba-vf-count">0</span> 张已拍</div>
        </div>
        <div id="ba-sense-hint" class="sense-hint hidden">◈ 盲感声呐开启 · 红影敌人 / 金影目标 / 青晶线索穿墙可见</div>

        <div id="ba-chapter-banner" class="chapter-banner hidden">
          <div class="cb-ornament">◆ ── ❖ ── ◆</div>
          <div class="cb-era" id="ba-cb-era"></div>
          <div class="cb-title" id="ba-cb-title"></div>
          <div class="cb-sub" id="ba-cb-sub"></div>
          <div class="cb-narr" id="ba-cb-narr"></div>
          <div class="cb-hint">点击横幅收起 · 不打断你的自由行动</div>
        </div>
        <div class="fps-box hidden" id="ba-fps-box">60 FPS</div>

        <div class="touch-controls" id="ba-touch-controls">
          <div class="joy-zone" id="ba-joy-zone"><div class="joy-knob" id="ba-joy-knob"></div></div>
          <div class="touch-btns">
            <button data-tk="Space">跳/翻</button>
            <button data-tk="ShiftLeft" data-thold="1">疾跑</button>
            <button data-tk="MouseLeft">攻击</button>
            <button data-tk="KeyE">互动</button>
            <button data-tk="KeyQ">换相</button>
            <button data-tk="KeyV">灵视</button>
            <button data-tk="KeyK">防反</button>
            <button data-tk="KeyG">治疗</button>
            <button data-tk="KeyR">背尸</button>
          </div>
        </div>
      </section>

      <div id="ba-modal-root"></div>
    `;

    const $ = (id: string) => this.root.querySelector("#" + id) as HTMLElement;
    this.elTitle = $("ba-title");
    this.elHud = $("ba-hud");
    this.elModalRoot = $("ba-modal-root");
    this.toastsEl = $("ba-toasts");
    this.bannerEl = $("ba-chapter-banner");
    this.promptEl = $("ba-prompt");
    this.subtitleEl = $("ba-subtitle");
    this.compassCanvas = this.root.querySelector("#ba-compass") as HTMLCanvasElement;
    this.minimapCanvas = this.root.querySelector("#ba-minimap") as HTMLCanvasElement;

    // Delegated clicks
    this.root.addEventListener("click", (ev) => {
      const t = ev.target as HTMLElement | null;
      if (!t) return;
      const toolBtn = t.closest("[data-tool]") as HTMLElement | null;
      if (toolBtn && toolBtn.dataset.tool !== undefined) {
        this.cb.sfx("uiClick");
        this.cb.onSelectTool(Number(toolBtn.dataset.tool));
        return;
      }
      const btn = t.closest("[data-act]") as HTMLElement | null;
      if (!btn) return;
      const act = btn.dataset.act || "";
      this.handleAction(act, btn, ev);
    });

    this.bannerEl.addEventListener("click", () => {
      this.bannerEl.classList.add("hidden");
      this.bannerTimer = 0;
    });

    // Touch joystick
    this.setupTouch();
  }

  private setupTouch(): void {
    const isTouch = ("ontouchstart" in window) || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    if (!isTouch) return;
    this.isTouchMode = true;
    this.root.classList.add("is-touch");
    const subhints = this.root.querySelector(".tool-subhints") as HTMLElement | null;
    if (subhints) subhints.textContent = "点底部道具格切换工具（可用攻击键使用）· 右侧按钮跳翻/疾跑/攻击/互动/换相/灵视/防反/治疗/背尸";
    const tc = this.root.querySelector("#ba-touch-controls") as HTMLElement;
    tc.classList.add("enabled");
    const zone = this.root.querySelector("#ba-joy-zone") as HTMLElement;
    const knob = this.root.querySelector("#ba-joy-knob") as HTMLElement;
    let joyId = -1, cx = 0, cy = 0;
    const onMove = (x: number, y: number) => {
      const dx = x - cx, dy = y - cy;
      const d = Math.hypot(dx, dy) || 1, max = 44;
      const cl = Math.min(max, d);
      const kx = dx / d * cl, ky = dy / d * cl;
      knob.style.transform = `translate(${kx}px, ${ky}px)`;
      this.setJoystickCallback?.(kx / max, -ky / max);
    };
    zone.addEventListener("pointerdown", (e) => {
      joyId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      const r = zone.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      onMove(e.clientX, e.clientY);
    });
    zone.addEventListener("pointermove", (e) => { if (e.pointerId === joyId) onMove(e.clientX, e.clientY); });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== joyId) return;
      joyId = -1;
      knob.style.transform = "translate(0, 0)";
      this.setJoystickCallback?.(0, 0);
    };
    zone.addEventListener("pointerup", end);
    zone.addEventListener("pointercancel", end);
    tc.querySelectorAll("[data-tk]").forEach((b) => {
      const code = (b as HTMLElement).dataset.tk!;
      const hold = (b as HTMLElement).dataset.thold === "1";
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (hold) this.setTouchHold?.(code, true);
        else this.pressVirtualAction?.(code);
      });
      if (hold) {
        b.addEventListener("pointerup", () => this.setTouchHold?.(code, false));
        b.addEventListener("pointercancel", () => this.setTouchHold?.(code, false));
      }
    });
  }

  setJoystickCallback?: (x: number, z: number) => void;
  setTouchHold?: (code: string, down: boolean) => void;
  pressVirtualAction?: (code: string) => void;

  // -------------------------------------------------------------------------
  // Static map pre-rendering (world -> top-down image)
  // -------------------------------------------------------------------------
  private buildStaticMinimaps(): void {
    if (!this.staticWorlds.length) return;
    for (const w of this.staticWorlds) {
      // Big map 760x760 (1 px = 1 m)
      const c = document.createElement("canvas");
      c.width = 760; c.height = 760;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = w.world === 0 ? "#2c3538" : "#3b2f36";
      ctx.fillRect(0, 0, 760, 760);
      // Terrain shading via sampled colors
      const step = 8;
      for (let x = -380; x < 380; x += step) {
        for (let z = -380; z < 380; z += step) {
          const gy = w.physics.terrainY(x + 4, z + 4);
          if (w.world === 0) {
            if (z > 214 || gy < -5) ctx.fillStyle = "#243d4f"; // water
            else if (z < -160) ctx.fillStyle = "#324538"; // forest
            else if (Math.hypot(x + 172, z + 176) < 80) ctx.fillStyle = "#3f5238"; // estate lawn
            else ctx.fillStyle = (gy % 1 > 0.5) ? "#3a3c38" : "#383a36";
          } else {
            if (z < -260 && gy < 1) ctx.fillStyle = "#362054"; // violet sea
            else if (z > 200) ctx.fillStyle = "#6c5538"; // desert
            else if (x < -205) ctx.fillStyle = "#544638"; // tombs
            else ctx.fillStyle = "#4f4136";
          }
          ctx.fillRect(x + 380, z + 380, step, step);
        }
      }
      // Buildings footprints
      for (const f of w.mapFootprints) {
        ctx.save();
        ctx.translate(f.x + 380, f.z + 380);
        ctx.rotate(-f.yaw);
        const col = f.h > 20 ? (w.world === 0 ? "#b6a88c" : "#e4c184") : (w.world === 0 ? "#7e7465" : "#b99467");
        ctx.fillStyle = col;
        ctx.strokeStyle = "rgba(20,16,12,0.6)";
        ctx.lineWidth = 0.8;
        ctx.fillRect(-f.w / 2, -f.d / 2, f.w, f.d);
        ctx.strokeRect(-f.w / 2, -f.d / 2, f.w, f.d);
        ctx.restore();
      }
      this.bigMapStatic[w.world] = c;

      // Minimap base is just scaled big map
      this.minimapStatic[w.world] = c;
    }
  }

  // -------------------------------------------------------------------------
  // Action dispatch from data-act buttons
  // -------------------------------------------------------------------------
  private handleAction(act: string, btn: HTMLElement, ev?: Event): void {
    this.cb.sfx("uiClick");
    switch (act) {
      case "new-game": this.cb.onNewGame(); break;
      case "continue": if (!(btn as HTMLButtonElement).disabled) this.cb.onContinue(); break;
      case "resume": this.cb.onResume(); break;
      case "save-game": this.cb.onSave(); this.toast("进度已封存进书页（本地自动存档完成）", "gold"); break;
      case "return-title": this.cb.onReturnToTitle(); break;
      case "title-help": this.openModal("help", { fromTitle: true }); break;
      case "about": this.openModal("about"); break;
      case "open-help": this.openModal("help"); break;
      case "open-pause": this.cb.onOpenModal("pause"); break;
      case "open-codex": this.codexTab = 0; this.openModal("codex"); break;
      case "open-skills": this.openModal("skills"); break;
      case "open-map": this.mapTabWorld = (this.root.querySelector("#ba-mm-world-pip")?.textContent === "织" ? 1 : 0); this.openModal("map"); break;
      case "settings": this.openModal("settings"); break;
      case "close-modal": this.closeModal(); break;
      case "close-all": this.closeAllModals(); break;
      case "codex-tab": {
        this.codexTab = Number(btn.dataset.tab || 0);
        this.renderModal();
        break;
      }
      case "select-page": this.selectedPageId = Number(btn.dataset.id || 0); this.renderModal(); break;
      case "select-clipping": this.selectedClippingId = Number(btn.dataset.id || 0); this.renderModal(); break;
      case "select-button": this.selectedButtonId = Number(btn.dataset.id || 0); this.renderModal(); break;
      case "select-letter": this.selectedLetterIdx = Number(btn.dataset.idx || 0); this.renderModal(); break;
      case "track-contract": {
        const cid = Number(btn.dataset.cid || 0);
        this.closeAllModals();
        this.cb.onTrackContract(cid);
        break;
      }
      case "buy-shop": {
        const ok = this.cb.onBuyShop(btn.dataset.id || "");
        if (ok) this.cb.sfx("coin"); else this.toast("银扣不足或已达升级上限", "warn");
        this.renderModal();
        break;
      }
      case "unlock-skill": {
        const ok = this.cb.onUnlockSkill(btn.dataset.id || "");
        if (ok) this.cb.sfx("levelUp");
        this.renderModal();
        break;
      }
      case "tw-tab": {
        this.typewriterTab = (btn.dataset.tab as "menu" | "ending" | "shop") || "menu";
        this.cb.sfx("typing");
        this.renderModal();
        break;
      }
      case "bind-ending": {
        const eid = Number(btn.dataset.eid || 0);
        this.cb.onChooseEnding(eid);
        break;
      }
      case "open-ending-tab": this.typewriterTab = "ending"; this.openModal("typewriter"); break;
      case "respawn": this.cb.onRespawn(); break;
      case "continue-roam": this.cb.onContinueFreeRoam(); break;
      case "return-ending-picker": this.typewriterTab = "ending"; this.cb.onContinueFreeRoam(); this.openModal("typewriter"); break;
      case "dlg-choice": {
        const idx = Number(btn.dataset.idx || 0);
        const node = getDialogueNode(this.dialogueNodeKey);
        const ch = node.choices[idx];
        if (!ch) break;
        if (ch.effect) this.cb.onDialogueEffect(ch.effect);
        if (ch.close || !ch.next) {
          this.closeModal();
        } else {
          this.dialogueNodeKey = ch.next;
          this.renderModal();
          this.restartDialogueTyping();
        }
        break;
      }
      case "dlg-skip": this.dialogueShownChars = this.dialogueFullText.length; this.renderDialogueText(); break;
      case "palm-next": this.advancePalmPhase(); break;
      case "palm-skip-draw": this.completePalmPlayerTurn(); break;
      case "palm-close-all": {
        this.cb.onPalmComplete("maiden");
        this.closeModal();
        break;
      }
      case "map-world": {
        this.mapTabWorld = Number(btn.dataset.world || 0);
        this.mapSelectedViewpoint = null;
        this.renderModal();
        break;
      }
      case "map-clear-wp": this.cb.onClearWaypoint(); this.renderModal(); break;
      case "map-teleport": {
        if (this.mapSelectedViewpoint) {
          const ok = this.cb.onFastTravel(this.mapSelectedViewpoint);
          if (ok) this.closeAllModals();
          else this.toast("该鸟瞰点尚未同步。只有金色亮起的已同步鸟瞰点可以直接飞跃前往（也可点击设为路标后攀爬前往）。", "warn");
        }
        break;
      }
      case "setting-quality": {
        this.cb.onChangeSetting("quality", btn.dataset.q as QualityLevel);
        this.renderModal();
        break;
      }
      case "setting-toggle": {
        const key = btn.dataset.key as "muted" | "invertY" | "peaceful" | "showFps";
        const map: Record<string, boolean> = {
          muted: this.currentSettings.muted,
          invertY: this.currentSettings.invertY,
          peaceful: this.currentSettings.peaceful,
          showFps: this.currentSettings.showFps,
        };
        this.cb.onChangeSetting(key, !map[key]);
        this.currentSettings[key] = !map[key];
        this.renderModal();
        break;
      }
      default: break;
    }
    void ev;
  }

  currentSettings: SettingsData = { quality: "medium", sensitivity: 1, invertY: false, muted: false, volume: 0.7, peaceful: false, showFps: false };
  updateSettingsUi(s: SettingsData): void {
    this.currentSettings = { ...s };
  }
  bindSettingInputs(): void {
    const sens = this.elModalRoot.querySelector("#set-sens") as HTMLInputElement | null;
    const vol = this.elModalRoot.querySelector("#set-vol") as HTMLInputElement | null;
    sens?.addEventListener("input", () => {
      const v = Number(sens.value);
      const lbl = this.elModalRoot.querySelector("#set-sens-v");
      if (lbl) lbl.textContent = v.toFixed(2);
      this.cb.onChangeSetting("sensitivity", v);
    });
    vol?.addEventListener("input", () => {
      const v = Number(vol.value);
      const lbl = this.elModalRoot.querySelector("#set-vol-v");
      if (lbl) lbl.textContent = Math.round(v * 100) + "%";
      this.cb.onChangeSetting("volume", v);
    });
  }

  // -------------------------------------------------------------------------
  // Modal stack management
  // -------------------------------------------------------------------------
  isModalOpen(): boolean { return this.modalStack.length > 0; }
  currentModalType(): ModalType | null { return this.modalStack.length ? this.modalStack[this.modalStack.length - 1].type : null; }

  openModal(type: ModalType, payload?: unknown): void {
    // Avoid duplicate same-type on stack top
    const top = this.currentModalType();
    if (top !== type) {
      this.modalStack.push({ type, payload });
    } else {
      this.modalStack[this.modalStack.length - 1].payload = payload;
    }
    this.onModalOpened(type);
    this.cb.onModalStateChange(true, this.currentModalType());
  }

  replaceModal(type: ModalType, payload?: unknown): void {
    this.stopPalmLoop();
    if (this.modalStack.length) this.modalStack[this.modalStack.length - 1] = { type, payload };
    else this.modalStack.push({ type, payload });
    this.onModalOpened(type);
    this.cb.onModalStateChange(true, this.currentModalType());
  }

  closeModal(): void {
    if (!this.modalStack.length) return;
    const closed = this.modalStack.pop();
    this.stopPalmLoop();
    this.elModalRoot.innerHTML = "";
    if (this.modalStack.length) {
      const now = this.modalStack[this.modalStack.length - 1];
      this.onModalOpened(now.type, true);
      this.cb.onModalStateChange(true, now.type);
    } else {
      this.cb.onModalStateChange(false, null);
    }
    void closed;
  }

  closeAllModals(): void {
    this.modalStack = [];
    this.stopPalmLoop();
    this.elModalRoot.innerHTML = "";
    this.cb.onModalStateChange(false, null);
  }

  setPhaseUi(phase: string, hasSave: boolean): void {
    const cont = this.root.querySelector("#ba-continue-btn") as HTMLButtonElement | null;
    if (cont) {
      cont.disabled = !hasSave;
      cont.textContent = hasSave ? "续读上次书页 · Continue" : "暂无旧存档 · 请翻开新页";
    }
    if (phase === "title") {
      this.elTitle.classList.remove("hidden");
      this.elHud.classList.add("hidden");
      this.closeAllModalsSilently();
    } else {
      this.elTitle.classList.add("hidden");
      this.elHud.classList.remove("hidden");
    }
    if (phase === "gameover") {
      if (this.currentModalType() !== "gameover") {
        this.modalStack = [{ type: "gameover" }];
        this.renderModal();
        this.cb.onModalStateChange(true, "gameover");
      }
    }
  }

  private closeAllModalsSilently(): void {
    this.modalStack = [];
    this.stopPalmLoop();
    this.elModalRoot.innerHTML = "";
  }

  private onModalOpened(type: ModalType, isResume = false): void {
    if (type === "palm" && !isResume) {
      this.palmScriptIdx = Number((this.modalStack[this.modalStack.length - 1]?.payload as { scriptIdx?: number })?.scriptIdx ?? 0) % PALM_SCRIPTS.length;
      this.palmStepIdx = 0;
      this.palmPhase = "tracingShe";
      this.palmTraceT = 0;
      this.palmPlayerPath = [];
      this.palmCompletedStrokes = [];
    }
    if (type === "typewriter" && !isResume) {
      const payload = this.modalStack[this.modalStack.length - 1]?.payload as { tab?: "menu" | "ending" | "shop" } | undefined;
      this.typewriterTab = payload?.tab || "menu";
    }
    if (type === "map" && !isResume) {
      this.mapTabWorld = this.lastActiveWorld;
      this.mapSelectedViewpoint = null;
    }
    this.renderModal();
  }

  private lastActiveWorld = 0;

  // -------------------------------------------------------------------------
  // Render current top modal
  // -------------------------------------------------------------------------
  private renderModal(): void {
    const top = this.modalStack[this.modalStack.length - 1];
    if (!top) { this.elModalRoot.innerHTML = ""; return; }
    this.stopPalmLoop();
    switch (top.type) {
      case "help": this.elModalRoot.innerHTML = this.renderHelpModal(); break;
      case "pause": this.elModalRoot.innerHTML = this.renderPauseModal(); break;
      case "settings": this.elModalRoot.innerHTML = this.renderSettingsModal(); this.bindSettingInputs(); break;
      case "codex": this.elModalRoot.innerHTML = this.renderCodexModal(); break;
      case "map": this.elModalRoot.innerHTML = this.renderMapModal(); this.bindBigMapEvents(); break;
      case "dialogue": this.elModalRoot.innerHTML = this.renderDialogueModal(); this.restartDialogueTyping(); break;
      case "palm": this.elModalRoot.innerHTML = this.renderPalmModal(); this.bindPalmCanvas(); this.startPalmLoop(); break;
      case "typewriter": this.elModalRoot.innerHTML = this.renderTypewriterModal(top.payload as { save?: SaveData } | undefined); break;
      case "skills": this.elModalRoot.innerHTML = this.renderSkillsModal(top.payload as { save?: SaveData } | undefined); break;
      case "monologue": this.elModalRoot.innerHTML = this.renderMonologueModal(); break;
      case "gameover": this.elModalRoot.innerHTML = this.renderGameOverModal(top.payload as { save?: SaveData } | undefined); break;
      case "victory": this.elModalRoot.innerHTML = this.renderVictoryModal(); break;
      case "about": this.elModalRoot.innerHTML = this.renderAboutModal(); break;
      default: this.elModalRoot.innerHTML = ""; break;
    }
  }

  refreshModal(): void { if (this.modalStack.length) this.renderModal(); }

  private renderPauseModal(): string {
    return `<div class="modal-layer pause-layer" data-testid="pause-modal">
      <div class="modal-card pause-card">
        <div class="mc-kicker">书页暂合 · GAME PAUSED</div>
        <h2 class="mc-title">暂停 · 墨未干</h2>
        <p class="mc-sub">按 Esc 或点击「回到书页」继续自由行动。所有已收集线索与主线进度都已妥善保留。</p>
        <div class="pause-menu-list">
          <button class="ba-btn ba-btn-primary" data-act="resume" data-testid="btn-resume">回到书页 · 继续 <kbd>Esc</kbd></button>
          <button class="ba-btn" data-act="save-game">立即封存存档</button>
          <button class="ba-btn" data-act="open-codex">翻开卷宗图鉴（纽扣 / 小说 / 剪报）</button>
          <button class="ba-btn" data-act="open-skills">技能树与传承</button>
          <button class="ba-btn" data-act="settings">画面 · 声音 · 辅助设置</button>
          <button class="ba-btn" data-act="open-help">操作与跑酷刺杀指南</button>
          <button class="ba-btn ba-btn-ghost" data-act="return-title">合上书本 · 回到标题画面</button>
        </div>
      </div>
    </div>`;
  }

  private renderHelpModal(): string {
    return `<div class="modal-layer">
      <div class="modal-card wide-card">
        <button class="mc-close" data-act="close-modal">✕ 返回</button>
        <div class="mc-kicker">织梭与袖刃的技艺</div>
        <h2 class="mc-title">双相世界操作与机制指南</h2>
        ${this.isTouchMode ? `<div class="touch-help-banner"><b>触屏操作：</b>左下摇杆移动；右侧九键为跳翻 / 疾跑 / 攻击 / 互动 / 换相 / 灵视 / 防反 / 治疗 / 背尸；底部五个道具格可点选后按「攻击」使用；右上按钮可打开图鉴、技能、地图、帮助与暂停。</div>` : ""}
        <div class="help-grid">
          <div class="help-col">
            <h3>基础移动与镜头</h3>
            <table class="help-table">
              <tr><td><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></td><td>移动（W 朝镜头前方前进）</td></tr>
              <tr><td>左键/右键按住拖动</td><td>旋转视角 · 滚轮拉近拉远（或点画面锁定鼠标）</td></tr>
              <tr><td><kbd>Shift</kbd></td><td>疾跑 · 朝墙疾跑自动上墙攀爬</td></tr>
              <tr><td><kbd>Space</kbd></td><td>跳跃 · 朝矮栏翻越 · 对高墙抓墙攀爬 · 空中开织毯滑翔 / 俯冲</td></tr>
              <tr><td><kbd>Shift</kbd>+<kbd>Space</kbd></td><td>高处直接施展<strong>信仰之跃</strong>（落入草车草堆）</td></tr>
              <tr><td><kbd>C</kbd></td><td>蹲行切换 / 离开草车藏身处 / 攀爬时松手</td></tr>
            </table>
            <h3>攀爬与藏身处细节</h3>
            <p class="help-p">贴墙按 <kbd>W</kbd>/<kbd>S</kbd> 上下爬，<kbd>A</kbd>/<kbd>D</kbd> 横移。爬到墙顶会自动<strong>翻越上顶</strong>。攀爬中按 <kbd>Space</kbd> 蹬墙跃出。高处跳下前找金边草车/洗衣车，可稳稳落入藏身并躲开追捕。</p>
          </div>
          <div class="help-col">
            <h3>刺杀、防反与工具</h3>
            <table class="help-table">
              <tr><td><kbd>E</kbd></td><td>互动 / 背后潜行刺杀 / 草车刺杀 / 空中刺杀 / 同步 / 开锁</td></tr>
              <tr><td>左键 / <kbd>J</kbd></td><td>使用当前工具（默认袖刃 3 段连击）</td></tr>
              <tr><td>右键短按 / <kbd>K</kbd></td><td><strong>白羽防反</strong>：敌人头顶红闪将出手时按下，一击反杀！</td></tr>
              <tr><td><kbd>1</kbd>–<kbd>5</kbd></td><td>1 袖刃 · 2 骨扣镖 · 3 声诱锡包 · 4 银盐相机 · 5 墨烟弹</td></tr>
              <tr><td><kbd>F</kbd></td><td>吹口哨，把附近守卫引到身边暗处</td></tr>
              <tr><td><kbd>V</kbd></td><td><strong>灵视 / 盲感声呐</strong>：金色声波扩散，穿墙透视敌人、契约目标、线索与宝箱</td></tr>
              <tr><td><kbd>Q</kbd></td><td><strong>翻页换相</strong>：在现实港城少女艾丽丝与织书相盲刺客之间切换（身份、建筑、敌人随之换相）</td></tr>
              <tr><td><kbd>G</kbd> / <kbd>X</kbd> / <kbd>L</kbd></td><td>草药膏回血 / 软锁最近敌人 / 手电开关</td></tr>
              <tr><td><kbd>R</kbd></td><td>背起/放下尸体（靠近草车按 R 藏尸入车）</td></tr>
            </table>
          </div>
          <div class="help-col">
            <h3>菜单与文学收集</h3>
            <table class="help-table">
              <tr><td><kbd>I</kbd> / <kbd>Tab</kbd></td><td>烫金卷宗图鉴（7 页）</td></tr>
              <tr><td><kbd>B</kbd></td><td>技能树（暗影 / 跑酷 / 猎杀 15 技能）</td></tr>
              <tr><td><kbd>M</kbd></td><td>双相大地图 · 点选设路标或鸟瞰传送</td></tr>
              <tr><td><kbd>P</kbd> / <kbd>Esc</kbd></td><td>暂停菜单</td></tr>
            </table>
            <h3>五大核心循环</h3>
            <ul class="help-ul">
              <li><strong>同步鸟瞰</strong>：寻找高处白旗金鹰雕像（共 12 座），靠近按 E 同步，解锁大地图瞬间飞跃！</li>
              <li><strong>契约暗杀</strong>：按 V 查看金色契约目标，也可在图鉴「契约」页追踪。刺杀后聆听他的「记忆白页独白」。</li>
              <li><strong>掌心写字</strong>：靠近白纱祭女按 E，看她指尖画纹，再亲手在她掌心描画回应。</li>
              <li><strong>打字机装订</strong>：找绿色台灯打字机或 Zycron 织梭圣所按 E，购买补给、学技能、最终装订 5 种结局。</li>
              <li><strong>隐藏真结局</strong>：集齐 <strong>≥8 处制高点同步</strong> 且拥有 <strong>≥12 页手稿残页</strong>，在打字机解锁「折页之间·左手与右手」。</li>
            </ul>
          </div>
        </div>
        <div class="disclaimer-bar">${esc(DISCLAIMER_TEXT)}</div>
      </div>
    </div>`;
  }

  private renderSettingsModal(): string {
    const s = this.currentSettings;
    const qBtn = (q: QualityLevel, label: string, desc: string) => `<button class="quality-opt ${s.quality === q ? "active" : ""}" data-act="setting-quality" data-q="${q}"><b>${label}</b><span>${desc}</span></button>`;
    return `<div class="modal-layer">
      <div class="modal-card">
        <button class="mc-close" data-act="close-modal">✕ 返回</button>
        <div class="mc-kicker">镜头与声场调校</div>
        <h2 class="mc-title">设置</h2>
        <div class="settings-list">
          <div class="set-row"><label>画面品质</label><div class="quality-row">
            ${qBtn("low", "流畅", "无阴影/低像素比 · 适合集显与旧电脑")}
            ${qBtn("medium", "均衡", "实时阴影 + MSAA 抗锯齿 · 推荐")}
            ${qBtn("high", "电影", "泛光后处理 + 2048 阴影 · 更高视距")}
          </div></div>
          <div class="set-row"><label>鼠标灵敏度 <b id="set-sens-v">${s.sensitivity.toFixed(2)}</b></label><input id="set-sens" type="range" min="0.3" max="2.5" step="0.05" value="${s.sensitivity}"/></div>
          <div class="set-row"><label>主音量 <b id="set-vol-v">${Math.round(s.volume * 100)}%</b></label><input id="set-vol" type="range" min="0" max="1" step="0.05" value="${s.volume}"/></div>
          <div class="set-row toggle-row"><label>静音</label><button class="ba-btn" data-act="setting-toggle" data-key="muted">${s.muted ? "已静音（点击开启声音）" : "声音开启中"}</button></div>
          <div class="set-row toggle-row"><label>反转鼠标纵轴 Y</label><button class="ba-btn" data-act="setting-toggle" data-key="invertY">${s.invertY ? "已反转" : "标准"}</button></div>
          <div class="set-row toggle-row"><label>剧情漫游模式（敌人视距缩短 40%，受到伤害减半）</label><button class="ba-btn" data-act="setting-toggle" data-key="peaceful">${s.peaceful ? "已开启" : "已关闭"}</button></div>
          <div class="set-row toggle-row"><label>显示 FPS 与渲染统计</label><button class="ba-btn" data-act="setting-toggle" data-key="showFps">${s.showFps ? "显示中" : "隐藏"}</button></div>
        </div>
      </div>
    </div>`;
  }

  private renderCodexModal(): string {
    const tabs = ["纽扣标本", "连载小说", "剪报档案", "人物图谱", "契约骨牌", "五重结局", "相册与书信"];
    const tabBar = `<div class="codex-tabs">${tabs.map((t, i) => `<button class="ct-btn ${this.codexTab === i ? "active" : ""}" data-act="codex-tab" data-tab="${i}">${t}</button>`).join("")}</div>`;
    let body = "";
    const save = this.latestSave;
    if (!save) {
      body = `<p class="mc-sub">进入游戏后即可在此查阅你的收集与文学档案。</p>`;
    } else {
      switch (this.codexTab) {
        case 0: body = this.codexButtonsHtml(save); break;
        case 1: body = this.codexNovelHtml(save); break;
        case 2: body = this.codexClippingsHtml(save); break;
        case 3: body = this.codexPeopleHtml(); break;
        case 4: body = this.codexContractsHtml(save); break;
        case 5: body = this.codexEndingsHtml(save); break;
        case 6: body = this.codexPhotosLettersHtml(save); break;
      }
    }
    return `<div class="modal-layer">
      <div class="modal-card codex-card">
        <button class="mc-close" data-act="close-modal">✕ 收起卷宗 <kbd>I</kbd></button>
        <div class="mc-kicker">切斯家族与萨基尔-诺恩档案</div>
        <h2 class="mc-title">烫金卷宗 · 双相之书</h2>
        ${tabBar}
        <div class="codex-body">${body}</div>
      </div>
    </div>`;
  }

  latestSave: SaveData | null = null;
  setSaveRef(save: SaveData): void { this.latestSave = save; }

  private codexButtonsHtml(save: SaveData): string {
    const b = BUTTON_SPECIMENS[this.selectedButtonId] || BUTTON_SPECIMENS[0];
    const owned = save.buttonsOwned.includes(this.selectedButtonId);
    return `<div class="codex-split">
      <div class="codex-list grid-list">
        ${BUTTON_SPECIMENS.map((item) => {
          const has = save.buttonsOwned.includes(item.id);
          return `<button class="spec-item ${this.selectedButtonId === item.id ? "active" : ""} ${has ? "" : "locked"}" data-act="select-button" data-id="${item.id}">
            ${has ? buttonSvgHtml(item.id, 46) : buttonSvgHtml(item.id, 46) + `<span class="lock-veil">?</span>`}
            <span class="spec-num">#${item.id + 1}</span>
          </button>`;
        }).join("")}
      </div>
      <div class="codex-detail parchment-panel">
        <div class="spec-hero">${buttonSvgHtml(b.id, 132)}</div>
        <h3>${owned ? esc(b.name) : "未寻获的纽扣 · 第 " + (b.id + 1) + " 号"}</h3>
        <div class="spec-meta">${owned ? `${esc(b.nameEn)} · ${esc(b.material)} · ${esc(b.era)} 年` : "材质与年代未鉴定（探索双世界寻找旋转发光纽扣）"}</div>
        <div class="gold-divider"></div>
        <p class="prose">${owned ? esc(b.story) : "这枚扣位目前空着。切斯纽扣厂的学徒都记得：每一颗扣子的孔距里，都藏着缝它的人想说的一句话。按住 V 开启灵视，附近未收集的纽扣会以青色晶影显现。"}</p>
        <div class="codex-count-note">已收集纽扣标本：${save.buttonsOwned.length} / 24</div>
      </div>
    </div>`;
  }

  private codexNovelHtml(save: SaveData): string {
    const p = MANUSCRIPT_PAGES[this.selectedPageId] || MANUSCRIPT_PAGES[0];
    const owned = save.pagesOwned.includes(p.id);
    const chIdx = p.chapter;
    return `<div class="novel-layout">
      <div class="novel-toc">
        ${NOVEL_CHAPTERS.map((ct, ci) => {
          const pages = MANUSCRIPT_PAGES.filter((pg) => pg.chapter === ci);
          return `<div class="toc-chap">
            <div class="toc-chap-title">${esc(ct)}</div>
            <div class="toc-pages">${pages.map((pg) => {
              const has = save.pagesOwned.includes(pg.id);
              return `<button class="pg-chip ${this.selectedPageId === pg.id ? "active" : ""} ${has ? "" : "locked"}" data-act="select-page" data-id="${pg.id}" title="第 ${pg.id + 1} 页：${esc(pg.title)}">${pg.id + 1}${has ? "" : "·"}</button>`;
            }).join("")}</div>
          </div>`;
        }).join("")}
        <div class="toc-legend">数字亮起 = 已寻获残页 · 带 · = 散落双世界待寻</div>
      </div>
      <div class="codex-detail parchment-panel manuscript-page-view">
        <div class="mp-chap">${esc(p.chapterTitle)} · 第 ${p.id + 1} 页</div>
        <h3 class="mp-title">${owned ? "「" + esc(p.title) + "」" : `残页 ${p.id + 1} · 墨字尚未归拢`}</h3>
        <div class="mp-ink-swatch"></div>
        ${owned
          ? `<p class="prose novel-body">${esc(p.body)}</p><div class="margin-note">${esc(p.marginNote)}</div>`
          : `<p class="prose locked-hint">这一页还散落在 ${p.id % 2 === 0 ? "现实港城的屋脊、后巷或河岸" : "齐克隆织书相的神塔、织坊或紫海船坞"}。<br/><br/>主线前 3 页已在开篇赠予你；其余 33 页化作红蜡封口的浮动手稿，散落在屋顶、桥梁、船甲板与祭坛边。<br/>按 <kbd>V</kbd> 灵视可让 95 米内的残页发出青色晶光。<br/><br/><i>（本章第 ${chIdx + 1} 章进度：${MANUSCRIPT_PAGES.filter((x) => x.chapter === chIdx && save.pagesOwned.includes(x.id)).length} / 6 页）</i></p>`}
        <div class="novel-foot-nav">
          <button class="ba-btn ba-btn-sm" id="np-prev" data-act="select-page" data-id="${Math.max(0, p.id - 1)}" ${p.id === 0 ? "disabled" : ""}>← 上一页</button>
          <span class="codex-count-note">连载进度 ${save.pagesOwned.length} / 36 页</span>
          <button class="ba-btn ba-btn-sm" data-act="select-page" data-id="${Math.min(35, p.id + 1)}" ${p.id === 35 ? "disabled" : ""}>下一页 →</button>
        </div>
      </div>
    </div>`;
  }

  private codexClippingsHtml(save: SaveData): string {
    const c = CLIPPINGS[this.selectedClippingId] || CLIPPINGS[0];
    const owned = save.clippingsOwned.includes(c.id);
    return `<div class="codex-split">
      <div class="codex-list">
        ${CLIPPINGS.map((cl) => {
          const has = save.clippingsOwned.includes(cl.id);
          return `<button class="list-row ${this.selectedClippingId === cl.id ? "active" : ""} ${has ? "" : "muted"}" data-act="select-clipping" data-id="${cl.id}">
            <b>${has ? esc(cl.headline.slice(0, 22)) : `剪报第 ${cl.id + 1} 号 · 未收集`}</b>
            <span>${has ? esc(cl.paper) + " · " + esc(cl.date) : "（未寻获的报纸剪片）"}</span>
          </button>`;
        }).join("")}
      </div>
      <div class="codex-detail newspaper-page">
        <div class="np-banner">${owned ? esc(c.paper) : "港城旧报合订残片（虚构报纸）"}</div>
        <div class="np-meta">${owned ? `${esc(c.date)} · ${esc(c.section)}` : "夹页" } · 本作原创虚构剪报，非原著剪报</div>
        <h3 class="np-headline">${owned ? esc(c.headline) : "头条被茶渍与雨水洇开了"}</h3>
        <div class="np-columns"><p>${owned ? esc(c.body) : "这张旧剪报还没有被你找到。去圣克莱尔街的布告栏、警察岗亭、报社后院与北岭门房附近转转——也可按 V 灵视搜寻。"}</p></div>
        ${owned ? `<div class="np-footnote">✒ 私人对照批注（非公开叙事）：${esc(c.footnote)}</div>` : ""}
        <div class="codex-count-note">已收集剪报：${save.clippingsOwned.length} / 18</div>
      </div>
    </div>`;
  }

  private codexPeopleHtml(): string {
    const cards = [
      { img: ART.iris, name: "艾丽丝·切斯（青年）", role: "现实相可操作主角 · 1916 年生", text: "切斯纽扣厂主的女儿。十八岁被家族推向与理查德·格里芬的婚约，以保护厂子与工人。她一生都在替别人端盘子、保守体面，直到重新拿起笔和袖刃。按 Q 她将与笔下人物互换相态。" },
      { img: ART.assassin, name: "盲刺客 · 「盲梭」", role: "织书相可操作主角 · 齐克隆行会刺客", text: "童年织毯致盲的织工，后被盲梭行会收留。黑布蒙眼，听觉与触觉就是刀。小说里受雇刺杀失舌祭女，却为她在神庙与狼群之间翻出了另一条路。" },
      { img: ART.laura, name: "劳拉·切斯", role: "妹妹 · 练习本的主人 · 1945 年五月", text: "始终随身带着练习本、喜欢给故事起名字的姑娘。家族对外说她「精神脆弱需要静养」。1945 年 5 月 18 日，她戴着白手套驾车穿过修桥路障坠河。" },
      { img: ART.alex, name: "亚历克斯·托马斯", role: "工会组织者 · 科幻连载作者 · 1944 年于欧洲", text: "1934 年罢工与纽扣厂失火后藏在阿维隆马车房阁楼。他把未竟的外星城邦故事口授给来送饭的年轻姑娘们，也在紧急联络人那一栏填下了一个已婚女人的名字。" },
      { img: ART.maiden, name: "白纱祭女", role: "Zycron 神庙的失舌祭品 · 无名者", text: "神庙割去了她的舌头，说神祇只收无声的献祭。她无法呼喊，却在盲刺客掌心写下织工的回纹。她是这套层里最沉默、也最坚决的人。" },
      { img: ART.reenie, name: "雷妮 · 与女儿迈拉", role: "切斯家管家与她的继承人", text: "雷妮（图中人物）看着姐妹俩长大，熬的热汤永远准时。多年后她的女儿迈拉在圣克莱尔街开着杂货铺，继续替那些不肯开口的人保管消息和秘密。" },
      { img: ART.regent, name: "白冠执政官（原创反派）", role: "萨基尔-诺恩大神塔之主", text: "本作原创的织书相 Boss。他信奉「只要祭坛的火不熄，城外黑帆就不会来」，把神庙、贡税与献祭名册编成了一部只许服从的经。" },
      { img: ART.iris, name: "理查德·格里芬 与 温妮弗雷德", role: "纺织工业家与他的妹妹（小说中的人物）", text: "一个在董事会上把婚姻、工厂与女孩子的前途一并记账，一个在下人看不见的地方替兄长打理「见不得光的病历」。他们不出现在街头的油画肖像里，却刻在每一张收购契约的背面。" },
    ];
    return `<div class="people-grid">${cards.map((c) => `
      <div class="person-card">
        <img src="${c.img}" alt="${esc(c.name)}"/>
        <div class="person-info"><h4>${esc(c.name)}</h4><div class="person-role">${esc(c.role)}</div><p>${esc(c.text)}</p></div>
      </div>`).join("")}</div>`;
  }

  private codexContractsHtml(save: SaveData): string {
    return `<div class="contracts-grid">
      ${CONTRACTS.map((ct) => {
        const done = save.completedContracts.includes(ct.id);
        return `<div class="contract-card ${done ? "done" : ""}">
          <div class="cc-top"><span class="cc-id">骨牌 #${ct.id + 1}</span><span class="cc-world">${ct.world === 0 ? "现实相" : "织书相"}</span>${done ? `<span class="cc-stamp">已清偿</span>` : ""}</div>
          <h4>${esc(ct.title)} · ${esc(ct.name)}</h4>
          <div class="cc-area">📍 ${esc(ct.areaName)}（${ct.x.toFixed(0)}, ${ct.z.toFixed(0)}） · 赏金 ${ct.rewardCoins} 银扣</div>
          <p><b>罪状：</b>${esc(ct.crime)}</p>
          <p class="cc-bg">${esc(ct.background)}</p>
          <div class="cc-actions">
            ${done
              ? `<button class="ba-btn ba-btn-sm" data-act="track-contract" data-cid="${ct.id}">查看事迹（已在图鉴记录）</button>`
              : `<button class="ba-btn ba-btn-primary ba-btn-sm" data-act="track-contract" data-cid="${ct.id}" data-testid="track-contract-${ct.id}">标记追踪（设为路标）</button>`}
          </div>
        </div>`;
      }).join("")}
      <div class="contract-card boss-card">
        <div class="cc-top"><span class="cc-id">主线终局目标</span><span class="cc-world">织书相</span></div>
        <h4>白冠执政官</h4>
        <div class="cc-area">📍 大神塔之巅第四平台（0, -105，高 50m）</div>
        <p><b>罪状：</b>在小说里，神庙为了维持信仰租金而签下少女的死契；他相信只要献祭不熄，谎言就不会坍塌。</p>
        <button class="ba-btn ba-btn-sm" data-act="close-modal">前往大神塔南面的四段折返台阶或自由攀爬登顶</button>
      </div>
    </div>`;
  }

  private codexEndingsHtml(save: SaveData, pickerMode = false): string {
    return `<div class="endings-grid ${pickerMode ? "picker" : ""}">
      ${ENDINGS.map((e) => {
        const unlocked = save.endingsUnlocked.includes(e.id);
        const isSecret = e.id === 4;
        const condOk = save.synchronized.length >= 8 && save.pagesOwned.length >= 12;
        const canPick = !isSecret || condOk;
        return `<div class="ending-card ${unlocked ? "unlocked" : ""}" style="--ecolor:${e.color}">
          <div class="ec-num">结局 ${["壹", "贰", "叁", "肆", "伍"][e.id]} ${unlocked ? "· 已解锁" : "· 尚未装订"}</div>
          <h4>${esc(e.title)}</h4>
          <div class="ec-en">${esc(e.titleEn)}</div>
          <div class="ec-sub">${esc(e.subtitle)}</div>
          ${unlocked || pickerMode ? `<div class="ec-poem">${e.poem.map((l) => `<div>${esc(l)}</div>`).join("")}</div>` : `<div class="ec-poem dim">诗行尚未显现，等你亲手装订。</div>`}
          ${isSecret ? `<div class="ec-cond ${condOk ? "ok" : ""}">真结局条件：同步制高点 ${save.synchronized.length}/8 · 手稿残页 ${save.pagesOwned.length}/12 ${condOk ? "✓ 已满足" : "（未满足时可先选其他结局）"}</div>` : `<div class="ec-cond">随时可以在打字机前装订此结局</div>`}
          ${pickerMode ? `<button class="ba-btn ${canPick ? "ba-btn-primary" : ""} ba-btn-sm" data-act="bind-ending" data-eid="${e.id}" data-testid="bind-ending-${e.id}">装订「${esc(e.title)}」并翻到最后一页</button>` : ""}
        </div>`;
      }).join("")}
    </div>`;
  }

  private codexPhotosLettersHtml(save: SaveData): string {
    const unlockedLetters = SABRINA_LETTERS.filter((l) => l.chapter <= save.mainChapter || save.mainDone);
    const selLetter = unlockedLetters[Math.min(this.selectedLetterIdx, Math.max(0, unlockedLetters.length - 1))];
    return `<div class="photo-letter-wrap">
      <h3 class="sub-h">银盐宝丽来相册（${save.photos.length} 张 · 按 4 装备相机左键拍摄）</h3>
      ${save.photos.length === 0 ? `<p class="mc-sub">相册还是空的。装备相机（按 4）把镜头对准教堂钟楼、阿维隆庄园、大桥路障、齐克隆大神塔或双月紫海按下快门吧。</p>` : `
        <div class="polaroid-wall">${save.photos.map((p) => `
          <div class="polaroid"><img src="${p.dataUrl}" alt="${esc(p.label)}"/><div class="pol-caption">${esc(p.label)}</div><div class="pol-meta">${p.world === 0 ? "现实相" : "织书相"}</div></div>
        `).join("")}</div>`}
      <div class="gold-divider"></div>
      <h3 class="sub-h">老年艾丽丝写给孙女萨布丽娜的信（随主线推进逐封解封）</h3>
      <div class="codex-split letters-split">
        <div class="codex-list">
          ${SABRINA_LETTERS.map((l, i) => {
            const unlocked = i < unlockedLetters.length;
            return `<button class="list-row ${this.selectedLetterIdx === i && unlocked ? "active" : ""} ${unlocked ? "" : "muted"}" ${unlocked ? `data-act="select-letter" data-idx="${i}"` : "disabled"}>
              <b>${unlocked ? esc(l.title) : `第 ${i + 1} 封（完成更多主线后拆阅）`}</b><span>${unlocked ? esc(l.date) : "尚未落笔"}</span>
            </button>`;
          }).join("")}
        </div>
        <div class="codex-detail parchment-panel letter-paper">
          ${selLetter ? `<div class="mp-chap">${esc(selLetter.date)}</div><h3>${esc(selLetter.title)}</h3>${selLetter.text.split("\n").map((p) => `<p class="prose">${esc(p)}</p>`).join("")}` : ""}
        </div>
      </div>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // Big Map modal
  // -------------------------------------------------------------------------
  private renderMapModal(): string {
    const w = this.mapTabWorld;
    const wp = this.currentWaypoint;
    return `<div class="modal-layer">
      <div class="modal-card wide-card map-card">
        <button class="mc-close" data-act="close-modal">✕ 收起地图 <kbd>M</kbd></button>
        <div class="mc-kicker">双相舆图 · 自由标注与鸟瞰飞跃</div>
        <h2 class="mc-title">${w === 0 ? "现实相 · 波特蒂科纳加与北岭" : "织书相 · 齐克隆星萨基尔-诺恩"}</h2>
        <div class="map-layout">
          <div class="bigmap-wrap"><canvas id="ba-bigmap" width="660" height="660" class="map-canvas" data-testid="big-map-canvas"></canvas></div>
          <div class="map-side">
            <div class="map-world-tabs">
              <button class="ba-btn ba-btn-sm ${w === 0 ? "ba-btn-primary" : ""}" data-act="map-world" data-world="0">现实相地图</button>
              <button class="ba-btn ba-btn-sm ${w === 1 ? "ba-btn-primary" : ""}" data-act="map-world" data-world="1">织书相地图</button>
            </div>
            <div class="map-legend">
              <div><i class="lg lg-player"></i>你的位置（当前所在相）</div>
              <div><i class="lg lg-quest"></i>主线目标位置（金菱）</div>
              <div><i class="lg lg-view"></i>鸟瞰同步点（白羽，已同步变金色可飞跃）</div>
              <div><i class="lg lg-contract"></i>契约目标（红菱）/ 剧情人物（青星）</div>
              <div><i class="lg lg-wp"></i>自定义路标（青色方钉 · 全图实时追踪）</div>
            </div>
            <p class="help-p">点击地图任意位置：<strong>设为路标</strong>（若点在鸟瞰白羽图标上则选中该鸟瞰点）。已同步的鸟瞰点可以直接点击「飞跃至所选鸟瞰点」瞬间抵达（自动切到对应相）。</p>
            <div id="ba-map-sel-info" class="map-sel-info">${this.mapSelectedViewpoint ? "已选中鸟瞰点：" + esc(this.mapSelectedViewpoint) : "点击鸟瞰图标或地图上的点进行选择"}</div>
            <div class="map-side-btns">
              <button class="ba-btn ba-btn-primary ba-btn-sm" data-act="map-teleport" data-testid="map-fast-travel" ${this.mapSelectedViewpoint ? "" : "disabled"}>飞跃至所选已同步鸟瞰点</button>
              <button class="ba-btn ba-btn-sm" data-act="map-clear-wp" ${wp ? "" : "disabled"}>清除自定义路标</button>
            </div>
            <div class="map-stats-mini">
              <div>当前相：<b>${this.lastActiveWorld === 0 ? "现实相" : "织书相"}</b></div>
              <div>已同步制高点：<b>${this.latestSave ? this.latestSave.synchronized.length : 0} / 12</b></div>
              <div>已解放囚笼：<b>${this.latestSave ? this.latestSave.freedCages.length : 0}</b> · 已清偿契约：<b>${this.latestSave ? this.latestSave.completedContracts.length : 0} / 12</b></div>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }

  currentWaypoint: { x: number; z: number; world: number } | null = null;
  private mapDynamic: { player?: { x: number; z: number; world: number }; viewpoints: { id: string; name: string; x: number; z: number; world: number; done: boolean }[]; contracts: { x: number; z: number; world: number; name: string }[]; npcs: { x: number; z: number; world: number }[] } = { viewpoints: [], contracts: [], npcs: [] };

  setMapMarkers(info: { player?: { x: number; z: number; world: number }; viewpoints: { id: string; name: string; x: number; z: number; world: number; done: boolean }[]; contracts: { x: number; z: number; world: number; name: string }[]; npcs: { x: number; z: number; world: number }[] }): void {
    this.mapDynamic = info;
    if (this.currentModalType() === "map") this.drawBigMap();
  }

  private bindBigMapEvents(): void {
    this.mapModalCanvas = this.elModalRoot.querySelector("#ba-bigmap") as HTMLCanvasElement | null;
    this.drawBigMap();
    if (!this.mapModalCanvas) return;
    this.mapModalCanvas.addEventListener("click", (e) => {
      const rect = this.mapModalCanvas!.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * 760 - 380;
      const mz = ((e.clientY - rect.top) / rect.height) * 660 - 330;
      // Check if clicked near a viewpoint icon on this map tab
      let nearVp: { id: string; x: number; z: number } | null = null;
      for (const vp of this.mapDynamic.viewpoints) {
        if (vp.world !== this.mapTabWorld) continue;
        const sx = vp.x, sz = vp.z * (660 / 760);
        if (Math.hypot(sx - mx, sz - mz) < 11) { nearVp = { id: vp.id, x: vp.x, z: vp.z }; break; }
      }
      if (nearVp) {
        this.mapSelectedViewpoint = nearVp.id;
        this.cb.onSetWaypoint(nearVp.x, nearVp.z, this.mapTabWorld);
      } else {
        this.mapSelectedViewpoint = null;
        // Convert canvas click back to world z (inverse of scale)
        const wz = mz / (660 / 760);
        this.cb.onSetWaypoint(Math.max(-368, Math.min(368, mx)), Math.max(-368, Math.min(368, wz)), this.mapTabWorld);
      }
      this.renderModal();
    });
  }

  private drawBigMap(): void {
    const cv = this.mapModalCanvas;
    const src = this.bigMapStatic[this.mapTabWorld];
    if (!cv || !src) return;
    const ctx = cv.getContext("2d")!;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(src, 0, 0, cv.width, cv.height);
    const sx = (wx: number) => (wx + 380) * (cv.width / 760);
    const sz = (wz: number) => (wz + 380) * (cv.height / 760);

    // Region labels
    const world = this.staticWorlds[this.mapTabWorld];
    if (world) {
      ctx.font = "bold 13px serif";
      ctx.textAlign = "center";
      for (const r of world.regions) {
        ctx.fillStyle = "rgba(15,12,10,0.65)";
        ctx.fillText(r.name, sx(r.x) + 1, sz(r.z) + 1);
        ctx.fillStyle = "#f2e2b8";
        ctx.fillText(r.name, sx(r.x), sz(r.z));
      }
    }

    // Contracts
    for (const c of this.mapDynamic.contracts) {
      if (c.world !== this.mapTabWorld) continue;
      ctx.save();
      ctx.translate(sx(c.x), sz(c.z));
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#e44848";
      ctx.fillRect(-4.5, -4.5, 9, 9);
      ctx.restore();
    }
    // Story NPCs
    for (const n of this.mapDynamic.npcs) {
      if (n.world !== this.mapTabWorld) continue;
      ctx.fillStyle = "#5cd6d0";
      ctx.beginPath(); ctx.arc(sx(n.x), sz(n.z), 3.6, 0, Math.PI * 2); ctx.fill();
    }
    // Viewpoints
    for (const vp of this.mapDynamic.viewpoints) {
      if (vp.world !== this.mapTabWorld) continue;
      const x = sx(vp.x), y = sz(vp.z);
      const isSel = this.mapSelectedViewpoint === vp.id;
      if (isSel) {
        ctx.strokeStyle = "#fff6c8";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = vp.done ? "#f3c85b" : "#ffffff";
      ctx.strokeStyle = "#1b1712";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y - 8); ctx.lineTo(x + 6, y + 5); ctx.lineTo(x, y + 2); ctx.lineTo(x - 6, y + 5); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    // Waypoint
    if (this.currentWaypoint && this.currentWaypoint.world === this.mapTabWorld) {
      const x = sx(this.currentWaypoint.x), y = sz(this.currentWaypoint.z);
      ctx.strokeStyle = "#5ce8ff";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#5ce8ff"; ctx.fillRect(x - 3, y - 3, 6, 6);
    }
    // Player
    const pl = this.mapDynamic.player;
    if (pl && pl.world === this.mapTabWorld) {
      ctx.save();
      ctx.translate(sx(pl.x), sz(pl.z));
      ctx.fillStyle = "#7ef29b";
      ctx.strokeStyle = "#0e1f12";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  // -------------------------------------------------------------------------
  // Dialogue modal (oil portrait + typewriter text + choices)
  // -------------------------------------------------------------------------
  showDialogue(tag: string, nodeKey: string): void {
    this.dialogueTag = tag;
    this.dialogueNodeKey = nodeKey;
    this.cb.onDialogueTalkCredit(tag);
    this.openModal("dialogue", { tag, nodeKey });
  }

  private renderDialogueModal(): string {
    const node: DialogueNode = getDialogueNode(this.dialogueNodeKey);
    this.dialogueFullText = node.text;
    this.dialogueShownChars = 0;
    return `<div class="modal-layer dialogue-layer" data-testid="dialogue-modal">
      <div class="dialogue-card">
        <div class="dlg-portrait-frame">
          <img src="${node.portrait}" alt="${esc(node.speaker)}" class="dlg-portrait"/>
          <div class="dlg-portrait-caption">${this.dialogueTag === "maiden" ? "无声者的掌心" : "双相卷宗人物志"}</div>
        </div>
        <div class="dlg-body">
          <div class="dlg-speaker-row"><h3 class="dlg-speaker">${esc(node.speaker)}</h3><span class="dlg-role">${esc(node.role)}</span></div>
          <p id="ba-dlg-text" class="dlg-text"></p>
          <div class="dlg-choices" id="ba-dlg-choices" style="opacity:0.25;pointer-events:none">
            ${node.choices.map((ch, i) => `<button class="ba-btn dlg-choice-btn" data-act="dlg-choice" data-idx="${i}"><span>${esc(ch.label)}</span><kbd>${i + 1}</kbd></button>`).join("")}
          </div>
          <div class="dlg-foot">
            <button class="ba-btn ba-btn-ghost ba-btn-sm" data-act="dlg-skip">跳过打字显示</button>
            <button class="ba-btn ba-btn-ghost ba-btn-sm" data-act="close-modal">结束交谈 <kbd>Esc</kbd></button>
          </div>
        </div>
      </div>
    </div>`;
  }

  private restartDialogueTyping(): void {
    const node = getDialogueNode(this.dialogueNodeKey);
    this.dialogueFullText = node.text;
    this.dialogueShownChars = 0;
    this.dialogueTimer = 0;
    this.renderDialogueText();
  }

  private renderDialogueText(): void {
    const el = this.elModalRoot.querySelector("#ba-dlg-text");
    if (!el) return;
    el.textContent = this.dialogueFullText.slice(0, Math.floor(this.dialogueShownChars));
    const done = this.dialogueShownChars >= this.dialogueFullText.length;
    const ch = this.elModalRoot.querySelector("#ba-dlg-choices") as HTMLElement | null;
    if (ch) {
      ch.style.opacity = done ? "1" : "0.25";
      ch.style.pointerEvents = done ? "auto" : "none";
    }
  }

  getDialogueChoiceCount(): number {
    return getDialogueNode(this.dialogueNodeKey).choices.length;
  }
  triggerDialogueChoice(idx: number): void {
    const node = getDialogueNode(this.dialogueNodeKey);
    const ch = node.choices[idx];
    if (!ch) return;
    this.dialogueShownChars = this.dialogueFullText.length;
    this.renderDialogueText();
    if (ch.effect) this.cb.onDialogueEffect(ch.effect);
    if (ch.close || !ch.next) this.closeModal();
    else {
      this.dialogueNodeKey = ch.next;
      this.renderModal();
    }
  }

  // -------------------------------------------------------------------------
  // Palm-writing modal with interactive tracing canvas
  // -------------------------------------------------------------------------
  openPalm(scriptIdx: number): void {
    this.openModal("palm", { scriptIdx });
  }

  private currentPalmScript() {
    return PALM_SCRIPTS[this.palmScriptIdx % PALM_SCRIPTS.length];
  }

  private renderPalmModal(): string {
    const steps = this.currentPalmScript();
    const step = steps[this.palmStepIdx];
    let leftHtml = "";
    if (this.palmPhase === "tracingShe") {
      leftHtml = `
        <div class="palm-phase-tag">第 ${this.palmStepIdx + 1} / ${steps.length} 笔 · 她在写</div>
        <h3>把掌心摊开，别动。</h3>
        <p class="prose">她的指尖很轻，怕惊动你似的。闭眼感受也好——她在你的掌纹里落下第一笔。看掌心上的金色轨迹。</p>
        <div class="palm-progress-track"><div class="palm-progress-fill" id="palm-she-bar" style="width:0%"></div></div>
        <button class="ba-btn ba-btn-sm" data-act="palm-next">直接看完整笔迹 →</button>`;
    } else if (this.palmPhase === "explainShe") {
      leftHtml = `
        <div class="palm-phase-tag">笔迹解读</div>
        <h3>${esc(step.writtenLabel)}</h3>
        <p class="prose palm-she-means">${esc(step.sheMeans)}</p>
        <button class="ba-btn ba-btn-primary" data-act="palm-next">轮到你了 · 在她掌心回应 →</button>`;
    } else if (this.palmPhase === "yourTurn") {
      leftHtml = `
        <div class="palm-phase-tag">第 ${this.palmStepIdx + 1} 笔 · 你的回应</div>
        <h3>轮到你的手了。</h3>
        <p class="prose">按住鼠标左键（或在触屏上用手指）沿掌心里浮现的<strong>金色虚线</strong>描画过去，重合 65% 笔迹即写成。掌心的光会替你记住。</p>
        <div class="palm-progress-track"><div class="palm-progress-fill" id="palm-you-bar" style="width:0%"></div></div>
        <div class="palm-you-pct" id="palm-you-pct">已描合 0%</div>
        <button class="ba-btn ba-btn-sm" data-act="palm-skip-draw" data-testid="palm-assist">不方便拖动？点这里稳稳握住她的手回应</button>`;
    } else if (this.palmPhase === "doneStep") {
      leftHtml = `
        <div class="palm-phase-tag">你的回应已传达</div>
        <p class="prose palm-your-line">${esc(step.yourLine)}</p>
        <button class="ba-btn ba-btn-primary" data-act="palm-next">${this.palmStepIdx + 1 < steps.length ? "听她接着写下一笔 →" : "听她最后一句话 →"}</button>`;
    } else {
      leftHtml = `
        <div class="palm-phase-tag gold">盟约已成</div>
        <h3>有些话说出口会被风听见，写在掌心只会留在两个人身上。</h3>
        <p class="prose">她反手轻轻握了一下你的手腕，指尖的温度停了很久才松开。你知道接下来该怎么做了。</p>
        <button class="ba-btn ba-btn-primary ba-btn-lg" data-act="palm-close-all" data-testid="palm-finish">与她击掌为誓 · 完成掌心交流</button>`;
    }

    return `<div class="modal-layer palm-layer" data-testid="palm-modal">
      <div class="modal-card palm-card">
        <button class="mc-close" data-act="close-modal">✕ 暂时松开手</button>
        <div class="mc-kicker">萨基尔-诺恩 · 无声者的语言</div>
        <h2 class="mc-title">掌心写字 · 皮肤上的对话</h2>
        <div class="palm-layout">
          <div class="palm-story">${leftHtml}</div>
          <div class="palm-canvas-box">
            <canvas id="palm-canvas" width="480" height="480"></canvas>
            <div class="palm-canvas-caption">${this.palmPhase === "yourTurn" ? "✍ 按住并沿金色虚线描画" : "掌心罗盘 · 织纹与心跳之间"}</div>
          </div>
        </div>
      </div>
    </div>`;
  }

  private palmGuideSamples: [number, number][] = [];
  private palmCovered: boolean[] = [];
  private palmCanvasEl: HTMLCanvasElement | null = null;

  private bindPalmCanvas(): void {
    this.palmCanvasEl = this.elModalRoot.querySelector("#palm-canvas") as HTMLCanvasElement | null;
    if (!this.palmCanvasEl) return;
    // Precompute guide sample points along normalized strokes (0..1 -> canvas 0..480)
    const step = this.currentPalmScript()[this.palmStepIdx];
    const samples: [number, number][] = [];
    for (const stroke of step.strokes) {
      for (let i = 0; i < stroke.length - 1; i++) {
        const [x0, y0] = stroke[i], [x1, y1] = stroke[i + 1];
        const len = Math.hypot((x1 - x0) * 480, (y1 - y0) * 480);
        const n = Math.max(4, Math.ceil(len / 8));
        for (let k = 0; k < n; k++) {
          const t = k / n;
          samples.push([(x0 + (x1 - x0) * t) * 480, (y0 + (y1 - y0) * t) * 480]);
        }
      }
      const last = stroke[stroke.length - 1];
      if (last) samples.push([last[0] * 480, last[1] * 480]);
    }
    this.palmGuideSamples = samples;
    this.palmCovered = samples.map(() => false);

    const cv = this.palmCanvasEl;
    const addPoint = (e: PointerEvent) => {
      const rect = cv.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width * 480;
      const y = (e.clientY - rect.top) / rect.height * 480;
      this.palmPlayerPath.push([x, y]);
      let coveredCount = 0;
      for (let i = 0; i < this.palmGuideSamples.length; i++) {
        if (!this.palmCovered[i]) {
          const [gx, gy] = this.palmGuideSamples[i];
          if (Math.hypot(gx - x, gy - y) < 26) this.palmCovered[i] = true;
        }
        if (this.palmCovered[i]) coveredCount++;
      }
      const ratio = this.palmGuideSamples.length ? coveredCount / this.palmGuideSamples.length : 1;
      const bar = this.elModalRoot.querySelector("#palm-you-bar") as HTMLElement | null;
      const pct = this.elModalRoot.querySelector("#palm-you-pct");
      if (bar) bar.style.width = Math.round(ratio * 100) + "%";
      if (pct) pct.textContent = `已描合 ${Math.round(ratio * 100)}%`;
      if (ratio >= 0.65 && this.palmPhase === "yourTurn") {
        this.completePalmPlayerTurn();
      }
    };
    cv.addEventListener("pointerdown", (e) => {
      if (this.palmPhase !== "yourTurn") return;
      this.palmDrawing = true;
      this.palmPlayerPath = [];
      cv.setPointerCapture(e.pointerId);
      addPoint(e);
      this.cb.sfx("typing");
    });
    cv.addEventListener("pointermove", (e) => { if (this.palmDrawing && this.palmPhase === "yourTurn") addPoint(e); });
    cv.addEventListener("pointerup", () => { this.palmDrawing = false; });
    cv.addEventListener("pointercancel", () => { this.palmDrawing = false; });
  }

  private advancePalmPhase(): void {
    const steps = this.currentPalmScript();
    if (this.palmPhase === "tracingShe") {
      this.palmTraceT = 999;
      this.palmPhase = "explainShe";
    } else if (this.palmPhase === "explainShe") {
      this.palmPhase = "yourTurn";
      this.palmPlayerPath = [];
    } else if (this.palmPhase === "yourTurn") {
      this.completePalmPlayerTurn();
      return;
    } else if (this.palmPhase === "doneStep") {
      if (this.palmStepIdx + 1 < steps.length) {
        this.palmStepIdx++;
        this.palmPhase = "tracingShe";
        this.palmTraceT = 0;
        this.palmPlayerPath = [];
      } else {
        this.palmPhase = "allDone";
      }
    } else if (this.palmPhase === "allDone") {
      this.cb.onPalmComplete("maiden");
      this.closeModal();
      return;
    }
    this.cb.sfx("uiClick");
    this.renderModal();
  }

  private completePalmPlayerTurn(): void {
    this.palmPhase = "doneStep";
    this.palmCovered = this.palmCovered.map(() => true);
    this.cb.sfx("pickup");
    this.renderModal();
  }

  private stopPalmLoop(): void {
    if (this.palmRafId) cancelAnimationFrame(this.palmRafId);
    this.palmRafId = 0;
  }

  private startPalmLoop(): void {
    this.stopPalmLoop();
    this.palmLastTime = performance.now();
    const stepFn = (now: number) => {
      if (this.currentModalType() !== "palm" || !this.palmCanvasEl) return;
      const dt = Math.min(0.05, (now - this.palmLastTime) / 1000);
      this.palmLastTime = now;
      const cv = this.palmCanvasEl;
      const ctx = cv.getContext("2d")!;
      this.drawPalmScene(ctx, cv.width, cv.height, dt);
      if (this.palmPhase === "tracingShe") {
        const totalLen = this.palmGuideLength();
        const prevT = this.palmTraceT;
        this.palmTraceT += dt * 210;
        const bar = this.elModalRoot.querySelector("#palm-she-bar") as HTMLElement | null;
        if (bar) bar.style.width = Math.min(100, Math.round(this.palmTraceT / totalLen * 100)) + "%";
        if (prevT < totalLen * 0.5 && this.palmTraceT >= totalLen * 0.5) this.cb.sfx("pageTurn");
        if (this.palmTraceT > totalLen + 45) {
          this.palmPhase = "explainShe";
          this.renderModal();
          return;
        }
      }
      this.palmRafId = requestAnimationFrame(stepFn);
    };
    this.palmRafId = requestAnimationFrame(stepFn);
  }

  private palmGuideLength(): number {
    const step = this.currentPalmScript()[this.palmStepIdx];
    let total = 0;
    for (const stroke of step.strokes) {
      for (let i = 0; i < stroke.length - 1; i++) {
        total += Math.hypot((stroke[i + 1][0] - stroke[i][0]) * 480, (stroke[i + 1][1] - stroke[i][1]) * 480);
      }
      total += 24;
    }
    return Math.max(50, total);
  }

  private drawPalmScene(ctx: CanvasRenderingContext2D, w: number, h: number, _dt: number): void {
    ctx.clearRect(0, 0, w, h);
    // Warm lantern background
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.52, 20, w * 0.5, h * 0.5, w * 0.55);
    bg.addColorStop(0, "#3a2a26");
    bg.addColorStop(1, "#17131b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Open palm illustration (stylized graceful bezier hand, fingers up)
    ctx.save();
    ctx.translate(w * 0.5, h * 0.55);
    const scale = w / 480;
    ctx.scale(scale, scale);
    ctx.beginPath();
    // Start at wrist left, trace thumb side up, around fingers and pinky down to wrist right
    ctx.moveTo(-58, 172);
    ctx.bezierCurveTo(-72, 112, -84, 70, -106, 42); // thumb base outer
    ctx.bezierCurveTo(-138, 12, -142, -30, -118, -36); // thumb tip
    ctx.bezierCurveTo(-98, -40, -86, -4, -76, 20); // thumb inner
    ctx.bezierCurveTo(-72, -30, -74, -112, -62, -120); // index outer
    ctx.bezierCurveTo(-48, -128, -40, -115, -40, -88);
    ctx.bezierCurveTo(-38, -146, -32, -160, -18, -158); // middle finger
    ctx.bezierCurveTo(-4, -156, -2, -140, -2, -102);
    ctx.bezierCurveTo(2, -146, 10, -154, 24, -148); // ring finger
    ctx.bezierCurveTo(36, -140, 34, -120, 32, -82);
    ctx.bezierCurveTo(40, -116, 50, -126, 62, -114); // pinky
    ctx.bezierCurveTo(76, -100, 74, -42, 76, 18);
    ctx.bezierCurveTo(82, 72, 72, 122, 58, 172); // wrist right
    ctx.closePath();
    const skin = ctx.createRadialGradient(-12, 20, 16, 0, 30, 190);
    skin.addColorStop(0, "#ecc09c");
    skin.addColorStop(0.6, "#d49d77");
    skin.addColorStop(1, "#a97452");
    ctx.fillStyle = skin;
    ctx.shadowColor = "rgba(255,190,100,0.35)";
    ctx.shadowBlur = 28;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(90,48,28,0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Palm lines (life, heart, head line curves)
    ctx.strokeStyle = "rgba(122,66,42,0.34)";
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-62, 8); ctx.bezierCurveTo(-40, -6, -6, -4, 48, -18); ctx.stroke(); // heart line
    ctx.beginPath(); ctx.moveTo(-66, 30); ctx.bezierCurveTo(-20, 26, 14, 40, 46, 52); ctx.stroke(); // head line
    ctx.beginPath(); ctx.moveTo(-60, 28); ctx.bezierCurveTo(-40, 68, -28, 104, -12, 138); ctx.stroke(); // life line
    ctx.beginPath(); ctx.moveTo(-20, 130); ctx.bezierCurveTo(-14, 92, -8, 50, -2, 24); ctx.stroke(); // fate line
    ctx.restore();

    // Convert normalized coords into canvas coordinates (center palm region)
    const mapP = (nx: number, ny: number): [number, number] => [nx * w, ny * h];
    const step = this.currentPalmScript()[this.palmStepIdx];

    const drawStrokePath = (stroke: [number, number][], maxLen: number | null, color: string, width: number, glow: string, dash = false) => {
      if (stroke.length < 2) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (dash) ctx.setLineDash([7, 8]);
      else { ctx.shadowColor = glow; ctx.shadowBlur = 12; }
      ctx.beginPath();
      let remaining = maxLen;
      for (let i = 0; i < stroke.length - 1; i++) {
        const [x0, y0] = mapP(stroke[i][0], stroke[i][1]);
        const [x1, y1] = mapP(stroke[i + 1][0], stroke[i + 1][1]);
        if (remaining === null) {
          ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        } else if (remaining > 0) {
          const seg = Math.hypot(x1 - x0, y1 - y0);
          if (seg <= remaining) {
            ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
            remaining -= seg;
          } else {
            const t = remaining / seg;
            ctx.moveTo(x0, y0); ctx.lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
            remaining = 0;
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    // Guide dotted strokes during player's turn
    if (this.palmPhase === "yourTurn" || this.palmPhase === "doneStep") {
      for (const s of step.strokes) drawStrokePath(s, null, "rgba(255,220,120,0.62)", 3.2, "rgba(255,200,90,0.6)", true);
      // Covered dots highlight
      ctx.fillStyle = "rgba(255,236,160,0.9)";
      for (let i = 0; i < this.palmGuideSamples.length; i++) {
        if (this.palmCovered[i] && this.palmPhase === "yourTurn") {
          const [gx, gy] = this.palmGuideSamples[i];
          ctx.beginPath(); ctx.arc(gx / 480 * w, gy / 480 * h, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // She writing animation
    if (this.palmPhase === "tracingShe") {
      let budget = this.palmTraceT;
      let fingerPos: [number, number] | null = null;
      for (const s of step.strokes) {
        let sLen = 0;
        for (let i = 0; i < s.length - 1; i++) sLen += Math.hypot((s[i + 1][0] - s[i][0]) * 480, (s[i + 1][1] - s[i][1]) * 480);
        if (budget >= sLen + 24) {
          drawStrokePath(s, null, "#5a1d74", 5, "rgba(255,215,110,0.95)");
          const l = s[s.length - 1]; fingerPos = mapP(l[0], l[1]);
          budget -= (sLen + 24);
        } else if (budget > 0) {
          drawStrokePath(s, budget, "#5a1d74", 5, "rgba(255,215,110,0.95)");
          // Compute partial end point for glowing fingertip
          let rem = budget;
          for (let i = 0; i < s.length - 1; i++) {
            const [x0, y0] = mapP(s[i][0], s[i][1]), [x1, y1] = mapP(s[i + 1][0], s[i + 1][1]);
            const seg = Math.hypot(x1 - x0, y1 - y0);
            if (rem <= seg) { fingerPos = [x0 + (x1 - x0) * (rem / seg), y0 + (y1 - y0) * (rem / seg)]; break; }
            rem -= seg;
            fingerPos = [x1, y1];
          }
          budget = 0;
        }
        if (budget <= 0) break;
      }
      if (fingerPos) {
        const fg = ctx.createRadialGradient(fingerPos[0], fingerPos[1], 2, fingerPos[0], fingerPos[1], 26);
        fg.addColorStop(0, "rgba(255,248,210,1)");
        fg.addColorStop(0.35, "rgba(255,206,96,0.65)");
        fg.addColorStop(1, "rgba(255,190,80,0)");
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(fingerPos[0], fingerPos[1], 26, 0, Math.PI * 2); ctx.fill();
      }
    } else if (this.palmPhase === "explainShe" || this.palmPhase === "allDone") {
      for (const s of step.strokes) drawStrokePath(s, null, "#5a1d74", 5, "rgba(255,215,110,0.8)");
    }

    // Player's own traced strokes in warm crimson ink
    if (this.palmPlayerPath.length > 1) {
      ctx.save();
      ctx.strokeStyle = "#8c2418";
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(255,170,90,0.7)";
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(this.palmPlayerPath[0][0] / 480 * w, this.palmPlayerPath[0][1] / 480 * h);
      for (let i = 1; i < this.palmPlayerPath.length; i++) {
        ctx.lineTo(this.palmPlayerPath[i][0] / 480 * w, this.palmPlayerPath[i][1] / 480 * h);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // -------------------------------------------------------------------------
  // Typewriter (binding / shop / endings) & Skills
  // -------------------------------------------------------------------------
  openTypewriter(save: SaveData, tab: "menu" | "ending" | "shop" = "menu"): void {
    this.latestSave = save;
    this.openModal("typewriter", { save, tab });
  }

  openSkills(save: SaveData): void {
    this.latestSave = save;
    this.openModal("skills", { save });
  }

  private renderTypewriterModal(payload?: { save?: SaveData }): string {
    const save = payload?.save || this.latestSave;
    if (save) this.latestSave = save;
    const body = this.typewriterTab === "ending"
      ? `<div class="tw-pane">${save ? this.codexEndingsHtml(save, true) : ""}</div>`
      : this.typewriterTab === "shop"
        ? `<div class="shop-grid">${SHOP_ITEMS.map((it) => {
          let limitNote = "";
          if (it.id === "up_weapon" && save) limitNote = save.weaponTier >= 3 ? "（已满 3 级）" : `（当前 ${save.weaponTier}/3 级）`;
          if (it.id === "up_cloak" && save && save.cloakGlide > 0) limitNote = "（已习得轻羽滑翔）";
          return `<div class="shop-card">
            <h4>${esc(it.name)} ${limitNote}</h4>
            <p>${esc(it.desc)}</p>
            <button class="ba-btn ${it.cost > 0 ? "ba-btn-primary" : "ba-btn-sm"} ba-btn-sm" data-act="buy-shop" data-id="${it.id}" data-testid="shop-${it.id}">${it.cost > 0 ? `花费 ${it.cost} 银扣` : "免费整备与存档"}</button>
          </div>`;
        }).join("")}</div>`
        : `<div class="tw-menu-grid">
            <button class="tw-menu-btn" data-act="tw-tab" data-tab="ending"><b>最终装订 · 五种署名与结局</b><span>随时可装订结局 壹–肆；集齐 8 座同步与 12 页残页解锁隐藏真结局</span></button>
            <button class="tw-menu-btn" data-act="tw-tab" data-tab="shop"><b>补给整备 · 骨扣镖、墨烟与锻造</b><span>花费银扣购买道具、升级袖刃与织毯披风</span></button>
            <button class="tw-menu-btn" data-act="open-skills"><b>技能树 · 暗影 / 跑酷 / 猎杀</b><span>分配升级与主线获得的技能点（当前可用 ${save ? save.skillPoints : 0} 点）</span></button>
          </div>
          <div class="tw-quick-actions">
            <button class="ba-btn ba-btn-sm" data-act="buy-shop" data-id="heal_full">在灯下小憩整备（免费回满生命 + 保存 + 清除警戒）</button>
            <button class="ba-btn ba-btn-sm" data-act="save-game">立即保存当前进度</button>
          </div>`;
    return `<div class="modal-layer" data-testid="typewriter-modal">
      <div class="modal-card tw-card wide-card">
        <button class="mc-close" data-act="close-modal">✕ 离开打字机</button>
        <div class="tw-header">
          ${TYPEWRITER_SVG}
          <div>
            <div class="mc-kicker">绿罩台灯 · 滚筒上的最后选择权</div>
            <h2 class="mc-title">打字机与织梭台</h2>
            <p class="mc-sub">「故事写完以前，刀只是句子里的一个动词。」 当前银扣：<b>${save ? save.coins : 0}</b> · 已收集结局：<b>${save ? save.endingsUnlocked.length : 0}/5</b></p>
            <div class="tw-tabs">
              <button class="ct-btn ${this.typewriterTab === "menu" ? "active" : ""}" data-act="tw-tab" data-tab="menu">装订与整备</button>
              <button class="ct-btn ${this.typewriterTab === "ending" ? "active" : ""}" data-act="tw-tab" data-tab="ending">选择结局装订</button>
              <button class="ct-btn ${this.typewriterTab === "shop" ? "active" : ""}" data-act="tw-tab" data-tab="shop">补给商店</button>
            </div>
          </div>
        </div>
        <div class="tw-body">${body}</div>
      </div>
    </div>`;
  }

  private renderSkillsModal(payload?: { save?: SaveData }): string {
    const save = payload?.save || this.latestSave;
    const trees: { key: "shadow" | "parkour" | "hunt"; title: string; sub: string }[] = [
      { key: "shadow", title: "暗影之页", sub: "潜行 · 双刺 · 人群 · 烟幕" },
      { key: "parkour", title: "飞檐之页", sub: "攀爬 · 蹬墙 · 翻滚 · 滑翔" },
      { key: "hunt", title: "猎杀之页", sub: "灵视 · 防反 · 骨扣镖 · 空刺" },
    ];
    const cols = trees.map((t) => {
      const list = SKILLS.filter((s) => s.tree === t.key).sort((a, b) => a.tier - b.tier);
      return `<div class="skill-col">
        <div class="skill-col-head"><h3>${t.title}</h3><span>${t.sub}</span></div>
        ${list.map((sk) => {
          const has = save ? save.unlockedSkills.includes(sk.id) : false;
          const reqOk = !sk.requires || (save ? save.unlockedSkills.includes(sk.requires) : false);
          const canBuy = !has && reqOk && !!save && save.skillPoints >= sk.cost;
          return `<div class="skill-node ${has ? "owned" : canBuy ? "canbuy" : "locked"}">
            <div class="sk-top"><b>${esc(sk.name)}</b><span class="sk-en">${esc(sk.nameEn)}</span></div>
            <p>${esc(sk.desc)}</p>
            <div class="sk-foot">
              <span>${has ? "✓ 已习得" : reqOk ? `消耗 ${sk.cost} 技能点` : "需先习得上一节点"}</span>
              ${!has ? `<button class="ba-btn ba-btn-sm ${canBuy ? "ba-btn-primary" : ""}" ${canBuy ? "" : "disabled"} data-act="unlock-skill" data-id="${sk.id}" data-testid="skill-${sk.id}">习得</button>` : ""}
            </div>
          </div>`;
        }).join("")}
      </div>`;
    }).join("");
    return `<div class="modal-layer" data-testid="skills-modal">
      <div class="modal-card wide-card">
        <button class="mc-close" data-act="close-modal">✕ 合上技能页 <kbd>B</kbd></button>
        <div class="mc-kicker">织梭三系 · 技艺传承</div>
        <h2 class="mc-title">刺客技能树 <span class="sp-pill">可用技能点：${save ? save.skillPoints : 0}</span> <span class="lvl-pill">等级 ${save ? save.level : 1}</span></h2>
        <div class="skills-grid">${cols}</div>
      </div>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // Memory white-page monologue / Gameover / Victory / About
  // -------------------------------------------------------------------------
  openMonologue(data: { title: string; subtitle: string; portrait: string; text: string; footnote: string }): void {
    this.monologueData = data;
    this.openModal("monologue");
  }

  private renderMonologueModal(): string {
    const m = this.monologueData || { title: "无名者", subtitle: "记忆白页", portrait: ART.assassin, text: "", footnote: "" };
    return `<div class="modal-layer monologue-layer" data-testid="monologue-modal">
      <div class="monologue-card">
        <div class="mono-kicker">记忆白页 · 刀落下以后听见的话</div>
        <div class="mono-body">
          <img class="mono-portrait" src="${m.portrait}" alt="${esc(m.title)}"/>
          <div class="mono-text-col">
            <h2 class="mono-title">${esc(m.title)}</h2>
            <div class="mono-sub">${esc(m.subtitle)}</div>
            <p class="mono-quote">“${esc(m.text)}”</p>
            <p class="mono-foot">${esc(m.footnote)}</p>
          </div>
        </div>
        <button class="ba-btn ba-btn-primary" data-act="close-modal" data-testid="monologue-close">合上这页白页 · 继续行动 <kbd>E</kbd> / <kbd>Space</kbd></button>
      </div>
    </div>`;
  }

  private renderGameOverModal(payload?: { save?: SaveData }): string {
    const s = payload?.save || this.latestSave;
    return `<div class="modal-layer gameover-layer" data-testid="gameover-modal">
      <div class="modal-card go-card">
        <div class="mc-kicker">墨晕散开 · 书页并未撕毁</div>
        <h2 class="go-title">你倒在字里行间</h2>
        <p class="go-poem">「只要执笔的人还没有放下笔，<br/>倒下的人就可以在下一行重新站起。」</p>
        <p class="mc-sub">复活将保留你全部已收集的残页、纽扣、剪报、契约与主线进度；只清除街头追捕警戒并回满生命。</p>
        <div class="go-stats">${s ? `当前进度：第 ${MAIN_CHAPTERS[s.mainChapter]?.numeral || "I"} 幕 · 已同步 ${s.synchronized.length} 处 · 已收集残页 ${s.pagesOwned.length} 页` : ""}</div>
        <div class="go-btns">
          <button class="ba-btn ba-btn-primary ba-btn-lg" data-act="respawn" data-testid="btn-respawn">在最近的神龛灯下醒来 <kbd>Space</kbd></button>
          <button class="ba-btn ba-btn-ghost" data-act="return-title">回到标题画面</button>
        </div>
      </div>
    </div>`;
  }

  openVictory(endingId: number, save: SaveData): void {
    this.victoryEndingId = endingId;
    this.latestSave = save;
    this.openModal("victory", { endingId });
  }

  private renderVictoryModal(): string {
    const e: EndingDef = ENDINGS[this.victoryEndingId] || ENDINGS[0];
    const s = this.latestSave;
    const signName = ["劳拉·切斯（借名）", "艾丽丝·切斯（实名）", "众手合订 · 无名者们", "紫海之书 · 她们共同的名字", "留白 · 由她亲手写下"][e.id];
    return `<div class="modal-layer victory-layer" data-testid="victory-modal">
      <div class="victory-card" style="--vcolor:${e.color}">
        <div class="vc-left">
          <div class="book-3d">
            <div class="book-spine"></div>
            <div class="book-front">
              <div class="book-frame">
                <div class="book-author">${esc(signName)}</div>
                <div class="book-title">盲刺客</div>
                <div class="book-sub">THE BLIND ASSASSIN</div>
                <div class="book-seal">◈</div>
              </div>
            </div>
          </div>
          <div class="vc-edition">1947 首版礼盒纪念装帧 · 本作原创结局</div>
        </div>
        <div class="vc-right">
          <div class="mc-kicker" style="color:${e.color}">装订完成 · ${esc(e.subtitle)}</div>
          <h2 class="vc-title">${esc(e.title)}</h2>
          <div class="vc-poem">${e.poem.map((l) => `<div>${esc(l)}</div>`).join("")}</div>
          <p class="vc-body">${esc(e.body)}</p>
          <div class="vc-epitaph">「${esc(e.epitaph)}」</div>
          <div class="vc-stats">
            <div class="vc-endings-track">${ENDINGS.map((it) => `<span class="vc-stamp ${s && s.endingsUnlocked.includes(it.id) ? "on" : ""}" title="${esc(it.title)}">${it.id === 4 ? "真" : it.id + 1}</span>`).join("")}<span>已解锁结局 ${s ? s.endingsUnlocked.length : 1} / 5</span></div>
            ${s ? `<div class="vc-nums">刺杀与击倒 ${s.kills} · 潜杀 ${s.stealthKills} · 防反 ${s.counters} · 信仰之跃 ${s.leapsOfFaith} · 同步 ${s.synchronized.length}/12</div>` : ""}
          </div>
          <div class="vc-btns">
            <button class="ba-btn ba-btn-primary" data-act="continue-roam" data-testid="victory-continue">继续留在双生之城自由漫游</button>
            <button class="ba-btn" data-act="return-ending-picker">回到打字机再试其他结局</button>
            <button class="ba-btn ba-btn-ghost" data-act="return-title">回到标题</button>
          </div>
        </div>
      </div>
    </div>`;
  }

  private renderAboutModal(): string {
    return `<div class="modal-layer">
      <div class="modal-card wide-card">
        <button class="mc-close" data-act="close-modal">✕ 返回</button>
        <div class="mc-kicker">文学套层 · 游戏机制 · 原创声明</div>
        <h2 class="mc-title">一本写自己故事的书，如何装进一座城</h2>
        <div class="about-grid">
          <div>
            <h3>五层嵌套叙事（本作结构）</h3>
            <div class="nest-diagram">
              <div class="nest-layer n1">外层：2000 年文学母题 · 记忆与署名权（致敬 Margaret Atwood）</div>
              <div class="nest-layer n2">第二层：老年艾丽丝写给孙女萨布丽娜的回忆录（图鉴第 7 页 8 封原创书信）</div>
              <div class="nest-layer n3">第三层：1947 年以劳拉之名出版的《盲刺客》小说（图鉴 36 页原创连载）</div>
              <div class="nest-layer n4">第四层：阁楼幽会里口述的齐克隆故事 —— 你按 Q 进入的「织书相」</div>
              <div class="nest-layer n5">第五层：贯穿其间的报纸剪报、讣告与官方版本（图鉴第 3 页 18 份虚构剪报）</div>
            </div>
            <h3>你扮演的双生主角</h3>
            <p class="prose">在现实相（1934–1945 的安大略港城波特蒂科纳加），你是绿大衣、酒红围巾、背着银盐相机的少女艾丽丝；按 Q 翻页，你成了自己故事里黑布蒙眼、披风藏刃的盲刺客。当故事里的人与现实中的人隔着纸页互相凝视，「谁替谁写结局」就成了最锋利的一把刀。</p>
          </div>
          <div>
            <h3>双相地理严格致敬设定</h3>
            <p class="prose">齐克隆（Zycron）是另一层空间。圣城萨基尔-诺恩（Sakiel-Norn）由戴金漆木雕面具的斯尼尔法德贵族（Snilfards）统治，伊格尼罗德织工与失舌祭女在织机与神庙脚下沉默。城外四至：<br/>· 北面：紫罗兰色的海与黑帆舰队<br/>· 西面：陵墓山脉与游荡的狼群<br/>· 南面：灼热沙海<br/>· 东面：陡峭的干河谷与古渡槽<br/>——本作织书相 760×760 米地图严格按这一四至建造。</p>
            <h3>玩法借鉴与版权红线</h3>
            <p class="prose">跑酷攀爬、草车信仰之跃、人群混入、防反、空中刺杀、藏尸、同步鸟瞰与契约暗杀借鉴的是刺客类动作游戏<strong>通用玩法机制</strong>；不含任何育碧 IP 名称（无 Anim* / Abst* / 鹰眼等名称）或美术素材。所有立绘由 AI 原创生成油画风肖像，模型由代码高精度程序化构建。</p>
            <div class="disclaimer-bar big">${esc(DISCLAIMER_TEXT)}</div>
          </div>
        </div>
      </div>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // Non-modal HUD notifications
  // -------------------------------------------------------------------------
  toast(text: string, kind: "info" | "gold" | "warn" | "success" = "info"): void {
    const el = document.createElement("div");
    el.className = `toast toast-${kind}`;
    el.textContent = text;
    this.toastsEl.appendChild(el);
    while (this.toastsEl.children.length > 5) {
      this.toastsEl.firstElementChild?.remove();
    }
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 450); }, 4200);
  }

  subtitle(speaker: string, text: string, duration = 5.5): void {
    this.subtitleEl.innerHTML = `<b>${esc(speaker)}</b>　${esc(text)}`;
    this.subtitleEl.classList.remove("hidden");
    this.subtitleTimer = duration;
  }

  chapterBanner(label: string, title: string, narrative: string, era: string, stageNote = ""): void {
    (this.root.querySelector("#ba-cb-era") as HTMLElement).textContent = era ? `${label} · ${era}` : label;
    (this.root.querySelector("#ba-cb-title") as HTMLElement).textContent = title;
    (this.root.querySelector("#ba-cb-sub") as HTMLElement).textContent = narrative;
    (this.root.querySelector("#ba-cb-narr") as HTMLElement).textContent = stageNote;
    this.bannerEl.classList.remove("hidden");
    this.bannerEl.classList.remove("anim-in");
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add("anim-in");
    this.bannerTimer = 8.5;
  }

  flashDamage(): void {
    const el = this.root.querySelector("#ba-fx-damage") as HTMLElement;
    el.classList.remove("active"); void el.offsetWidth; el.classList.add("active");
  }

  flashPhaseSwitch(): void {
    const el = this.root.querySelector("#ba-fx-phase") as HTMLElement;
    el.classList.remove("active"); void el.offsetWidth; el.classList.add("active");
  }

  flashShutter(): void {
    const el = this.root.querySelector("#ba-fx-flash") as HTMLElement;
    el.classList.remove("active"); void el.offsetWidth; el.classList.add("active");
  }

  // -------------------------------------------------------------------------
  // Per-frame HUD update
  // -------------------------------------------------------------------------
  update(dt: number, d: HudFrameData): void {
    this.lastActiveWorld = d.world;
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerEl.classList.add("hidden");
    }
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) this.subtitleEl.classList.add("hidden");
    }

    // Dialogue typewriter progression when dialogue modal open
    if (this.currentModalType() === "dialogue" && this.dialogueShownChars < this.dialogueFullText.length) {
      this.dialogueTimer += dt;
      const step = Math.max(1, Math.floor(dt * 46));
      if (this.dialogueTimer > 0.025) {
        this.dialogueTimer = 0;
        this.dialogueShownChars = Math.min(this.dialogueFullText.length, this.dialogueShownChars + step);
        this.renderDialogueText();
      }
    }

    if (d.phase === "title") return;

    const $ = (id: string) => this.root.querySelector("#" + id) as HTMLElement;
    const setTxt = (id: string, v: string) => { const el = $(id); if (el && el.textContent !== v) el.textContent = v; };

    setTxt("ba-coins", String(d.coins));
    setTxt("ba-level", `Lv.${d.level}`);
    ($("ba-xp-fill") as HTMLElement).style.width = Math.min(100, (d.xp / Math.max(1, d.xpNeed)) * 100) + "%";
    ($("ba-not-fill") as HTMLElement).style.width = d.notoriety + "%";
    setTxt("ba-not-num", String(Math.round(d.notoriety)));
    setTxt("ba-tally-row", `同步 ${this.latestSave ? this.latestSave.synchronized.length : 0}/12 · 残页 ${this.latestSave ? this.latestSave.pagesOwned.length : 0}/36 · 纽扣 ${this.latestSave ? this.latestSave.buttonsOwned.length : 0}/24 · 剪报 ${this.latestSave ? this.latestSave.clippingsOwned.length : 0}/18`);
    ($("ba-skill-dot") as HTMLElement).style.display = d.skillPoints > 0 ? "inline-flex" : "none";
    setTxt("ba-sp-count", String(d.skillPoints));

    setTxt("ba-hud-world-name", d.world === 0 ? "现实相 · 港城" : "织书相 · 齐克隆");
    ($("ba-hud-world-name") as HTMLElement).style.color = d.world === 0 ? "#e2c07a" : "#c8a2ff";
    setTxt("ba-hud-region", d.regionName);
    setTxt("ba-hud-era", d.eraLabel);
    setTxt("ba-mm-world-pip", d.world === 0 ? "现" : "织");

    setTxt("ba-hp-text", `${Math.ceil(d.hp)} / ${d.maxHp}`);
    ($("ba-hp-fill") as HTMLElement).style.width = Math.max(0, Math.min(100, (d.hp / Math.max(1, d.maxHp)) * 100)) + "%";
    setTxt("ba-darts-n", String(d.darts));
    setTxt("ba-smokes-n", String(d.smokes));
    setTxt("ba-lures-n", String(d.lures));
    setTxt("ba-medkits-n", String(d.medkits));

    // Tool slots active state
    const slots = this.root.querySelectorAll(".tool-slot");
    slots.forEach((s) => {
      const el = s as HTMLElement;
      el.classList.toggle("active", Number(el.dataset.tool) === d.activeTool);
    });

    // Status badges
    const badgesHtml = d.statusBadges.map((b) => `<span class="s-badge">${esc(b)}</span>`).join("");
    const sb = $("ba-status-badges");
    if (sb && sb.dataset.sig !== badgesHtml) { sb.innerHTML = badgesHtml; sb.dataset.sig = badgesHtml; }

    // Sense & hide vignette
    ($("ba-sense-vignette") as HTMLElement).className = `sense-vignette ${d.senseActive ? (d.world === 0 ? "on-earth" : "on-zycron") : ""}`;
    ($("ba-hide-vignette") as HTMLElement).classList.toggle("on", d.hidden);
    ($("ba-sense-hint") as HTMLElement).classList.toggle("hidden", !d.senseActive);

    // Prompt
    if (d.prompt) {
      this.promptEl.innerHTML = d.prompt;
      this.promptEl.classList.remove("hidden");
    } else {
      this.promptEl.classList.add("hidden");
    }

    // Camera viewfinder & reticle
    ($("ba-viewfinder") as HTMLElement).classList.toggle("hidden", !d.cameraMode);
    setTxt("ba-vf-count", String(d.photoCount));
    ($("ba-reticle") as HTMLElement).classList.toggle("hidden", d.cameraMode || !(d.activeTool === 1 || d.activeTool === 2 || d.activeTool === 4 || d.combatDanger));

    // Boss bar
    const bossBar = $("ba-boss-bar");
    if (d.bossTarget) {
      bossBar.classList.remove("hidden");
      setTxt("ba-boss-name", d.bossTarget.name);
      ($("ba-boss-fill") as HTMLElement).style.width = Math.max(0, (d.bossTarget.hp / Math.max(1, d.bossTarget.maxHp)) * 100) + "%";
      ($("ba-boss-parry") as HTMLElement).classList.toggle("hidden", !d.bossTarget.parryHint);
    } else {
      bossBar.classList.add("hidden");
    }

    // Tail panel
    const tp = $("ba-tail-panel");
    if (d.tail && d.tail.active) {
      tp.classList.remove("hidden");
      setTxt("ba-tail-dist", `距离 ${d.tail.distance.toFixed(0)}m`);
      ($("ba-tail-prog") as HTMLElement).style.width = Math.min(100, d.tail.progress) + "%";
      ($("ba-tail-expo") as HTMLElement).style.width = Math.min(100, d.tail.exposure) + "%";
      setTxt("ba-tail-msg", d.tail.message);
    } else {
      tp.classList.add("hidden");
    }

    // Quest card (re-render HTML only when signature changes — avoids DOM thrashing!)
    setTxt("ba-q-chap", d.questChapterLabel);
    setTxt("ba-q-title", d.questChapterTitle);
    setTxt("ba-q-stage", d.questStageTitle);
    const sig = JSON.stringify(d.objectives) + (d.markerDist ?? -1) + (d.markerOtherWorld ? 1 : 0);
    const qCard = $("ba-q-objs");
    if (qCard && qCard.dataset.sig !== sig) {
      qCard.dataset.sig = sig;
      qCard.innerHTML = d.objectives.map((o) => `<li class="${o.done ? "done" : ""} ${o.required ? "" : "opt"}">
        <span class="qo-mark">${o.done ? "✓" : o.required ? "◆" : "◇"}</span>
        <span>${esc(o.label)} ${o.progressText ? `<b class="qo-prog">${esc(o.progressText)}</b>` : ""}${o.required ? "" : " <em class='qo-opt-tag'>（可选）</em>"}</span>
      </li>`).join("");
      const mk = $("ba-q-marker");
      if (mk) {
        mk.innerHTML = d.markerDist !== null
          ? `${d.markerOtherWorld ? `<span class="q-other-world">目标在另一相 · 按 Q 换相前往</span>` : `◈ 主目标距离约 <b>${Math.round(d.markerDist)}m</b>`} ${d.waypoint ? `　|　自定义路标：${Math.hypot(d.waypoint.x - d.px, d.waypoint.z - d.pz).toFixed(0)}m` : ""}`
          : (d.waypoint ? `自定义路标：${Math.hypot(d.waypoint.x - d.px, d.waypoint.z - d.pz).toFixed(0)}m` : (d.mainDone ? "主线已毕 · 自由漫游或去打字机装订更多结局" : ""));
      }
    }

    // FPS box
    const fb = $("ba-fps-box");
    fb.classList.toggle("hidden", !this.currentSettings.showFps);
    if (this.currentSettings.showFps) setTxt("ba-fps-box", `${d.fps.toFixed(0)} FPS · ${d.drawCalls} DC · ${(d.triangles / 1000).toFixed(0)}k tris`);

    // Compass & Minimap draw throttled to ~30fps
    this.frameCounter++;
    this.drawCompass(d);
    this.mmAcc += dt;
    if (this.mmAcc >= 1 / 20) {
      this.mmAcc = 0;
      this.drawMinimap(d);
    }
  }

  private wrapPi(a: number): number {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  private drawCompass(d: HudFrameData): void {
    const cv = this.compassCanvas;
    if (!cv) return;
    const ctx = cv.getContext("2d")!;
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    // Gradient backing pill
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, "rgba(12,14,18,0)");
    g.addColorStop(0.12, "rgba(12,14,18,0.72)");
    g.addColorStop(0.88, "rgba(12,14,18,0.72)");
    g.addColorStop(1, "rgba(12,14,18,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 4, w, h - 8);
    ctx.strokeStyle = "rgba(210,174,96,0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(60, h - 5); ctx.lineTo(w - 60, h - 5); ctx.stroke();

    const playerBearing = -d.camYaw; // bearing 0 = North (-Z), +pi/2 = East (+X)
    const pxPerRad = 165;
    const cx = w / 2;

    // Degree ticks & cardinal labels
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let deg = 0; deg < 360; deg += 15) {
      const ang = (deg * Math.PI) / 180;
      const rel = this.wrapPi(ang - playerBearing);
      if (Math.abs(rel) > 1.72) continue;
      const x = cx + rel * pxPerRad;
      const labels: Record<number, string> = { 0: "北", 45: "东北", 90: "东", 135: "东南", 180: "南", 225: "西南", 270: "西", 315: "西北" };
      if (labels[deg]) {
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.92)"; ctx.shadowBlur = 4;
        ctx.fillStyle = deg % 90 === 0 ? "#f0c768" : "#e2d8c2";
        ctx.font = deg % 90 === 0 ? "bold 15px serif" : "12px serif";
        ctx.fillText(labels[deg], x, h * 0.66);
        ctx.restore();
        ctx.fillStyle = "rgba(240,199,104,0.8)";
        ctx.fillRect(x - 0.5, h - 11, 1.5, 6);
      } else {
        ctx.fillStyle = "rgba(220,210,190,0.4)";
        ctx.fillRect(x - 0.5, h - 11, 1, 4);
      }
    }

    // Markers
    for (const m of d.compassMarkers) {
      const b = Math.atan2(m.x - d.px, -(m.z - d.pz));
      let rel = this.wrapPi(b - playerBearing);
      const clamped = Math.abs(rel) > 1.62;
      if (clamped) rel = Math.sign(rel) * 1.62;
      const x = cx + rel * pxPerRad;
      const y = 11;
      let color = "#f3c85b";
      if (m.kind === "waypoint") color = "#5ce8ff";
      else if (m.kind === "viewpoint") color = "#f2efe8";
      else if (m.kind === "contract") color = "#ef5350";
      else if (m.kind === "npc") color = "#5cd6d0";
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = m.sameWorld ? 1 : 0.65;
      ctx.fillStyle = color;
      ctx.strokeStyle = "rgba(10,10,14,0.85)";
      ctx.lineWidth = 1.5;
      if (m.kind === "viewpoint") {
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(6, 5); ctx.lineTo(0, 2); ctx.lineTo(-6, 5); ctx.closePath();
      } else if (m.kind === "waypoint") {
        ctx.beginPath(); ctx.rect(-5, -5, 10, 10);
      } else if (m.kind === "npc") {
        ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2);
      } else {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath(); ctx.rect(-5, -5, 10, 10);
      }
      ctx.fill(); ctx.stroke();
      if (!m.sameWorld) {
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = "#f0c768";
        ctx.font = "bold 9px sans-serif";
        ctx.fillText("Q", 0, -11);
      }
      ctx.restore();
    }

    // Center pointer
    ctx.fillStyle = "#ffdf85";
    ctx.beginPath();
    ctx.moveTo(cx, 1); ctx.lineTo(cx + 5, 8); ctx.lineTo(cx - 5, 8); ctx.closePath();
    ctx.fill();
  }

  private drawMinimap(d: HudFrameData): void {
    const cv = this.minimapCanvas;
    const src = this.minimapStatic[d.world];
    if (!cv || !src) return;
    const ctx = cv.getContext("2d")!;
    const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2;
    ctx.clearRect(0, 0, W, H);
    const scale = 0.95; // px per meter (~218m diameter view)
    const cos = Math.cos(d.camYaw), sin = Math.sin(d.camYaw);

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, W * 0.47, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#161a1e";
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(d.camYaw);
    ctx.scale(scale, scale);
    ctx.drawImage(src, -(d.px + 380), -(d.pz + 380), 760, 760);
    ctx.restore();

    // Helper to project world offset into minimap screen coords
    const proj = (wx: number, wz: number): [number, number] => {
      const ox = (wx - d.px) * scale, oz = (wz - d.pz) * scale;
      return [cx + ox * cos - oz * sin, cy + ox * sin + oz * cos];
    };

    // Entities (guards with cones, NPCs, targets)
    for (const e of d.mapEntities) {
      const [sx, sy] = proj(e.x, e.z);
      const dx = sx - cx, dy = sy - cy;
      if (Math.hypot(dx, dy) > W * 0.46) continue;
      if (e.kind === "guard" || e.kind === "elite" || e.kind === "target" || e.kind === "archer") {
        if (e.state === "dead") {
          ctx.fillStyle = "rgba(140,140,140,0.55)";
          ctx.beginPath(); ctx.arc(sx, sy, 2.4, 0, Math.PI * 2); ctx.fill();
          continue;
        }
        // Vision cone direction rotated into minimap frame
        const fx = Math.sin(e.coneYaw), fz = Math.cos(e.coneYaw);
        const rx = fx * cos - fz * sin, ry = fx * sin + fz * cos;
        const ang = Math.atan2(ry, rx);
        ctx.fillStyle = e.state === "combat" ? "rgba(255,60,50,0.34)" : e.state === "suspicious" || e.state === "search" ? "rgba(255,180,50,0.24)" : "rgba(240,230,210,0.13)";
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, 15, ang - 0.45, ang + 0.45); ctx.closePath(); ctx.fill();
        ctx.fillStyle = e.state === "combat" ? "#ff4136" : e.state === "suspicious" || e.state === "search" ? "#ffbe3d" : "#f3ece0";
        ctx.beginPath(); ctx.arc(sx, sy, 3.3, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === "target") {
        ctx.fillStyle = "#ffbe3d";
        ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === "story") {
        ctx.fillStyle = "#5ce8ff";
        ctx.strokeStyle = "#0b2226";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sx, sy, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.kind === "wolf") {
        ctx.fillStyle = "#c892ff";
        ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Viewpoints (clamped to rim if out of view so player sees where to climb)
    for (const vp of d.mapViewpoints) {
      let [sx, sy] = proj(vp.x, vp.z);
      const dx = sx - cx, dy = sy - cy, dd = Math.hypot(dx, dy);
      if (dd > W * 0.43) {
        if (dd < 140) continue; // don't clutter rim with distant ones (>140m away)
        const k = (W * 0.43) / dd;
        sx = cx + dx * k; sy = cy + dy * k;
      }
      ctx.fillStyle = vp.done ? "#f3c85b" : "#ffffff";
      ctx.strokeStyle = "#191510";
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(sx, sy - 5); ctx.lineTo(sx + 4, sy + 4); ctx.lineTo(sx, sy + 2); ctx.lineTo(sx - 4, sy + 4); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Quest markers from compassMarkers
    for (const m of d.compassMarkers) {
      if (m.kind === "quest" || m.kind === "contract" || m.kind === "waypoint" || m.kind === "npc") {
        if (!m.sameWorld && m.kind !== "waypoint") continue;
        let [sx, sy] = proj(m.x, m.z);
        const dx = sx - cx, dy = sy - cy, dd = Math.hypot(dx, dy);
        if (dd > W * 0.44) {
          const k = (W * 0.44) / dd;
          sx = cx + dx * k; sy = cy + dy * k;
        }
        ctx.save();
        ctx.translate(sx, sy);
        ctx.fillStyle = m.kind === "waypoint" ? "#5ce8ff" : m.kind === "contract" ? "#ef5350" : m.kind === "npc" ? "#5cd6d0" : "#f3c85b";
        ctx.strokeStyle = "#15110b";
        ctx.lineWidth = 1.6;
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-4, -4, 8, 8); ctx.strokeRect(-4, -4, 8, 8);
        ctx.restore();
      }
    }

    // Player arrow in center (always pointing up)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = d.hidden ? "#9fe6b8" : "#ffe08a";
    ctx.strokeStyle = "#14110c";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6.5, 7); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    ctx.restore(); // end clip

    // True North indicator on bezel
    const nx = cx + sin * (W * 0.44), ny = cy - cos * (W * 0.44);
    ctx.fillStyle = "#f3c85b";
    ctx.font = "bold 13px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", nx, ny);
  }

  dispose(): void {
    this.stopPalmLoop();
    this.root.innerHTML = "";
  }
}
