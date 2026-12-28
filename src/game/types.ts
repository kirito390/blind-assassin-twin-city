import type { QualityLevel } from "./config";

export type WorldId = 0 | 1; // 0 = Earth (Port Ticonderoga), 1 = Zycron (Sakiel-Norn)

export type SpotKind =
  | "page" | "clipping" | "buttonSpecimen" | "chest" | "coinPouch"
  | "typewriter" | "loomShrine" | "viewpoint" | "cage" | "bell"
  | "missionItem" | "shop" | "exitDoor" | "noticePoster";

export interface InteractableSpot {
  id: string;
  kind: SpotKind;
  world: WorldId;
  x: number;
  y: number;
  z: number;
  label: string;
  refId?: number | string;
  data?: string;
  radius?: number;
}

export type EntityKind = "guard" | "elite" | "archer" | "civilian" | "wolf" | "target" | "story" | "courier" | "ally";
export type AIState = "patrol" | "stationary" | "suspicious" | "search" | "combat" | "flee" | "return" | "dead" | "follow" | "cheer";

export interface Entity {
  idx: number;
  id: string;
  world: WorldId;
  archetype: string;
  kind: EntityKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  state: AIState;
  suspicion: number;
  lastSeenX: number;
  lastSeenZ: number;
  lastSeenY: number;
  patrol: [number, number][];
  patrolIdx: number;
  pauseTimer: number;
  anim: string;
  animTime: number;
  speedRatio: number;
  attackCd: number;
  windup: number;
  windupMax: number;
  staggerT: number;
  hitFlashT: number;
  searchTimer: number;
  callCooldown: number;
  skinColor: number;
  clothColor: number;
  accentColor: number;
  canClimb?: boolean;
  stationary?: boolean;
  isMajorTarget?: boolean;
  contractId?: number;
  questTag?: string;
  hasLantern?: boolean;
  isStoryEssential?: boolean;
  carriedByPlayer?: boolean;
  onRoof?: boolean;
  roofY?: number;
  noRespawn?: boolean;
  deadAge?: number;
  talkCooldown?: number;
}

export interface BodyInstance {
  x: number;
  y: number;
  z: number;
  yaw: number;
  world: WorldId;
  skin: number;
  cloth: number;
  accent: number;
  archetype: string;
  discovered: boolean;
  hidden: boolean;
}

export interface PhotoRecord {
  id: string;
  label: string;
  region: string;
  world: WorldId;
  time: number;
  dataUrl: string;
}

export interface SaveData {
  version: 3;
  world: WorldId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  health: number;
  maxHealth: number;
  coins: number;
  level: number;
  xp: number;
  skillPoints: number;
  unlockedSkills: string[];
  darts: number;
  smokes: number;
  medkits: number;
  lures: number;
  dartCap: number;
  smokeCap: number;
  medkitCap: number;
  lureCap: number;
  weaponTier: number;
  cloakGlide: number;
  sisterTrust: number;
  notoriety: number;
  mainChapter: number;
  mainStage: number;
  mainDone: boolean;
  missionFlags: Record<string, number>;
  completedContracts: number[];
  freedCages: string[];
  synchronized: string[];
  collected: string[];
  buttonsOwned: number[];
  pagesOwned: number[];
  clippingsOwned: number[];
  photos: PhotoRecord[];
  endingsUnlocked: number[];
  lastEnding: number;
  kills: number;
  stealthKills: number;
  counters: number;
  leapsOfFaith: number;
  playSeconds: number;
  freeRoam: boolean;
}

export interface SettingsData {
  quality: QualityLevel;
  sensitivity: number;
  invertY: boolean;
  muted: boolean;
  volume: number;
  peaceful: boolean;
  showFps: boolean;
}

export type ObjectiveKind = "goto" | "interact" | "kill" | "talk" | "tail" | "escape" | "leap" | "palm" | "synchronize";

export interface ObjectiveDef {
  id: string;
  kind: ObjectiveKind;
  world: WorldId;
  label: string;
  x?: number;
  y?: number;
  z?: number;
  r?: number;
  tag?: string;
  count?: number;
  required?: boolean; // default true
}

export interface QuestStage {
  title: string;
  narrative: string;
  objectives: ObjectiveDef[];
  rewardCoins?: number;
  rewardXp?: number;
}

export interface MainChapterDef {
  index: number;
  numeral: string;
  title: string;
  titleEn: string;
  eraLabel: string;
  worldStart: WorldId;
  summary: string;
  stages: QuestStage[];
}

export interface ContractDef {
  id: number;
  world: WorldId;
  name: string;
  title: string;
  archetype: string;
  areaName: string;
  x: number;
  z: number;
  y?: number;
  patrolRadius: number;
  crime: string;
  background: string;
  monologue: string; // original last-words monologue (never novel text)
  rewardCoins: number;
  difficult?: boolean;
}

export interface ButtonSpecimen {
  id: number;
  name: string;
  nameEn: string;
  material: string;
  era: string;
  color: string;
  rim: string;
  holes: number; // 2 or 4
  story: string;
}

export interface ClippingDef {
  id: number;
  paper: string;
  date: string;
  headline: string;
  section: string;
  body: string;
  footnote: string; // editorial note on contrast with private truth
}

export interface SkillDef {
  id: string;
  tree: "shadow" | "parkour" | "hunt";
  tier: number;
  name: string;
  nameEn: string;
  desc: string;
  cost: number;
  requires?: string;
}

export interface EndingDef {
  id: number;
  key: string;
  title: string;
  titleEn: string;
  subtitle: string;
  poem: string[];
  poemEn: string[];
  body: string;
  epitaph: string;
  color: string;
}

export interface DialogueChoice {
  label: string;
  next?: string;
  effect?: string;
  close?: boolean;
}

export interface DialogueNode {
  speaker: string;
  role: string;
  portrait: string;
  text: string;
  choices: DialogueChoice[];
}
