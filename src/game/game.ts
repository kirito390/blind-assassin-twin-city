import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { CONFIG, QUALITY_PRESETS, ART } from "./config";
import { GameStateMachine, GamePhase } from "./state";
import { Input } from "./input";
import { SoundEngine } from "./audio";
import { MaterialLibrary } from "./materials";
import { HeroRig, CrowdRenderer, PickupVisuals } from "./models";
import { initPropMats, WorldBuild } from "./citykit";
import { buildEarthWorld } from "./worldEarth";
import { buildZycronWorld } from "./worldZycron";
import { PlayerMotor } from "./parkour";
import { QuestManager, killMatches } from "./quests";
import { FxManager } from "./fx";
import { HudManager, ModalType, SABRINA_LETTERS } from "./hud";
import { MAIN_CHAPTERS, CONTRACTS, BUTTON_SPECIMENS, SKILLS, ENDINGS, SHOP_ITEMS, EARTH_LM } from "./lore";
import { MANUSCRIPT_PAGES, CLIPPINGS } from "./novelText";
import { resolveDialogueKey } from "./dialogues";
import { FixedLoop } from "./engine";
import { storage } from "./storage";
import { mulberry32 } from "./random";
import type { SaveData, SettingsData, Entity, EntityKind, AIState, InteractableSpot, PhotoRecord } from "./types";

interface Projectile {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  fromPlayer: boolean;
  kind: "dart" | "arrow" | "lure";
  damage: number;
  color: number;
}

function makeNewSave(): SaveData {
  return {
    version: 3,
    world: 0,
    x: EARTH_LM.spawn.x, y: 2.0, z: EARTH_LM.spawn.z, yaw: Math.PI,
    health: CONFIG.player.maxHealthBase, maxHealth: CONFIG.player.maxHealthBase,
    coins: 90, level: 1, xp: 0, skillPoints: 1, unlockedSkills: [],
    darts: CONFIG.tools.dartMaxBase, smokes: CONFIG.tools.smokeMaxBase, medkits: CONFIG.tools.medkitMaxBase, lures: CONFIG.tools.lureMaxBase,
    dartCap: CONFIG.tools.dartMaxBase, smokeCap: CONFIG.tools.smokeMaxBase, medkitCap: CONFIG.tools.medkitMaxBase, lureCap: CONFIG.tools.lureMaxBase,
    weaponTier: 0, cloakGlide: 0, sisterTrust: 0, notoriety: 0,
    mainChapter: 0, mainStage: 0, mainDone: false, missionFlags: {},
    completedContracts: [], freedCages: [], synchronized: [], collected: [],
    buttonsOwned: [], pagesOwned: [0, 1, 2], clippingsOwned: [], photos: [], endingsUnlocked: [], lastEnding: -1,
    kills: 0, stealthKills: 0, counters: 0, leapsOfFaith: 0, playSeconds: 0, freeRoam: false,
  };
}

function makeDefaultSettings(): SettingsData {
  return { quality: "medium", sensitivity: 1, invertY: false, muted: false, volume: 0.7, peaceful: false, showFps: false };
}

const wrapPi = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

function cameoPortraitDataUri(accent: string, hat: "fedora" | "helmet" | "crown" | "bare"): string {
  const hatSvg = hat === "fedora"
    ? `<ellipse cx="60" cy="43" rx="34" ry="6" fill="#2b231c"/><path d="M36 43 L42 22 L78 22 L84 43 Z" fill="#3a2f25"/>`
    : hat === "helmet"
      ? `<path d="M32 46 Q32 14 60 14 Q88 14 88 46 Z" fill="#4b3d2c"/><rect x="28" y="42" width="64" height="6" rx="3" fill="#8c6a32"/><path d="M56 8 L64 8 L62 32 L58 32 Z" fill="${accent}"/>`
      : hat === "crown"
        ? `<path d="M34 40 L30 20 L46 30 L60 14 L74 30 L90 20 L86 40 Z" fill="#9c7532"/>`
        : `<path d="M38 36 Q38 14 60 14 Q82 14 82 36 Z" fill="#3a2d24"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150">
    <rect width="120" height="150" fill="#efe6d0"/>
    <rect x="5" y="5" width="110" height="140" fill="none" stroke="${accent}" stroke-width="2"/>
    <circle cx="60" cy="72" r="46" fill="#ddd0b4"/>
    ${hatSvg}
    <ellipse cx="60" cy="52" rx="21" ry="26" fill="#4b3d31"/>
    <path d="M22 132 Q28 88 60 86 Q92 88 98 132 Z" fill="#332920"/>
    <rect x="46" y="104" width="28" height="3" fill="${accent}" opacity="0.6"/>
  </svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

function overlayParentPrepend(canvas: HTMLCanvasElement, el: HTMLElement): void {
  const parent = canvas.parentElement || document.body;
  parent.appendChild(el);
}

export class BlindAssassinGame {
  readonly canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer | null = null;
  bloomPass: UnrealBloomPass | null = null;
  gradePass: ShaderPass | null = null;
  softwareGL = false;
  rendererName = "unknown";

  materials: MaterialLibrary;
  fsm = new GameStateMachine();
  input: Input;
  audio: SoundEngine;
  private audioStarted = false;

  earth!: WorldBuild;
  zycron!: WorldBuild;
  activeWorld: 0 | 1 = 0;

  heroRig: HeroRig;
  crowd: CrowdRenderer;
  pickups: PickupVisuals;
  fx: FxManager;
  motor = new PlayerMotor();
  quests: QuestManager;
  hud: HudManager;

  save: SaveData;
  settings: SettingsData;

  entities: Entity[] = [];
  private nextEntityIdx = 1;
  private entityHome = new Map<number, { x: number; z: number }>();
  private entityLabels = new Map<number, string>();
  private bodyReported = new Set<number>();
  private wolfHowlCd = new Map<number, number>();
  private carryingBody: Entity | null = null;

  // Runtime gameplay timers & states
  private time = 0;
  private cameraDist: number = CONFIG.camera.distNormal;
  private camFocus = new THREE.Vector3(0, 4, 135);
  private snapCam = true;
  private camPosSmoothed = new THREE.Vector3();
  private phaseSwitchCd = 0;
  private senseActiveT = 0;
  private senseCd = 0;
  private parryTimer = 0;
  private attackCdT = 0;
  private comboIdx = 0;
  private comboResetT = 0;
  private lockedTargetIdx = -1;
  private flashlight = false;
  private autoPickupAcc = 0;
  private senseCacheAcc = 0;
  private lampAssignAcc = 0;
  private senseHumanCache: { x: number; y: number; z: number; color: number }[] = [];
  private senseItemCache: { x: number; y: number; z: number; color: number }[] = [];
  private humanSenseArr: { x: number; y: number; z: number; color: number }[] = [];
  private itemSenseArr: { x: number; y: number; z: number; color: number }[] = [];

  // Cinematic sync cutscene
  private syncCutsceneT = 0;
  private syncDuration = 2.6;
  private syncSpot: InteractableSpot | null = null;
  private syncStartAngle = 0;

  // Projectiles & lock ring
  private projectiles: Projectile[] = [];
  private lockRing: THREE.Mesh;

  // Lights & sky
  private hemi: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private pointPool: THREE.PointLight[] = [];
  private flashLight: THREE.PointLight;
  private fogEarth = new THREE.FogExp2(0x24303f, 0.0046);
  private fogZyc = new THREE.FogExp2(0x43254f, 0.0034);
  private earthSky!: THREE.Mesh;
  private zycSky!: THREE.Mesh;
  private zycMoonsGroup!: THREE.Group;

  // World awareness markers layer
  private wmLayer: HTMLDivElement;
  private wmEls: HTMLDivElement[] = [];
  private projVec = new THREE.Vector3();

  private loop: FixedLoop;
  private runningLoop = false;
  private disposed = false;
  private readyFlag = false;
  private fpsSmooth = 60;
  private autoSaveAcc = 0;
  private currentRegionName = "";
  private unsubGlobal: (() => void)[] = [];
  private vignetteEl: HTMLDivElement | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.save = makeNewSave();
    this.settings = { ...makeDefaultSettings(), ...storage.get<Partial<SettingsData>>("settings", {}) };

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance", alpha: false,
    });
    try {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
      this.rendererName = name || "unknown";
      this.softwareGL = /SwiftShader|llvmpipe|Software|Basic Render/i.test(this.rendererName);
    } catch { this.softwareGL = false; }
    if (this.softwareGL) this.settings.quality = "low";
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;

    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fovNormal, 16 / 9, 0.12, 760);
    this.input = new Input(canvas);
    this.input.sensitivity = this.settings.sensitivity;
    this.input.invertY = this.settings.invertY;
    this.audio = new SoundEngine();
    this.audio.setMuted(this.settings.muted);
    this.audio.setVolume(this.settings.volume);
    this.audio.setMood("title");

    // Materials & world building (synchronous deterministic)
    this.materials = new MaterialLibrary();
    this.materials.init(this.renderer);
    if (this.materials.glowTex) (this.materials.mats.lampGlow.userData as { glowTex?: THREE.Texture }).glowTex = this.materials.glowTex;
    initPropMats(this.materials.mats);
    this.scene.environment = this.materials.envMap;
    this.scene.environmentIntensity = 0.62;

    this.earth = buildEarthWorld(this.materials);
    this.zycron = buildZycronWorld(this.materials);
    this.scene.add(this.earth.group);
    this.scene.add(this.zycron.group);
    this.zycron.group.visible = false;

    // Lights
    this.hemi = new THREE.HemisphereLight(0x8ea8c8, 0x4a3c32, 1.15);
    this.scene.add(this.hemi);
    this.dirLight = new THREE.DirectionalLight(0xc8d8ee, 1.8);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.bias = -0.00045;
    this.dirLight.shadow.normalBias = 0.035;
    {
      const sc = this.dirLight.shadow.camera;
      sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 2; sc.far = 175;
      sc.updateProjectionMatrix();
    }
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);
    const numPL = this.softwareGL ? 4 : 8;
    for (let i = 0; i < numPL; i++) {
      const pl = new THREE.PointLight(0xffb866, 0, 24, 2);
      this.scene.add(pl);
      this.pointPool.push(pl);
    }
    this.flashLight = new THREE.PointLight(0xffe0a8, 0, 22, 1.6);
    this.scene.add(this.flashLight);

    // Sky domes & two moons
    this.buildSkies();

    // Actors / FX / Pickups
    this.heroRig = new HeroRig(this.scene, this.materials.mats.playerCape);
    this.crowd = new CrowdRenderer(this.scene);
    this.pickups = new PickupVisuals(this.scene);
    this.fx = new FxManager(this.scene);

    // Lock ring mesh
    const lrGeo = new THREE.RingGeometry(0.75, 0.95, 32);
    lrGeo.rotateX(-Math.PI / 2);
    this.lockRing = new THREE.Mesh(lrGeo, new THREE.MeshBasicMaterial({ color: 0xffd45c, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    this.lockRing.visible = false;
    this.scene.add(this.lockRing);

    // Quest manager
    this.quests = new QuestManager(this.save, {
      toast: (t, k) => this.hud.toast(t, k),
      chapterBanner: (l, t, n, e, s) => this.hud.chapterBanner(l, t, n, e, s),
      sfx: (n) => this.audio.sfx(n),
      autoSave: () => this.saveGame(),
      onChapterEnter: (ch, isFirst) => this.handleChapterEnter(ch.worldStart, !!isFirst),
      onStageEnter: (st, ch) => this.handleStageEnter(st, ch),
      onLauraFollowChange: (f) => { this.save.missionFlags.lauraFollowing = f ? 1 : 0; },
      onEndingReady: () => {
        if (this.fsm.state === "playing") this.hud.toast("全部主线已完成！随时可以装订其他结局或解锁隐藏真结局。", "gold");
      },
    });
    this.quests.setWorlds(this.earth, this.zycron);

    // HUD
    const overlay = document.getElementById("ui-overlay") || document.body;
    this.hud = new HudManager(overlay as HTMLElement, {
      onNewGame: () => this.startNewGame(),
      onContinue: () => this.continueGame(),
      onResume: () => this.resumeFromPause(),
      onSave: () => this.saveGame(),
      onReturnToTitle: () => this.returnToTitle(),
      onOpenModal: (type, payload) => this.openModal(type as ModalType, payload),
      onCloseModal: () => this.hud.closeModal(),
      onCloseAllModals: () => this.hud.closeAllModals(),
      onModalStateChange: (open, topType) => this.handleModalStateChange(open, topType),
      onSelectTool: (idx) => this.selectTool(idx),
      onShutter: () => this.takePhoto(),
      onBuyShop: (id) => this.buyShopItem(id),
      onUnlockSkill: (id) => this.unlockSkill(id),
      onChooseEnding: (id) => this.chooseEnding(id),
      onRespawn: () => this.respawn(),
      onContinueFreeRoam: () => this.continueFreeRoam(),
      onDialogueEffect: (ef) => this.handleDialogueEffect(ef),
      onDialogueTalkCredit: (tag) => this.quests.onTalkTag(tag),
      onPalmComplete: (tag) => this.completePalm(tag),
      onTrackContract: (cid) => this.trackContract(cid),
      onSetWaypoint: (x, z, w) => this.setCustomWaypoint(x, z, w),
      onClearWaypoint: () => { this.customWaypoint = null; this.hud.currentWaypoint = null; },
      onFastTravel: (vpId) => this.fastTravelTo(vpId),
      onChangeSetting: (k, v) => this.changeSetting(k, v),
      sfx: (n) => this.audio.sfx(n),
    });
    this.hud.setWorldData({ earth: this.earth, zycron: this.zycron });
    this.hud.setPhaseUi("title", this.hasSave());
    this.hud.updateSettingsUi(this.settings);
    this.hud.setJoystickCallback = (x, z) => this.input.setVirtualMove(x, z);
    this.hud.setTouchHold = (c, d) => this.input.setVirtualHeld(c, d);
    this.hud.pressVirtualAction = (c) => this.input.press(c);

    // World markers layer
    this.wmLayer = document.createElement("div");
    this.wmLayer.className = "wm-layer";
    (overlay as HTMLElement).appendChild(this.wmLayer);
    for (let i = 0; i < 18; i++) {
      const d = document.createElement("div");
      d.className = "wm-marker";
      d.style.display = "none";
      this.wmLayer.appendChild(d);
      this.wmEls.push(d);
    }

    // Motor hooks
    this.motor.onEvent = (ev) => this.handleMotorEvent(ev);
    this.motor.onNoise = (x, z, r) => this.emitNoise(x, z, r, false);

    // Post-processing composer (only constructed/enabled on high quality preset)
    if (this.settings.quality === "high" && !this.softwareGL) this.setupComposer();
    // Subtle CSS cinematic vignette (zero WebGL passes)
    this.vignetteEl = document.createElement("div");
    this.vignetteEl.style.cssText = "position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center, rgba(0,0,0,0) 56%, rgba(5,8,16,0.34) 100%);z-index:2;";
    overlayParentPrepend(this.canvas, this.vignetteEl);
    this.applyQualitySettings();
    this.applyWorldVisuals(0);

    // Build initial entities for title backdrop & initial play
    this.rebuildEntities();
    this.motor.resetTo(EARTH_LM.spawn.x, this.groundAt(EARTH_LM.spawn.x, EARTH_LM.spawn.z, 0), EARTH_LM.spawn.z, Math.PI);
    this.motor.camYaw = 0;
    this.save.x = this.motor.x; this.save.y = this.motor.y; this.save.z = this.motor.z;

    // Global listeners
    this.bindGlobalListeners();
    this.resize();

    // Start loop
    this.loop = new FixedLoop({ update: (dt) => this.tick(dt), render: (a, realDt) => this.render(realDt) });
    this.loop.start();
    this.runningLoop = true;

    // Test hooks
    this.installTestHooks();
  }

  // -------------------------------------------------------------------------
  // Setup helpers
  // -------------------------------------------------------------------------
  private setupComposer(): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (this.softwareGL || this.settings.quality !== "high") return;
    const w = Math.max(2, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(2, this.canvas.clientHeight || window.innerHeight);
    const pr = this.renderer.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(Math.floor(w * pr), Math.floor(h * pr), {
      type: THREE.HalfFloatType,
      samples: 2,
    });
    const composer = new EffectComposer(this.renderer, rt);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.42, 0.92);
    composer.addPass(bloom);
    this.bloomPass = bloom;
    const grade = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTint: { value: new THREE.Vector3(1.0, 0.99, 1.02) },
        uWarmth: { value: 0.0 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform vec3 uTint; uniform float uWarmth; varying vec2 vUv;
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          vec3 col = c.rgb * uTint;
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(col, col + vec3(0.025, 0.012, -0.015) * uWarmth, 0.7);
          vec2 d = vUv - 0.5;
          float vig = 1.0 - dot(d, d) * 0.42;
          col *= vig;
          col = mix(vec3(lum), col, 1.06);
          gl_FragColor = vec4(max(col, vec3(0.0)), c.a);
        }`,
    });
    this.gradePass = grade;
    composer.addPass(grade);
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  applyQualitySettings(): void {
    const q = QUALITY_PRESETS[this.settings.quality];
    const pr = this.softwareGL ? 0.7 : q.pixelRatio;
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = q.shadows && !this.softwareGL;
    this.dirLight.castShadow = q.shadows && !this.softwareGL;
    if (this.dirLight.shadow.map) {
      this.dirLight.shadow.map.dispose();
      this.dirLight.shadow.map = null;
    }
    this.dirLight.shadow.mapSize.set(q.shadowSize, q.shadowSize);
    this.fx.particleScale = this.softwareGL ? 0.45 : q.particleScale;
    if (this.settings.quality === "high" && !this.softwareGL) {
      if (!this.composer) this.setupComposer();
      if (this.bloomPass) this.bloomPass.enabled = true;
    } else if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null; this.gradePass = null;
    }
    // Direct render uses renderer tone mapping + sRGB natively; composer uses OutputPass
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.settings.quality === "high" && this.composer ? 1.0 : 1.06;
    this.resize();
    this.hud.updateSettingsUi(this.settings);
  }

  private buildSkies(): void {
    const mkSky = (isZycron: boolean) => {
      const geo = new THREE.SphereGeometry(640, 32, 20);
      const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uTop: { value: new THREE.Color(isZycron ? 0x140b30 : 0x18253a) },
          uMid: { value: new THREE.Color(isZycron ? 0x3c1f68 : 0x334763) },
          uBot: { value: new THREE.Color(isZycron ? 0x43254f : 0x24303f) },
          uFog: { value: new THREE.Color(isZycron ? 0x43254f : 0x24303f) },
          uStars: { value: isZycron ? 1.0 : 0.0 },
        },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; uniform vec3 uFog; uniform float uStars;
          varying vec3 vDir;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
          void main(){
            float y = clamp(vDir.y, -0.2, 1.0);
            vec3 col = y < 0.28 ? mix(uBot, uMid, smoothstep(0.0, 0.28, y)) : mix(uMid, uTop, smoothstep(0.28, 0.88, y));
            if (uStars > 0.5) {
              float sunset = pow(max(0.0, dot(normalize(vec2(vDir.x, vDir.z)), normalize(vec2(-0.85, 0.35)))), 4.0);
              col += vec3(0.16, 0.055, 0.02) * sunset * exp(-pow(max(0.0, y - 0.03) * 6.5, 2.0)) * smoothstep(-0.02, 0.06, y);
            }
            if (uStars > 0.5) {
              vec2 uv = vec2(atan(vDir.z, vDir.x)*18.0, vDir.y*28.0);
              vec2 cell = floor(uv);
              vec2 f = fract(uv) - 0.5;
              float rnd = hash(cell);
              if (rnd > 0.955 && vDir.y > 0.05) {
                float d = length(f);
                float tw = 0.65 + 0.35*sin(uTime*2.5 + rnd*60.0);
                col += vec3(1.0, 0.92, 0.82) * smoothstep(0.22, 0.0, d) * tw * 1.3;
              }
              // Violet nebula band
              float band = exp(-pow((vDir.x*0.7 + vDir.y*0.5 - 0.3)*3.2, 2.0));
              col += vec3(0.22, 0.06, 0.28) * band * (0.7 + 0.3*sin(vDir.z*9.0 + uTime*0.04));
            } else {
              // Soft overcast cloud strata in rainy port sky
              float cl = sin(vDir.x*8.0 + uTime*0.015)*0.5 + sin(vDir.z*11.0 - uTime*0.01)*0.35 + sin((vDir.x+vDir.z)*17.0)*0.15;
              col += vec3(0.05, 0.055, 0.065) * smoothstep(-0.2, 0.8, cl) * smoothstep(0.05, 0.4, y);
            }
            col = mix(uFog, col, smoothstep(-0.02, 0.08, vDir.y));
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.renderOrder = -10;
      this.scene.add(m);
      return m;
    };
    this.earthSky = mkSky(false);
    this.zycSky = mkSky(true);

    // Two moons for Zycron (big golden moon + smaller copper moon) with maria surface & soft halos
    this.zycMoonsGroup = new THREE.Group();
    const mc = document.createElement("canvas");
    mc.width = 256; mc.height = 256;
    const mctx = mc.getContext("2d")!;
    const mg = mctx.createRadialGradient(116, 110, 12, 128, 128, 126);
    mg.addColorStop(0, "#ffffff");
    mg.addColorStop(0.72, "#f5efe2");
    mg.addColorStop(1, "#cbbda6");
    mctx.fillStyle = mg; mctx.fillRect(0, 0, 256, 256);
    // Soft lunar maria blotches (deterministic pseudo-random)
    let mSeed = 421;
    const mRnd = () => { mSeed = (mSeed * 16807) % 2147483647; return (mSeed - 1) / 2147483646; };
    for (let i = 0; i < 46; i++) {
      const a = mRnd() * Math.PI * 2, d = Math.sqrt(mRnd()) * 92;
      const cx = 128 + Math.cos(a) * d, cy = 128 + Math.sin(a) * d, rr = 8 + mRnd() * 26;
      const g = mctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, "rgba(140,126,110,0.24)");
      g.addColorStop(1, "rgba(140,126,110,0)");
      mctx.fillStyle = g; mctx.beginPath(); mctx.arc(cx, cy, rr, 0, Math.PI * 2); mctx.fill();
    }
    const moonTex = new THREE.CanvasTexture(mc);
    moonTex.colorSpace = THREE.SRGBColorSpace;

    const haloCanvas = document.createElement("canvas");
    haloCanvas.width = haloCanvas.height = 128;
    const hctx = haloCanvas.getContext("2d")!;
    const hg = hctx.createRadialGradient(64, 64, 10, 64, 64, 64);
    hg.addColorStop(0, "rgba(255,230,180,0.34)");
    hg.addColorStop(0.38, "rgba(255,190,140,0.16)");
    hg.addColorStop(1, "rgba(255,160,120,0)");
    hctx.fillStyle = hg; hctx.fillRect(0, 0, 128, 128);
    const haloTex = new THREE.CanvasTexture(haloCanvas);

    const makeMoon = (dir: THREE.Vector3, r: number, colHex: number, haloScale: number, haloCol: number) => {
      const dist = 590;
      const pos = dir.clone().normalize().multiplyScalar(dist);
      const moon = new THREE.Mesh(new THREE.CircleGeometry(r * 0.71, 48), new THREE.MeshBasicMaterial({ map: moonTex, color: colHex, side: THREE.DoubleSide, fog: false, depthTest: false, depthWrite: false }));
      moon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().negate().normalize());
      moon.position.copy(pos);
      moon.renderOrder = -9;
      this.zycMoonsGroup.add(moon);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: haloCol, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false }));
      sp.scale.setScalar(haloScale * 0.71);
      sp.position.copy(pos);
      sp.renderOrder = -9;
      this.zycMoonsGroup.add(sp);
    };
    makeMoon(new THREE.Vector3(-0.11, 0.23, -1.0), 47, 0xffe6b0, 275, 0xffd899);
    makeMoon(new THREE.Vector3(0.13, 0.155, -1.0), 24, 0xee7456, 140, 0xff8c66);
    // Keep group renderOrder at 0 so groupOrder does not override child renderOrder (-9 vs sky -10 vs world 0)
    this.zycMoonsGroup.renderOrder = 0;
    this.scene.add(this.zycMoonsGroup);
  }

  resize(): void {
    if (this.disposed) return;
    const w = window.innerWidth || this.canvas.clientWidth || 1280;
    const h = window.innerHeight || this.canvas.clientHeight || 720;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(w, h);
  }

  private groundAt(x: number, z: number, world: number): number {
    const phys = world === 0 ? this.earth.physics : this.zycron.physics;
    const mask = 1 << world;
    return phys.groundHeightAt(x, z, phys.terrainY(x, z) + 2, 2.5, mask);
  }

  // -------------------------------------------------------------------------
  // Global keyboard / lifecycle listeners
  // -------------------------------------------------------------------------
  private onKeyDown = (e: KeyboardEvent): void => {
    this.ensureAudio();
    if (e.code === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this.handleEscape();
      return;
    }
    if (this.fsm.state === "title") {
      if (e.code === "Space" && !e.repeat && !this.hud.isModalOpen()) {
        e.preventDefault();
        this.startNewGame();
      }
      return;
    }
    if (this.fsm.state === "gameover") {
      if ((e.code === "Space" || e.code === "KeyR") && !e.repeat) {
        e.preventDefault();
        this.respawn();
      }
      return;
    }
    if (this.fsm.state === "victory") return;

    // Modal-specific keyboard shortcuts
    const top = this.hud.currentModalType();
    if (top) {
      if (top === "dialogue") {
        if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          const chEl = document.getElementById("ba-dlg-choices") as HTMLElement | null;
          if (chEl && chEl.style.opacity !== "1") {
            (this.hud.root.querySelector('[data-act="dlg-skip"]') as HTMLButtonElement | null)?.click();
          } else {
            this.hud.triggerDialogueChoice(0);
          }
        } else if (e.code.startsWith("Digit")) {
          const n = Number(e.code.slice(5)) - 1;
          if (n >= 0 && n < 4) { e.preventDefault(); this.hud.triggerDialogueChoice(n); }
        }
      } else if (top === "monologue" && (e.code === "Space" || e.code === "KeyE" || e.code === "Enter")) {
        e.preventDefault();
        this.hud.closeModal();
        return;
      }
      // Toggle shortcuts close their own modal
      if (!e.repeat) {
        if ((e.code === "KeyI" || e.code === "Tab") && top === "codex") {
          e.preventDefault(); this.hud.closeAllModals();
        } else if (e.code === "KeyM" && top === "map") {
          e.preventDefault(); this.hud.closeModal();
        } else if (e.code === "KeyB" && top === "skills") {
          e.preventDefault(); this.hud.closeModal();
        }
      }
      return;
    }

    if (this.fsm.state !== "playing") return;
    if (e.repeat) return;
    switch (e.code) {
      case "KeyI":
      case "Tab":
        e.preventDefault();
        this.openModal("codex");
        break;
      case "KeyB":
        e.preventDefault();
        this.hud.openSkills(this.save);
        break;
      case "KeyM":
        e.preventDefault();
        this.openModal("map");
        break;
      case "KeyH":
        e.preventDefault();
        this.openModal("help");
        break;
      case "KeyP":
        e.preventDefault();
        this.openPause();
        break;
      default: break;
    }
  };

  private onPointerDownGlobal = (e: PointerEvent): void => {
    this.ensureAudio();
    // Clicking 3D canvas directly while playing: also request pointer lock if user double-clicked? Keep drag-to-look primary.
    const el = e.target as HTMLElement | null;
    if (el === this.canvas && this.fsm.state === "playing" && !this.hud.isModalOpen()) {
      // allow pointer lock on middle-click for players who prefer mouse-look lock
      if (e.button === 1) this.input.togglePointerLock();
    }
  };

  private onResize = (): void => this.resize();

  private bindGlobalListeners(): void {
    window.addEventListener("keydown", this.onKeyDown, true);
    window.addEventListener("pointerdown", this.onPointerDownGlobal, true);
    window.addEventListener("resize", this.onResize);
    this.unsubGlobal.push(() => {
      window.removeEventListener("keydown", this.onKeyDown, true);
      window.removeEventListener("pointerdown", this.onPointerDownGlobal, true);
      window.removeEventListener("resize", this.onResize);
    });
  }

  ensureAudio(): void {
    if (this.audioStarted) return;
    this.audioStarted = true;
    this.audio.init();
    this.audio.setMuted(this.settings.muted);
    this.audio.setVolume(this.settings.volume);
    this.audio.setMood(this.fsm.state === "title" ? "title" : this.activeWorld === 0 ? "earth" : "zycron");
  }

  private handleEscape(): void {
    if (this.fsm.state === "title") {
      if (this.hud.isModalOpen()) this.hud.closeModal();
      return;
    }
    if (this.fsm.state === "gameover" || this.fsm.state === "victory") return;
    if (this.hud.isModalOpen()) {
      const top = this.hud.currentModalType();
      if (top === "pause") this.hud.closeAllModals();
      else this.hud.closeModal();
      return;
    }
    if (this.fsm.state === "playing") this.openPause();
    else if (this.fsm.state === "paused") this.resumeFromPause();
  }

  private openPause(): void {
    if (this.fsm.state === "playing") this.fsm.transition("paused");
    this.hud.openModal("pause");
    this.input.exitLock();
  }

  openModal(type: ModalType, payload?: unknown): void {
    this.ensureAudio();
    this.audio.sfx("uiOpen");
    if (type === "codex") {
      this.hud.setSaveRef(this.save);
    } else if (type === "map") {
      this.hud.setMapMarkers(this.buildMapMarkerInfo());
      this.hud.currentWaypoint = this.customWaypoint;
    }
    this.hud.openModal(type, payload ?? (type === "typewriter" ? { save: this.save } : type === "skills" ? { save: this.save } : undefined));
  }

  private handleModalStateChange(open: boolean, topType: ModalType | null): void {
    if (!open && this.fsm.state === "gameover") {
      // Never leave player stranded in gameover state without its modal UI
      this.hud.setPhaseUi("gameover", true);
      return;
    }
    if (open) {
      this.input.clearActions();
      this.input.exitLock();
      if (topType === "pause" && this.fsm.state === "playing") this.fsm.transition("paused");
    } else {
      this.input.clearActions();
      if (this.fsm.state === "paused") this.fsm.transition("playing");
    }
  }

  resumeFromPause(): void {
    this.hud.closeAllModals();
    if (this.fsm.state === "paused") this.fsm.transition("playing");
    this.input.clearActions();
  }

  private safeToPlaying(): void {
    const s: GamePhase = this.fsm.state;
    if (s === "playing") return;
    if (s === "title" || s === "paused" || s === "gameover" || s === "victory") {
      if (this.fsm.state !== "playing") {
        try { this.fsm.transition("playing"); } catch { /* fallback via allowed transitions */ }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Game lifecycle: new game, continue, save, title, gameover, victory
  // -------------------------------------------------------------------------
  hasSave(): boolean {
    const s = storage.get<SaveData | null>("save", null);
    return !!(s && s.version === 3 && typeof s.x === "number");
  }

  startNewGame(): void {
    this.ensureAudio();
    this.input.clearActions();
    this.input.ignoreUntilRelease("Space");
    this.save = makeNewSave();
    this.applySaveToState(this.save, true);
    if (this.fsm.state !== "title") {
      if (this.fsm.state === "paused" || this.fsm.state === "gameover" || this.fsm.state === "victory") this.fsm.transition("playing");
    } else {
      this.fsm.transition("playing");
    }
    this.hud.closeAllModals();
    this.hud.setPhaseUi("playing", this.hasSave());
    this.quests = new QuestManager(this.save, this.buildQuestHooks());
    this.quests.setWorlds(this.earth, this.zycron);
    this.hud.setSaveRef(this.save);
    this.quests.init(true);
    this.motor.resetTo(EARTH_LM.spawn.x, this.groundAt(EARTH_LM.spawn.x, EARTH_LM.spawn.z, 0), EARTH_LM.spawn.z, Math.PI);
    this.motor.camYaw = 0;
    this.motor.pitch = 0.28;
    this.save.x = this.motor.x; this.save.y = this.motor.y; this.save.z = this.motor.z;
    this.snapCam = true;
    this.cameraDist = CONFIG.camera.distNormal;
    this.hurtCd = 2.0;
    this.saveGame();
    const touchUi = this.hud.root.classList.contains("is-touch");
    this.hud.toast(touchUi
      ? "左下摇杆移动 · 右侧按钮跳翻/攻击/互动/换相/治疗 · 点底部道具格切换工具"
      : "按 WASD 移动 · Shift 疾跑冲墙攀爬 · Space 跳跃 · Q 翻页换相 · V 灵视 · E 互动/刺杀", "gold");
    this.audio.setMood("earth");
  }

  continueGame(): boolean {
    const raw = storage.get<SaveData | null>("save", null);
    if (!raw || raw.version !== 3) {
      this.hud.toast("没有找到可读取的旧存档，已为你翻开新页。", "warn");
      this.startNewGame();
      return false;
    }
    this.ensureAudio();
    this.input.clearActions();
    this.input.ignoreUntilRelease("Space");
    this.save = { ...makeNewSave(), ...raw };
    if (!Number.isFinite(this.save.x) || !Number.isFinite(this.save.y) || !Number.isFinite(this.save.z)) {
      this.save.x = EARTH_LM.spawn.x; this.save.z = EARTH_LM.spawn.z; this.save.y = 2; this.save.world = 0;
    }
    this.save.missionFlags = { ...(raw.missionFlags || {}) };
    this.save.photos = Array.isArray(raw.photos) ? raw.photos : [];
    this.save.pagesOwned = Array.isArray(raw.pagesOwned) && raw.pagesOwned.length ? raw.pagesOwned : [0, 1, 2];
    this.applySaveToState(this.save, false);
    if (this.fsm.state !== "title") this.fsm.transition("playing");
    else this.fsm.transition("playing");
    this.hud.closeAllModals();
    this.hud.setPhaseUi("playing", true);
    this.quests = new QuestManager(this.save, this.buildQuestHooks());
    this.quests.setWorlds(this.earth, this.zycron);
    this.hud.setSaveRef(this.save);
    this.quests.init(false);
    const fs = this.earth.physics && this.save;
    const w = this.save.world;
    const phys = w === 0 ? this.earth.physics : this.zycron.physics;
    const safe = phys.findFreeSpot(this.save.x, this.save.y, this.save.z, 1 << w);
    this.motor.resetTo(safe.x, safe.y, safe.z, this.save.yaw || Math.PI);
    this.motor.camYaw = 0;
    this.snapCam = true;
    this.audio.setMood(w === 0 ? "earth" : "zycron");
    this.hud.toast("已从书页折角处继续你的旅程。", "gold");
    void fs;
    return true;
  }

  private applySaveToState(s: SaveData, _fresh: boolean): void {
    this.setActiveWorld(s.world, true);
    this.quests.save = s;
    this.carryingBody = null;
    this.projectiles = [];
    this.senseActiveT = 0;
    this.senseCd = 0;
    this.phaseSwitchCd = 0;
    this.lockedTargetIdx = -1;
    this.rebuildEntities();
  }

  saveGame(): void {
    if (this.save.world !== this.activeWorld) this.save.world = this.activeWorld;
    this.save.x = this.motor.x; this.save.y = this.motor.y; this.save.z = this.motor.z; this.save.yaw = this.motor.yaw;
    this.save.health = Math.max(1, this.save.health);
    try {
      storage.set("save", this.save);
    } catch { /* storage quota ignored */ }
  }

  returnToTitle(): void {
    const cur: GamePhase = this.fsm.state;
    if (cur !== "title") {
      this.saveGame();
      try { this.fsm.transition("title"); } catch { /* ok */ }
    }
    this.hud.closeAllModals();
    this.hud.setPhaseUi("title", this.hasSave());
    this.input.clearActions();
    this.input.exitLock();
    this.audio.setMood("title");
    this.audio.setDanger(0);
  }

  triggerGameOver(): void {
    if (this.fsm.state === "gameover") return;
    this.save.health = 0;
    this.carryingBody = null;
    this.hud.closeAllModals();
    if (this.fsm.state === "paused" || this.fsm.state === "playing" || this.fsm.state === "victory") {
      try { this.fsm.transition("gameover"); } catch { this.fsm = new GameStateMachine(); this.fsm.transition("playing"); this.fsm.transition("gameover"); }
    }
    this.hud.setPhaseUi("gameover", this.hasSave());
    this.input.exitLock();
    this.audio.sfx("bodyFall");
    this.audio.setDanger(0);
    this.audio.setMood(this.activeWorld === 0 ? "earth" : "zycron");
  }

  respawn(): void {
    this.input.clearActions();
    this.input.ignoreUntilRelease("Space");
    this.input.ignoreUntilRelease("KeyR");
    if (this.fsm.state === "gameover") {
      this.fsm.transition("playing");
    } else if (this.fsm.state === "paused" || this.fsm.state === "victory") {
      this.fsm.transition("playing");
    }
    this.hud.closeAllModals();
    this.save.health = this.save.maxHealth;
    this.save.notoriety = 0;
    this.save.missionFlags.lauraFollowing = this.save.missionFlags.lauraFollowing || 0;
    // Respawn at nearest typewriter / loom shrine / guild / spawn point in active world
    const world = this.getWorldBuild(this.activeWorld);
    let best: { x: number; z: number } = this.activeWorld === 0 ? EARTH_LM.spawn : { x: -66, z: 186 };
    let bestD = Infinity;
    for (const s of world.spots) {
      if (s.kind !== "typewriter" && s.kind !== "loomShrine") continue;
      const d = Math.hypot(s.x - this.motor.x, s.z - this.motor.z);
      if (d < bestD) { bestD = d; best = { x: s.x + 2.5, z: s.z + 2.5 }; }
    }
    // Keep Laura escort progression if dying during escort: teleport Laura too via rebuild
    const keepLaura = this.save.missionFlags.lauraFollowing;
    const keepMaiden = this.save.missionFlags.maidenFollowing;
    this.save.missionFlags.lauraFollowing = keepLaura;
    this.save.missionFlags.maidenFollowing = keepMaiden;
    this.rebuildEntities();
    const fs = world.physics.findFreeSpot(best.x, world.physics.terrainY(best.x, best.z), best.z, 1 << this.activeWorld);
    this.motor.resetTo(fs.x, fs.y, fs.z, Math.PI);
    this.motor.camYaw = 0;
    this.snapCam = true;
    this.projectiles = [];
    this.carryingBody = null;
    this.saveGame();
    this.hurtCd = 2.0;
    this.hud.toast("你在神龛灯下醒来，伤势已痊愈，所有收集与主线进度原样保留。", "gold");
    this.audio.sfx("heal");
  }

  chooseEnding(id: number): void {
    const e = ENDINGS[id];
    if (!e) return;
    if (id === 4 && !(this.save.synchronized.length >= 8 && this.save.pagesOwned.length >= 12)) {
      this.hud.toast(`隐藏真结局尚未解锁：同步制高点 ${this.save.synchronized.length}/8，手稿残页 ${this.save.pagesOwned.length}/12。`, "warn");
      this.audio.sfx("uiClick");
      return;
    }
    this.ensureAudio();
    if (!this.save.endingsUnlocked.includes(id)) this.save.endingsUnlocked.push(id);
    this.save.lastEnding = id;
    this.save.freeRoam = true;
    // Complete bind_finale objective in main quest if present (runs before closing modals; chapter may complete)
    const prevMainDone = this.save.mainDone;
    this.quests.onBindingComplete();
    if (!prevMainDone && this.save.mainDone) {
      // Quest auto-save ran; fine
    }
    this.hud.closeAllModals();
    if (this.fsm.state !== "victory") {
      if (this.fsm.state === "paused") this.fsm.transition("playing");
      if (this.fsm.state === "playing") this.fsm.transition("victory");
    }
    this.saveGame();
    this.hud.openVictory(id, this.save);
    this.audio.sfx("typewriterBell");
    this.audio.sfx("levelUp");
    this.audio.setMood("title");
  }

  continueFreeRoam(): void {
    this.hud.closeAllModals();
    if (this.fsm.state === "victory" || this.fsm.state === "paused") this.fsm.transition("playing");
    this.save.freeRoam = true;
    this.save.health = Math.max(this.save.health, this.save.maxHealth * 0.7);
    this.input.clearActions();
    this.audio.setMood(this.activeWorld === 0 ? "earth" : "zycron");
    this.hud.toast("自由漫游已开启：可继续收集纽扣/残页/剪报、完成契约，或回打字机装订其余结局。", "gold");
  }

  private buildQuestHooks() {
    return {
      toast: (t: string, k?: "info" | "gold" | "warn" | "success") => this.hud.toast(t, k),
      chapterBanner: (l: string, t: string, n: string, e: string, s?: string) => this.hud.chapterBanner(l, t, n, e, s),
      sfx: (n: string) => this.audio.sfx(n),
      autoSave: () => this.saveGame(),
      onChapterEnter: (ch: import("./types").MainChapterDef, isFirstLoad?: boolean) => this.handleChapterEnter(ch.worldStart, !!isFirstLoad),
      onStageEnter: (st: import("./types").QuestStage, ch: import("./types").MainChapterDef) => this.handleStageEnter(st, ch),
      onLauraFollowChange: (f: boolean) => { this.save.missionFlags.lauraFollowing = f ? 1 : 0; },
      onEndingReady: () => {
        if (this.fsm.state === "playing") this.hud.toast("全部主线已完成！可随时回打字机装订其余结局或冲击隐藏真结局。", "gold");
      },
    };
  }

  private handleChapterEnter(chWorld: number, isFirstLoad: boolean): void {
    if (!isFirstLoad) {
      if (chWorld === 0 || chWorld === 1) {
        if (this.activeWorld !== chWorld) {
          this.switchWorld(chWorld as 0 | 1, { force: true });
          this.hud.toast(`新的一章翻到了${chWorld === 1 ? "织书相 · 萨基尔-诺恩" : "现实相 · 波特蒂科纳加"}`, "gold");
        }
      }
      this.saveGame();
    }
  }

  private handleStageEnter(st: import("./types").QuestStage, _ch: import("./types").MainChapterDef): void {
    // Prepare courier at starting gate for tail chapter
    const hasTail = st.objectives.some((o) => o.kind === "tail" && o.tag === "courier");
    if (hasTail) {
      this.quests.resetTailState();
      const c = this.entities.find((e) => e.id === "courier" || e.questTag === "courier");
      if (c) { c.x = 118; c.z = -86; c.y = this.groundAt(118, -86, 0); c.yaw = Math.PI; c.state = "stationary"; c.anim = "idle"; }
      this.hud.toast("尾随任务开始：前往格里芬总部南门外的北岸步道（可用地图 M 追踪）", "info");
    }
    this.saveGame();
  }

  // -------------------------------------------------------------------------
  // Phase switching (Q) & world visuals
  // -------------------------------------------------------------------------
  switchWorld(target?: 0 | 1, opts?: { force?: boolean; dest?: { x: number; y?: number; z: number } }): boolean {
    if (!opts?.force && (this.fsm.state !== "playing" || this.hud.isModalOpen() || this.phaseSwitchCd > 0)) return false;
    const next: 0 | 1 = target !== undefined ? target : (this.activeWorld === 0 ? 1 : 0);
    if (next === this.activeWorld && opts?.dest === undefined && target !== undefined) return true;
    if (this.motor.mode === "hide") this.motor.exitHide(this.getWorldBuild(this.activeWorld).physics, 1 << this.activeWorld);
    if (this.carryingBody) this.dropCarriedBody();

    const prevX = opts?.dest ? opts.dest.x : this.motor.x;
    const prevY = opts?.dest && opts.dest.y !== undefined ? opts.dest.y : this.motor.y;
    const prevZ = opts?.dest ? opts.dest.z : this.motor.z;
    const oldYaw = this.motor.yaw;

    this.setActiveWorld(next, false);
    const phys = this.getWorldBuild(next).physics;
    const mask = 1 << next;
    const fs = phys.findFreeSpot(prevX, prevY, prevZ, mask);
    this.motor.resetTo(fs.x, fs.y + 0.02, fs.z, oldYaw);
    this.snapCam = true;
    this.phaseSwitchCd = CONFIG.phaseSwitchCooldown;
    this.save.world = next;

    this.hud.flashPhaseSwitch();
    this.audio.sfx("pageTurn");
    this.fx.burst(this.motor.x, this.motor.y + 1.2, this.motor.z, { count: 36, color: 0xffe39c, color2: next === 1 ? 0xc58aff : 0x9fd0ff, speed: 4, up: 3, life: 1.2, size: 0.13, gravity: 2 });
    this.quests.onInteractTag("tutorial_phase_switch");
    return true;
  }

  private setActiveWorld(w: 0 | 1, silent: boolean): void {
    this.activeWorld = w;
    this.earth.group.visible = w === 0;
    this.zycron.group.visible = w === 1;
    this.applyWorldVisuals(w);
    if (!silent) this.fx.activeWorld = w;
    else this.fx.activeWorld = w;
  }

  private applyWorldVisuals(w: 0 | 1): void {
    if (w === 0) {
      this.scene.fog = this.fogEarth;
      this.hemi.color.setHex(0x6c86ad);
      this.hemi.groundColor.setHex(0x252a33);
      this.hemi.intensity = 0.56;
      this.dirLight.color.setHex(0xb8d2ff);
      this.dirLight.intensity = 2.7;
      this.scene.environmentIntensity = 0.24;
      (this.materials.mats.windowGlow as THREE.MeshStandardMaterial).emissiveIntensity = 1.12;
      if (this.gradePass) { this.gradePass.uniforms.uTint.value.set(1.02, 1.0, 1.03); this.gradePass.uniforms.uWarmth.value = -0.3; }
    } else {
      this.scene.fog = this.fogZyc;
      this.hemi.color.setHex(0x8b62c8);
      this.hemi.groundColor.setHex(0x3d2833);
      this.hemi.intensity = 0.62;
      this.dirLight.color.setHex(0xffcb87);
      this.dirLight.intensity = 3.15;
      this.scene.environmentIntensity = 0.28;
      (this.materials.mats.windowGlow as THREE.MeshStandardMaterial).emissiveIntensity = 0.6;
      if (this.gradePass) { this.gradePass.uniforms.uTint.value.set(1.05, 0.98, 1.06); this.gradePass.uniforms.uWarmth.value = 0.4; }
    }
    this.earthSky.visible = w === 0;
    this.zycSky.visible = w === 1;
    this.zycMoonsGroup.visible = w === 1;
  }

  getWorldBuild(w: number): WorldBuild {
    return w === 0 ? this.earth : this.zycron;
  }

  // -------------------------------------------------------------------------
  // Settings
  // -------------------------------------------------------------------------
  changeSetting<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void {
    (this.settings[key] as SettingsData[K]) = value;
    storage.set("settings", this.settings);
    if (key === "quality") this.applyQualitySettings();
    if (key === "sensitivity") this.input.sensitivity = value as number;
    if (key === "invertY") this.input.invertY = value as boolean;
    if (key === "muted") this.audio.setMuted(value as boolean);
    if (key === "volume") this.audio.setVolume(value as number);
    this.hud.updateSettingsUi(this.settings);
  }

  // -------------------------------------------------------------------------
  // Entity spawning
  // -------------------------------------------------------------------------
  private createBaseEntity(opts: Partial<Entity> & Pick<Entity, "world" | "x" | "y" | "z">): Entity {
    const idx = this.nextEntityIdx++;
    const e: Entity = {
      idx,
      id: opts.id ?? `e_${idx}`,
      world: opts.world,
      archetype: opts.archetype ?? "civilianM",
      kind: opts.kind ?? "guard",
      x: opts.x, y: opts.y, z: opts.z,
      yaw: opts.yaw ?? 0,
      vx: 0, vz: 0,
      hp: opts.hp ?? 70, maxHp: opts.hp ?? 70,
      state: (opts.state as AIState) ?? "patrol",
      suspicion: 0, lastSeenX: opts.x, lastSeenZ: opts.z, lastSeenY: opts.y,
      patrol: opts.patrol ?? [], patrolIdx: 0, pauseTimer: Math.random() * 2,
      anim: "idle", animTime: Math.random() * 8, speedRatio: 0,
      attackCd: 0.5 + Math.random(), windup: 0, windupMax: 0.72,
      staggerT: 0, hitFlashT: 0, searchTimer: 0, callCooldown: 0,
      skinColor: opts.skinColor ?? 0xe5bea0,
      clothColor: opts.clothColor ?? 0x4d4338,
      accentColor: opts.accentColor ?? 0x2c251e,
      canClimb: opts.canClimb,
      stationary: opts.stationary,
      isMajorTarget: opts.isMajorTarget,
      contractId: opts.contractId,
      questTag: opts.questTag,
      hasLantern: opts.hasLantern,
      isStoryEssential: opts.isStoryEssential,
      carriedByPlayer: false,
      onRoof: opts.onRoof,
      roofY: opts.roofY,
      noRespawn: opts.noRespawn,
      deadAge: 0,
      talkCooldown: 0,
    };
    this.entityHome.set(idx, { x: e.x, z: e.z });
    return e;
  }

  private clothFor(a: string, custom?: number): number {
    if (custom !== undefined) return custom;
    switch (a) {
      case "police": return 0x243452;
      case "detective": return 0x4f4136;
      case "detectiveElite": return 0x2b2930;
      case "bruiser": return 0x5f3b2d;
      case "sniGuard": return 0x8e2e30;
      case "sniElite": return 0x6d1f2a;
      case "sniArcher": return 0x632633;
      case "overseer": return 0x6e5234;
      case "priest": return 0xe8d7b0;
      case "noble": return 0x5a2d6e;
      case "weaver": return 0xb8a48a;
      case "assassinNpc": return 0x24222f;
      default: return 0x465266;
    }
  }

  rebuildEntities(): void {
    this.entities = [];
    this.nextEntityIdx = 1;
    this.entityHome.clear();
    this.entityLabels.clear();
    this.bodyReported.clear();
    this.carryingBody = null;

    // World guards & special non-hostiles
    for (const world of [this.earth, this.zycron]) {
      for (const g of world.guards) {
        if (g.id && this.save.missionFlags["dead_" + g.id]) continue;
        let kind: EntityKind = "guard";
        let hp = 75;
        if (g.kind === "elite") { kind = "elite"; hp = g.archetype === "bruiser" ? 95 : 125; }
        else if (g.kind === "archer") { kind = "archer"; hp = 60; }
        else if (g.kind === "target") { kind = "target"; hp = g.id === "regent" ? 380 : 150; }
        else if (g.kind === "wolf") { kind = "wolf"; hp = 55; }
        else if (g.kind === "civilian") { kind = "civilian"; hp = 50; }
        if (g.id === "courier") { kind = "courier"; hp = 80; }
        if (g.archetype === "sniElite" && kind === "guard") { kind = "elite"; hp = 125; }
        const yHint = g.y;
        const mask = 1 << world.world;
        let py = yHint !== undefined
          ? world.physics.groundHeightAt(g.x, g.z, yHint + 3, 4, mask)
          : world.physics.groundHeightAt(g.x, g.z, world.physics.terrainY(g.x, g.z) + 2, 2.5, mask);
        let px = g.x, pz = g.z;
        if (kind !== "civilian" && world.physics.isBlocked(px, py + 0.05, pz, 0.38, 1.7, mask)) {
          const fs = world.physics.findFreeSpot(px, py, pz, mask);
          px = fs.x; py = fs.y; pz = fs.z;
        }
        const e = this.createBaseEntity({
          id: g.id || `${world.key}_g_${g.x}_${g.z}`,
          world: world.world, x: px, y: py, z: pz,
          archetype: g.archetype, kind, hp,
          clothColor: this.clothFor(g.archetype, g.cloth),
          accentColor: kind === "elite" ? 0xb89040 : 0x2d261f,
          patrol: g.patrol || [],
          stationary: g.stationary || kind === "target",
          hasLantern: g.hasLantern,
          questTag: g.questTag,
          noRespawn: kind === "target" || kind === "courier" || !!g.questTag,
          state: (g.stationary || g.archetype === "priest") ? "stationary" : "patrol",
          isMajorTarget: kind === "target",
          name: undefined,
        } as Partial<Entity> & Pick<Entity, "world" | "x" | "y" | "z">);
        if (g.y !== undefined || yHint !== undefined || py > world.physics.terrainY(px, pz) + 2.5) {
          e.onRoof = true;
          e.roofY = py;
        }
        if (g.name) this.entityLabels.set(e.idx, g.name);
        if (g.id === "courier") { e.stationary = true; e.patrol = []; }
        this.entities.push(e);
      }

      // Story NPCs
      for (const n of world.npcs) {
        const mask = 1 << world.world;
        const py = n.y !== undefined ? n.y : world.physics.groundHeightAt(n.x, n.z, world.physics.terrainY(n.x, n.z) + 1.5, 2, mask);
        const e = this.createBaseEntity({
          id: `story_${world.world}_${n.questTag}`,
          world: world.world, x: n.x, y: py, z: n.z,
          archetype: n.archetype, kind: "story", hp: 200,
          clothColor: n.cloth, skinColor: n.skin ?? 0xecc6ab, accentColor: 0xd8b24c,
          questTag: n.questTag, stationary: true, state: "stationary",
          isStoryEssential: true, noRespawn: true, patrol: n.patrol || [],
        });
        this.entityLabels.set(e.idx, n.name);
        this.entities.push(e);
      }

      // Procedural ambient citizens for living streets & blending in crowds
      this.spawnAmbientCivilians(world.world, world);
    }

    // 12 Contracts (spawn on their resolved platforms / grounds, skip already completed)
    for (const ct of CONTRACTS) {
      if (this.save.completedContracts.includes(ct.id)) continue;
      const world = this.getWorldBuild(ct.world);
      const mask = 1 << ct.world;
      const refY = ct.y !== undefined ? ct.y : world.physics.terrainY(ct.x, ct.z) + 2;
      let gy = world.physics.groundHeightAt(ct.x, ct.z, refY + 3.5, 4, mask);
      const fs = world.physics.findFreeSpot(ct.x, gy, ct.z, mask);
      const tx = fs.x, tz = fs.z;
      gy = fs.y;
      // Build small patrol loop inside roof/platform height neighborhood
      const patrol: [number, number][] = [];
      const r = ct.y !== undefined ? Math.min(3.2, ct.patrolRadius) : Math.min(8, ct.patrolRadius * 0.65);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + ct.id;
        const cx = tx + Math.cos(a) * r, cz = tz + Math.sin(a) * r;
        const cy = world.physics.groundHeightAt(cx, cz, gy + 1, 1.5, mask);
        if (Math.abs(cy - gy) < 1.6 && !world.physics.isBlocked(cx, cy + 0.05, cz, 0.4, 1.7, mask)) patrol.push([cx, cz]);
      }
      patrol.push([tx, tz]);
      const hp = ct.id === 10 || ct.id === 11 ? 155 : ct.difficult ? 150 : 100;
      const e = this.createBaseEntity({
        id: `contract_${ct.id}`,
        world: ct.world, x: tx, y: gy, z: tz,
        archetype: ct.archetype, kind: "target", hp,
        clothColor: this.clothFor(ct.archetype),
        accentColor: 0xd8ae48,
        patrol, stationary: false, isMajorTarget: true,
        contractId: ct.id, questTag: `contract_${ct.id}`, noRespawn: true,
        state: patrol.length > 1 ? "patrol" : "stationary",
        onRoof: ct.y !== undefined || gy > world.physics.terrainY(tx, tz) + 2.5, roofY: gy,
      });
      this.entityLabels.set(e.idx, `${ct.title} · ${ct.name}`);
      this.entities.push(e);
    }
  }

  private spawnAmbientCivilians(worldId: 0 | 1, world: WorldBuild): void {
    const rng = mulberry32(worldId === 0 ? 1934 : 7701);
    const mask = 1 << worldId;
    const physics = world.physics;
    const tryAdd = (x: number, z: number, archetype: string, color: number, patrol: [number, number][]) => {
      const y = physics.groundHeightAt(x, z, physics.terrainY(x, z) + 1.5, 2, mask);
      if (y < (worldId === 0 ? -4 : -0.5)) return; // don't spawn in water
      const fs = physics.isBlocked(x, y + 0.05, z, 0.36, 1.7, mask) ? physics.findFreeSpot(x, y, z, mask) : { x, y, z };
      const e = this.createBaseEntity({
        id: `civ_${worldId}_${this.nextEntityIdx}`,
        world: worldId, x: fs.x, y: fs.y, z: fs.z,
        archetype, kind: "civilian", hp: 40,
        clothColor: color, skinColor: [0xeec6a8, 0xd8ab86, 0xf2cfb4, 0xc8946e][Math.floor(rng() * 4)],
        accentColor: 0x3a3128, patrol, stationary: false, state: "patrol",
      });
      this.entities.push(e);
    };

    if (worldId === 0) {
      const dressColors = [0x7e4452, 0x365668, 0x8c6b3c, 0x4c6448, 0x6c4f78, 0x9c8464, 0x3f4d5e];
      const coatColors = [0x3b4658, 0x4f3f32, 0x293d36, 0x5a3a3a, 0x2b2f38, 0x6a5c48];
      const avenues = [-108, -54, 0, 54, 108];
      for (let i = 0; i < 52; i++) {
        const ax = avenues[i % avenues.length] + (i % 2 === 0 ? -9.4 : 9.4);
        const z0 = 56 + rng() * 140;
        const len = 16 + rng() * 24;
        const isF = rng() < 0.5;
        tryAdd(ax, z0, isF ? "civilianF" : "civilianM", isF ? dressColors[i % dressColors.length] : coatColors[i % coatColors.length], [[ax, z0], [ax, Math.min(200, z0 + len)]]);
      }
      // Promenade & market strollers
      for (let i = 0; i < 14; i++) {
        const px = -95 + rng() * 215;
        tryAdd(px, -62 + (rng() - 0.5) * 4, i % 2 ? "civilianF" : "civilianM", dressColors[i % dressColors.length], [[px, -62], [px + 22, -62]]);
      }
      // Hooverville residents around shantytown center
      for (let i = 0; i < 14; i++) {
        const px = 244 + rng() * 56, pz = 114 + rng() * 50;
        tryAdd(px, pz, i % 2 ? "civilianF" : "civilianM", coatColors[i % coatColors.length], [[px, pz], [px + 8, pz + 5]]);
      }
    } else {
      const robeCols = [0x8c6a4c, 0x5c4b73, 0x3e5c78, 0x8f3d3d, 0xb08a56, 0x3d6a56, 0x6d5844];
      for (let i = 0; i < 58; i++) {
        const alongRoyal = i % 2 === 0;
        const px = alongRoyal ? (i % 4 < 2 ? -13 : 13) + (rng() - 0.5) * 3 : (rng() - 0.5) * 280;
        const pz = alongRoyal ? 24 + rng() * 140 : -230 + rng() * 380;
        const isNoble = i % 7 === 0;
        const arch = isNoble ? "noble" : i % 3 === 0 ? "weaver" : i % 5 === 0 ? "civilianF" : "civilianM";
        const len = 14 + rng() * 18;
        tryAdd(px, pz, arch, robeCols[i % robeCols.length], [[px, pz], [alongRoyal ? px : px + len * 0.4, alongRoyal ? pz - len : pz]]);
      }
      // Bazaar shoppers
      for (let i = 0; i < 16; i++) {
        const px = 96 + rng() * 44, pz = 26 + rng() * 16;
        tryAdd(px, pz, i % 3 === 0 ? "noble" : "weaver", robeCols[i % robeCols.length], [[px, pz], [px + 12, pz + 3]]);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Loop control (StrictMode-safe)
  // -------------------------------------------------------------------------
  pauseLoop(): void {
    if (this.loop && this.runningLoop) {
      this.loop.stop();
      this.runningLoop = false;
    }
  }

  resumeLoop(): void {
    if (this.disposed) return;
    if (!this.runningLoop) {
      this.loop.start();
      this.runningLoop = true;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pauseLoop();
    for (const u of this.unsubGlobal) u();
    this.unsubGlobal = [];
    this.input.dispose();
    this.audio.dispose();
    this.hud.dispose();
    this.fx.dispose();
    this.crowd.dispose(this.scene);
    this.heroRig.dispose(this.scene);
    this.pickups.dispose();
    this.wmLayer.remove();
    this.vignetteEl?.remove();
    this.lockRing.geometry.dispose();
    (this.lockRing.material as THREE.Material).dispose();
    if (this.composer) this.composer.dispose();
    this.renderer.dispose();
  }

  // -------------------------------------------------------------------------
  // Runtime gameplay fields (part 3)
  // -------------------------------------------------------------------------
  private activeTool = 0;
  customWaypoint: { x: number; z: number; world: number } | null = null;
  private blendingCrowd = false;
  private camShake = 0;
  private lastCombatMusic = false;
  private combatDangerNow = false;
  private parryWindowOpen = false;
  private promptText = "";
  private promptSubText = "";
  private statusBadges: string[] = [];
  private syncGuardT = 0;
  private hurtCd = 0;
  private regionCheckAcc = 0;
  private storySubtitleAcc = 0;
  private hudTickAcc = 0;

  get isDisposed(): boolean { return this.disposed; }

  // -------------------------------------------------------------------------
  // Main simulation step (fixed 1/60 s)
  // -------------------------------------------------------------------------
  private tick(dt: number): void {
    if (this.disposed) return;
    const active = this.fsm.state === "playing" && !this.hud.isModalOpen();
    if (!active) {
      this.input.clearActions();
      this.input.consumeLook();
      return;
    }

    this.time += dt;
    this.save.playSeconds += dt;
    this.phaseSwitchCd = Math.max(0, this.phaseSwitchCd - dt);
    this.senseCd = Math.max(0, this.senseCd - dt);
    this.senseActiveT = Math.max(0, this.senseActiveT - dt);
    this.parryTimer = Math.max(0, this.parryTimer - dt);
    this.hurtCd = Math.max(0, this.hurtCd - dt);
    this.attackCdT = Math.max(0, this.attackCdT - dt);
    this.comboResetT = Math.max(0, this.comboResetT - dt);
    if (this.comboResetT <= 0) this.comboIdx = 0;
    this.camShake = Math.max(0, this.camShake - dt * 2.4);
    this.storySubtitleAcc = Math.max(0, this.storySubtitleAcc - dt);

    this.autoSaveAcc += dt;
    if (this.autoSaveAcc >= 25) {
      this.autoSaveAcc = 0;
      this.saveGame();
    }

    // Synchronize cinematic orbit (non-modal, skippable)
    if (this.syncCutsceneT > 0) {
      this.syncCutsceneT = Math.max(0, this.syncCutsceneT - dt);
      this.syncGuardT = Math.max(0, this.syncGuardT - dt);
      const skip = this.syncGuardT <= 0 && (this.input.consumeAction("Space") || this.input.consumeAction("KeyE") || this.input.consumeAction("MouseLeft"));
      this.motor.update(dt, { moveX: 0, moveZ: 0, sprint: false, jumpPressed: false, jumpHeld: false, crouchToggle: false }, this.makeMotorContext(true));
      this.motor.advancePoseClock(dt);
      this.input.clearActions();
      if (skip || this.syncCutsceneT <= 0) {
        this.syncCutsceneT = 0;
        this.motor.mode = "ground";
        this.motor.grounded = true;
        this.motor.anim = "idle";
        this.hud.toast("鸟瞰同步完成：按 M 打开地图即可从这里飞跃传送，或从高处信仰之跃！（Shift+Space）", "gold");
        this.saveGame();
      }
      return;
    }

    const camLook = this.input.consumeLook();
    if (camLook.wheel) {
      this.cameraDist = Math.max(3.0, Math.min(13.5, this.cameraDist + camLook.wheel * 0.004));
    }

    // Discrete action keys
    if (this.input.consumeAction("Digit1")) this.selectTool(0);
    if (this.input.consumeAction("Digit2")) this.selectTool(1);
    if (this.input.consumeAction("Digit3")) this.selectTool(2);
    if (this.input.consumeAction("Digit4")) this.selectTool(this.activeTool === 3 ? 0 : 3);
    if (this.input.consumeAction("Digit5")) this.selectTool(4);

    if (this.input.consumeAction("KeyQ")) this.switchWorld();
    if (this.input.consumeAction("KeyV")) this.activateSonar();
    if (this.input.consumeAction("KeyL")) {
      this.flashlight = !this.flashlight;
      this.audio.sfx("uiClick");
    }
    if (this.input.consumeAction("KeyF")) this.whistle();
    if (this.input.consumeAction("KeyG")) this.useMedkit();
    if (this.input.consumeAction("KeyX")) this.toggleLockTarget();
    if (this.input.consumeAction("KeyR")) this.handleCarryBody();
    if (this.input.consumeAction("KeyE")) this.handleInteract();

    const parryPressed = this.input.consumeAction("Parry") || this.input.consumeAction("KeyK");
    if (parryPressed) this.handleParry();

    const mouseAttack = this.input.consumeAction("MouseLeft");
    const keyAttack = this.input.consumeAction("KeyJ");
    if (mouseAttack || keyAttack) {
      if (this.activeTool === 3 && mouseAttack) this.takePhoto();
      else this.handlePrimaryAttack();
    }

    // Carried body slows non-sh_3 movement slightly (handled via sprint flag & pose)
    const jumpPressed = this.input.consumeAction("Space");
    const sprintHeld = this.input.isDown("ShiftLeft") || this.input.isDown("ShiftRight");
    const shiftSpaceLeap = jumpPressed && sprintHeld && this.motor.mode === "ground" && this.motor.dropHeight > 7;
    const crouchToggle = this.input.consumeAction("KeyC") || this.input.consumeAction("ControlLeft") || this.input.consumeAction("ControlRight");

    const mIn: import("./parkour").MotorFrameInput = {
      moveX: this.input.moveX,
      moveZ: this.input.moveZ,
      sprint: sprintHeld && !this.carryingBody,
      jumpPressed,
      jumpHeld: this.input.isDown("Space"),
      crouchToggle: crouchToggle && !this.carryingBody,
      shiftSpaceLeap,
    };
    const mctx = this.makeMotorContext(false);
    this.motor.update(dt, mIn, mctx, camLook);
    this.motor.advancePoseClock(dt);

    // Crowd blending check
    let crowdCount = 0;
    const px = this.motor.x, py = this.motor.y, pz = this.motor.z;
    if (this.motor.mode === "ground" && !this.motor.crouching && Math.hypot(this.motor.vx, this.motor.vz) < 4.2) {
      for (const e of this.entities) {
        if (e.world !== this.activeWorld || e.kind !== "civilian" || e.state === "dead") continue;
        if (Math.abs(e.y - py) < 2.5 && Math.hypot(e.x - px, e.z - pz) < 5.5) {
          crowdCount++;
          if (crowdCount >= 3) break;
        }
      }
    }
    this.blendingCrowd = crowdCount >= 3;

    // Notoriety decay & passive healing
    if (this.save.notoriety > 0) {
      let decay = 1.2;
      if (this.blendingCrowd) decay += this.hasSkill("sh_4") ? 7.2 : 2.6;
      if (this.motor.hidden) decay += 3.5;
      this.save.notoriety = Math.max(0, this.save.notoriety - decay * dt);
    }

    // Quest & tail update
    const playerInSmoke = this.fx.isInSmoke(px, pz, py);
    const qOut = this.quests.update(dt, {
      px, py, pz,
      activeWorld: this.activeWorld,
      hidden: this.motor.hidden || this.motor.crouching,
      crouching: this.motor.crouching,
      blendingInCrowd: this.blendingCrowd,
      playerInSmoke,
      getWorld: (w: number) => this.getWorldBuild(w),
      getEntities: () => this.entities,
      enemiesAlertedNear: (x, z, r) => this.enemiesAlertedNear(x, z, r),
    });
    const courier = this.entities.find((e) => (e.id === "courier" || e.questTag === "courier") && e.world === 0);
    if (courier && courier.state !== "dead") {
      if (this.quests.tailHud.active) {
        const nx = courier.x + qOut.tailDeltaX, nz = courier.z + qOut.tailDeltaZ;
        const phys = this.earth.physics;
        const out = { x: nx, z: nz };
        phys.resolveCircle(nx, nz, 0.38, courier.y, 1.75, out, 1, 0.72);
        courier.x = out.x; courier.z = out.z;
        courier.y = phys.groundHeightAt(out.x, out.z, courier.y + 0.3, 0.8, 1);
        if (qOut.tailMoving) {
          courier.yaw = this.quests.tailYaw;
          courier.anim = "walk";
          courier.speedRatio = 0.5;
          courier.animTime += dt * 7.5;
        } else {
          courier.anim = "idle";
          courier.speedRatio = 0;
          courier.animTime += dt * 2.2;
          // Glance over shoulder
          courier.yaw = this.quests.tailYaw + Math.sin(this.time * 1.3) * 0.5;
        }
      } else if (this.activeWorld === 0 && Math.hypot(courier.x - this.motor.x, courier.z - this.motor.z) < 45) {
        courier.anim = "idle";
        courier.animTime += dt * 2.2;
        courier.yaw = Math.sin(this.time * 0.5) * 0.8 - 0.6;
      }
    }

    this.updateEntities(dt);
    this.updateProjectiles(dt);

    // Carried body position on shoulder
    if (this.carryingBody) {
      const b = this.carryingBody;
      b.x = px - Math.sin(this.motor.yaw) * 0.32;
      b.y = py + 0.95;
      b.z = pz - Math.cos(this.motor.yaw) * 0.32;
      b.yaw = this.motor.yaw;
      b.anim = "dead";
      b.state = "dead";
      b.speedRatio = 0;
    }

    // Auto pickup small collectibles
    this.autoPickupAcc += dt;
    if (this.autoPickupAcc >= 0.12) {
      this.autoPickupAcc = 0;
      this.collectNearbyPickups();
    }

    // Combat pressure & regen & music
    let combatNear = 0;
    let dangerNear = false;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state !== "combat") continue;
      if (e.kind !== "guard" && e.kind !== "elite" && e.kind !== "archer" && e.kind !== "target" && e.kind !== "wolf") continue;
      const d = Math.hypot(e.x - px, e.z - pz);
      if (d < 42) {
        combatNear++;
        if (d < 16 && Math.abs(e.y - py) < 8) dangerNear = true;
      }
    }
    this.combatDangerNow = combatNear > 0;
    if (!dangerNear && this.save.health < this.save.maxHealth && this.save.health > 0) {
      this.save.health = Math.min(this.save.maxHealth, this.save.health + dt * 2.4);
    }
    this.audio.setDanger(Math.min(1, combatNear * 0.34));
    const wantCombatMood = combatNear >= 2 && dangerNear;
    if (wantCombatMood !== this.lastCombatMusic) {
      this.lastCombatMusic = wantCombatMood;
      this.audio.setMood(wantCombatMood ? "combat" : this.activeWorld === 0 ? "earth" : "zycron");
    }

    // Validate locked target
    if (this.lockedTargetIdx >= 0) {
      const lt = this.entities.find((e) => e.idx === this.lockedTargetIdx);
      if (!lt || lt.state === "dead" || lt.world !== this.activeWorld || Math.hypot(lt.x - px, lt.z - pz) > 45) {
        this.lockedTargetIdx = -1;
      }
    }

    // Region name refresh
    this.regionCheckAcc += dt;
    if (this.regionCheckAcc >= 0.5) {
      this.regionCheckAcc = 0;
      const w = this.getWorldBuild(this.activeWorld);
      let rn = w.name;
      let bestR = Infinity;
      for (const r of w.regions) {
        const d = Math.hypot(px - r.x, pz - r.z);
        if (d < r.r && d < bestR) { bestR = d; rn = r.name; }
      }
      this.currentRegionName = rn;
    }

    // Clean dead input actions that weren't consumed
    this.input.clearActions();
  }

  private makeMotorContext(externalControl: boolean): import("./parkour").MotorContext {
    return {
      activeWorld: this.activeWorld,
      physics: this.getWorldBuild(this.activeWorld).physics,
      world: this.getWorldBuild(this.activeWorld),
      hasSkill: (id: string) => this.hasSkill(id),
      cloakGlide: this.save.cloakGlide,
      dead: this.save.health <= 0 || this.fsm.state === "gameover",
      externalControl,
    };
  }

  private hasSkill(id: string): boolean {
    return this.save.unlockedSkills.includes(id);
  }

  // -------------------------------------------------------------------------
  // Motor events & noise propagation
  // -------------------------------------------------------------------------
  private handleMotorEvent(ev: import("./parkour").MotorEvent): void {
    switch (ev.type) {
      case "footstep":
        this.audio.footstep(ev.surface, ev.running);
        if (!ev.running || !this.hasSkill("sh_1")) {
          this.emitNoise(this.motor.x, this.motor.z, ev.running ? (this.hasSkill("sh_1") ? 5 : 8.5) : 3.2, false);
        }
        break;
      case "jump": this.audio.sfx("stepStone", 0.8); break;
      case "vault": this.audio.sfx("vault"); break;
      case "climbStart": this.audio.sfx("climb"); break;
      case "climbStep": this.audio.sfx("climb", 0.65); break;
      case "mantle": this.audio.sfx("vault", 0.8); break;
      case "wallJump": this.audio.sfx("vault"); break;
      case "leap": this.audio.sfx("leapWhoosh"); break;
      case "landHay":
        this.audio.sfx("hayRustle");
        this.save.leapsOfFaith++;
        this.save.health = Math.min(this.save.maxHealth, this.save.health + 5);
        for (const o of this.quests.stage.objectives) {
          if (o.kind === "leap" && (o.world === this.activeWorld || o.world === undefined)) {
            this.quests.onLeap();
            break;
          }
        }
        break;
      case "landSoft":
        this.audio.sfx("landSoft");
        break;
      case "landHard":
        this.audio.sfx("landHard");
        this.camShake = Math.max(this.camShake, 0.35);
        if (ev.damage > 0) {
          const mult = this.hasSkill("pk_3") ? 0.45 : 1;
          this.damagePlayer(Math.round(ev.damage * mult), null);
        }
        if (!this.hasSkill("sh_1")) this.emitNoise(this.motor.x, this.motor.z, 10, false);
        break;
      case "enterHide":
        this.audio.sfx("hayRustle");
        break;
      case "exitHide":
        this.audio.sfx("hayRustle", 0.7);
        break;
      case "glideOpen": this.audio.sfx("glideOpen"); break;
      case "glideClose": break;
      case "splash":
        this.audio.sfx("landSoft");
        this.fx.burst(this.motor.x, this.motor.y + 0.4, this.motor.z, { count: 24, color: 0x9fd4e8, speed: 3.2, up: 3.5, life: 0.8, size: 0.1, gravity: 9 });
        break;
      default: break;
    }
  }

  private emitNoise(x: number, z: number, radius: number, fromPlayer: boolean): void {
    if (radius <= 0) return;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state === "dead") continue;
      if (!this.isHostileKind(e)) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d > radius) continue;
      if (this.fx.isInSmoke(e.x, e.z, e.y) && d > 2.5) continue;
      e.lastSeenX = x + (Math.random() - 0.5) * 2;
      e.lastSeenZ = z + (Math.random() - 0.5) * 2;
      e.lastSeenY = this.groundAt(e.lastSeenX, e.lastSeenZ, e.world);
      if (e.state !== "combat") {
        e.suspicion = Math.max(e.suspicion, fromPlayer ? 68 : 46);
        if (e.suspicion >= 60) {
          e.state = "search";
          e.searchTimer = Math.max(e.searchTimer, 9);
          e.pauseTimer = 0.3;
        } else if (e.state === "patrol" || e.state === "stationary") {
          e.state = "suspicious";
        }
      }
    }
  }

  private enemiesAlertedNear(x: number, z: number, r: number): number {
    let n = 0;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state !== "combat") continue;
      if (!this.isHostileKind(e)) continue;
      if (Math.hypot(e.x - x, e.z - z) < r) n++;
    }
    return n;
  }

  private isHostileKind(e: Entity): boolean {
    return e.kind === "guard" || e.kind === "elite" || e.kind === "archer" || e.kind === "target" || e.kind === "wolf";
  }

  // -------------------------------------------------------------------------
  // AI simulation (vision, hearing, patrol, search, combat, follow, body discovery)
  // -------------------------------------------------------------------------
  private canSeePlayer(e: Entity): boolean {
    const px = this.motor.x, py = this.motor.y, pz = this.motor.z;
    const dx = px - e.x, dz = pz - e.z;
    const horizD = Math.hypot(dx, dz);
    const dy = Math.abs(py - e.y);
    if (dy > 11) return false;

    if (this.motor.hidden) {
      return e.state === "combat" && horizD < 2.1 && this.motor.hideSpot?.type !== "haycart" ? false : (e.state === "combat" && horizD < 1.6 && e.suspicion >= 100);
    }
    if (this.fx.isInSmoke(px, pz, py) && horizD > 2.4) return false;

    let range = e.kind === "archer" ? 30 : e.kind === "elite" ? 28 : e.kind === "target" ? 30 : e.kind === "wolf" ? 24 : 24;
    if (this.save.notoriety > 35) range *= 1.12;
    if (this.motor.crouching) range *= 0.68;
    if (this.motor.crouching && this.isInGrass(px, pz)) range *= 0.48;
    if (this.blendingCrowd) range *= this.hasSkill("sh_4") ? 0.25 : 0.4;
    if (this.settings.peaceful) range *= 0.6;
    if (this.flashlight) range *= 1.18;

    if (horizD > range) {
      // Wolf scent within close range regardless of FOV
      if (!(e.kind === "wolf" && horizD < 8.5 && dy < 4)) return false;
    }
    const cosFov = e.state === "combat" || e.state === "search" ? Math.cos(1.55) : Math.cos(1.08);
    if (horizD > 2.4) {
      const fwdX = Math.sin(e.yaw), fwdZ = Math.cos(e.yaw);
      const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.001, horizD);
      if (dot < cosFov && !(e.kind === "wolf" && horizD < 8.5)) return false;
    }
    const mask = 1 << this.activeWorld;
    const phys = this.getWorldBuild(this.activeWorld).physics;
    return !phys.segmentBlocked(e.x, e.y + 1.55, e.z, px, py + (this.motor.crouching ? 0.65 : 1.1), pz, mask, true);
  }

  private isInGrass(x: number, z: number): boolean {
    for (const g of this.getWorldBuild(this.activeWorld).grassPatches) {
      if (Math.hypot(x - g.x, z - g.z) < g.r) return true;
    }
    return false;
  }

  private updateEntities(dt: number): void {
    const px = this.motor.x, py = this.motor.y, pz = this.motor.z;
    const phys = this.getWorldBuild(this.activeWorld).physics;
    const mask = 1 << this.activeWorld;

    for (const e of this.entities) {
      if (e.world !== this.activeWorld) continue;
      e.hitFlashT = Math.max(0, e.hitFlashT - dt);
      e.callCooldown = Math.max(0, e.callCooldown - dt);
      e.talkCooldown = Math.max(0, (e.talkCooldown || 0) - dt);

      // Wolf howl cooldown
      if (this.wolfHowlCd.has(e.idx)) this.wolfHowlCd.set(e.idx, Math.max(0, this.wolfHowlCd.get(e.idx)! - dt));

      if (e.state === "dead") {
        e.deadAge = (e.deadAge || 0) + dt;
        e.speedRatio = 0;
        e.windup = 0;
        if (e.anim !== "dead") { e.anim = "dead"; e.animTime = 0; }
        if (e.carriedByPlayer) continue;
        // Nearby living guards may discover unhidden body
        if ((e.deadAge || 0) > 1.4 && !this.bodyReported.has(e.idx) && !this.isBodyHidden(e)) {
          for (const g of this.entities) {
            if (g.world !== e.world || g.state === "dead" || !this.isHostileKind(g)) continue;
            if (g.state !== "patrol" && g.state !== "stationary") continue;
            const d = Math.hypot(g.x - e.x, g.z - e.z);
            if (d < 13 && Math.abs(g.y - e.y) < 3.5) {
              const gFwdX = Math.sin(g.yaw), gFwdZ = Math.cos(g.yaw);
              const dot = ((e.x - g.x) * gFwdX + (e.z - g.z) * gFwdZ) / Math.max(0.1, d);
              if (dot > 0.45 && !phys.segmentBlocked(g.x, g.y + 1.5, g.z, e.x, e.y + 0.4, e.z, mask, true)) {
                this.bodyReported.add(e.idx);
                g.suspicion = Math.max(g.suspicion, 75);
                g.lastSeenX = e.x; g.lastSeenZ = e.z; g.lastSeenY = e.y;
                g.state = "search";
                g.searchTimer = 14;
                this.save.notoriety = Math.min(100, this.save.notoriety + 8);
                this.hud.toast("一名守卫发现了倒下的同伴，正在附近搜查……", "warn");
                break;
              }
            }
          }
        }
        // Respawn regular non-essential guards far from player
        if (!e.noRespawn && (e.deadAge || 0) > (this.save.missionFlags.bellAlarmT > this.time ? 14 : 38)) {
          const home = this.entityHome.get(e.idx);
          if (home && Math.hypot(home.x - px, home.z - pz) > 95) {
            e.state = e.patrol.length ? "patrol" : "stationary";
            e.hp = e.maxHp; e.suspicion = 0; e.deadAge = 0; e.windup = 0;
            e.x = home.x; e.z = home.z; e.y = phys.groundHeightAt(home.x, home.z, phys.terrainY(home.x, home.z) + 2, 2.5, mask);
            e.anim = "idle";
            this.bodyReported.delete(e.idx);
          }
        }
        continue;
      }

      if (e.kind === "story" || e.kind === "ally") {
        this.updateStoryNpc(e, dt);
        continue;
      }

      if (e.kind === "civilian") {
        this.updateCivilian(e, dt);
        continue;
      }

      if (e.kind === "courier") continue; // handled by quest tail logic

      // ---- Hostile AI ----
      e.staggerT = Math.max(0, e.staggerT - dt);
      if (e.staggerT > 0) {
        e.anim = "hit";
        e.animTime += dt * 8;
        e.speedRatio = 0;
        e.windup = 0;
        continue;
      }
      e.attackCd = Math.max(0, e.attackCd - dt);

      const distToPlayer = Math.hypot(px - e.x, pz - e.z);
      // Dormancy beyond 105m: cheap idle pose only
      if (distToPlayer > 105) continue;

      const sees = this.canSeePlayer(e);
      if (sees) {
        const proximityFactor = Math.max(0.35, 1.35 - distToPlayer / Math.max(10, 26));
        let rate = 68 * proximityFactor;
        if (distToPlayer < 6) rate = 165;
        if (e.kind === "wolf") rate *= 1.5;
        e.suspicion = Math.min(100, e.suspicion + rate * dt);
        e.lastSeenX = px; e.lastSeenZ = pz; e.lastSeenY = py;
      } else {
        const decay = e.state === "combat" ? 3.5 : 9;
        e.suspicion = Math.max(0, e.suspicion - decay * dt);
      }

      // State transitions
      if (e.suspicion >= 100 && e.state !== "combat") {
        this.enterCombat(e);
      } else if (e.suspicion >= 30 && e.state !== "combat" && (e.state === "patrol" || e.state === "stationary")) {
        e.state = "suspicious";
        e.pauseTimer = 0;
      }

      switch (e.state) {
        case "patrol":
        case "return": {
          if (this.settings.peaceful && e.kind !== "wolf") {
            // Peaceful mode still patrols, just less accurate vision handled above
          }
          if (!e.patrol.length || e.stationary) {
            e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.2;
            e.state = "stationary";
            break;
          }
          const wp = e.patrol[e.patrolIdx % e.patrol.length];
          if (e.pauseTimer > 0) {
            e.pauseTimer -= dt;
            e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.2;
          } else {
            const d = this.stepEntityToward(e, wp[0], wp[1], e.kind === "wolf" ? 2.2 : 1.75, dt);
            if (d < 1.1) {
              e.patrolIdx = (e.patrolIdx + 1) % e.patrol.length;
              e.pauseTimer = 1.2 + Math.random() * 2.2;
            }
          }
          break;
        }
        case "stationary": {
          e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.2;
          if (e.patrol.length > 1) {
            e.state = "patrol";
            break;
          }
          // Subtle scanning turn
          if (!e.isMajorTarget && distToPlayer < 18) {
            const want = Math.atan2(px - e.x, pz - e.z);
            e.yaw = wrapPi(e.yaw + wrapPi(want - e.yaw) * Math.min(1, dt * 0.55) * 0.25);
          }
          break;
        }
        case "suspicious": {
          // Pause and look toward stimulus first, then approach
          e.pauseTimer += dt;
          const want = Math.atan2(e.lastSeenX - e.x, e.lastSeenZ - e.z);
          e.yaw = wrapPi(e.yaw + wrapPi(want - e.yaw) * Math.min(1, dt * 4));
          if (e.pauseTimer < 1.2) {
            e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.5;
          } else {
            const d = this.stepEntityToward(e, e.lastSeenX, e.lastSeenZ, 2.6, dt);
            if (d < 1.6 || e.suspicion < 8) {
              e.state = "search";
              e.searchTimer = 8;
            }
          }
          break;
        }
        case "search": {
          e.searchTimer -= dt;
          if (e.searchTimer <= 0) {
            e.state = e.patrol.length && !e.stationary ? "return" : "stationary";
            e.suspicion = 0;
            const home = this.entityHome.get(e.idx);
            if (e.state === "return" && home) { e.lastSeenX = home.x; e.lastSeenZ = home.z; }
            if (e.patrol.length) { e.state = "patrol"; }
            break;
          }
          const d = Math.hypot(e.lastSeenX - e.x, e.lastSeenZ - e.z);
          if (d > 1.8) {
            this.stepEntityToward(e, e.lastSeenX, e.lastSeenZ, 3.1, dt);
          } else {
            // Circle search around last stimulus
            const a = this.time * 0.8 + e.idx;
            const tx = e.lastSeenX + Math.cos(a) * 4.5, tz = e.lastSeenZ + Math.sin(a) * 4.5;
            this.stepEntityToward(e, tx, tz, 1.9, dt);
          }
          break;
        }
        case "combat": {
          if (this.settings.peaceful && e.kind !== "wolf") {
            // In peaceful mode guards keep distance and threaten without closing for melee strikes
          }
          const vd = distToPlayer;
          const edy = Math.abs(py - e.y);
          if (sees) {
            e.lastSeenX = px; e.lastSeenZ = pz; e.lastSeenY = py;
          } else {
            e.searchTimer = (e.searchTimer || 0) + dt;
            if (e.searchTimer > 5.5 || (this.motor.hidden && vd > 2.2 && e.searchTimer > 2.2)) {
              e.searchTimer = 0;
              e.state = "search";
              e.searchTimer = 11;
              e.suspicion = 55;
              break;
            }
          }
          if (sees) e.searchTimer = 0;

          // Wolf howl alert
          if (e.kind === "wolf" && (this.wolfHowlCd.get(e.idx) || 0) <= 0) {
            this.wolfHowlCd.set(e.idx, 12);
            this.audio.sfx("wolfHowl");
          }

          // Melee windup execution
          if (e.windup > 0) {
            e.windup -= dt;
            const want = Math.atan2(px - e.x, pz - e.z);
            e.yaw = wrapPi(e.yaw + wrapPi(want - e.yaw) * Math.min(1, dt * 10));
            e.anim = "attack";
            e.speedRatio = 0;
            e.animTime += dt * 11;
            if (e.windup <= 0) {
              e.windup = 0;
              e.attackCd = e.kind === "wolf" ? 1.35 : e.kind === "elite" || e.id === "regent" ? 1.55 : 1.75;
              const reach = e.kind === "wolf" ? 2.4 : 2.75;
              if (Math.hypot(px - e.x, pz - e.z) < reach && Math.abs(py - e.y) < 2.3 && !this.motor.hidden) {
                if (this.parryTimer > 0 || this.input.isDown("KeyK")) {
                  // Blocked by active guard
                  this.audio.sfx("parryClang", 0.8);
                  this.fx.ring(px, py + 1.1, pz, 2.2, 0.4, 0xd9e8ff);
                  this.save.health = Math.max(1, this.save.health - 2);
                  if (e.kind !== "wolf" && e.id !== "regent") e.staggerT = Math.max(e.staggerT, 0.35);
                } else {
                  let dmg = e.id === "regent" ? 22 : e.kind === "elite" ? 17 : e.kind === "wolf" ? 14 : e.kind === "target" ? 15 : 11;
                  if (this.settings.peaceful) dmg = Math.ceil(dmg * 0.5);
                  this.damagePlayer(dmg, e);
                }
              } else {
                this.audio.sfx("swing", 0.6);
              }
            }
            break;
          }

          const meleeRange = e.kind === "wolf" ? 1.85 : 2.05;
          if (e.kind === "archer" && edy < 12) {
            // Archer keeps distance and shoots
            if (vd < 8) {
              const awayX = e.x + (e.x - px) / Math.max(0.5, vd) * 5, awayZ = e.z + (e.z - pz) / Math.max(0.5, vd) * 5;
              this.stepEntityToward(e, awayX, awayZ, 4.2, dt);
            } else if (vd > 24 || !sees) {
              this.stepEntityToward(e, e.lastSeenX, e.lastSeenZ, 4.6, dt);
            } else {
              const want = Math.atan2(px - e.x, pz - e.z);
              e.yaw = wrapPi(e.yaw + wrapPi(want - e.yaw) * Math.min(1, dt * 8));
              e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 3;
            }
            if (sees && e.attackCd <= 0 && vd < 30) {
              e.attackCd = 2.3;
              const dx = px - e.x, dz = pz - e.z, dy2 = (py + 1.0) - (e.y + 1.5);
              const hd = Math.max(0.5, Math.hypot(dx, dz));
              const spd = 25;
              this.projectiles.push({
                x: e.x + (dx / hd) * 0.6, y: e.y + 1.5, z: e.z + (dz / hd) * 0.6,
                vx: (dx / hd) * spd, vy: (dy2 / hd) * spd + hd * 0.12, vz: (dz / hd) * spd,
                life: 2.4, fromPlayer: false, kind: "arrow", damage: this.settings.peaceful ? 5 : 11, color: 0xffb066,
              });
              this.audio.sfx("swing", 0.5);
            }
          } else if (vd > meleeRange || edy > 1.8) {
            // Prevent leaping off roofs to chase blindly unless drop is small
            const targetGround = phys.dropHeightAt(e.x, e.z, e.y, mask);
            void targetGround;
            const spd = e.kind === "wolf" ? 7.1 : e.kind === "elite" ? 5.8 : 5.2;
            if (edy > 2.5 && vd < 4) {
              // Player above on ledge: hover below, look up, shoot if archer
              e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.5;
              e.yaw = Math.atan2(px - e.x, pz - e.z);
            } else {
              this.stepEntityToward(e, e.lastSeenX, e.lastSeenZ, spd, dt);
            }
          } else {
            // In attack position
            const want = Math.atan2(px - e.x, pz - e.z);
            e.yaw = wrapPi(e.yaw + wrapPi(want - e.yaw) * Math.min(1, dt * 12));
            if (e.attackCd <= 0 && (sees || vd < 1.5)) {
              e.windupMax = e.kind === "wolf" ? 0.56 : e.id === "regent" ? 0.86 : e.kind === "elite" ? 0.88 : 0.74;
              e.windup = e.windupMax;
              e.anim = "attack";
            } else {
              e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 4;
            }
          }
          break;
        }
        default: break;
      }
    }
  }

  private enterCombat(e: Entity): void {
    e.suspicion = 100;
    e.state = "combat";
    e.searchTimer = 0;
    if (e.kind === "wolf" && (this.wolfHowlCd.get(e.idx) || 0) <= 0) {
      this.wolfHowlCd.set(e.idx, 10);
      this.audio.sfx("wolfHowl");
    } else {
      this.audio.sfx("whistle", 0.7);
    }
    this.save.notoriety = Math.min(100, this.save.notoriety + 4);
    // Alert nearby comrades
    if (e.callCooldown <= 0) {
      e.callCooldown = 8;
      for (const o of this.entities) {
        if (o === e || o.world !== e.world || o.state === "dead" || !this.isHostileKind(o)) continue;
        if (o.state === "combat") continue;
        if (Math.hypot(o.x - e.x, o.z - e.z) < 22) {
          o.suspicion = Math.max(o.suspicion, 78);
          o.lastSeenX = e.lastSeenX; o.lastSeenZ = e.lastSeenZ; o.lastSeenY = e.lastSeenY;
          if (o.state === "patrol" || o.state === "stationary" || o.state === "suspicious") {
            o.state = "search";
            o.searchTimer = 12;
          }
        }
      }
    }
  }

  private stepEntityToward(e: Entity, gx: number, gz: number, speed: number, dt: number): number {
    const phys = this.getWorldBuild(e.world).physics;
    const mask = 1 << e.world;
    const dx = gx - e.x, dz = gz - e.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) {
      e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.4;
      return d;
    }
    const step = Math.min(d, speed * dt);
    const baseDirX = dx / d, baseDirZ = dz / d;
    const out = { x: e.x, z: e.z };
    let moved = false;

    // Try direct, then left/right fan directions to slide around buildings
    const angles = [0, 0.55, -0.55, 1.1, -1.1, 1.65, -1.65];
    for (const a of angles) {
      const ca = Math.cos(a), sa = Math.sin(a);
      const dirX = baseDirX * ca - baseDirZ * sa;
      const dirZ = baseDirX * sa + baseDirZ * ca;
      const tx = e.x + dirX * step, tz = e.z + dirZ * step;
      phys.resolveCircle(tx, tz, 0.38, e.y, 1.72, out, mask, 0.72);
      const ny = phys.groundHeightAt(out.x, out.z, e.y, 0.82, mask);
      // Don't walk off cliffs/roof edges blindly while patrolling; allow small drops in combat
      const drop = e.y - ny;
      const maxDrop = e.state === "combat" ? 2.4 : 1.2;
      if (drop > maxDrop) continue;
      // Check we actually made progress
      const actualMoved = Math.hypot(out.x - e.x, out.z - e.z);
      if (actualMoved < step * 0.2 && Math.abs(a) > 1.2) continue;
      e.x = out.x; e.z = out.z; e.y = ny;
      const moveYaw = Math.atan2(dirX, dirZ);
      e.yaw = wrapPi(e.yaw + wrapPi(moveYaw - e.yaw) * Math.min(1, dt * 10));
      moved = true;
      break;
    }

    if (moved) {
      e.anim = speed < 2.6 ? "walk" : speed < 6.2 ? "run" : "sprint";
      e.speedRatio = Math.min(1.2, speed / 6.5);
      const freq = e.anim === "sprint" ? 13 : e.anim === "run" ? 10.5 : 7.2;
      e.animTime += dt * freq;
    } else {
      e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.4;
    }
    return Math.hypot(gx - e.x, gz - e.z);
  }

  private isBodyHidden(e: Entity): boolean {
    if (this.getWorldBuild(e.world).physics.isBlocked(e.x, e.y + 0.3, e.z, 0.2, 0.5, 1 << e.world)) return true;
    for (const h of this.getWorldBuild(e.world).hideSpots) {
      if (Math.hypot(h.x - e.x, h.z - e.z) < h.r + 0.4 && Math.abs(h.y - e.y) < 2.5) return true;
    }
    return false;
  }

  private updateStoryNpc(e: Entity, dt: number): void {
    const px = this.motor.x, pz = this.motor.z;
    const followFlag = e.questTag === "laura_clinic" ? this.save.missionFlags.lauraFollowing
      : e.questTag === "maiden" ? this.save.missionFlags.maidenFollowing : 0;
    if (followFlag) {
      const d = Math.hypot(px - e.x, pz - e.z);
      if (d > 34) {
        // Catch up behind player safely
        const behindX = px - Math.sin(this.motor.camYaw) * -2.2, behindZ = pz - Math.cos(this.motor.camYaw) * -2.2;
        const phys = this.getWorldBuild(e.world).physics;
        const fs = phys.findFreeSpot(behindX, this.motor.y, behindZ, 1 << e.world);
        e.x = fs.x; e.y = fs.y; e.z = fs.z;
      } else if (d > 2.5) {
        this.stepEntityToward(e, px, pz, Math.min(7.4, 3.0 + d * 0.65), dt);
        return;
      }
      e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.2;
      return;
    }
    e.animTime += dt * 2.2;
    const d = Math.hypot(px - e.x, pz - e.z);
    if (d < 6 && e.world === this.activeWorld) {
      const want = Math.atan2(px - e.x, pz - e.z);
      e.yaw = wrapPi(e.yaw + wrapPi(want - e.yaw) * Math.min(1, dt * 5));
      e.anim = "idle";
      if (this.activeWorld === e.world && this.fsm.state === "playing" && !this.hud.isModalOpen() && Math.random() < dt * 0.03 && this.storySubtitleAcc <= 0) {
        this.storySubtitleAcc = 10;
      }
    }
  }

  private updateCivilian(e: Entity, dt: number): void {
    // Flee from nearby combat / smoke
    if (e.state === "flee") {
      e.searchTimer -= dt;
      this.stepEntityToward(e, e.lastSeenX, e.lastSeenZ, 5.6, dt);
      if (e.searchTimer <= 0) e.state = "patrol";
      return;
    }
    if (this.combatDangerNow) {
      const d = Math.hypot(e.x - this.motor.x, e.z - this.motor.z);
      if (d < 13 && Math.random() < dt * 2.2) {
        e.state = "flee";
        e.searchTimer = 5.5;
        e.lastSeenX = e.x + (e.x - this.motor.x) / Math.max(0.5, d) * 18;
        e.lastSeenZ = e.z + (e.z - this.motor.z) / Math.max(0.5, d) * 18;
        return;
      }
    }
    if (e.state === "cheer") {
      e.anim = "cheer"; e.speedRatio = 0; e.animTime += dt * 8;
      e.searchTimer -= dt;
      if (e.searchTimer <= 0) e.state = "patrol";
      return;
    }
    if (e.stationary || !e.patrol.length) {
      e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.2;
      return;
    }
    if (e.pauseTimer > 0) {
      e.pauseTimer -= dt;
      e.anim = "idle"; e.speedRatio = 0; e.animTime += dt * 2.2;
      return;
    }
    const wp = e.patrol[e.patrolIdx % e.patrol.length];
    const d = this.stepEntityToward(e, wp[0], wp[1], 1.6, dt);
    if (d < 0.9) {
      e.patrolIdx = (e.patrolIdx + 1) % e.patrol.length;
      e.pauseTimer = 1.5 + Math.random() * 4;
    }
  }

  // -------------------------------------------------------------------------
  // Projectiles & damage
  // -------------------------------------------------------------------------
  private updateProjectiles(dt: number): void {
    const phys = this.getWorldBuild(this.activeWorld).physics;
    const mask = 1 << this.activeWorld;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) { this.projectiles.splice(i, 1); continue; }
      const gravity = p.kind === "dart" ? 4.5 : p.kind === "arrow" ? 6.5 : 13.5;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt - 0.5 * gravity * dt * dt;
      const nz = p.z + p.vz * dt;
      p.vy -= gravity * dt;

      // Wall hit
      if (phys.segmentBlocked(p.x, p.y, p.z, nx, ny, nz, mask, false)) {
        if (p.kind === "lure") {
          this.emitNoise(nx, nz, 24, true);
          this.audio.sfx("bellAlarm", 0.4);
          this.fx.burst(nx, p.y, nz, { count: 14, color: 0xffd56a, speed: 2.5, up: 1.5, life: 0.6, size: 0.09, gravity: 4 });
        } else {
          this.fx.burst(nx, ny, nz, { count: 8, color: 0xd8c49a, speed: 2, up: 1, life: 0.4, size: 0.06, gravity: 6 });
        }
        this.projectiles.splice(i, 1);
        continue;
      }
      p.x = nx; p.y = ny; p.z = nz;

      // Ground hit
      const gy = phys.groundHeightAt(p.x, p.z, p.y + 1.2, 2, mask);
      if (p.y <= gy + 0.08) {
        if (p.kind === "lure") {
          this.emitNoise(p.x, p.z, 26, true);
          this.audio.sfx("bellAlarm", 0.45);
          this.fx.ring(p.x, gy + 0.15, p.z, 9, 1.1, 0xffd56a);
          this.hud.toast("声诱包发出清脆的纽扣滚动声，附近守卫正前往查看。", "info");
        } else {
          this.fx.burst(p.x, gy + 0.1, p.z, { count: 6, color: 0xd8c49a, speed: 1.5, up: 1, life: 0.35, size: 0.06, gravity: 6 });
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromPlayer) {
        let hit = false;
        for (const e of this.entities) {
          if (e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
          const dx = e.x - p.x, dz = e.z - p.z;
          if (Math.abs(p.y - (e.y + 1.05)) < 1.35 && dx * dx + dz * dz < 0.68) {
            const unaware = e.state !== "combat";
            const mult = unaware ? (this.hasSkill("hn_3") ? 2.1 : 1.65) : 1;
            this.damageEnemy(e, p.damage * mult, unaware && e.kind !== "target" && e.id !== "regent");
            this.audio.sfx("dartHit");
            hit = true;
            break;
          }
        }
        if (hit) this.projectiles.splice(i, 1);
      } else {
        // Enemy arrow vs player
        const px = this.motor.x, py = this.motor.y, pz = this.motor.z;
        if (!this.motor.hidden && Math.hypot(px - p.x, pz - p.z) < 0.55 && p.y > py && p.y < py + 1.85) {
          if (this.parryTimer > 0) {
            this.audio.sfx("parryClang");
            this.fx.ring(px, py + 1.2, pz, 2, 0.35, 0xd9e8ff);
          } else {
            this.damagePlayer(p.damage, null);
          }
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private damagePlayer(amount: number, _from: Entity | null): void {
    if (this.fsm.state !== "playing" || amount <= 0 || this.save.health <= 0 || this.hurtCd > 0) return;
    this.hurtCd = 0.5; // 0.5s hit invulnerability prevents crowd burst one-shots
    this.save.health = Math.max(0, this.save.health - amount);
    this.hud.flashDamage();
    this.audio.sfx("hurt");
    this.camShake = Math.max(this.camShake, 0.42);
    if (!this.motor.hidden) this.motor.triggerAttackAnim("hit", 0.24);
    if (this.save.health <= 0) this.triggerGameOver();
  }

  private damageEnemy(e: Entity, amount: number, stealthKill: boolean): void {
    if (e.state === "dead") return;
    if (e.kind === "story" || e.kind === "civilian") return;
    e.hp -= amount;
    e.hitFlashT = 0.22;
    this.fx.burst(e.x, e.y + 1.2, e.z, { count: 16, color: 0xd63d3d, color2: 0x7a1824, speed: 3.4, up: 2.2, life: 0.65, size: 0.09, gravity: 8 });
    if (e.hp <= 0) {
      this.killEntity(e, stealthKill);
      return;
    }
    // Survived: become alerted
    e.suspicion = 100;
    e.state = "combat";
    e.lastSeenX = this.motor.x; e.lastSeenZ = this.motor.z; e.lastSeenY = this.motor.y;
    e.staggerT = Math.max(e.staggerT, 0.28);
    this.audio.sfx("stab", 0.8);
  }

  private killEntity(e: Entity, stealth: boolean): void {
    if (e.state === "dead") return;
    e.state = "dead";
    e.hp = 0;
    e.windup = 0;
    e.staggerT = 0;
    e.suspicion = 0;
    e.vx = 0; e.vz = 0;
    e.deadAge = 0;
    e.anim = "dead";
    e.speedRatio = 0;
    if (this.lockedTargetIdx === e.idx) this.lockedTargetIdx = -1;

    this.save.kills++;
    if (stealth) {
      this.save.stealthKills++;
      this.save.health = Math.min(this.save.maxHealth, this.save.health + (this.hasSkill("sh_2") ? 14 : 4));
    } else {
      this.save.notoriety = Math.min(100, this.save.notoriety + 6);
    }
    if (e.noRespawn || e.kind === "target") this.save.missionFlags["dead_" + e.id] = 1;

    this.fx.burst(e.x, e.y + 1.0, e.z, { count: 22, color: 0xd8b25c, color2: 0x8c2d35, speed: 3, up: 2.4, life: 0.85, size: 0.1, gravity: 6 });
    this.audio.sfx(stealth ? "assassinate" : "bodyFall");
    this.quests.onKillEntity(e);

    if (e.contractId !== undefined && !this.save.completedContracts.includes(e.contractId)) {
      this.save.completedContracts.push(e.contractId);
      const ct = CONTRACTS.find((c) => c.id === e.contractId);
      if (ct) {
        this.save.coins += ct.rewardCoins;
        this.quests.addXp(85);
        const portrait = cameoPortraitDataUri("#9c7532", ct.archetype === "noble" || ct.archetype === "priest" ? "crown" : ct.world === 1 ? "helmet" : "fedora");
        this.hud.openMonologue({
          title: `${ct.title} · ${ct.name}`,
          subtitle: `契约已清偿 · 赏金 +${ct.rewardCoins} 银扣`,
          portrait,
          text: ct.monologue,
          footnote: `罪状：${ct.crime} —— ${ct.background}`,
        });
      }
    } else if (e.id === "regent") {
      this.save.coins += 300;
      this.quests.addXp(200);
      this.save.missionFlags.maidenFollowing = 1;
      this.fx.burst(e.x, e.y + 1.5, e.z, { count: 70, color: 0xffe39c, color2: 0xffffff, speed: 5, up: 5, life: 1.8, size: 0.15, gravity: 2 });
      this.hud.openMonologue({
        title: "白冠执政官 · 萨基尔-诺恩的黄昏",
        subtitle: "大神塔之巅 · 金公牛不再低吼",
        portrait: ART.regent,
        text: "他脸上的金漆木雕面具裂开时，里面没有神谕，只有一张害怕黑暗的老人面孔。「夜……夜是真的吗？」他用萨基尔语问。你把织梭刃收回袖中，没有回答。台阶下，那个被割去舌头的少女第一次抬起头，用指尖碰了碰你的掌心。你们不必再替任何神明结尾。",
        footnote: "白冠执政官陨落 · 赏金 +300 银扣 · 祭女现在愿意跟随你（前往紫海港口逃生船，或继续解放萨基尔-诺恩）",
      });
    } else {
      this.quests.addXp(e.kind === "elite" ? 50 : e.kind === "wolf" ? 24 : 28);
    }

    // Handle story-critical targets that also complete interact objectives by tag
    if (e.questTag) {
      for (const obj of this.quests.stage.objectives) {
        if (obj.kind === "interact" && obj.tag === e.questTag) {
          this.quests.onInteractTag(e.questTag);
          break;
        }
      }
    }
    this.saveGame();
  }

  // -------------------------------------------------------------------------
  // Interaction (E), assassination, melee, parry, tools, sonar, whistle
  // -------------------------------------------------------------------------
  private findNearestStoryNpc(maxD = 3.8): Entity | null {
    let best: Entity | null = null, bestD = maxD;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || (e.kind !== "story" && e.kind !== "ally") || e.state === "dead") continue;
      const d = Math.hypot(e.x - this.motor.x, e.z - this.motor.z);
      if (d < bestD && Math.abs(e.y - this.motor.y) < 3.5) { best = e; bestD = d; }
    }
    return best;
  }

  private findNearestSpot(maxExtra = 0): InteractableSpot | null {
    let best: InteractableSpot | null = null, bestScore = Infinity;
    const w = this.getWorldBuild(this.activeWorld);
    for (const sp of w.spots) {
      if (sp.kind === "exitDoor" || sp.kind === "noticePoster") continue;
      const r = (sp.radius || CONFIG.player.interactRange) + maxExtra;
      const d = Math.hypot(sp.x - this.motor.x, sp.z - this.motor.z);
      const dy = Math.abs(sp.y - this.motor.y);
      if (d <= r && dy < (sp.kind === "viewpoint" ? 4.5 : 3.4)) {
        const score = d + dy * 0.7;
        if (score < bestScore) { bestScore = score; best = sp; }
      }
    }
    return best;
  }

  private findAssassinateCandidate(): { target: Entity; aerial: boolean } | null {
    if (this.motor.hidden) return null;
    const px = this.motor.x, py = this.motor.y, pz = this.motor.z;
    const aerial = this.motor.mode === "air" || this.motor.mode === "glide" || this.motor.mode === "leap";
    const inSmoke = this.fx.isInSmoke(px, pz, py);
    let best: Entity | null = null, bestD = Infinity;

    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
      const dx = px - e.x, dz = pz - e.z; // vector enemy -> player
      const hd = Math.hypot(dx, dz);
      const dy = e.y - py; // positive if enemy is below us
      if (aerial) {
        const reach = this.hasSkill("hn_4") ? 4.8 : 4.0;
        if (hd < reach && dy < -0.4 && dy > -16) {
          const score = hd - dy * 0.15;
          if (score < bestD) { best = e; bestD = score; }
        }
      } else {
        if (Math.abs(e.y - py) > 2.0) continue;
        if (hd > CONFIG.player.assassinateRange) continue;
        // Behind target: enemy forward dot vector enemy->player < 0.05 (player behind enemy)
        const ex = Math.sin(e.yaw), ez = Math.cos(e.yaw);
        const behind = (dx * ex + dz * ez) / Math.max(0.01, hd) < 0.05;
        const unalerted = e.state !== "combat" || e.windup > 0 || e.staggerT > 0;
        if ((behind && unalerted) || inSmoke || e.staggerT > 0 || this.parryTimer > 0.1) {
          const score = hd - (behind ? 0.8 : 0);
          if (score < bestD) { best = e; bestD = score; }
        }
      }
    }
    return best ? { target: best, aerial } : null;
  }

  private handleInteract(): void {
    if (this.fsm.state !== "playing" || this.hud.isModalOpen()) return;
    // In haycart / hide: assassinate nearby passerby or leave
    if (this.motor.hidden) {
      let target: Entity | null = null, bd = 3.6;
      for (const e of this.entities) {
        if (e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
        const d = Math.hypot(e.x - this.motor.x, e.z - this.motor.z);
        if (d < bd && Math.abs(e.y - this.motor.y) < 2.5) { target = e; bd = d; }
      }
      if (target) {
        this.motor.triggerAttackAnim("assassinate");
        this.killEntity(target, true);
        this.quests.addXp(15);
        this.hud.toast("藏身刺杀成功！按 C 或 Space 离开藏身点。", "success");
      } else {
        this.hud.toast("仍躲在掩护中（按 C 或 Space 离开；敌人靠近时可按 E 刺杀）。", "info");
      }
      return;
    }

    // Story NPC priority
    const npc = this.findNearestStoryNpc(3.8);
    if (npc && npc.questTag) {
      const tag = npc.questTag;
      if (tag === "maiden") {
        const scriptIdx = this.save.missionFlags.palmScriptDone1 ? 2 : (this.quests.chapter.index >= 4 ? 1 : 0);
        this.hud.openPalm(scriptIdx);
        this.audio.sfx("uiOpen");
        return;
      }
      this.hud.showDialogue(tag, resolveDialogueKey(tag, this.save.missionFlags));
      this.audio.sfx("uiOpen");
      return;
    }

    // Spot interaction
    const sp = this.findNearestSpot(0);
    if (sp) {
      if (this.interactSpot(sp)) return;
    }

    // Stealth assassination
    const cand = this.findAssassinateCandidate();
    if (cand) {
      this.performAssassination(cand.target, cand.aerial);
      return;
    }

    // Enter hide spot (haycart etc.)
    const hs = this.motor.nearestHideSpot(this.getWorldBuild(this.activeWorld), 2.8);
    if (hs) {
      this.motor.enterHideAt(hs);
      return;
    }

    // Leap of faith hint if standing on high viewpoint
    if (this.motor.dropHeight > 8) {
      if (this.motor.tryLeapOfFaith(this.getWorldBuild(this.activeWorld), this.getWorldBuild(this.activeWorld).physics, false)) return;
    }

    this.hud.toast("附近没有可互动的目标。靠近发光书页、打字机、人物或鸟瞰点再按 E。", "info");
  }

  private performAssassination(target: Entity, aerial: boolean): void {
    const isBoss = target.id === "regent" || (target.contractId !== undefined && target.contractId !== 0 && target.maxHp > 160);
    this.motor.triggerAttackAnim("assassinate", 0.5);
    this.motor.bladeOut = 1;
    // Snap behind target for cinematic position if ground assassination
    if (!aerial) {
      const bx = target.x - Math.sin(target.yaw) * 0.9, bz = target.z - Math.cos(target.yaw) * 0.9;
      const phys = this.getWorldBuild(this.activeWorld).physics;
      const out = { x: bx, z: bz };
      phys.resolveCircle(bx, bz, 0.38, target.y, 1.7, out, 1 << this.activeWorld, 0.6);
      if (!phys.isBlocked(out.x, target.y + 0.05, out.z, 0.35, 1.7, 1 << this.activeWorld)) {
        this.motor.x = out.x; this.motor.z = out.z;
        this.motor.yaw = Math.atan2(target.x - this.motor.x, target.z - this.motor.z);
      }
    } else {
      // Snap to above target for aerial plunge
      this.motor.x = target.x + 0.3;
      this.motor.z = target.z + 0.3;
      this.motor.y = Math.max(target.y + 0.4, this.motor.y);
      this.motor.vy = -12;
      this.motor.vx = 0; this.motor.vz = 0;
      this.fx.ring(target.x, target.y + 0.2, target.z, 3.2, 0.6, 0xffe4a8);
    }
    if (isBoss) {
      const dmg = 165 + this.save.weaponTier * 25;
      this.damageEnemy(target, dmg, false);
      this.hud.toast("重刺命中要害！首领级目标未被即死，继续作战！", "gold");
    } else {
      this.killEntity(target, true);
    }
    this.quests.addXp(12);

    // Double assassination skill: second nearby unaware enemy
    if (this.hasSkill("sh_2")) {
      let second: Entity | null = null, sd = 4.6;
      for (const e of this.entities) {
        if (e === target || e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
        if (e.state === "combat") continue;
        const d = Math.hypot(e.x - this.motor.x, e.z - this.motor.z);
        if (d < sd && Math.abs(e.y - this.motor.y) < 2.2) { second = e; sd = d; }
      }
      if (second && second.id !== "regent") {
        this.killEntity(second, true);
        this.hud.toast("双生袖刃：同时无声解决两名敌人！", "gold");
      }
    }
    if (this.hasSkill("hn_4") && aerial) {
      for (const e of this.entities) {
        if (e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
        if (Math.hypot(e.x - target.x, e.z - target.z) < 5.5) e.staggerT = Math.max(e.staggerT, 2.0);
      }
    }
    this.save.notoriety = Math.max(0, this.save.notoriety - 2);
  }

  /** Returns true if the spot handled the interaction (or showed already-done feedback) */
  private interactSpot(sp: InteractableSpot): boolean {
    switch (sp.kind) {
      case "typewriter":
      case "loomShrine":
        this.hud.openTypewriter(this.save, this.save.mainDone ? "ending" : "menu");
        this.audio.sfx("typewriterBell", 0.7);
        return true;
      case "shop":
        this.hud.openTypewriter(this.save, "shop");
        this.audio.sfx("coin", 0.7);
        return true;
      case "viewpoint": {
        if (this.save.synchronized.includes(sp.id)) {
          this.hud.toast(`「${sp.label}」已同步。可从边缘信仰之跃（Shift+Space），或按 M 传送至其他已同步鸟瞰点。`, "info");
          return true;
        }
        this.syncSpot = sp;
        this.syncDuration = 2.5;
        this.syncCutsceneT = this.syncDuration;
        this.syncGuardT = 0.5;
        this.syncStartAngle = this.motor.camYaw;
        if (!this.save.synchronized.includes(sp.id)) this.save.synchronized.push(sp.id);
        this.quests.onSynchronize(sp.id);
        this.quests.addXp(80);
        this.save.coins += 30;
        this.audio.sfx("synchronize");
        this.fx.burst(sp.x, sp.y + 1.8, sp.z, { count: 55, color: 0xffffff, color2: 0xffd56a, speed: 4, up: 3.5, life: 1.8, size: 0.12, gravity: 1.5 });
        this.hud.toast(`制高点「${sp.label}」已同步！地图已解锁此处快速传送与周边情报。`, "gold");
        this.saveGame();
        return true;
      }
      case "cage": {
        if (this.save.freedCages.includes(sp.id)) {
          this.hud.toast("这座囚笼已经打开，获救的织工已混入人群。", "info");
          return true;
        }
        this.quests.markSpotCompleted(sp);
        this.save.coins += 25;
        this.quests.addXp(50);
        this.audio.sfx("unlock");
        this.fx.burst(sp.x, sp.y + 1.2, sp.z, { count: 32, color: 0x7ee8d8, color2: 0xffe39c, speed: 3.5, up: 2.5, life: 1.2, size: 0.11, gravity: 3 });
        for (const e of this.entities) {
          if (e.world === this.activeWorld && e.kind === "civilian" && Math.hypot(e.x - sp.x, e.z - sp.z) < 18) {
            e.state = "cheer"; e.searchTimer = 4.5;
          }
        }
        this.hud.toast("囚笼锁扣已撬开！被囚禁的织工重获自由（+25 银扣）。", "success");
        this.saveGame();
        return true;
      }
      case "bell": {
        if (this.save.missionFlags["bellcut_" + sp.id]) {
          this.hud.toast("警钟绳索已被割断，这口钟再也无法拉响警报。", "info");
          return true;
        }
        this.quests.markSpotCompleted(sp);
        this.quests.onInteractTag("bell_cut", sp.id, sp);
        this.save.coins += 15;
        this.quests.addXp(30);
        this.audio.sfx("swing");
        this.hud.toast("你已割断警钟绳索：警报铃哑然垂落（+15 银扣）。", "success");
        this.saveGame();
        return true;
      }
      case "chest": {
        if (this.quests.isSpotCompleted(sp)) {
          this.hud.toast("这只箱子已经搜过了。", "info");
          return true;
        }
        this.quests.markSpotCompleted(sp);
        const coins = 35 + Math.floor(Math.random() * 26);
        this.save.coins += coins;
        this.save.darts = Math.min(this.save.dartCap, this.save.darts + 2);
        this.save.smokes = Math.min(this.save.smokeCap, this.save.smokes + 1);
        this.quests.addXp(30);
        this.audio.sfx("unlock");
        this.audio.sfx("coin");
        this.hud.toast(`打开补给箱：+${coins} 银扣、骨扣镖 +2、墨烟弹 +1。`, "gold");
        this.saveGame();
        return true;
      }
      case "missionItem": {
        if (this.quests.isSpotCompleted(sp)) {
          this.hud.toast(`已取得「${sp.label}」。`, "info");
          return true;
        }
        this.quests.markSpotCompleted(sp);
        this.quests.addXp(35);
        this.save.coins += 20;
        this.audio.sfx("manuscript");
        this.fx.burst(sp.x, sp.y + 0.8, sp.z, { count: 26, color: 0x7ee8d8, speed: 2.5, up: 2, life: 1.0, size: 0.1, gravity: 2 });
        const noteMap: Record<string, string> = {
          m0_ledger: "账册夹层里记着：切斯厂罢工那晚，格里芬的人提前两小时支走了守夜人，放火用的煤油却记在公账上。",
          m2_contract: "烫金合同末尾的签名是理查德·格里芬：白纸黑字写着用艾丽丝的婚姻换工厂贷款，附件把劳拉列为「需要监护处置的家庭负担」。",
          m2_deadDrop: "死信箱里是一截折断的钢笔和字条：「别走桥头，他们在桥上等。」",
          m3_deadDrop: "死信箱里的纸条只有一行：「姐姐，别信穿灰大衣的人，桥头风大，替我收好本子。——L」",
          m7_notebook_0: "练习本第一页：字迹稚嫩却极用力——「他们说把名字写成别人的，故事就会变成别人的。我不信。」",
          m7_notebook_1: "练习本中页：「萨基尔-诺恩的夜是紫色的，那里的大海在北面。如果我写下的星真的存在，它一定不肯照神的旨意落下。」",
          m7_notebook_2: "练习本最后一页：「姐姐，如果有一天这本书出版，请不要替我署名。让他们以为是我疯了，这样他们才会去读。」",
        };
        const snippet = noteMap[sp.id] || (sp.id.startsWith("m5_record") ? "贝拉维斯塔护理记录（原创档案）：23 号病房的女孩神志清醒，反复要求给姐姐写信。护士长备注：「格里芬先生吩咐，所有信件一律扣下。」" : `已取得关键证据：「${sp.label}」。`);
        this.hud.openMonologue({
          title: sp.label,
          subtitle: "关键物证 · 原创卷宗记录",
          portrait: ART.iris,
          text: snippet,
          footnote: "该物证已收入你的卷宗匣（按 I 打开图鉴可随时重读线索）",
        });
        this.saveGame();
        return true;
      }
      case "page":
      case "buttonSpecimen":
      case "clipping":
      case "coinPouch":
        return this.collectSpot(sp);
      default:
        return false;
    }
  }

  private collectSpot(sp: InteractableSpot): boolean {
    if (this.quests.isSpotCompleted(sp)) return false;
    if (!this.save.collected.includes(sp.id)) this.save.collected.push(sp.id);
    this.quests.onInteractTag(sp.kind, sp.id, sp);
    switch (sp.kind) {
      case "page": {
        const id = Number(sp.refId);
        if (Number.isFinite(id) && !this.save.pagesOwned.includes(id)) this.save.pagesOwned.push(id);
        const page = MANUSCRIPT_PAGES.find((p) => p.id === id);
        this.audio.sfx("manuscript");
        this.quests.addXp(20);
        this.hud.toast(`拾得连载残页《${page ? page.title : "无名之页"}》（${this.save.pagesOwned.length}/${MANUSCRIPT_PAGES.length}）· 按 I 阅读`, "gold");
        this.fx.burst(sp.x, sp.y + 0.7, sp.z, { count: 20, color: 0xffe39c, speed: 2, up: 2, life: 0.9, size: 0.1, gravity: 2 });
        break;
      }
      case "buttonSpecimen": {
        const id = Number(sp.refId);
        if (Number.isFinite(id) && !this.save.buttonsOwned.includes(id)) this.save.buttonsOwned.push(id);
        const btn = BUTTON_SPECIMENS.find((b) => b.id === id);
        this.audio.sfx("coin");
        this.quests.addXp(15);
        this.hud.toast(`拾得纽扣标本：「${btn ? btn.name : sp.label}」（${this.save.buttonsOwned.length}/24）· 按 I 查看标本册`, "gold");
        this.fx.burst(sp.x, sp.y + 0.6, sp.z, { count: 16, color: 0xd8f0ff, speed: 2, up: 2, life: 0.8, size: 0.09, gravity: 2 });
        break;
      }
      case "clipping": {
        const id = Number(sp.refId);
        if (Number.isFinite(id) && !this.save.clippingsOwned.includes(id)) this.save.clippingsOwned.push(id);
        const cl = CLIPPINGS.find((c) => c.id === id);
        this.audio.sfx("manuscript");
        this.quests.addXp(15);
        this.hud.toast(`拾得剪报：${cl ? cl.headline : sp.label}（${this.save.clippingsOwned.length}/18）· 按 I 查阅`, "gold");
        break;
      }
      case "coinPouch": {
        const coins = 12 + Math.floor(Math.random() * 12);
        this.save.coins += coins;
        this.audio.sfx("coin");
        this.hud.toast(`拾得遗落的银扣钱袋：+${coins} 银扣`, "success");
        break;
      }
      default: break;
    }
    this.saveGame();
    return true;
  }

  private collectNearbyPickups(): void {
    if (this.motor.mode === "climb" || this.motor.mode === "leap") return;
    const w = this.getWorldBuild(this.activeWorld);
    for (const sp of w.spots) {
      if (sp.kind !== "page" && sp.kind !== "buttonSpecimen" && sp.kind !== "clipping" && sp.kind !== "coinPouch") continue;
      if (this.quests.isSpotCompleted(sp)) continue;
      const d = Math.hypot(sp.x - this.motor.x, sp.z - this.motor.z);
      if (d < 2.2 && Math.abs(sp.y - this.motor.y) < 2.4) this.collectSpot(sp);
    }
  }

  private handlePrimaryAttack(): void {
    if (this.fsm.state !== "playing" || this.hud.isModalOpen()) return;
    if (this.motor.hidden) {
      // Attack from hiding exits or strikes nearest enemy
      this.handleInteract();
      return;
    }
    if (this.attackCdT > 0) return;

    if (this.activeTool === 1) {
      // Bone-button dart
      if (this.save.darts <= 0) {
        this.hud.toast("骨扣镖已用完：可在裁缝杂货摊购买或用 R 藏尸回收（技能）。", "warn");
        this.audio.sfx("uiClick");
        return;
      }
      this.save.darts--;
      this.attackCdT = 0.34;
      this.motor.bladeOut = 1;
      this.motor.triggerAttackAnim("attack", 0.25);
      this.audio.sfx("dartThrow");
      this.fireDartAtAim();
      return;
    }

    if (this.activeTool === 2) {
      // Sound lure pouch
      if (this.save.lures <= 0) {
        this.hud.toast("声诱包已用完（杂货摊可补充）。", "warn");
        return;
      }
      this.save.lures--;
      this.attackCdT = 0.5;
      const yaw = this.motor.camYaw + Math.PI; // throw forward relative to camera look
      const fwdX = -Math.sin(this.motor.camYaw), fwdZ = -Math.cos(this.motor.camYaw);
      void yaw;
      this.projectiles.push({
        x: this.motor.x + fwdX * 0.5, y: this.motor.y + 1.5, z: this.motor.z + fwdZ * 0.5,
        vx: fwdX * 11, vy: 4.2, vz: fwdZ * 11,
        life: 3.5, fromPlayer: true, kind: "lure", damage: 0, color: 0xffd56a,
      });
      this.audio.sfx("dartThrow", 0.8);
      return;
    }

    if (this.activeTool === 4) {
      // Smoke bomb
      this.throwSmoke();
      return;
    }

    // Sleeve blades (tool 0 or camera tool melee)
    const cand = this.findAssassinateCandidate();
    if (cand && (this.motor.mode === "air" || this.motor.mode === "glide" || this.motor.dropHeight > 2.5)) {
      this.performAssassination(cand.target, true);
      this.attackCdT = 0.5;
      return;
    }

    this.attackCdT = 0.33;
    this.comboIdx = this.comboIdx >= 3 ? 1 : this.comboIdx + 1;
    this.comboResetT = 1.2;
    this.motor.bladeOut = 1;
    this.motor.triggerAttackAnim("attack", 0.34);
    this.motor.combatPose = true;

    // Turn toward camera aim (or locked target) when attacking
    let aimYaw = this.motor.yaw;
    const lockEnt = this.lockedTargetIdx >= 0 ? this.entities.find((e) => e.idx === this.lockedTargetIdx && e.state !== "dead") : null;
    if (lockEnt && lockEnt.world === this.activeWorld) {
      aimYaw = Math.atan2(lockEnt.x - this.motor.x, lockEnt.z - this.motor.z);
      this.motor.x += Math.sin(aimYaw) * 0.12;
      this.motor.z += Math.cos(aimYaw) * 0.12;
    } else {
      aimYaw = Math.atan2(-Math.sin(this.motor.camYaw), -Math.cos(this.motor.camYaw));
    }
    this.motor.yaw = aimYaw;

    const range = 2.85;
    const baseDmg = (34 + this.save.weaponTier * 12) * (this.hasSkill("hn_5") ? 1.6 : 1) * (this.comboIdx === 3 ? 1.5 : 1);
    let hitAny = false;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
      const dx = e.x - this.motor.x, dz = e.z - this.motor.z;
      const d = Math.hypot(dx, dz);
      if (d > range || Math.abs(e.y - this.motor.y) > 2.2) continue;
      const dot = (dx * Math.sin(aimYaw) + dz * Math.cos(aimYaw)) / Math.max(0.05, d);
      if (dot < 0.05) continue;
      hitAny = true;
      this.damageEnemy(e, baseDmg, false);
      if (this.comboIdx === 3 && (this.hasSkill("hn_5") || e.kind !== "elite")) {
        e.staggerT = Math.max(e.staggerT, 0.85);
        const push = 0.8;
        const phys = this.getWorldBuild(this.activeWorld).physics;
        const out = { x: e.x + (dx / Math.max(0.2, d)) * push, z: e.z + (dz / Math.max(0.2, d)) * push };
        phys.resolveCircle(out.x, out.z, 0.38, e.y, 1.7, out, 1 << this.activeWorld, 0.6);
        e.x = out.x; e.z = out.z;
      }
    }
    this.fx.slash(this.motor.x + Math.sin(aimYaw) * 1.0, this.motor.y + 1.2, this.motor.z + Math.cos(aimYaw) * 1.0, aimYaw, this.comboIdx === 3 ? 0xffd56a : 0xf3e8d0, this.comboIdx === 3 ? 1.35 : 1);
    this.audio.sfx(hitAny ? "stab" : "swing", hitAny ? 0.95 : 0.75);
    if (hitAny) this.camShake = Math.max(this.camShake, 0.16);
  }

  private fireDartAtAim(): void {
    // Find enemy near camera forward ray or locked target for smart aim assist
    const camYaw = this.motor.camYaw;
    const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw);
    let target: Entity | null = null;
    if (this.lockedTargetIdx >= 0) {
      const lt = this.entities.find((e) => e.idx === this.lockedTargetIdx && e.state !== "dead" && e.world === this.activeWorld);
      if (lt && Math.hypot(lt.x - this.motor.x, lt.z - this.motor.z) < 45) target = lt;
    }
    if (!target) {
      let bestScore = Infinity;
      for (const e of this.entities) {
        if (e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
        const dx = e.x - this.motor.x, dz = e.z - this.motor.z;
        const d = Math.hypot(dx, dz);
        if (d > 42 || d < 1) continue;
        const dot = (dx * fwdX + dz * fwdZ) / d;
        if (dot < 0.9) continue;
        const dy = Math.abs(e.y - this.motor.y);
        if (dy > 10) continue;
        const score = (1 - dot) * 60 + d * 0.12;
        if (score < bestScore) { bestScore = score; target = e; }
      }
    }
    let vx: number, vy: number, vz: number;
    const sx = this.motor.x, sy = this.motor.y + 1.4, sz = this.motor.z;
    const speed = 38;
    if (target) {
      const dx = target.x - sx, dz = target.z - sz, dy = (target.y + 1.1) - sy;
      const d = Math.max(0.5, Math.hypot(dx, dz));
      vx = (dx / d) * speed; vy = (dy / d) * speed + d * 0.06; vz = (dz / d) * speed;
    } else {
      const pitch = this.motor.pitch;
      vx = fwdX * speed * Math.cos(pitch); vz = fwdZ * speed * Math.cos(pitch);
      vy = -Math.sin(pitch) * speed * 0.6 + 1.5;
    }
    this.projectiles.push({
      x: sx + fwdX * 0.5, y: sy, z: sz + fwdZ * 0.5,
      vx, vy, vz, life: 2.0, fromPlayer: true, kind: "dart",
      damage: 56 * (this.hasSkill("hn_3") ? 1.5 : 1), color: 0xf5e6c8,
    });
  }

  private throwSmoke(): void {
    if (this.save.smokes <= 0) {
      this.hud.toast("墨烟弹已用完：前往标有「杂货」的摊位或在蓝门咖啡馆补充。", "warn");
      this.audio.sfx("uiClick");
      return;
    }
    this.save.smokes--;
    this.attackCdT = 0.6;
    const radius = this.hasSkill("sh_5") ? 9.1 : 6.5;
    const dur = this.hasSkill("sh_5") ? 11 : 8.5;
    const fx = this.motor.x - Math.sin(this.motor.camYaw) * 2.2;
    const fz = this.motor.z - Math.cos(this.motor.camYaw) * 2.2;
    const fy = this.groundAt(fx, fz, this.activeWorld);
    this.fx.smokeScreen(fx, Math.max(fy, this.motor.y - 1), fz, radius, dur);
    this.audio.sfx("smokeHiss");
    this.selectTool(0);
    // Blinded enemies lose track
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
      if (this.fx.isInSmoke(e.x, e.z, e.y)) {
        e.windup = 0;
        e.staggerT = Math.max(e.staggerT, 1.2);
        if (e.state === "combat") {
          e.state = "search";
          e.searchTimer = 6;
          e.suspicion = 50;
        }
      }
    }
  }

  private handleParry(): void {
    this.parryTimer = 0.42;
    this.motor.triggerAttackAnim("parry", 0.3);
    // Check counter window among enemies in windup
    const winMult = this.hasSkill("hn_2") ? 1.6 : 1;
    let countered: Entity | null = null, bestD = 3.5;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state !== "combat" || e.windup <= 0) continue;
      const d = Math.hypot(e.x - this.motor.x, e.z - this.motor.z);
      if (d > 3.5 || Math.abs(e.y - this.motor.y) > 2.2) continue;
      // Counter window: latter half of windup (or early windup with hn_2)
      const frac = e.windup / Math.max(0.05, e.windupMax);
      if (frac < Math.min(0.62, 0.5 * winMult + 0.12) || (this.hasSkill("hn_2") && frac < 0.8)) {
        if (d < bestD) { countered = e; bestD = d; }
      }
    }
    if (!countered) {
      this.audio.sfx("uiClick", 0.5);
      return;
    }
    // Counter succeeds!
    this.parryTimer = 0;
    this.save.counters++;
    this.saveGame();
    this.motor.yaw = Math.atan2(countered.x - this.motor.x, countered.z - this.motor.z);
    this.motor.bladeOut = 1;
    this.audio.sfx("parryClang");
    this.audio.sfx("counter");
    this.fx.ring(this.motor.x, this.motor.y + 1.2, this.motor.z, 4.2, 0.55, 0xffe39c);
    this.fx.slash(countered.x, countered.y + 1.2, countered.z, this.motor.yaw, 0xffd56a, 1.4);
    this.camShake = 0.35;

    if (countered.id === "regent") {
      countered.staggerT = 2.0;
      countered.windup = 0;
      this.damageEnemy(countered, 110 + this.save.weaponTier * 15, false);
    } else if (countered.kind === "elite" || countered.kind === "target") {
      countered.staggerT = 2.2;
      countered.windup = 0;
      this.damageEnemy(countered, countered.kind === "elite" ? 140 : 115, false);
    } else {
      this.killEntity(countered, true);
    }
    if (this.hasSkill("hn_2")) {
      this.save.health = Math.min(this.save.maxHealth, this.save.health + 15);
    }
    this.quests.addXp(30);
    this.hud.toast("白羽防反！漂亮的一击（可在技能 B 中强化防反收益）。", "gold");
  }

  private whistle(): void {
    this.audio.sfx("whistle");
    this.emitNoise(this.motor.x, this.motor.z, 20, true);
    this.fx.ring(this.motor.x, this.motor.y + 0.3, this.motor.z, 8, 0.7, 0xc9e6ff);
  }

  private useMedkit(): void {
    if (this.save.medkits <= 0) {
      this.hud.toast("草药膏已用完（杂货摊与雷妮处可补充）。", "warn");
      return;
    }
    if (this.save.health >= this.save.maxHealth) {
      this.hud.toast("生命已满，无需用药。", "info");
      return;
    }
    this.save.medkits--;
    this.save.health = Math.min(this.save.maxHealth, this.save.health + 85);
    this.audio.sfx("heal");
    this.fx.burst(this.motor.x, this.motor.y + 1.0, this.motor.z, { count: 26, color: 0x7de89c, speed: 2, up: 2.5, life: 1.0, size: 0.1, gravity: -1 });
    this.hud.toast("使用雷妮的草药膏：生命恢复 85 点。", "success");
  }

  private activateSonar(): void {
    if (this.senseCd > 0) {
      this.hud.toast(`灵视冷却中（还需 ${this.senseCd.toFixed(1)} 秒）`, "info");
      return;
    }
    this.senseActiveT = this.hasSkill("hn_1") ? CONFIG.sonarDuration + 6 : CONFIG.sonarDuration;
    this.senseCd = this.hasSkill("hn_1") ? CONFIG.sonarCooldown * 0.7 : CONFIG.sonarCooldown;
    this.senseCacheAcc = 0;
    this.audio.sfx("sonar");
    this.fx.ring(this.motor.x, this.motor.y + 0.6, this.motor.z, 28, 1.2, 0x52e8ff);
  }

  private toggleLockTarget(): void {
    if (this.lockedTargetIdx >= 0) {
      this.lockedTargetIdx = -1;
      this.audio.sfx("uiClick");
      return;
    }
    let best: Entity | null = null, bd = 28;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
      const d = Math.hypot(e.x - this.motor.x, e.z - this.motor.z);
      if (d < bd) { best = e; bd = d; }
    }
    this.lockedTargetIdx = best ? best.idx : -1;
    this.audio.sfx("uiClick");
    if (!best) this.hud.toast("附近 28 米内没有可锁定的敌人。", "info");
  }

  private handleCarryBody(): void {
    if (this.carryingBody) {
      // If near haycart/hide spot -> hide body inside
      const b = this.carryingBody;
      const w = this.getWorldBuild(this.activeWorld);
      let nearHide = false;
      for (const h of w.hideSpots) {
        if (Math.hypot(h.x - this.motor.x, h.z - this.motor.z) < h.r + 1.6) { nearHide = true; break; }
      }
      if (nearHide) {
        b.carriedByPlayer = true;
        b.x = -9999; b.z = -9999;
        this.carryingBody = null;
        if (this.hasSkill("sh_3")) this.save.darts = Math.min(this.save.dartCap, this.save.darts + 1);
        this.audio.sfx("hayRustle");
        this.hud.toast("尸体已藏入草堆/掩护点，守卫很难发现。" + (this.hasSkill("sh_3") ? "（轻如书页：回收骨扣镖 +1）" : ""), "success");
      } else {
        this.dropCarriedBody();
      }
      return;
    }
    // Find nearby corpse
    let best: Entity | null = null, bd = 2.8;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state !== "dead" || e.carriedByPlayer) continue;
      if (e.kind === "wolf") continue;
      const d = Math.hypot(e.x - this.motor.x, e.z - this.motor.z);
      if (d < bd && Math.abs(e.y - this.motor.y) < 2) { best = e; bd = d; }
    }
    if (best) {
      this.carryingBody = best;
      this.motor.crouching = false;
      this.audio.sfx("bodyFall", 0.5);
      this.hud.toast("已背起尸体：移到草车/灌木旁按 R 藏尸，或再按 R 就地放下。", "info");
    } else {
      this.hud.toast("附近没有可背起的尸体。击倒守卫后靠近按 R。", "info");
    }
  }

  private dropCarriedBody(): void {
    const b = this.carryingBody;
    if (!b) return;
    const phys = this.getWorldBuild(b.world).physics;
    const mask = 1 << b.world;
    const ox = this.motor.x + Math.sin(this.motor.yaw) * 0.7;
    const oz = this.motor.z + Math.cos(this.motor.yaw) * 0.7;
    const out = { x: ox, z: oz };
    phys.resolveCircle(ox, oz, 0.4, this.motor.y, 0.6, out, mask, 0.5);
    b.x = out.x; b.z = out.z;
    b.y = phys.groundHeightAt(out.x, out.z, this.motor.y, 1.2, mask);
    b.yaw = this.motor.yaw;
    b.anim = "dead";
    b.state = "dead";
    b.deadAge = 0;
    b.carriedByPlayer = false;
    this.carryingBody = null;
    this.audio.sfx("bodyFall", 0.6);
  }

  // -------------------------------------------------------------------------
  // Tools, camera, shop, skills, dialogue effects, palm, contracts, travel
  // -------------------------------------------------------------------------
  selectTool(idx: number): void {
    this.activeTool = Math.max(0, Math.min(4, idx));
    this.audio.sfx("uiClick");
    if (this.activeTool === 3) {
      this.hud.toast("相机已举起：左键快门拍摄（自动存入拍立得墙），再按 4 收起。拍格里芬总部可完成取证。", "info");
    }
  }

  takePhoto(): void {
    // Render a fresh frame then capture canvas as sepia silver-gelatin photo
    this.render(1 / 60);
    const src = this.renderer.domElement;
    const cw = 480, ch = Math.max(200, Math.round(cw * (src.height / Math.max(1, src.width))));
    const cv = document.createElement("canvas");
    cv.width = cw; cv.height = ch;
    const ctx = cv.getContext("2d");
    let dataUrl = "";
    if (ctx) {
      try {
        ctx.filter = "sepia(0.34) contrast(1.1) saturate(0.88)";
        ctx.drawImage(src, 0, 0, cw, ch);
        ctx.filter = "none";
        ctx.strokeStyle = "rgba(245,238,220,0.9)";
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, cw - 10, ch - 10);
        dataUrl = cv.toDataURL("image/jpeg", 0.8);
      } catch { dataUrl = ""; }
    }
    const rec: PhotoRecord = {
      id: "photo_" + Date.now() + "_" + Math.floor(Math.random() * 999),
      label: `${this.currentRegionName || this.getWorldBuild(this.activeWorld).name} · ${new Date().toLocaleTimeString("zh-CN", { hour12: false })}`,
      region: this.currentRegionName || this.getWorldBuild(this.activeWorld).name,
      world: this.activeWorld,
      time: this.save.playSeconds,
      dataUrl,
    };
    this.save.photos.push(rec);
    if (this.save.photos.length > 18) this.save.photos.shift();
    this.hud.flashShutter();
    this.audio.sfx("cameraClick");
    setTimeout(() => this.audio.sfx("polaroid"), 120);
    this.hud.toast(`快门按下！第 ${this.save.photos.length} 张照片已收入拍立得墙（图鉴 I → 拍立得）。`, "gold");

    if (this.activeWorld === 0) {
      const dx = EARTH_LM.griffenHQ.x - this.motor.x, dz = EARTH_LM.griffenHQ.z - this.motor.z;
      const d = Math.hypot(dx, dz);
      const dot = (dx * -Math.sin(this.motor.camYaw) + dz * -Math.cos(this.motor.camYaw)) / Math.max(1, d);
      if (d < 95 || (d < 200 && dot > 0.8)) {
        this.quests.onInteractTag("m2_photo_target");
        this.quests.onInteractTag("m2_photo_target", "photo_hq_" + (this.save.missionFlags.photoHQ ? 1 : 0));
        if (!this.save.missionFlags.photoHQ) this.save.missionFlags.photoHQ = 1;
        this.hud.subtitle("快门记录", "格里芬大楼外墙与厂徽已收入银盐底片——足以对照剪报里的说辞。", 5);
      }
    } else {
      // Magnesium flash disorients nearby enemies in Zycron
      for (const e of this.entities) {
        if (e.world !== this.activeWorld || e.state === "dead" || !this.isHostileKind(e)) continue;
        if (Math.hypot(e.x - this.motor.x, e.z - this.motor.z) < 9 && Math.abs(e.y - this.motor.y) < 5) {
          e.staggerT = Math.max(e.staggerT, 1.7);
          e.windup = 0;
        }
      }
    }
    this.saveGame();
  }

  buyShopItem(id: string): boolean {
    const item = SHOP_ITEMS.find((s) => s.id === id);
    if (!item) return false;
    if (id === "heal_full") {
      this.save.health = this.save.maxHealth;
      this.save.notoriety = 0;
      for (const e of this.entities) {
        if (e.state === "combat" || e.state === "search") { e.state = "patrol"; e.suspicion = 0; e.windup = 0; }
      }
      this.audio.sfx("heal");
      this.saveGame();
      return true;
    }
    if (this.save.coins < item.cost) return false;
    if (id === "up_weapon") {
      if (this.save.weaponTier >= 3) return false;
      this.save.coins -= item.cost;
      this.save.weaponTier++;
      this.hud.toast(`袖刃锻造升级完成！当前淬火等级 ${this.save.weaponTier}/3。`, "gold");
    } else if (id === "up_caps") {
      const count = this.save.missionFlags.upCapsCount || 0;
      if (count >= 2) return false;
      this.save.missionFlags.upCapsCount = count + 1;
      this.save.coins -= item.cost;
      this.save.dartCap += 6; this.save.smokeCap += 2; this.save.medkitCap += 2; this.save.lureCap += 4;
      this.save.darts = this.save.dartCap;
      this.save.smokes = this.save.smokeCap;
      this.save.medkits = this.save.medkitCap;
      this.save.lures = this.save.lureCap;
      this.hud.toast("大容量镖囊已装备：四类工具上限永久提升并补满！", "gold");
    } else if (id === "up_cloak") {
      if (this.save.cloakGlide > 0) return false;
      this.save.coins -= item.cost;
      this.save.cloakGlide = 1;
      this.hud.toast("轻羽织毯披风已缝好：高处空中按住 Space 可滑翔缓降。", "gold");
    } else {
      this.save.coins -= item.cost;
      if (id === "buy_darts") this.save.darts = this.save.dartCap;
      if (id === "buy_smoke") this.save.smokes = Math.min(this.save.smokeCap, this.save.smokes + 2);
      if (id === "buy_medkit") {
        this.save.medkits = this.save.medkitCap;
        this.save.health = Math.max(this.save.health, Math.min(this.save.maxHealth, this.save.health + 40));
      }
      if (id === "buy_lures") this.save.lures = this.save.lureCap;
      this.save.lures = Math.max(this.save.lures, Math.min(this.save.lureCap, this.save.lures + 1));
    }
    this.saveGame();
    return true;
  }

  unlockSkill(id: string): boolean {
    const sk = SKILLS.find((s) => s.id === id);
    if (!sk || this.hasSkill(id)) return false;
    if (sk.requires && !this.hasSkill(sk.requires)) {
      this.hud.toast("需要先解锁同一枝条的前置技能。", "warn");
      return false;
    }
    if (this.save.skillPoints < sk.cost) {
      this.hud.toast("技能点不足：完成任务、同步鸟瞰与刺杀可升级获取技能点。", "warn");
      return false;
    }
    this.save.skillPoints -= sk.cost;
    this.save.unlockedSkills.push(id);
    if (id === "hn_3") { this.save.dartCap += 6; this.save.darts = this.save.dartCap; }
    this.hud.toast(`习得技能「${sk.name}」：${sk.desc}`, "gold");
    this.saveGame();
    return true;
  }

  handleDialogueEffect(ef: string): string | void {
    const onceKey = "dlg_once_" + ef;
    const firstTime = !this.save.missionFlags[onceKey];
    switch (ef) {
      case "gift_darts":
        this.save.darts = Math.min(this.save.dartCap, this.save.darts + 4);
        if (firstTime) { this.save.missionFlags[onceKey] = 1; this.quests.addXp(20); }
        this.hud.toast("获得骨扣镖 ×4、经验 +20。", "success");
        break;
      case "lore_alex_story":
      case "give_page_hint": {
        if (firstTime) { this.save.missionFlags[onceKey] = 1; this.quests.addXp(35); }
        // Point waypoint to nearest uncollected manuscript page in current world
        const sp = this.findNearestUncollected("page", this.activeWorld);
        if (sp) {
          this.setCustomWaypoint(sp.x, sp.z, this.activeWorld);
          this.hud.toast("已在地图上标出最近的一页连载残页位置。", "gold");
        } else {
          this.hud.toast("本相的连载残页已全部收齐！按 Q 去另一相寻找。", "gold");
        }
        break;
      }
      case "alex_help":
      case "alex_trust":
        if (firstTime) { this.save.missionFlags[onceKey] = 1; this.quests.addXp(30); }
        this.save.missionFlags.alexHelped = 1;
        break;
      case "trust_up":
        this.save.sisterTrust += 2;
        this.quests.addXp(15);
        break;
      case "trust_small":
        this.save.sisterTrust += 1;
        break;
      case "trust_down":
        this.save.sisterTrust = Math.max(0, this.save.sisterTrust - 1);
        break;
      case "laura_follow":
        this.save.missionFlags.lauraFollowing = 1;
        this.quests.onTalkTag("laura_clinic");
        this.hud.toast("劳拉会跟在你身后。穿越危险街区时请用烟幕、口哨引开守卫或走屋顶。", "gold");
        break;
      case "myra_intel":
        if (firstTime) { this.save.missionFlags[onceKey] = 1; this.quests.addXp(30); }
        this.save.notoriety = Math.max(0, this.save.notoriety - 20);
        this.hud.toast("迈拉悄悄告诉你侦探换岗的空档：注目度大幅降低，经验 +30。", "info");
        break;
      case "myra_heal":
        if (this.save.coins >= 15) {
          this.save.coins -= 15;
          this.save.health = this.save.maxHealth;
          this.audio.sfx("heal");
          this.hud.toast("迈拉替你重新包扎了伤口：生命完全恢复。", "success");
        } else {
          this.hud.toast("银扣不足 15，迈拉只收了你一句谢谢。", "warn");
        }
        break;
      case "reenie_soup":
        this.save.health = this.save.maxHealth;
        this.audio.sfx("heal");
        this.hud.toast("热汤下肚，伤口仿佛也没那么疼了：生命完全恢复。", "success");
        break;
      case "reenie_bless":
        if (firstTime) {
          this.save.missionFlags[onceKey] = 1;
          this.save.maxHealth += 15;
          this.save.health += 15;
          this.hud.toast("收下雷妮缝的护心布：生命上限永久 +15！", "gold");
        }
        break;
      case "norval_warm":
      case "norval_truth":
        if (firstTime) { this.save.missionFlags[onceKey] = 1; this.quests.addXp(25); }
        this.hud.subtitle("诺瓦尔·切斯", ef === "norval_truth" ? "厂里那本明账是给税务官看的。你要找的真账，去问码头的人，或者去看烧毁的车间。" : "你跟你母亲一样，总把别人的难处往自己肩上搁。", 6.5);
        break;
      case "guild_upgrade":
        if (this.save.coins >= 80) {
          if (this.save.weaponTier < 3) {
            this.save.coins -= 80;
            this.save.weaponTier++;
            this.hud.toast(`织针长者替你重淬了织梭刃！武器等级 ${this.save.weaponTier}/3。`, "gold");
          } else {
            this.hud.toast("你的织梭刃已淬至最高等级，长者赞许地点了点头（未扣银扣）。", "info");
          }
        } else {
          this.hud.toast("需要 80 银扣用于锻造（本次未扣费）。", "warn");
        }
        break;
      case "guild_smoke":
        this.save.smokes = Math.min(this.save.smokeCap, this.save.smokes + 1);
        this.save.darts = Math.min(this.save.dartCap, this.save.darts + 2);
        this.hud.toast("行会祝福：墨烟弹 +1、骨扣镖 +2。", "success");
        break;
      default: break;
    }
    this.saveGame();
  }

  private findNearestUncollected(kind: InteractableSpot["kind"], world: 0 | 1): InteractableSpot | null {
    let best: InteractableSpot | null = null, bd = Infinity;
    for (const sp of this.getWorldBuild(world).spots) {
      if (sp.kind !== kind || this.quests.isSpotCompleted(sp)) continue;
      const d = Math.hypot(sp.x - this.motor.x, sp.z - this.motor.z);
      if (d < bd) { best = sp; bd = d; }
    }
    return best;
  }

  completePalm(tag: string): void {
    const idx = (this.hud as unknown as { palmScriptIdx?: number }).palmScriptIdx ?? 0;
    this.quests.onPalmComplete(tag);
    this.save.missionFlags.palmCount = (this.save.missionFlags.palmCount || 0) + 1;
    if (idx === 0) this.save.missionFlags.palmScriptDone1 = 1;
    this.quests.addXp(25);
    this.save.coins += 15;
    // After a completed script (especially early script or chapter >= 5), maiden follows you
    if (idx === 1 || idx === 0 || this.quests.chapter.index >= 4) {
      this.save.missionFlags.maidenFollowing = 1;
      this.hud.subtitle("掌心之语", "她的指尖在你掌心慢慢划下：「带 我 走。我 不 想 成 为 神 的 句 号。」", 7);
    }
    this.saveGame();
  }

  trackContract(cid: number): void {
    const ct = CONTRACTS.find((c) => c.id === cid);
    if (!ct) return;
    if (this.save.completedContracts.includes(cid)) {
      const portrait = cameoPortraitDataUri("#9c7532", ct.world === 1 ? "helmet" : "fedora");
      this.hud.openMonologue({
        title: `${ct.title} · ${ct.name}（已清偿）`,
        subtitle: ct.areaName,
        portrait,
        text: ct.monologue,
        footnote: `罪状：${ct.crime}`,
      });
      return;
    }
    this.setCustomWaypoint(ct.x, ct.z, ct.world);
    const where = ct.world === 0 ? "现实相（波特蒂科纳加）" : "织书相（萨基尔-诺恩）";
    this.hud.toast(`已追踪契约目标「${ct.title}·${ct.name}」：位于${where} · ${ct.areaName}${this.activeWorld !== ct.world ? "（按 Q 翻页换相前往）" : ""}`, "gold");
  }

  setCustomWaypoint(x: number, z: number, world: number): void {
    this.customWaypoint = { x, z, world };
    this.hud.currentWaypoint = this.customWaypoint;
    this.hud.toast(world === this.activeWorld ? "路标已标记在你的罗盘与任务追踪上。" : `路标位于${world === 0 ? "现实相" : "织书相"}，按 Q 换相或从大地图传送前往。`, "info");
  }

  fastTravelTo(vpId: string): boolean {
    if (!this.save.synchronized.includes(vpId)) return false;
    const world = (this.earth.spots.some((s) => s.id === vpId) ? this.earth : this.zycron.spots.some((s) => s.id === vpId) ? this.zycron : null);
    if (!world) return false;
    const vp = world.spots.find((s) => s.id === vpId);
    if (!vp) return false;

    this.hud.closeAllModals();
    this.quests.resetTailState();
    if (this.fsm.state === "paused" || this.fsm.state === "victory") {
      try { this.fsm.transition("playing"); } catch { /* ok */ }
    }
    this.save.health = Math.max(this.save.health, this.save.maxHealth * 0.6);
    const tx = vp.x + 1.8, tz = vp.z + 1.8;
    if (this.activeWorld !== vp.world) {
      this.switchWorld(vp.world, { force: true, dest: { x: tx, y: vp.y + 0.2, z: tz } });
    } else {
      const phys = world.physics;
      const fs = phys.findFreeSpot(tx, vp.y + 0.5, tz, 1 << vp.world);
      this.motor.resetTo(fs.x, Math.max(fs.y, phys.groundHeightAt(tx, tz, vp.y + 1.2, 1.5, 1 << vp.world)), fs.z, Math.PI);
    }
    this.motor.camYaw = 0;
    this.motor.pitch = 0.3;
    this.snapCam = true;
    this.saveGame();
    this.audio.sfx("pageTurn");
    this.hud.toast(`已飞跃传送至鸟瞰点「${vp.label}」。`, "gold");
    return true;
  }

  buildMapMarkerInfo() {
    const w = this.getWorldBuild(this.activeWorld);
    void w;
    const viewpoints: { id: string; name: string; x: number; z: number; world: number; done: boolean }[] = [];
    for (const world of [this.earth, this.zycron]) {
      for (const sp of world.spots) {
        if (sp.kind === "viewpoint") {
          viewpoints.push({ id: sp.id, name: sp.label, x: sp.x, z: sp.z, world: sp.world, done: this.save.synchronized.includes(sp.id) });
        }
      }
    }
    const contracts: { x: number; z: number; world: number; name: string }[] = [];
    for (const ct of CONTRACTS) {
      if (!this.save.completedContracts.includes(ct.id)) {
        contracts.push({ x: ct.x, z: ct.z, world: ct.world, name: `${ct.title}·${ct.name}` });
      }
    }
    const npcs: { x: number; z: number; world: number }[] = [];
    for (const e of this.entities) {
      if (e.kind === "story" && e.state !== "dead") npcs.push({ x: e.x, z: e.z, world: e.world });
    }
    return {
      player: { x: this.motor.x, z: this.motor.z, world: this.activeWorld },
      viewpoints, contracts, npcs,
    };
  }

  // -------------------------------------------------------------------------
  // Render loop (visuals, camera, lighting, sense outlines, HUD, DOM markers)
  // -------------------------------------------------------------------------
  private render(realDt: number): void {
    if (this.disposed) return;
    // Title screen has a full-bleed opaque key-art background: render once to warm GL & set readiness, then stop redrawing under it.
    if (this.fsm.state === "title" && this.readyFlag) return;
    const dt = Math.min(0.1, Math.max(0.001, realDt || 1 / 60));
    this.fpsSmooth = this.fpsSmooth * 0.92 + (1 / dt) * 0.08;

    this.materials.update(this.time, this.camera.position);
    if (this.earthSky) {
      const u = (this.earthSky.material as THREE.ShaderMaterial).uniforms;
      if (u && u.uTime) u.uTime.value = this.time;
      this.earthSky.position.copy(this.camera.position);
    }
    if (this.zycSky) {
      const u = (this.zycSky.material as THREE.ShaderMaterial).uniforms;
      if (u && u.uTime) u.uTime.value = this.time;
      this.zycSky.position.copy(this.camera.position);
    }
    if (this.zycMoonsGroup) {
      this.zycMoonsGroup.position.copy(this.camera.position);
      this.zycMoonsGroup.traverse((o) => { o.frustumCulled = false; });
    }

    this.updateCamera(dt);

    // Lights follow player
    const px = this.motor.x, py = this.motor.y, pz = this.motor.z;
    if (this.activeWorld === 0) this.dirLight.position.set(px - 42, py + 58, pz + 24);
    else this.dirLight.position.set(px - 52, py + 38, pz + 20);
    this.dirLight.target.position.set(px, py, pz);
    this.dirLight.target.updateMatrixWorld();

    this.lampAssignAcc += dt;
    if (this.lampAssignAcc >= 0.2) {
      this.lampAssignAcc = 0;
      const lamps = this.getWorldBuild(this.activeWorld).lamps
        .map((l) => ({ l, d: Math.hypot(l.x - px, l.z - pz) }))
        .filter((o) => o.d < 52)
        .sort((a, b) => a.d - b.d);
      for (let i = 0; i < this.pointPool.length; i++) {
        const pl = this.pointPool[i];
        if (i < lamps.length) {
          const l = lamps[i].l;
          pl.position.set(l.x, l.y, l.z);
          pl.color.setHex(l.color);
          pl.intensity = l.intensity * 1.05;
          pl.distance = l.dist;
          pl.visible = true;
        } else {
          pl.visible = false;
          pl.intensity = 0;
        }
      }
      this.flashLight.visible = this.flashlight;
      this.flashLight.intensity = this.flashlight ? 28 : 0;
      this.flashLight.position.set(px - Math.sin(this.motor.camYaw) * 1.2, py + 1.9, pz - Math.cos(this.motor.camYaw) * 1.2);
    }

    // Persistent prop animations (cage doors swing open, cut bell ropes stay slack)
    const world = this.getWorldBuild(this.activeWorld);
    for (const pp of world.persistentProps) {
      if (!pp.animPart) continue;
      if (pp.spotId.startsWith("cage_")) {
        const open = this.save.freedCages.includes(pp.spotId);
        const target = open ? -1.85 : 0;
        pp.animPart.rotation.y += (target - pp.animPart.rotation.y) * Math.min(1, dt * 4);
      } else if (pp.spotId.startsWith("bell_")) {
        const cut = !!this.save.missionFlags["bellcut_" + pp.spotId];
        const targetZ = cut ? 0.32 : 0;
        pp.animPart.rotation.z += (targetZ - pp.animPart.rotation.z) * Math.min(1, dt * 3);
        if (!cut) pp.animPart.rotation.y = Math.sin(this.time * 1.4) * 0.04;
      }
    }

    // Characters
    const heroVisible = !this.motor.hidden && this.fsm.state !== "title";
    this.heroRig.updatePose(
      this.activeWorld, px, py, pz, this.motor.yaw, this.motor.anim, this.motor.poseTime,
      this.motor.speedRatio, this.motor.attackT, this.motor.bladeOut, this.motor.capeBillow, heroVisible,
    );

    const q = QUALITY_PRESETS[this.settings.quality];
    const senseOn = this.senseActiveT > 0;
    this.crowd.render(this.entities, this.activeWorld, q.crowdCap, q.viewDistance, px, pz, senseOn, this.motor.poseTime, null);
    this.pickups.update(world.spots, this.activeWorld, px, pz, py, this.time, (s) => this.quests.isSpotCompleted(s));

    // FX & sense silhouettes
    this.fx.activeWorld = this.activeWorld;
    this.fx.update(this.fsm.state === "playing" && !this.hud.isModalOpen() ? dt : dt * 0.35, this.time, px, py, pz);
    if (senseOn) {
      this.senseCacheAcc += dt;
      if (this.senseCacheAcc >= 0.12 || this.humanSenseArr.length === 0) {
        this.senseCacheAcc = 0;
        this.refreshSenseLists();
      }
      this.fx.updateSense(true, this.humanSenseArr, this.itemSenseArr, this.time);
    } else {
      this.humanSenseArr.length = 0;
      this.itemSenseArr.length = 0;
      this.fx.updateSense(false, this.humanSenseArr, this.itemSenseArr, this.time);
    }
    const baseFog = this.activeWorld === 0 ? 0.0046 : 0.0034;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = baseFog * (senseOn ? 0.55 : 1);
    }

    this.fx.updateProjectiles(this.projectiles);

    // Lock-on ring
    const lt = this.lockedTargetIdx >= 0 ? this.entities.find((e) => e.idx === this.lockedTargetIdx && e.state !== "dead") : null;
    if (lt && lt.world === this.activeWorld) {
      this.lockRing.visible = true;
      this.lockRing.position.set(lt.x, lt.y + 0.12, lt.z);
      this.lockRing.rotation.z = this.time * 1.5;
    } else {
      this.lockRing.visible = false;
    }

    // Render scene
    this.renderer.info.reset();
    if (this.composer && this.settings.quality === "high" && !this.softwareGL) this.composer.render();
    else this.renderer.render(this.scene, this.camera);

    if (!this.readyFlag) {
      this.readyFlag = true;
      (window as unknown as Record<string, unknown>).__GAME_READY__ = true;
    }

    // HUD & world-space markers (HUD update runs even in modals for typing & toasts)
    this.updateHudFrame(dt);
    this.updateWorldMarkers();
  }

  private refreshSenseLists(): void {
    this.humanSenseArr.length = 0;
    this.itemSenseArr.length = 0;
    const maxR = this.hasSkill("hn_1") ? 125 : 90;
    const px = this.motor.x, pz = this.motor.z;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state === "dead") continue;
      if (Math.hypot(e.x - px, e.z - pz) > maxR) continue;
      if (this.isHostileKind(e)) {
        const gold = e.contractId !== undefined || e.questTag === "regent" || e.kind === "target";
        this.humanSenseArr.push({ x: e.x, y: e.y, z: e.z, color: gold ? 0xffc845 : 0xff3b3b });
      } else if (e.kind === "story") {
        this.humanSenseArr.push({ x: e.x, y: e.y, z: e.z, color: 0x52e8ff });
      }
    }
    for (const sp of this.getWorldBuild(this.activeWorld).spots) {
      if (Math.hypot(sp.x - px, sp.z - pz) > maxR) continue;
      if (this.quests.isSpotCompleted(sp)) continue;
      if (sp.kind === "page" || sp.kind === "buttonSpecimen" || sp.kind === "clipping" || sp.kind === "chest" || sp.kind === "missionItem") {
        this.itemSenseArr.push({ x: sp.x, y: sp.y, z: sp.z, color: sp.kind === "missionItem" ? 0xffd45c : 0x46f2e8 });
      } else if (sp.kind === "viewpoint") {
        this.itemSenseArr.push({ x: sp.x, y: sp.y, z: sp.z, color: 0xffe28a });
      } else if (sp.kind === "cage" || sp.kind === "bell") {
        this.itemSenseArr.push({ x: sp.x, y: sp.y, z: sp.z, color: 0x9dffb0 });
      }
    }
  }

  private updateCamera(dt: number): void {
    const cam = this.camera;
    if (this.fsm.state === "title") {
      const a = this.time * 0.075 + 0.6;
      const cx = 12, cz = 70;
      cam.position.set(cx + Math.cos(a) * 82, 32 + Math.sin(this.time * 0.2) * 4, cz + Math.sin(a) * 82);
      cam.lookAt(cx - 12, 12, cz - 15);
      if (Math.abs(cam.fov - 54) > 0.1) { cam.fov = 54; cam.updateProjectionMatrix(); }
      return;
    }

    if (this.syncCutsceneT > 0 && this.syncSpot) {
      const sp = this.syncSpot;
      const progress = 1 - this.syncCutsceneT / this.syncDuration;
      const ang = this.syncStartAngle + progress * 1.4;
      const r = 15 + Math.sin(progress * Math.PI) * 8;
      cam.position.set(sp.x + Math.cos(ang) * r, sp.y + 9 + Math.sin(progress * Math.PI) * 10, sp.z + Math.sin(ang) * r);
      cam.lookAt(sp.x, sp.y - 8, sp.z);
      if (Math.abs(cam.fov - 62) > 0.1) { cam.fov = 62; cam.updateProjectionMatrix(); }
      return;
    }

    const m = this.motor;
    const photo = this.activeTool === 3;
    const focusY = m.y + (m.crouching ? 1.1 : 1.5);
    const targetFocus = this.camFocus.set(m.x, focusY, m.z);
    if (this.snapCam) {
      this.camPosSmoothed.copy(targetFocus);
      this.snapCam = false;
    } else {
      const k = 1 - Math.exp(-dt * 15);
      this.camPosSmoothed.lerp(targetFocus, k);
    }

    let dist = this.cameraDist;
    if (m.speedRatio > 0.95 && !photo) dist += (CONFIG.camera.distSprint - CONFIG.camera.distNormal) * 0.6;
    if (photo) dist = 1.55;

    const yaw = m.camYaw;
    const pitch = m.pitch;
    const shoulder = photo ? 0.55 : 0.42;
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const idealX = this.camPosSmoothed.x + Math.sin(yaw) * cosP * dist + Math.cos(yaw) * shoulder;
    const idealY = this.camPosSmoothed.y + sinP * dist + 0.35;
    const idealZ = this.camPosSmoothed.z + Math.cos(yaw) * cosP * dist - Math.sin(yaw) * shoulder;

    // Camera collision: step along focus->ideal and shorten on obstruction
    const phys = this.getWorldBuild(this.activeWorld).physics;
    const mask = 1 << this.activeWorld;
    let bestT = 1;
    const steps = 14;
    const minT = Math.min(1, (photo ? 1.1 : 2.4) / Math.max(0.5, dist));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = this.camPosSmoothed.x + (idealX - this.camPosSmoothed.x) * t;
      const sy = this.camPosSmoothed.y + (idealY - this.camPosSmoothed.y) * t;
      const sz = this.camPosSmoothed.z + (idealZ - this.camPosSmoothed.z) * t;
      if (phys.cameraBlocked(sx, sy, sz, 0.24, mask)) {
        bestT = Math.max(minT, (i - 1) / steps);
        break;
      }
    }
    bestT = Math.max(minT, bestT);

    let cx = this.camPosSmoothed.x + (idealX - this.camPosSmoothed.x) * bestT;
    let cy = this.camPosSmoothed.y + (idealY - this.camPosSmoothed.y) * bestT;
    let cz = this.camPosSmoothed.z + (idealZ - this.camPosSmoothed.z) * bestT;
    const terr = phys.terrainY(cx, cz) + 0.32;
    if (cy < terr) cy = terr;
    if (this.camShake > 0) {
      const s = this.camShake * 0.22;
      cx += (Math.random() - 0.5) * s;
      cy += (Math.random() - 0.5) * s;
      cz += (Math.random() - 0.5) * s;
    }
    cam.position.set(cx, cy, cz);
    cam.lookAt(this.camPosSmoothed.x + Math.cos(yaw) * shoulder, this.camPosSmoothed.y, this.camPosSmoothed.z - Math.sin(yaw) * shoulder);

    const wantFov = photo ? CONFIG.camera.fovPhoto : m.speedRatio > 0.95 ? CONFIG.camera.fovSprint : CONFIG.camera.fovNormal;
    if (Math.abs(cam.fov - wantFov) > 0.05) {
      cam.fov += (wantFov - cam.fov) * Math.min(1, dt * 8);
      cam.updateProjectionMatrix();
    }
  }

  private updateHudFrame(dt: number): void {
    this.hudTickAcc += dt;
    const ch = this.quests.chapter;
    const st = this.quests.stage;
    const eraLabel = this.activeWorld === 0 ? ch.eraLabel : "织书纪元 · 齐克隆星萨基尔-诺恩";
    {
      const w = this.getWorldBuild(this.activeWorld);
      let rn = w.name, bestR = Infinity;
      for (const r of w.regions) {
        const d = Math.hypot(this.motor.x - r.x, this.motor.z - r.z);
        if (d < r.r && d < bestR) { bestR = d; rn = r.name; }
      }
      this.currentRegionName = rn;
    }

    // Prompt, status badges & boss bar (computed at ~15 Hz to keep DOM cheap)
    let prompt = "";
    let promptSub = "";
    if (this.fsm.state === "playing") {
      if (this.motor.hidden) {
        prompt = "<b>[C / Space]</b> 离开藏身掩护";
        promptSub = "有敌人经过时按 <b>[E]</b> 可从藏身点无声刺杀";
      } else if (this.motor.mode === "climb") {
        prompt = "<b>[W / S]</b> 上下攀爬 · <b>[A / D]</b> 横移 · <b>[Space]</b> 上翻/蹬墙跳";
        promptSub = "按住 <b>[Shift]</b> 快速攀爬 · <b>[C]</b> 松手下墙";
      } else if (this.motor.mode === "glide") {
        prompt = "<b>[Space / Shift]</b> 织毯滑翔中 · 松开缓降";
      } else {
        const npc = this.findNearestStoryNpc(3.8);
        const sp = this.findNearestSpot(0);
        const cand = this.findAssassinateCandidate();
        if (npc && npc.questTag) {
          const label = this.entityLabels.get(npc.idx) || "交谈";
          prompt = npc.questTag === "maiden" ? `<b>[E]</b> 伸出掌心 · ${label}` : `<b>[E]</b> 交谈 · ${label}`;
        } else if (cand) {
          prompt = cand.aerial ? "<b>[E / 左键]</b> 空中刺杀" : "<b>[E]</b> 背刺 / 袖刃刺杀";
          promptSub = "按住 <b>[Shift+Space]</b> 高处信仰之跃 · <b>[F]</b> 口哨引敌";
        } else if (sp) {
          const names: Record<string, string> = {
            typewriter: "使用打字机（装订结局 / 商店）", loomShrine: "在织梭神龛装订 / 整备",
            shop: "打开杂货摊（补给与升级）", viewpoint: this.save.synchronized.includes(sp.id) ? "鸟瞰点（已同步）" : "同步制高点 · 解锁鸟瞰视野",
            cage: "撬开囚笼 · 解放织工", bell: "割断警钟绳索", chest: "打开补给箱", missionItem: "搜查 / 拾取关键证据",
            page: "拾取连载残页", buttonSpecimen: "拾取纽扣标本", clipping: "拾取旧剪报", coinPouch: "拾取银扣钱袋",
          };
          const verb = names[sp.kind] || sp.label;
          if (sp.kind === "viewpoint" && this.save.synchronized.includes(sp.id)) {
            prompt = `<b>[M]</b> 传送 · 此处已同步「${sp.label}」`;
            promptSub = "走到边缘按 <b>[Shift+Space]</b> 可信仰之跃入草车";
          } else {
            prompt = `<b>[E]</b> ${verb}${sp.kind === "viewpoint" || sp.kind === "cage" ? "" : ` · ${sp.label}`}`;
          }
        } else {
          const hs = this.motor.nearestHideSpot(this.getWorldBuild(this.activeWorld), 2.8);
          if (hs) prompt = "<b>[E]</b> 躲进草车/掩护点";
        }
        if (!prompt && this.motor.dropHeight > 9 && this.motor.grounded) {
          promptSub = "此处很高：按 <b>[Shift+Space]</b> 或跑下边缘可施展信仰之跃";
        }
      }
      if (this.motor.swimming) {
        prompt = "游泳中 · <b>[Space]</b> 上浮";
        promptSub = "游向岸边或栈桥会自动攀上岸";
      }
      if (this.save.health < this.save.maxHealth * 0.4 && this.save.medkits > 0) {
        promptSub = (promptSub ? promptSub + " · " : "") + "生命偏低：按 <b>[G]</b> 使用草药膏";
      }
    }

    const badges: string[] = [];
    if (this.motor.hidden) badges.push("藏身掩护");
    if (this.blendingCrowd) badges.push("人群混入");
    if (this.motor.crouching) badges.push("蹲伏潜行");
    if (this.fx.isInSmoke(this.motor.x, this.motor.z, this.motor.y)) badges.push("烟幕掩护");
    if (this.senseActiveT > 0) badges.push("灵视开启");
    if (this.motor.mode === "climb") badges.push("攀爬");
    if (this.motor.mode === "glide") badges.push("滑翔");
    if (this.carryingBody) badges.push("背尸中 · R 放下/藏尸");
    if (this.combatDangerNow) badges.push("追捕中!");
    if (this.save.notoriety > 50) badges.push("声名狼藉");

    // Boss / contract target bar
    let bossTarget: { name: string; hp: number; maxHp: number; parryHint: boolean } | null = null;
    let bestBossD = 48;
    let parryHint = false;
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state === "dead") continue;
      if (!this.isHostileKind(e)) continue;
      const d = Math.hypot(e.x - this.motor.x, e.z - this.motor.z);
      if (e.windup > 0 && d < 4.5) parryHint = true;
      if ((e.id === "regent" || e.contractId !== undefined || e.kind === "elite") && d < bestBossD && (e.state === "combat" || e.id === "regent" || e.contractId !== undefined)) {
        bestBossD = d;
        const nm = e.id === "regent" ? "白冠执政官 · 萨基尔之主" : e.contractId !== undefined ? (this.entityLabels.get(e.idx) || "契约目标") : (this.entityLabels.get(e.idx) || "重甲精英");
        bossTarget = { name: nm, hp: Math.max(0, Math.ceil(e.hp)), maxHp: e.maxHp, parryHint };
      }
    }

    const marker = this.quests.primaryMarker([this.earth, this.zycron], this.activeWorld);
    const compassMarkers: { x: number; z: number; kind: "quest" | "waypoint" | "viewpoint" | "contract" | "npc" | "bell"; sameWorld: boolean }[] = [];
    if (marker) compassMarkers.push({ x: marker.x, z: marker.z, kind: "quest", sameWorld: marker.sameWorld });
    if (this.customWaypoint) compassMarkers.push({ x: this.customWaypoint.x, z: this.customWaypoint.z, kind: "waypoint", sameWorld: this.customWaypoint.world === this.activeWorld });
    for (const sp of this.getWorldBuild(this.activeWorld).spots) {
      if (sp.kind === "viewpoint") {
        compassMarkers.push({ x: sp.x, z: sp.z, kind: "viewpoint", sameWorld: true });
      } else if (sp.kind === "typewriter" || sp.kind === "loomShrine") {
        if (Math.hypot(sp.x - this.motor.x, sp.z - this.motor.z) < 140) compassMarkers.push({ x: sp.x, z: sp.z, kind: "npc", sameWorld: true });
      }
    }
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state === "dead") continue;
      if (e.kind === "story") compassMarkers.push({ x: e.x, z: e.z, kind: "npc", sameWorld: true });
      else if (e.contractId !== undefined && Math.hypot(e.x - this.motor.x, e.z - this.motor.z) < 90) compassMarkers.push({ x: e.x, z: e.z, kind: "contract", sameWorld: true });
    }

    const mapEntities: { x: number; z: number; kind: string; state: string; coneYaw: number }[] = [];
    for (const e of this.entities) {
      if (e.world !== this.activeWorld || e.state === "dead") continue;
      if (e.kind === "civilian" || e.kind === "courier") continue;
      if (Math.hypot(e.x - this.motor.x, e.z - this.motor.z) > 110) continue;
      mapEntities.push({ x: e.x, z: e.z, kind: e.kind === "story" ? "story" : this.isHostileKind(e) ? "guard" : e.kind, state: e.state, coneYaw: e.yaw });
    }

    const mapViewpoints = this.getWorldBuild(this.activeWorld).spots
      .filter((s) => s.kind === "viewpoint")
      .map((s) => ({ x: s.x, z: s.z, done: this.save.synchronized.includes(s.id) }));

    const objectives = st.objectives.map((o) => {
      const p = this.quests.getProgress(o);
      const req = o.count || 1;
      return {
        label: o.label,
        done: this.quests.isObjectiveComplete(o),
        required: o.required !== false,
        progressText: req > 1 && o.kind !== "tail" && o.kind !== "escape" ? `${Math.min(req, p)}/${req}` : "",
      };
    });

    this.promptText = prompt;
    this.promptSubText = promptSub;
    this.statusBadges = badges;
    this.parryWindowOpen = parryHint;

    const wp = this.customWaypoint && this.customWaypoint.world === this.activeWorld
      ? { x: this.customWaypoint.x, z: this.customWaypoint.z, world: this.customWaypoint.world }
      : marker && marker.sameWorld
        ? { x: marker.x, z: marker.z, world: this.activeWorld }
        : null;
    const markerDist = wp ? Math.hypot(wp.x - this.motor.x, wp.z - this.motor.z) : (marker ? Math.hypot(marker.x - this.motor.x, marker.z - this.motor.z) : null);

    this.hud.update(dt, {
      phase: this.fsm.state,
      world: this.activeWorld,
      worldName: this.getWorldBuild(this.activeWorld).name,
      regionName: this.currentRegionName || this.getWorldBuild(this.activeWorld).name,
      eraLabel,
      px: this.motor.x, py: this.motor.y, pz: this.motor.z,
      camYaw: this.motor.camYaw,
      hp: Math.max(0, Math.ceil(this.save.health)), maxHp: this.save.maxHealth,
      coins: this.save.coins, level: this.save.level, xp: this.save.xp, xpNeed: this.save.level * 160, skillPoints: this.save.skillPoints,
      notoriety: this.save.notoriety,
      anim: this.motor.anim, mode: this.motor.mode,
      hidden: this.motor.hidden, crouching: this.motor.crouching,
      activeTool: this.activeTool,
      darts: this.save.darts, smokes: this.save.smokes, medkits: this.save.medkits, lures: this.save.lures,
      senseActive: this.senseActiveT > 0, senseCd: this.senseCd, phaseCd: this.phaseSwitchCd,
      cameraMode: this.activeTool === 3, photoCount: this.save.photos.length,
      prompt, promptSub: this.promptSubText,
      statusBadges: badges,
      combatDanger: this.combatDangerNow,
      bossTarget,
      tail: this.quests.tailHud.active ? this.quests.tailHud : null,
      compassMarkers,
      mapEntities,
      mapViewpoints,
      waypoint: this.customWaypoint ? { x: this.customWaypoint.x, z: this.customWaypoint.z, world: this.customWaypoint.world } : null,
      questChapterLabel: `第 ${ch.numeral} 幕 · ${ch.title}`,
      questChapterTitle: ch.title,
      questStageTitle: this.save.mainDone ? "主线已毕 · 自由书写结局" : st.title,
      objectives,
      markerDist,
      markerOtherWorld: marker ? !marker.sameWorld : false,
      fps: this.fpsSmooth,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      mainDone: this.save.mainDone,
    });
    void this.hudTickAcc;
  }

  private updateWorldMarkers(): void {
    if (this.fsm.state !== "playing" || this.hud.isModalOpen()) {
      for (const el of this.wmEls) el.style.display = "none";
      return;
    }
    const w = window.innerWidth || 1280, h = window.innerHeight || 720;
    let slot = 0;
    const place = (x: number, y: number, z: number, glyph: string, glyphColor: string, name?: string) => {
      if (slot >= this.wmEls.length) return;
      if (Math.abs(y - this.motor.y) > 45) return;
      this.projVec.set(x, y, z).project(this.camera);
      if (this.projVec.z > 1 || this.projVec.z < -1) return;
      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      if (sx < -40 || sx > w + 40 || sy < -20 || sy > h + 20) return;
      const el = this.wmEls[slot++];
      el.style.display = "flex";
      el.style.left = `${sx.toFixed(1)}px`;
      el.style.top = `${sy.toFixed(1)}px`;
      const html = `<span class="wm-glyph" style="color:${glyphColor}">${glyph}</span>${name ? `<span class="wm-name">${name}</span>` : ""}`;
      if (el.dataset.html !== html) {
        el.innerHTML = html;
        el.dataset.html = html;
      }
    };

    for (const e of this.entities) {
      if (slot >= this.wmEls.length) break;
      if (e.world !== this.activeWorld || e.state === "dead" || e.carriedByPlayer) continue;
      const d = Math.hypot(e.x - this.motor.x, e.z - this.motor.z);
      if (e.state === "combat") {
        place(e.x, e.y + 2.25, e.z, "!", "#ff4a4a");
      } else if (e.state === "suspicious" || e.state === "search") {
        place(e.x, e.y + 2.25, e.z, "?", "#ffd24a");
      } else if (e.kind === "story" && d < 28 && e.questTag) {
        const label = this.entityLabels.get(e.idx) || e.questTag;
        place(e.x, e.y + 2.35, e.z, "◆", "#6ee7d8", label);
      } else if (e.contractId !== undefined && d < 55) {
        place(e.x, e.y + 2.4, e.z, "◎", "#ffcf5c", (this.entityLabels.get(e.idx) || "契约目标") + (e.windup > 0 ? " · 可防反!" : ""));
      } else if (e.id === "regent" && d < 70) {
        place(e.x, e.y + 2.6, e.z, "♛", "#ff6b6b", "白冠执政官");
      } else if (e.questTag && this.isHostileKind(e) && e.state !== "patrol" && d < 30) {
        place(e.x, e.y + 2.25, e.z, "◈", "#ffd24a");
      }
    }
    for (const sp of this.getWorldBuild(this.activeWorld).spots) {
      if (slot >= this.wmEls.length) break;
      if (sp.kind === "typewriter") {
        if (Math.hypot(sp.x - this.motor.x, sp.z - this.motor.z) < 24) {
          place(sp.x, sp.y + 2.1, sp.z, "⌨", "#f5d788", "打字机 · 装订");
        }
      } else if (sp.kind === "loomShrine") {
        if (Math.hypot(sp.x - this.motor.x, sp.z - this.motor.z) < 24) {
          place(sp.x, sp.y + 2.4, sp.z, "✦", "#7ee8d8", "织梭神龛 · 装订");
        }
      } else if (sp.kind === "missionItem" && !this.quests.isSpotCompleted(sp)) {
        if (Math.hypot(sp.x - this.motor.x, sp.z - this.motor.z) < 40) {
          place(sp.x, sp.y + 1.9, sp.z, "✦", "#7ef2e2", sp.label);
        }
      }
    }
    for (let i = slot; i < this.wmEls.length; i++) this.wmEls[i].style.display = "none";
  }

  // -------------------------------------------------------------------------
  // Automated verification & diagnostics hooks (used by verify-game & full-test)
  // -------------------------------------------------------------------------
  private installTestHooks(): void {
    const g = window as unknown as Record<string, unknown>;
    const probe = () => ({
      phase: this.fsm.state,
      modal: this.hud.currentModalType(),
      modalOpen: this.hud.isModalOpen(),
      modalStack: this.hud.modalStack.map((m) => m.type),
      world: this.activeWorld,
      x: this.motor.x, y: this.motor.y, z: this.motor.z,
      yaw: this.motor.yaw, camYaw: this.motor.camYaw, pitch: this.motor.pitch,
      mode: this.motor.mode, anim: this.motor.anim,
      hidden: this.motor.hidden, crouching: this.motor.crouching,
      hp: this.save.health, maxHp: this.save.maxHealth,
      coins: this.save.coins, level: this.save.level, skillPoints: this.save.skillPoints,
      unlockedSkills: this.save.unlockedSkills.length,
      kills: this.save.kills, counters: this.save.counters,
      leaps: this.save.leapsOfFaith,
      pages: this.save.pagesOwned.length, buttons: this.save.buttonsOwned.length, clippings: this.save.clippingsOwned.length,
      contracts: this.save.completedContracts.length, cages: this.save.freedCages.length,
      synchronized: this.save.synchronized.length, endings: [...this.save.endingsUnlocked],
      mainChapter: this.save.mainChapter, mainStage: this.save.mainStage, mainDone: this.save.mainDone,
      photoCount: this.save.photos.length,
      activeTool: this.activeTool, cameraMode: this.activeTool === 3,
      senseActive: this.senseActiveT > 0,
      fps: Math.round(this.fpsSmooth * 10) / 10,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      rendererName: this.rendererName,
      softwareGL: this.softwareGL,
    });
    g.__gameProbe = probe;
    g.__BA_GAME__ = this;
    g.__THREE__ = THREE;

    const api = {
      probe,
      start: () => this.startNewGame(),
      newGame: () => this.startNewGame(),
      continueGame: () => this.continueGame(),
      toTitle: () => this.returnToTitle(),
      teleport: (x: number, y: number, z: number, world?: number, camYaw?: number) => {
        if (this.save.health <= 0 || this.fsm.state === "gameover") {
          this.save.health = this.save.maxHealth;
          if (this.fsm.state === "gameover") this.fsm.transition("playing");
          this.hud.closeAllModals();
        }
        if (world !== undefined && (world === 0 || world === 1) && world !== this.activeWorld) {
          this.switchWorld(world as 0 | 1, { force: true, dest: { x, y, z } });
          this.motor.resetTo(x, y, z, Math.PI);
        } else {
          const phys = this.getWorldBuild(this.activeWorld).physics;
          const mask = 1 << this.activeWorld;
          const gy = phys.groundHeightAt(x, z, y + 0.4, 1.2, mask);
          this.motor.resetTo(x, Math.max(gy, phys.terrainY(x, z)), z, Math.PI);
        }
        if (camYaw !== undefined) this.motor.camYaw = camYaw;
        this.snapCam = true;
        this.hurtCd = 1.5;
        this.projectiles = [];
        this.input.clearActions();
      },
      setCam: (yaw: number, pitch: number) => { this.motor.camYaw = yaw; this.motor.pitch = pitch; },
      press: (code: string) => this.input.press(code),
      hold: (code: string, down: boolean) => this.input.setVirtualHeld(code, down),
      stepFrames: (n: number) => {
        for (let i = 0; i < n; i++) this.tick(1 / 60);
        this.render(1 / 60);
      },
      grant: (opts: { coins?: number; skillPoints?: number; darts?: number; smokes?: number; medkits?: number; lures?: number }) => {
        if (opts.coins) this.save.coins += opts.coins;
        if (opts.skillPoints) this.save.skillPoints += opts.skillPoints;
        if (opts.darts) this.save.darts = Math.min(this.save.dartCap, this.save.darts + opts.darts);
        if (opts.smokes) this.save.smokes = Math.min(this.save.smokeCap, this.save.smokes + opts.smokes);
        if (opts.medkits) this.save.medkits = Math.min(this.save.medkitCap, this.save.medkits + opts.medkits);
        if (opts.lures) this.save.lures = Math.min(this.save.lureCap, this.save.lures + opts.lures);
        this.save.health = this.save.maxHealth;
      },
      giveForTrueEnding: () => {
        const vps = [...this.earth.spots, ...this.zycron.spots].filter((s) => s.kind === "viewpoint").slice(0, 9).map((s) => s.id);
        this.save.synchronized = Array.from(new Set([...this.save.synchronized, ...vps]));
        const pageIds = MANUSCRIPT_PAGES.slice(0, 15).map((p) => p.id);
        this.save.pagesOwned = Array.from(new Set([...this.save.pagesOwned, ...pageIds]));
      },
      setMain: (ch: number, stage: number) => {
        this.save.mainChapter = Math.max(0, Math.min(MAIN_CHAPTERS.length - 1, ch));
        this.save.mainStage = Math.max(0, stage);
        this.quests.init(false);
      },
      completeCurrentStage: () => {
        for (const o of this.quests.stage.objectives) {
          if (o.required === false) continue;
          this.save.missionFlags["obj_" + o.id] = o.count || 1;
          this.save.missionFlags["done_" + o.id] = 1;
        }
        // Force quest manager objective set via interaction triggers
        this.save.mainStage = Math.min(this.quests.chapter.stages.length - 1, this.save.mainStage + 1);
        this.quests.enterStage(false);
      },
      damageSelf: (n: number) => { this.hurtCd = 0; this.damagePlayer(n, null); },
      chooseEnding: (id: number) => this.chooseEnding(id),
      openModal: (type: ModalType, payload?: unknown) => this.openModal(type, payload),
      closeModal: () => this.hud.closeModal(),
      closeAllModals: () => this.hud.closeAllModals(),
      switchWorld: (w?: 0 | 1) => this.switchWorld(w, { force: true }),
      interact: () => this.handleInteract(),
      attack: () => this.handlePrimaryAttack(),
      parry: () => this.handleParry(),
      photo: () => this.takePhoto(),
      saveNow: () => this.saveGame(),
      entitiesNear: (r = 60) => this.entities
        .filter((e) => e.world === this.activeWorld && Math.hypot(e.x - this.motor.x, e.z - this.motor.z) < r)
        .map((e) => ({ idx: e.idx, id: e.id, kind: e.kind, archetype: e.archetype, state: e.state, x: e.x, y: e.y, z: e.z, hp: e.hp, windup: e.windup, contractId: e.contractId, questTag: e.questTag, label: this.entityLabels.get(e.idx) || "" })),
      spotsNear: (r = 60) => this.getWorldBuild(this.activeWorld).spots
        .filter((s) => Math.hypot(s.x - this.motor.x, s.z - this.motor.z) < r)
        .map((s) => ({ id: s.id, kind: s.kind, label: s.label, x: s.x, y: s.y, z: s.z, done: this.quests.isSpotCompleted(s) })),
      allViewpoints: () => [...this.earth.spots, ...this.zycron.spots].filter((s) => s.kind === "viewpoint").map((s) => ({ id: s.id, x: s.x, y: s.y, z: s.z, world: s.world, label: s.label })),
      viewpointsWithHay: () => {
        const out: { id: string; world: number; vx: number; vy: number; vz: number; hx: number; hy: number; hz: number; name: string }[] = [];
        for (const w of [this.earth, this.zycron]) {
          for (const lt of w.leapTargets) {
            if (lt.kind !== "hay") continue;
            for (const vp of w.spots) {
              if (vp.kind !== "viewpoint") continue;
              const hd = Math.hypot(lt.x - vp.x, lt.z - vp.z);
              const drop = vp.y - lt.y;
              if (drop > 9 && drop < 65 && hd < 28) {
                out.push({ id: vp.id, world: w.world, vx: vp.x, vy: vp.y, vz: vp.z, hx: lt.x, hy: lt.y, hz: lt.z, name: vp.label });
              }
            }
          }
        }
        return out;
      },
      selectTool: (i: number) => this.selectTool(i),
      saveObject: () => this.save,
      findSpot: (idOrPrefix: string, world?: number) => {
        const w = world !== undefined ? this.getWorldBuild(world) : this.getWorldBuild(this.activeWorld);
        const sp = w.spots.find((s) => s.id === idOrPrefix) || w.spots.find((s) => s.id.startsWith(idOrPrefix + "_")) || w.spots.find((s) => s.kind === idOrPrefix);
        return sp ? { id: sp.id, kind: sp.kind, label: sp.label, x: sp.x, y: sp.y, z: sp.z, world: sp.world, radius: sp.radius, done: this.quests.isSpotCompleted(sp) } : null;
      },
      allSpots: (world?: number) => this.getWorldBuild(world !== undefined ? world : this.activeWorld).spots
        .map((sp) => ({ id: sp.id, kind: sp.kind, label: sp.label, x: sp.x, y: sp.y, z: sp.z, world: sp.world, radius: sp.radius, done: this.quests.isSpotCompleted(sp) })),
      teleportNearSpot: (idOrPrefix: string, offset = 1.4) => {
        const w = this.getWorldBuild(this.activeWorld);
        const sp = w.spots.find((s) => s.id === idOrPrefix) || w.spots.find((s) => s.id.startsWith(idOrPrefix + "_")) || w.spots.find((s) => s.kind === idOrPrefix);
        if (!sp) return null;
        if (this.save.health <= 0) { this.save.health = this.save.maxHealth; if (this.fsm.state === "gameover") this.fsm.transition("playing"); }
        this.hud.closeAllModals();
        const phys = w.physics, mask = 1 << this.activeWorld;
        let px = sp.x, pz = sp.z + offset;
        if (phys.isBlocked(px, sp.y + 0.1, pz, 0.35, 1.6, mask)) {
          const fs = phys.findFreeSpot(px, sp.y + 0.1, pz, mask);
          px = fs.x; pz = fs.z;
        }
        const gy = phys.groundHeightAt(px, pz, sp.y + 1.0, 1.4, mask);
        this.motor.resetTo(px, Math.max(gy, phys.terrainY(px, pz)), pz, Math.PI);
        this.motor.camYaw = 0;
        this.motor.pitch = 0.28;
        this.snapCam = true;
        this.hurtCd = 1.5;
        this.input.clearActions();
        return { id: sp.id, x: this.motor.x, y: this.motor.y, z: this.motor.z, sx: sp.x, sy: sp.y, sz: sp.z };
      },
      allEntities: (world?: number) => this.entities
        .filter((e) => e.world === (world !== undefined ? world : this.activeWorld))
        .map((e) => ({ idx: e.idx, id: e.id, kind: e.kind, archetype: e.archetype, state: e.state, x: e.x, y: e.y, z: e.z, yaw: e.yaw, hp: e.hp, maxHp: e.maxHp, questTag: e.questTag, contractId: e.contractId })),
      teleportToEntity: (idOrIdx: string | number, opts?: { dist?: number; behind?: boolean }) => {
        const e = this.entities.find((en) => en.idx === idOrIdx || en.id === idOrIdx);
        if (!e) return null;
        if (e.world !== this.activeWorld) this.switchWorld(e.world, { force: true, dest: { x: e.x, y: e.y, z: e.z } });
        if (this.save.health <= 0) { this.save.health = this.save.maxHealth; if (this.fsm.state === "gameover") this.fsm.transition("playing"); }
        this.hud.closeAllModals();
        const dist = opts?.dist ?? 1.6;
        const sign = opts?.behind === false ? 1 : -1; // behind: -forward so player stands behind target facing its back
        const px = e.x + Math.sin(e.yaw) * dist * sign, pz = e.z + Math.cos(e.yaw) * dist * sign;
        this.motor.resetTo(px, e.y, pz, Math.atan2(e.x - px, e.z - pz));
        this.motor.camYaw = Math.atan2(px - e.x, pz - e.z);
        this.motor.pitch = 0.24;
        this.snapCam = true;
        this.hurtCd = 1.5;
        this.input.clearActions();
        return { px, py: this.motor.y, pz, targetId: e.id, hp: e.hp };
      },
      matchingKillTargets: (tag: string) => this.entities
        .filter((e) => e.state !== "dead" && (e.world === this.activeWorld || true) && (
          tag === "regent" ? (e.id === "regent" || e.questTag === "regent")
          : tag.startsWith("contract_") ? (e.contractId === Number(tag.split("_")[1]) || e.questTag === tag)
          : (e.questTag === tag || e.id === tag || e.id.startsWith(tag + "_"))
        ))
        .map((e) => ({ idx: e.idx, id: e.id, kind: e.kind, state: e.state, x: e.x, y: e.y, z: e.z, yaw: e.yaw, hp: e.hp, world: e.world })),
      questInfo: () => ({
        chapter: this.quests.chapter.index, stage: this.save.mainStage, mainDone: this.save.mainDone,
        title: this.quests.stage.title,
        objectives: this.quests.stage.objectives.map((o) => ({ id: o.id, kind: o.kind, tag: o.tag, world: o.world, x: o.x, y: o.y, z: o.z, r: o.r, count: o.count || 1, required: o.required !== false, done: this.quests.isObjectiveComplete(o), progress: this.quests.getProgress(o), label: o.label })),
        tail: this.quests.tailHud,
      }),
    };
    g.__BA_TEST__ = api;
  }
}
