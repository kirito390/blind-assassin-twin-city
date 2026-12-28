import { MAIN_CHAPTERS, CONTRACTS } from "./lore";
import type { SaveData, ObjectiveDef, QuestStage, MainChapterDef, InteractableSpot, Entity } from "./types";
import type { WorldBuild } from "./citykit";

export function spotMatchesTag(spot: InteractableSpot, tag: string): boolean {
  return spot.id === tag || spot.id.startsWith(tag + "_") || spot.kind === tag;
}

export function killMatches(entity: Entity, tag: string): boolean {
  if (tag === "regent") return entity.id === "regent" || entity.questTag === "regent";
  if (tag.startsWith("contract_")) {
    const cid = Number(tag.split("_")[1]);
    return entity.contractId === cid || entity.questTag === tag;
  }
  return entity.questTag === tag || entity.id === tag || entity.id.startsWith(tag + "_");
}

export interface QuestHooks {
  toast: (text: string, kind?: "info" | "gold" | "warn" | "success") => void;
  chapterBanner: (chapterLabel: string, title: string, narrative: string, era: string, stageNote?: string) => void;
  sfx: (name: string) => void;
  autoSave: () => void;
  onChapterEnter: (chapter: MainChapterDef, isFirstLoad?: boolean) => void;
  onStageEnter: (stage: QuestStage, chapter: MainChapterDef) => void;
  onLauraFollowChange: (following: boolean) => void;
  onEndingReady: () => void;
}

export interface TailHudState {
  active: boolean;
  started: boolean;
  progress: number; // 0..100
  exposure: number; // 0..100
  distance: number;
  message: string;
}

export interface QuestUpdateContext {
  px: number; py: number; pz: number;
  activeWorld: number;
  hidden: boolean;
  crouching: boolean;
  blendingInCrowd: boolean;
  playerInSmoke: boolean;
  getWorld: (w: number) => WorldBuild;
  getEntities: () => Entity[];
  enemiesAlertedNear: (x: number, z: number, r: number) => number;
}

export class QuestManager {
  save: SaveData;
  hooks: QuestHooks;
  private countedSpots: Map<string, Set<string>> = new Map();
  private countedKills: Set<string> = new Set();

  // Tail runtime
  tailProgress = 15;
  tailExposure = 0;
  tailStarted = false;
  tailLostT = 0;
  tailRouteIdx = 0;
  tailPauseT = 0;
  tailPos: [number, number] = [118, -86];
  tailYaw = Math.PI;
  tailWaypoints: [number, number][] = [[118, -86], [118, -68], [92, -68], [56, -68], [24, -68], [4, -62]];
  tailHud: TailHudState = { active: false, started: false, progress: 15, exposure: 0, distance: 20, message: "" };
  private escapeHoldT = 0;
  private objDoneFlags: Set<string> = new Set();

  constructor(save: SaveData, hooks: QuestHooks) {
    this.save = save;
    this.hooks = hooks;
    // Rebuild persisted per-objective progress into objDoneFlags on load
    for (const ch of MAIN_CHAPTERS) {
      for (const st of ch.stages) {
        for (const obj of st.objectives) {
          const p = this.getProgress(obj);
          if (p >= (obj.count || 1) || this.save.missionFlags["done_" + obj.id]) {
            this.objDoneFlags.add(obj.id);
          }
        }
      }
    }
  }

  get chapter(): MainChapterDef {
    return MAIN_CHAPTERS[Math.min(MAIN_CHAPTERS.length - 1, Math.max(0, this.save.mainChapter))];
  }

  get stage(): QuestStage {
    const ch = this.chapter;
    return ch.stages[Math.min(ch.stages.length - 1, Math.max(0, this.save.mainStage))];
  }

  getProgress(obj: ObjectiveDef): number {
    return this.save.missionFlags["obj_" + obj.id] || 0;
  }

  setProgress(obj: ObjectiveDef, n: number): void {
    this.save.missionFlags["obj_" + obj.id] = n;
  }

  isObjDone(obj: ObjectiveDef): boolean {
    return obj.required === false ? this.objDoneFlags.has(obj.id) : (this.objDoneFlags.has(obj.id) || this.getProgress(obj) >= (obj.count || 1));
  }

  isObjectiveComplete(obj: ObjectiveDef): boolean {
    return this.objDoneFlags.has(obj.id) || this.getProgress(obj) >= (obj.count || 1);
  }

  /** Called on new game or after loading a save */
  init(isNewGame: boolean): void {
    if (isNewGame) {
      this.enterStage(true);
      this.hooks.onChapterEnter(this.chapter, true);
      this.showCurrentIntroBanner();
    } else {
      // Restore per-objective dedup sets approximately from completed spots
      for (const st of [this.stage]) {
        for (const obj of st.objectives) {
          if (obj.kind === "interact" && obj.tag && !this.isVirtualTag(obj.tag)) {
            const s = new Set<string>();
            for (const w of [0, 1]) {
              for (const sp of this.getWorldSpots(w)) {
                if (spotMatchesTag(sp, obj.tag) && this.isSpotCompleted(sp)) s.add(sp.id);
              }
            }
            this.countedSpots.set(obj.id, s);
          }
        }
      }
      this.hooks.onStageEnter(this.stage, this.chapter);
      this.showCurrentIntroBanner();
    }
  }

  private worldSpotsCache: { 0: InteractableSpot[]; 1: InteractableSpot[] } | null = null;
  setWorlds(earth: WorldBuild, zyc: WorldBuild): void {
    this.worldSpotsCache = { 0: earth.spots, 1: zyc.spots };
  }
  private getWorldSpots(w: number): InteractableSpot[] {
    if (!this.worldSpotsCache) return [];
    return w === 0 ? this.worldSpotsCache[0] : this.worldSpotsCache[1];
  }

  private isVirtualTag(tag: string): boolean {
    return tag === "tutorial_phase_switch" || tag === "bind_finale";
  }

  isSpotCompleted(sp: InteractableSpot): boolean {
    if (sp.kind === "cage") return this.save.freedCages.includes(sp.id);
    if (sp.kind === "bell") return !!this.save.missionFlags["bellcut_" + sp.id];
    return this.save.collected.includes(sp.id);
  }

  markSpotCompleted(sp: InteractableSpot): void {
    if (sp.kind === "cage") {
      if (!this.save.freedCages.includes(sp.id)) this.save.freedCages.push(sp.id);
    } else if (sp.kind === "bell") {
      this.save.missionFlags["bellcut_" + sp.id] = 1;
    } else if (sp.kind === "missionItem" || sp.kind === "chest") {
      if (!this.save.collected.includes(sp.id)) this.save.collected.push(sp.id);
    }
    this.onInteractTag(sp.kind, sp.id, sp);
  }

  enterStage(first = false): void {
    this.countedSpots.clear();
    this.escapeHoldT = 0;
    const st = this.stage;
    // Pre-credit spots already completed in the world so sequence breaking never softlocks!
    for (const obj of st.objectives) {
      if (obj.kind !== "interact" || !obj.tag || this.isVirtualTag(obj.tag)) continue;
      const set = new Set<string>();
      const matches = this.getWorldSpots(obj.world).filter((sp) => spotMatchesTag(sp, obj.tag!) && this.isSpotCompleted(sp));
      const cap = obj.count || 1;
      for (const sp of matches) {
        if (set.size >= cap) break;
        set.add(sp.id);
      }
      if (set.size > 0) {
        this.countedSpots.set(obj.id, set);
        const cur = this.getProgress(obj);
        if (set.size > cur) this.setProgress(obj, set.size);
      }
    }
    // Optional cage liberation objective can also be fulfilled by previously freed cages
    this.hooks.onStageEnter(st, this.chapter);
    if (!first) {
      if (this.save.mainStage === 0) {
        this.showCurrentIntroBanner();
      } else {
        this.hooks.chapterBanner(
          `第 ${this.chapter.numeral} 幕 · ${this.chapter.title}`,
          st.title,
          st.narrative,
          this.chapter.eraLabel,
          `本幕第 ${this.save.mainStage + 1} / ${this.chapter.stages.length} 段`,
        );
      }
    }
  }

  /** Handle a fresh main game start (chapter intro narrative banner) */
  showCurrentIntroBanner(): void {
    this.hooks.chapterBanner(
      `第 ${this.chapter.numeral} 幕 · ${this.chapter.eraLabel}`,
      this.chapter.title,
      this.chapter.summary,
      this.chapter.titleEn,
      `当前段落 · ${this.stage.title}（本幕第 ${this.save.mainStage + 1} / ${this.chapter.stages.length} 段）`,
    );
  }

  onInteractTag(tag: string, spotId?: string, spot?: InteractableSpot): void {
    let changed = false;
    for (const obj of this.stage.objectives) {
      if (obj.kind !== "interact" || this.objDoneFlags.has(obj.id) || !obj.tag) continue;
      const oTag = obj.tag;
      const matches = spot
        ? (spotMatchesTag(spot, oTag) || spot.id === oTag)
        : (oTag === tag || tag.startsWith(oTag + "_"));
      if (!matches) continue;

      if (spotId && !this.isVirtualTag(oTag)) {
        let set = this.countedSpots.get(obj.id);
        if (!set) { set = new Set(); this.countedSpots.set(obj.id, set); }
        if (set.has(spotId)) continue; // never count same spot twice in one stage
        set.add(spotId);
        this.setProgress(obj, Math.max(this.getProgress(obj), set.size));
      } else {
        this.setProgress(obj, Math.max(this.getProgress(obj) + 1, obj.count || 1));
      }
      changed = true;
      if (this.getProgress(obj) >= (obj.count || 1)) {
        this.objDoneFlags.add(obj.id);
        this.hooks.sfx("pickup");
        this.hooks.toast(`目标完成：${obj.label}`, "success");
      } else {
        this.hooks.sfx("uiClick");
        this.hooks.toast(`${obj.label}（${this.getProgress(obj)}/${obj.count || 1}）`, "info");
      }
    }
    if (changed) this.checkStageComplete();
  }

  onTalkTag(tag: string): void {
    let changed = false;
    for (const obj of this.stage.objectives) {
      if (obj.kind === "talk" && obj.tag === tag && !this.objDoneFlags.has(obj.id)) {
        this.objDoneFlags.add(obj.id);
        this.setProgress(obj, 1);
        changed = true;
        if (tag === "laura_clinic") {
          this.save.missionFlags.lauraFollowing = 1;
          this.hooks.onLauraFollowChange(true);
        }
        this.hooks.toast(`目标完成：${obj.label}`, "success");
      }
    }
    if (changed) this.checkStageComplete();
  }

  onKillEntity(e: Entity): void {
    if (e.kind === "civilian" || e.kind === "story" || e.kind === "ally") return;
    const uid = e.id;
    if (this.countedKills.has(uid)) return;
    let changed = false;
    for (const obj of this.stage.objectives) {
      if (obj.kind !== "kill" || this.objDoneFlags.has(obj.id) || !obj.tag) continue;
      if (killMatches(e, obj.tag)) {
        this.countedKills.add(uid);
        this.setProgress(obj, this.getProgress(obj) + 1);
        changed = true;
        if (this.getProgress(obj) >= (obj.count || 1)) {
          this.objDoneFlags.add(obj.id);
          this.hooks.toast(`目标完成：${obj.label}`, "success");
        } else {
          this.hooks.toast(`${obj.label.replace(/（.*?）/, "")}（${this.getProgress(obj)}/${obj.count || 1}）`, "info");
        }
      }
    }
    // Mark completed contract separately (game.ts also does rewards & monologue)
    if (changed) this.checkStageComplete();
  }

  onLeap(): void {
    let changed = false;
    for (const obj of this.stage.objectives) {
      if (obj.kind === "leap" && !this.objDoneFlags.has(obj.id)) {
        if ((obj.world as number) !== undefined) {
          // Leap objective world matches active world handled by game passing onLeap only in that world
        }
        this.objDoneFlags.add(obj.id);
        this.setProgress(obj, 1);
        changed = true;
        this.hooks.toast(`目标完成：${obj.label}`, "success");
      }
    }
    if (changed) this.checkStageComplete();
  }

  onPalmComplete(tag: string): void {
    let changed = false;
    for (const obj of this.stage.objectives) {
      if (obj.kind === "palm" && (obj.tag === tag || !obj.tag) && !this.objDoneFlags.has(obj.id)) {
        this.objDoneFlags.add(obj.id);
        this.setProgress(obj, 1);
        changed = true;
        this.hooks.toast(`掌心之盟已成：${obj.label}`, "gold");
      }
    }
    if (changed) this.checkStageComplete();
  }

  onSynchronize(spotId: string): void {
    let changed = false;
    for (const obj of this.stage.objectives) {
      if (obj.kind === "synchronize" && !this.objDoneFlags.has(obj.id)) {
        this.objDoneFlags.add(obj.id);
        this.setProgress(obj, 1);
        changed = true;
      }
    }
    void spotId;
    if (changed) this.checkStageComplete();
  }

  onBindingComplete(): void {
    this.onInteractTag("bind_finale");
  }

  private checkStageComplete(): void {
    if (this.save.mainDone) return;
    const st = this.stage;
    const required = st.objectives.filter((o) => o.required !== false);
    if (!required.every((o) => this.isObjectiveComplete(o))) return;

    const ch = this.chapter;
    const key = `stage_rew_${this.save.mainChapter}_${this.save.mainStage}`;
    if (!this.save.missionFlags[key]) {
      this.save.missionFlags[key] = 1;
      if (st.rewardCoins) {
        this.save.coins += st.rewardCoins;
      }
      if (st.rewardXp) {
        this.addXp(st.rewardXp);
      }
    }
    this.hooks.sfx("levelUp");
    this.hooks.toast(`「${st.title}」完成！银扣 +${st.rewardCoins || 0}`, "gold");

    // Advance stage / chapter
    if (this.save.mainStage + 1 < ch.stages.length) {
      this.save.mainStage += 1;
      this.resetTailState();
      this.enterStage(false);
    } else if (this.save.mainChapter + 1 < MAIN_CHAPTERS.length) {
      this.save.mainChapter += 1;
      this.save.mainStage = 0;
      this.resetTailState();
      this.hooks.onChapterEnter(this.chapter);
      this.enterStage(false);
    } else {
      this.save.mainDone = true;
      this.save.freeRoam = true;
      this.resetTailState();
      this.hooks.toast("八幕主线全部完成！前往任意打字机或织梭圣所「最终装订」你的结局。", "gold");
      this.hooks.onEndingReady();
    }
    this.hooks.autoSave();
  }

  addXp(amount: number): void {
    this.save.xp += amount;
    // Level curve: level N needs N*160 XP accumulated per level
    let need = this.save.level * 160;
    while (this.save.xp >= need) {
      this.save.xp -= need;
      this.save.level += 1;
      this.save.skillPoints += 1;
      this.save.maxHealth += 10;
      this.save.health = this.save.maxHealth;
      this.hooks.sfx("levelUp");
      this.hooks.toast(`等级提升至 ${this.save.level}！获得 1 点技能点（生命上限 +10）`, "gold");
      need = this.save.level * 160;
    }
  }

  resetTailState(): void {
    this.tailProgress = 15;
    this.tailExposure = 0;
    this.tailStarted = false;
    this.tailLostT = 0;
    this.tailRouteIdx = 0;
    this.tailPauseT = 0;
    this.tailPos = [...this.tailWaypoints[0]] as [number, number];
    this.tailHud = { active: false, started: false, progress: this.tailProgress, exposure: 0, distance: 20, message: "" };
  }

  update(dt: number, ctx: QuestUpdateContext): { tailDeltaX: number; tailDeltaZ: number; tailMoving: boolean } {
    if (this.save.mainDone) {
      this.tailHud.active = false;
      return { tailDeltaX: 0, tailDeltaZ: 0, tailMoving: false };
    }

    let tailDeltaX = 0, tailDeltaZ = 0, tailMoving = false;
    const stageObjs = this.stage.objectives;

    // If optional objectives are the only ones left undone, check required all complete
    const required = stageObjs.filter((o) => o.required !== false);
    if (required.length > 0 && required.every((o) => this.isObjectiveComplete(o))) {
      this.checkStageComplete();
      return { tailDeltaX: 0, tailDeltaZ: 0, tailMoving: false };
    }

    for (const obj of stageObjs) {
      if (this.objDoneFlags.has(obj.id) && obj.required !== false) continue;
      if (obj.kind === "goto") {
        if (ctx.activeWorld === obj.world && obj.x !== undefined && obj.z !== undefined) {
          const d = Math.hypot(ctx.px - obj.x, ctx.pz - obj.z);
          if (d <= (obj.r || 10)) {
            this.objDoneFlags.add(obj.id);
            this.setProgress(obj, 1);
            this.hooks.toast(`目标完成：${obj.label}`, "success");
            this.checkStageComplete();
            return { tailDeltaX, tailDeltaZ, tailMoving };
          }
        }
      } else if (obj.kind === "escape") {
        if (ctx.activeWorld === obj.world && obj.x !== undefined && obj.z !== undefined) {
          // Check blocking same-stage talk objectives (e.g. talk to Laura first!)
          const pendingTalk = stageObjs.some((o) => o.kind === "talk" && !this.objDoneFlags.has(o.id) && o.required !== false);
          const d = Math.hypot(ctx.px - obj.x, ctx.pz - obj.z);
          if (!pendingTalk && d <= (obj.r || 10)) {
            const danger = ctx.enemiesAlertedNear(ctx.px, ctx.pz, 12);
            if (danger === 0 || this.escapeHoldT > 2.2) {
              this.escapeHoldT += dt;
            } else {
              this.escapeHoldT = Math.max(0, this.escapeHoldT - dt * 0.5);
            }
            if (this.escapeHoldT >= 1.1 || (d < (obj.r || 10) * 0.45 && danger === 0)) {
              this.objDoneFlags.add(obj.id);
              this.setProgress(obj, 1);
              if (this.save.missionFlags.lauraFollowing) {
                this.save.missionFlags.lauraFollowing = 0;
                this.hooks.onLauraFollowChange(false);
              }
              this.hooks.toast(`安全抵达：${obj.label}`, "success");
              this.checkStageComplete();
              return { tailDeltaX, tailDeltaZ, tailMoving };
            }
          } else {
            this.escapeHoldT = Math.max(0, this.escapeHoldT - dt);
          }
        }
      } else if (obj.kind === "tail" && obj.tag === "courier") {
        this.updateTail(dt, ctx, obj);
        const last = this.lastTailDelta;
        tailDeltaX = last[0]; tailDeltaZ = last[1]; tailMoving = last[2];
        if (this.objDoneFlags.has(obj.id)) {
          this.checkStageComplete();
          return { tailDeltaX: 0, tailDeltaZ: 0, tailMoving: false };
        }
      }
    }

    return { tailDeltaX, tailDeltaZ, tailMoving };
  }

  private lastTailDelta: [number, number, boolean] = [0, 0, false];

  private updateTail(dt: number, ctx: QuestUpdateContext, obj: ObjectiveDef): void {
    this.tailHud.active = true;
    // Find courier entity position to stay in sync (game moves entity by our returned delta)
    const courier = ctx.getEntities().find((e) => (e.questTag === "courier" || e.id === "courier") && e.state !== "dead" && e.world === 0);
    const cx = courier ? courier.x : this.tailPos[0];
    const cz = courier ? courier.z : this.tailPos[1];
    this.tailPos = [cx, cz];
    const dist = Math.hypot(ctx.px - cx, ctx.pz - cz);
    const dy = Math.abs(ctx.py - (courier ? courier.y : ctx.py));
    if (ctx.activeWorld !== 0 || dy > 14) {
      this.tailHud = { active: true, started: this.tailStarted, progress: this.tailProgress, exposure: this.tailExposure, distance: dist, message: "信使在现实相河岸步道，按 Q 回到现实相继续尾随" };
      this.lastTailDelta = [0, 0, false];
      return;
    }

    // Start tail when player gets near courier
    if (!this.tailStarted) {
      if (dist < 26) {
        this.tailStarted = true;
        this.hooks.toast("开始尾随灰呢帽信使！保持 7–24 米距离，别贴太近也别跟丢。", "gold");
        this.hooks.sfx("sonar");
      } else {
        this.tailHud = { active: true, started: false, progress: this.tailProgress, exposure: 0, distance: dist, message: `靠近格里芬总部南门外步道的灰呢帽信使（当前 ${dist.toFixed(0)}m）` };
        this.lastTailDelta = [0, 0, false];
        return;
      }
    }

    // Waypoint navigation along promenade
    const wp = this.tailWaypoints[Math.min(this.tailRouteIdx, this.tailWaypoints.length - 1)];
    let dx = wp[0] - cx, dz = wp[1] - cz;
    const wd = Math.hypot(dx, dz);
    let moveDx = 0, moveDz = 0;
    const speed = 2.75;
    let tailMoving = false;
    if (this.tailPauseT > 0) {
      this.tailPauseT -= dt;
      // Pausing courier looks around: face player direction slightly then back
      this.tailYaw += dt * 0.8;
    } else if (wd < 1.2) {
      if (this.tailRouteIdx < this.tailWaypoints.length - 1) {
        this.tailRouteIdx++;
        this.tailPauseT = 4.0;
      } else {
        // Reached dead-drop end; hold position and look around (objective completes via progress or route finish)
        this.tailPauseT = 999;
      }
    } else {
      moveDx = (dx / wd) * speed * dt;
      moveDz = (dz / wd) * speed * dt;
      this.tailYaw = Math.atan2(dx, dz);
      tailMoving = true;
    }

    // Distance discipline
    const concealed = ctx.hidden || ctx.playerInSmoke || ctx.blendingInCrowd || ctx.crouching;
    let msg = "保持距离跟随（7–24m），留意他停下来回头张望";
    if (dist < 6.2) {
      const rate = concealed ? 9 : 24;
      this.tailExposure = Math.min(100, this.tailExposure + rate * dt);
      this.tailProgress = Math.max(0, this.tailProgress - 2 * dt);
      msg = concealed ? "他起疑回头了！别再靠近，躲进掩体后" : "太近了！他正在回头看你——立刻拉开距离或按 C 蹲行";
    } else if (dist > 27) {
      this.tailLostT += dt;
      this.tailExposure = Math.max(0, this.tailExposure - 4 * dt);
      this.tailProgress = Math.max(5, this.tailProgress - 3.2 * dt);
      msg = `距离太远（${dist.toFixed(0)}m）！快跟上，${Math.max(0, 9 - this.tailLostT).toFixed(0)} 秒内跟丢将重来`;
    } else {
      this.tailLostT = Math.max(0, this.tailLostT - dt * 1.5);
      this.tailExposure = Math.max(0, this.tailExposure - (concealed ? 14 : 8) * dt);
      const band = dist >= 7 && dist <= 24 ? 3.6 : 2.2;
      this.tailProgress = Math.min(100, this.tailProgress + band * dt);
    }

    if (this.tailExposure >= 100 || this.tailLostT >= 9) {
      // Soft reset to current checkpoint waypoint (never game over)
      this.tailExposure = 25;
      this.tailProgress = Math.max(15, this.tailProgress * 0.5);
      this.tailLostT = 0;
      const cp = this.tailWaypoints[Math.max(0, this.tailRouteIdx - 1)];
      const ddx = cp[0] - cx, ddz = cp[1] - cz;
      const dd = Math.hypot(ddx, ddz) || 1;
      moveDx = ddx / dd * 0.1;
      moveDz = ddz / dd * 0.1;
      this.tailPauseT = 2.5;
      this.hooks.toast(this.tailExposure >= 100 ? "信使警觉了！他已放慢脚步，退到人群里重新跟上（未失败）" : "跟丢了视线！退回上一路口重新锁定信使", "warn");
      this.hooks.sfx("bellAlarm");
    }

    // Complete when progress full or courier completed full route & progress >= 75
    if (this.tailProgress >= 100 || (this.tailRouteIdx === this.tailWaypoints.length - 1 && wd < 1.5 && this.tailProgress >= 70)) {
      this.objDoneFlags.add(obj.id);
      this.setProgress(obj, 1);
      this.tailHud.active = false;
      this.hooks.sfx("manuscript");
      this.hooks.toast("尾随成功！你看见他把密信封塞进了河岸的死信箱。", "gold");
      this.tailStarted = false;
      this.lastTailDelta = [0, 0, false];
      return;
    }

    this.tailHud = { active: true, started: true, progress: this.tailProgress, exposure: this.tailExposure, distance: dist, message: msg };
    this.lastTailDelta = [moveDx, moveDz, tailMoving];
  }

  /** Marker position for HUD objective compass (returns null if no location or stage complete) */
  primaryMarker(world: WorldBuild[], activeWorld: number): { x: number; z: number; y?: number; label: string; sameWorld: boolean; world: number } | null {
    if (this.save.mainDone) return null;
    const st = this.stage;
    for (const obj of st.objectives) {
      if (obj.required === false || this.isObjectiveComplete(obj)) continue;
      if (obj.kind === "interact" && obj.tag) {
        if (obj.tag === "tutorial_phase_switch") {
          return { x: 0, z: 0, label: "按 Q 翻页换相", sameWorld: true, world: activeWorld };
        }
        if (obj.tag === "bind_finale") {
          const tw = world[activeWorld]?.spots.find((s) => (s.kind === "typewriter" || s.kind === "loomShrine"));
          if (tw) return { x: tw.x, z: tw.z, y: tw.y, label: "打字机/织梭台 · 最终装订", sameWorld: true, world: activeWorld };
        }
        const sp = (world[obj.world]?.spots || []).find((s) => spotMatchesTag(s, obj.tag!) && !this.isSpotCompleted(s));
        if (sp) return { x: sp.x, z: sp.z, y: sp.y, label: sp.label, sameWorld: obj.world === activeWorld, world: obj.world };
        return { x: 0, z: 0, label: obj.label, sameWorld: obj.world === activeWorld, world: obj.world };
      }
      if (obj.kind === "talk" || obj.kind === "palm" || obj.kind === "tail" || obj.kind === "kill") {
        if (obj.kind === "kill") {
          const tag = obj.tag || "";
          // Search entities via game hook? Use static contract position if contract tag
          if (tag.startsWith("contract_")) {
            const cid = Number(tag.split("_")[1]);
            const ct = CONTRACTS.find((c) => c.id === cid);
            if (ct) return { x: ct.x, z: ct.z, y: ct.y, label: ct.title, sameWorld: ct.world === activeWorld, world: ct.world };
          }
          if (tag === "regent") return { x: 0, z: -105, y: 50, label: "白冠执政官（大神塔之巅）", sameWorld: activeWorld === 1, world: 1 };
          if (tag === "m3_stalker" && activeWorld === 0) return { x: -32, z: 118, label: "盯梢的私家侦探", sameWorld: true, world: 0 };
        }
        if (obj.kind === "tail") {
          return { x: this.tailPos[0], z: this.tailPos[1], label: "灰呢帽信使", sameWorld: activeWorld === 0, world: 0 };
        }
        if (obj.tag === "maiden" || obj.tag === "master") {
          return obj.tag === "maiden"
            ? { x: 77, z: -69, label: "白纱祭女", sameWorld: activeWorld === 1, world: 1 }
            : { x: -84, z: 183, label: "织针长者（盲梭行会）", sameWorld: activeWorld === 1, world: 1 };
        }
        if (obj.tag === "alex") return { x: -122.8, z: -154, y: 7, label: "阿维隆马车房阁楼 · 亚历克斯", sameWorld: activeWorld === 0, world: 0 };
        if (obj.tag === "myra") return { x: -24, z: 126, label: "迈拉", sameWorld: activeWorld === 0, world: 0 };
        if (obj.tag === "laura_clinic") return { x: 40, z: -236, label: "劳拉（疗养院后庭）", sameWorld: activeWorld === 0, world: 0 };
        if (obj.x !== undefined && obj.z !== undefined) return { x: obj.x, z: obj.z, label: obj.label, sameWorld: obj.world === activeWorld, world: obj.world };
      }
      if (obj.x !== undefined && obj.z !== undefined) {
        return { x: obj.x, z: obj.z, y: obj.y, label: obj.label, sameWorld: obj.world === activeWorld, world: obj.world };
      }
    }
    return null;
  }
}
