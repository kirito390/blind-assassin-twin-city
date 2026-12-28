import { PhysicsWorld, ClimbHit, OBB } from "./collision";
import { CONFIG } from "./config";
import type { WorldBuild, HideSpot, LeapTarget } from "./citykit";
import { EARTH_LM } from "./lore";

export type MotorMode = "ground" | "air" | "climb" | "mantle" | "vault" | "hide" | "leap" | "glide";

export interface MotorFrameInput {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  crouchToggle: boolean;
  interactPressed?: boolean;
  shiftSpaceLeap?: boolean;
}

export interface MotorContext {
  activeWorld: number;
  physics: PhysicsWorld;
  world: WorldBuild;
  hasSkill: (id: string) => boolean;
  cloakGlide: number;
  dead: boolean;
  externalControl: boolean; // true while cinematic modal cutscene controls position
}

export type MotorEvent =
  | { type: "footstep"; surface: string; running: boolean }
  | { type: "jump" }
  | { type: "vault" }
  | { type: "climbStart" }
  | { type: "climbStep" }
  | { type: "mantle" }
  | { type: "leap"; height: number }
  | { type: "landHay" }
  | { type: "landSoft"; fall: number }
  | { type: "landHard"; fall: number; damage: number }
  | { type: "enterHide"; spot: HideSpot }
  | { type: "exitHide" }
  | { type: "glideOpen" }
  | { type: "glideClose" }
  | { type: "splash" }
  | { type: "wallJump" };

const wrapAngle = (a: number): number => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export class PlayerMotor {
  x = 0;
  y = 2.2;
  z = 135;
  yaw = Math.PI; // character facing direction (sin(yaw), cos(yaw)) -> start facing -Z (north)
  camYaw = 0;
  pitch = 0.32;
  vx = 0;
  vy = 0;
  vz = 0;
  mode: MotorMode = "ground";
  crouching = false;
  hidden = false;
  swimming = false;
  grounded = true;
  airTime = 0;
  fallStartY = 2.2;

  // Animation state
  anim = "idle";
  animTime = 0;
  speedRatio = 0;
  attackT = 0; // 0..1 during attack actions (set externally via triggerAttackAnim)
  bladeOut = 0; // 0..1 sleeve blade extension
  capeBillow = 0;
  combatPose = false;

  // Climb state
  climbNx = 0;
  climbNz = 1;
  climbBox: OBB | null = null;
  climbDist = 0;

  // Mantle & vault interpolation
  private t0x = 0; private t0y = 0; private t0z = 0;
  private t1x = 0; private t1y = 0; private t1z = 0;
  private tmy = 0;
  private transT = 0;
  private transDur = 0.35;

  // Hide
  hideSpot: HideSpot | null = null;

  // Leap of Faith
  leapTarget: LeapTarget | null = null;
  leapTime = 0;
  private leapCommitted = false;

  // Cooldowns
  climbGrabCd = 0;
  actionLockT = 0;
  lastClimbSfx = 0;
  lastStepDist = 0;
  glideOpen = false;

  onEvent: (e: MotorEvent) => void = () => {};
  onNoise: (x: number, z: number, radius: number) => void = () => {};

  constructor() {
    this.resetTo(EARTH_LM.spawn.x, 2.2, EARTH_LM.spawn.z);
  }

  resetTo(x: number, y: number, z: number, yaw = Math.PI): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    if (!Number.isFinite(yaw)) yaw = Math.PI;
    this.x = x; this.y = y; this.z = z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = yaw;
    this.mode = "ground";
    this.leapDive = false;
    this.crouching = false;
    this.hidden = false;
    this.swimming = false;
    this.grounded = true;
    this.airTime = 0;
    this.fallStartY = y;
    this.hideSpot = null;
    this.leapTarget = null;
    this.climbBox = null;
    this.glideOpen = false;
    this.actionLockT = 0;
    this.climbGrabCd = 0;
    this.anim = "idle";
  }

  triggerAttackAnim(kind: "attack" | "assassinate" | "parry" | "hit" | "vault", duration = 0.36): void {
    this.anim = kind;
    this.animTime = 0;
    this.attackT = kind === "attack" ? 0.05 : 0;
    this.actionLockT = Math.max(this.actionLockT, duration * 0.72);
  }

  private leapDive = false;

  get waterSurfaceY(): number {
    // Caller world 0 river/harbor & world 1 violet sea; game passes via static lookup
    return this.activeWaterY;
  }

  activeWaterY = -5.35;

  get dropHeight(): number {
    return this._dropH;
  }
  private _dropH = 0;

  /** Nearest hide spot within range for E interaction */
  nearestHideSpot(world: WorldBuild, maxD = 2.9): HideSpot | null {
    let best: HideSpot | null = null, bd = maxD;
    for (const hs of world.hideSpots) {
      const d = Math.hypot(hs.x - this.x, hs.z - this.z);
      const dy = Math.abs(hs.y - this.y);
      if (d < bd && dy < 2.4) { bd = d; best = hs; }
    }
    return best;
  }

  enterHideAt(hs: HideSpot): void {
    this.mode = "hide";
    this.hidden = true;
    this.crouching = true;
    this.vx = this.vy = this.vz = 0;
    this.x = hs.x; this.y = hs.y; this.z = hs.z;
    this.hideSpot = hs;
    this.anim = "hide";
    this.onEvent({ type: "enterHide", spot: hs });
  }

  exitHide(physics: PhysicsWorld, mask: number): void {
    const hs = this.hideSpot;
    this.hidden = false;
    this.crouching = false;
    this.hideSpot = null;
    this.mode = "ground";
    this.y += 0.35;
    if (hs) {
      // Hop out toward current camera forward side (or first clear direction)
      const dirs = [
        [Math.sin(this.yaw), Math.cos(this.yaw)],
        [-Math.sin(this.camYaw), -Math.cos(this.camYaw)],
        [1, 0], [-1, 0], [0, 1], [0, -1],
      ];
      for (const [dx, dz] of dirs) {
        const tx = hs.x + dx * 2.4, tz = hs.z + dz * 2.4;
        const ty = physics.groundHeightAt(tx, tz, this.y + 1.5, 2.5, mask);
        if (!physics.isBlocked(tx, ty + 0.05, tz, 0.42, 1.7, mask)) {
          this.x = tx; this.z = tz; this.y = ty;
          break;
        }
      }
    }
    this.onEvent({ type: "exitHide" });
  }

  /** Enter climb mode from a ClimbHit */
  private startClimb(hit: ClimbHit): void {
    this.mode = "climb";
    this.climbNx = hit.nx;
    this.climbNz = hit.nz;
    this.climbBox = hit.box;
    this.climbDist = hit.dist;
    this.x = hit.px + hit.nx * (CONFIG.player.radius + 0.14);
    this.z = hit.pz + hit.nz * (CONFIG.player.radius + 0.14);
    this.y = Math.max(this.y, hit.box.y0 + 0.2);
    this.vx = this.vy = this.vz = 0;
    this.crouching = false;
    this.hidden = false;
    this.yaw = Math.atan2(-hit.nx, -hit.nz);
    this.anim = "climb";
    this.airTime = 0;
    this.climbGrabCd = 0.15;
    this.onEvent({ type: "climbStart" });
  }

  private beginVault(v: { ex: number; ey: number; ez: number; my: number }): void {
    this.mode = "vault";
    this.t0x = this.x; this.t0y = this.y; this.t0z = this.z;
    this.t1x = v.ex; this.t1y = v.ey; this.t1z = v.ez;
    this.tmy = Math.max(v.my, Math.max(this.y, v.ey) + 0.7);
    this.transT = 0;
    this.transDur = 0.3;
    this.hidden = false;
    this.yaw = Math.atan2(v.ex - this.x, v.ez - this.z);
    this.onEvent({ type: "vault" });
  }

  private beginMantle(topY: number, nx: number, nz: number, physics: PhysicsWorld, mask: number): boolean {
    // Search inward for first clear standing spot on platform top
    for (const d of [0.85, 1.2, 1.65, 2.15, 2.75, 3.4]) {
      const tx = this.x - nx * d, tz = this.z - nz * d;
      const ty = physics.groundHeightAt(tx, tz, topY + 1.2, 1.4, mask);
      if (Math.abs(ty - topY) > 1.2) continue;
      if (physics.isBlocked(tx, ty + 0.06, tz, 0.38, 1.62, mask)) continue;
      this.mode = "mantle";
      this.t0x = this.x; this.t0y = this.y; this.t0z = this.z;
      this.t1x = tx; this.t1y = ty; this.t1z = tz;
      this.tmy = Math.max(this.y, ty) + 0.9;
      this.transT = 0;
      this.transDur = 0.32;
      this.climbBox = null;
      this.climbGrabCd = 0.3;
      this.onEvent({ type: "mantle" });
      return true;
    }
    return false;
  }

  /** Attempt Leap of Faith from current position. Returns true if started. */
  tryLeapOfFaith(world: WorldBuild, physics: PhysicsWorld, force = false): boolean {
    if (this.mode === "hide") return false;
    const mask = 1 << world.world;
    const groundBelow = physics.dropHeightAt(this.x, this.z, this.y, mask);
    const drop = this.y - groundBelow;
    if (drop < 7 && !force) return false;
    // Find best hay/awning leap target in front (or below within generous radius)
    let best: LeapTarget | null = null, bestScore = Infinity;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    for (const lt of world.leapTargets) {
      if (lt.y > this.y - 3) continue;
      const dx = lt.x - this.x, dz = lt.z - this.z;
      const hd = Math.hypot(dx, dz);
      if (hd > 34) continue;
      const dot = hd > 0.5 ? (dx * fx + dz * fz) / hd : 1;
      // Prefer targets in facing hemisphere or nearly straight below
      if (hd > 6 && dot < -0.15) continue;
      const score = hd * (dot > 0.2 ? 1.0 : 1.8);
      if (score < bestScore) { bestScore = score; best = lt; }
    }
    this.mode = "leap";
    this.leapDive = true;
    this.hidden = false;
    this.crouching = false;
    this.leapTarget = best;
    this.leapTime = 0;
    this.leapCommitted = false;
    this.grounded = false;
    this.anim = "leap";
    this.fallStartY = this.y;
    if (best) {
      const dx = best.x - this.x, dz = best.z - this.z;
      if (Math.hypot(dx, dz) > 0.4) this.yaw = Math.atan2(dx, dz);
      const eta = Math.max(0.7, Math.min(2.2, Math.sqrt(Math.max(4, this.y - best.y) / 7.5)));
      this.vx = dx / eta * 0.85;
      this.vz = dz / eta * 0.85;
    } else {
      this.vx = fx * 7.5; this.vz = fz * 7.5;
    }
    this.vy = 4.6;
    this.climbGrabCd = 0.6;
    this.onEvent({ type: "leap", height: drop });
    return true;
  }

  update(dt: number, input: MotorFrameInput, ctx: MotorContext, camLook?: { yaw: number; pitch: number; wheel: number }): void {
    this.animTime += dt;
    if ((this.anim === "attack" || this.anim === "assassinate" || this.anim === "parry") && this.actionLockT > 0) {
      this.attackT = Math.min(1, this.attackT + dt * 2.7);
    }
    const hasSkill = ctx.hasSkill;
    const mask = 1 << ctx.activeWorld;
    const P = CONFIG.player;

    if (camLook) {
      this.camYaw += camLook.yaw;
      this.pitch = Math.max(CONFIG.camera.minPitch, Math.min(CONFIG.camera.maxPitch, this.pitch + camLook.pitch));
    }

    this.climbGrabCd = Math.max(0, this.climbGrabCd - dt);
    this.actionLockT = Math.max(0, this.actionLockT - dt);
    if (ctx.dead || ctx.externalControl) {
      this.vx *= 0.85; this.vz *= 0.85;
      if (ctx.dead) { this.anim = "dead"; this.hidden = false; }
      return;
    }

    // Water surface height by world & zone (Earth river vs harbor, Zycron violet sea)
    this.activeWaterY = ctx.activeWorld === 1 ? -1.2 : (this.z > 212 ? -2.2 : -5.35);
    this.swimming = this.y < this.activeWaterY - 1.25;

    // Input world-space movement vector from camera orientation
    const mx = input.moveX, mz = input.moveZ;
    const rawWX = -Math.sin(this.camYaw) * mz + Math.cos(this.camYaw) * mx;
    const rawWZ = -Math.cos(this.camYaw) * mz - Math.sin(this.camYaw) * mx;
    const rawLen = Math.hypot(rawWX, rawWZ);
    const dirWX = rawLen > 1e-4 ? rawWX / Math.max(1, rawLen) : 0;
    const dirWZ = rawLen > 1e-4 ? rawWZ / Math.max(1, rawLen) : 0;
    const moveMag = Math.min(1, rawLen);

    // Mode dispatch
    switch (this.mode) {
      case "hide": {
        this.vx = this.vz = this.vy = 0;
        // Rotate body subtly to peek with camera
        const wantYaw = wrapAngle(this.camYaw + Math.PI);
        this.yaw = wrapAngle(this.yaw + wrapAngle(wantYaw - this.yaw) * Math.min(1, dt * 5));
        this.anim = "hide";
        if (input.crouchToggle || input.jumpPressed) {
          this.exitHide(ctx.physics, mask);
        }
        break;
      }

      case "mantle":
      case "vault": {
        this.transT += dt;
        const t = Math.min(1, this.transT / this.transDur);
        const ease = t * t * (3 - 2 * t);
        const nx = this.t0x + (this.t1x - this.t0x) * ease;
        const nz = this.t0z + (this.t1z - this.t0z) * ease;
        const baseY = this.t0y + (this.t1y - this.t0y) * ease;
        // Arc height peaks in the middle
        const arc = Math.sin(t * Math.PI) * Math.max(0.25, this.tmy - Math.max(this.t0y, this.t1y));
        this.x = nx; this.z = nz;
        this.y = baseY + arc;
        this.anim = "vault";
        this.speedRatio = 1.2;
        this.bladeOut = 0.5;
        if (t >= 1) {
          this.x = this.t1x; this.y = this.t1y; this.z = this.t1z;
          this.mode = "ground";
          this.vy = 0;
          this.airTime = 0;
          this.grounded = true;
        }
        break;
      }

      case "climb": {
        const speedMul = hasSkill("pk_1") ? 1.35 : 1.0;
        const upIn = mz; // W climbs up, S climbs down
        const sideIn = mx;
        const climbSpeed = (input.sprint ? P.climbSprintSpeed : P.climbSpeed) * speedMul;
        const sideSpeed = P.shimmySpeed * speedMul;
        const tangentX = this.climbNz, tangentZ = -this.climbNx;

        // Vertical movement along wall
        let ny = this.y + upIn * climbSpeed * dt;
        // Lateral move along tangent, test clearance at body height
        let lx = this.x + tangentX * sideIn * sideSpeed * dt;
        let lz = this.z + tangentZ * sideIn * sideSpeed * dt;

        // Keep feet above terrain base
        const ty = ctx.physics.terrainY(lx, lz);
        if (ny < ty) ny = ty;

        // Stick to wall: re-find wall face near current position going into wall
        const wallCheck = ctx.physics.findClimbWall(this.x - this.climbNx * 0.3, ny - 0.4, this.z - this.climbNz * 0.3, -this.climbNx, -this.climbNz, 2.2, mask, 0.35);
        const topY = this.climbBox ? this.climbBox.y1 : (wallCheck ? wallCheck.topY : ny + 1);

        // Reached top of wall -> mantle over onto roof!
        if ((upIn > 0 && ny >= topY - 0.35) || (this.climbBox && ny >= this.climbBox.y1 - 0.35)) {
          const refBox = this.climbBox || (wallCheck ? wallCheck.box : null);
          const tyTop = refBox ? refBox.y1 : topY;
          if (this.beginMantle(tyTop, this.climbNx, this.climbNz, ctx.physics, mask)) break;
          ny = tyTop + 0.05;
          this.mode = "ground";
          break;
        }

        // Apply lateral position if not blocked horizontally against adjacent wall
        const checkX = (wallCheck ? wallCheck.px + wallCheck.nx * (P.radius + 0.14) : lx) + tangentX * sideIn * sideSpeed * dt * 0.6;
        const checkZ = (wallCheck ? wallCheck.pz + wallCheck.nz * (P.radius + 0.14) : lz) + tangentZ * sideIn * sideSpeed * dt * 0.6;
        if (!ctx.physics.isBlocked(checkX, ny + 0.3, checkZ, P.radius * 0.85, 1.4, mask)) {
          lx = checkX; lz = checkZ;
        }
        // Also ensure new lateral spot still has wall to grab
        if (Math.abs(sideIn) > 0.05) {
          const sideWall = ctx.physics.findClimbWall(lx - this.climbNx * 0.2, ny + 0.2, lz - this.climbNz * 0.2, -this.climbNx, -this.climbNz, 1.3, mask, -2);
          if (!sideWall) {
            lx = this.x; lz = this.z; // edge of building -> stay
          }
        }

        this.x = lx; this.z = lz; this.y = ny;
        if (wallCheck && Math.abs(sideIn) < 0.1) {
          this.climbNx = wallCheck.nx; this.climbNz = wallCheck.nz;
        }
        this.yaw = Math.atan2(-this.climbNx, -this.climbNz);

        // Jump off / wall jump from climb
        if (input.jumpPressed) {
          if (upIn < -0.2 || moveMag > 0.3 && (dirWX * -this.climbNx + dirWZ * -this.climbNz) < -0.35) {
            // Wall-jump outward away from wall
            this.mode = "air";
            this.vx = this.climbNx * P.wallJumpOut + dirWX * 3.0;
            this.vz = this.climbNz * P.wallJumpOut + dirWZ * 3.0;
            this.vy = P.wallJumpUp * (hasSkill("pk_2") ? 1.15 : 1);
            this.y += 0.2;
            this.fallStartY = this.y;
            this.climbBox = null;
            this.climbGrabCd = 0.42;
            this.anim = "air" === this.anim ? "air" : "leap";
            this.onEvent({ type: "wallJump" });
          } else {
            // Jump straight up & over lip (small hop that triggers mantle)
            this.y += 0.75;
            if (this.climbBox && this.y >= this.climbBox.y1 - 0.6) {
              if (this.beginMantle(this.climbBox.y1, this.climbNx, this.climbNz, ctx.physics, mask)) break;
            }
            this.vy = 6.5;
            this.mode = "air";
            this.vx = -this.climbNx * 3.2;
            this.vz = -this.climbNz * 3.2;
            this.fallStartY = this.y;
            this.climbBox = null;
            this.climbGrabCd = 0.3;
          }
          break;
        }

        if (Math.abs(upIn) < 0.05 && Math.abs(sideIn) < 0.05) this.anim = "hang";
        else if (Math.abs(upIn) < 0.1) this.anim = "shimmy";
        else this.anim = "climb";
        this.speedRatio = Math.min(1, Math.hypot(upIn, sideIn));

        this.lastClimbSfx -= dt;
        if ((Math.abs(upIn) > 0.1 || Math.abs(sideIn) > 0.1) && this.lastClimbSfx <= 0) {
          this.lastClimbSfx = 0.32;
          this.onEvent({ type: "climbStep" });
        }
        // Pressing C in climb drops down from wall safely
        if (input.crouchToggle) {
          this.mode = "air";
          this.climbBox = null;
          this.climbGrabCd = 0.35;
          this.vx = this.climbNx * 3; this.vz = this.climbNz * 3; this.vy = 0;
          this.fallStartY = this.y;
        }
        break;
      }

      case "leap": {
        this.leapTime += dt;
        this.vy -= CONFIG.player.gravity * 0.72 * dt;
        // Magnet steering toward chosen hay/awning target
        if (this.leapTarget) {
          const lt = this.leapTarget;
          const dx = lt.x - this.x, dz = lt.z - this.z;
          const hd = Math.hypot(dx, dz);
          const desiredY = lt.y + 0.3;
          if (hd > 0.6) {
            const pull = this.leapTime > 0.4 ? 6.5 : 3.2;
            this.vx += (dx / hd) * pull * dt * 9;
            this.vz += (dz / hd) * pull * dt * 9;
          }
          const spd = Math.hypot(this.vx, this.vz);
          if (spd > 14) { this.vx = this.vx / spd * 14; this.vz = this.vz / spd * 14; }
          this.x += this.vx * dt;
          this.z += this.vz * dt;
          this.y += this.vy * dt;
          if (hd < lt.r * 1.25 && this.y <= desiredY + 1.1 && this.vy < 0) {
            // Landed right into hay cart!
            this.x = lt.x; this.z = lt.z; this.y = lt.y + 0.15;
            this.vx = this.vy = this.vz = 0;
            const hs: HideSpot = { x: lt.x, y: lt.y + 0.1, z: lt.z, r: 2.6, type: lt.kind === "hay" ? "haycart" : "bush" };
            this.mode = "ground"; // land first so enterHide triggers cleanly
            this.enterHideAt(hs);
            this.onEvent({ type: "landHay" });
            this.leapTarget = null;
            this.airTime = 0;
            this.fallStartY = this.y;
            break;
          }
          if (hd < 1.2 && this.leapTarget) {
            // Above target, drop straight down
            this.vy = Math.min(this.vy, -14);
            this.vx *= 0.85; this.vz *= 0.85;
          }
          // Failsafe timeout: convert to normal air so never stuck falling forever
          if (this.leapTime > 5.0) {
            this.mode = "air";
            this.leapTarget = null;
          }
          this.anim = "leap";
          this.bladeOut = 0;
          this.capeBillow = 0.4;
          break;
        }
        // No specific target: normal ballistic forward dive with slight steer
        this.vx += dirWX * 12 * dt;
        this.vz += dirWZ * 12 * dt;
        this.x += this.vx * dt;
        this.z += this.vz * dt;
        this.y += this.vy * dt;
        this.mode = "air"; // hand off landing checks to air below (keeps leap anim)
        break;
      }

      default: {
        // ground / air / glide shared locomotion
        if (input.crouchToggle) {
          // Enter nearby hide spot if close & pressing crouch? Keep C pure stance toggle; E enters hide.
          this.crouching = !this.crouching;
        }

        // Explicit shift+Space leap of faith from height
        if (input.shiftSpaceLeap || (input.jumpPressed && input.sprint && this.mode === "ground" && this.dropHeight > 8.5)) {
          if (this.tryLeapOfFaith(ctx.world, ctx.physics)) break;
        }

        // Check if can sprint-leap automatically off very high ledge handled when leaving ground below
        const isGroundMode = this.mode === "ground";

        // Horizontal velocity target
        const maxSpd = this.swimming ? P.swimSpeed : this.crouching ? P.crouchSpeed : (input.sprint ? P.sprintSpeed * (hasSkill("pk_4") ? 1.2 : 1) : P.runSpeed);
        const targetVX = dirWX * maxSpd * moveMag;
        const targetVZ = dirWZ * maxSpd * moveMag;
        const accel = isGroundMode ? (input.sprint ? 16 : 20) : 5.5;
        if (this.actionLockT <= 0) {
          this.vx += (targetVX - this.vx) * Math.min(1, accel * dt);
          this.vz += (targetVZ - this.vz) * Math.min(1, accel * dt);
        } else {
          this.vx *= Math.max(0, 1 - 8 * dt);
          this.vz *= Math.max(0, 1 - 8 * dt);
        }

        // Horizontal movement + step-up + vault + climb grab
        const stepUp = P.stepUp + (hasSkill("pk_1") ? 0.12 : 0);
        let nx = this.x + this.vx * dt;
        let nz = this.z + this.vz * dt;
        const bodyH = this.crouching ? P.crouchHeight : P.height;

        // Auto-vault low obstacles when moving fast or pressing jump near them
        if (moveMag > 0.15 && (this.mode === "ground" || this.mode === "glide")) {
          const vHit = ctx.physics.findVault(this.x, this.y, this.z, dirWX, dirWZ, mask);
          if (vHit && ((input.sprint && !this.crouching) || input.jumpPressed)) {
            this.beginVault(vHit);
            break;
          }
          // Climb up tall wall when sprinting/pushing into it (Shift auto-climb!)
          if (input.sprint && !this.crouching && !this.swimming) {
            const wall = ctx.physics.findClimbWall(this.x, this.y, this.z, dirWX, dirWZ, 1.35, mask, 2.0);
            if (wall && wall.topY - this.y > 2.1) {
              this.startClimb(wall);
              break;
            }
          }
        }

        // Resolve circle collisions against OBBs above stepUp
        const out = { x: nx, z: nz };
        ctx.physics.resolveCircle(nx, nz, P.radius, this.y, bodyH, out, mask, stepUp);

        // If still overlapping solid OBBs (corner cases), try axis-separated sliding
        if (ctx.physics.isBlocked(out.x, this.y + 0.04, out.z, P.radius, bodyH, mask)) {
          const tryA = { x: this.x + this.vx * dt, z: this.z };
          ctx.physics.resolveCircle(tryA.x, tryA.z, P.radius, this.y, bodyH, tryA, mask, stepUp);
          const tryB = { x: this.x, z: this.z + this.vz * dt };
          ctx.physics.resolveCircle(tryB.x, tryB.z, P.radius, this.y, bodyH, tryB, mask, stepUp);
          const okA = !ctx.physics.isBlocked(tryA.x, this.y + 0.04, tryA.z, P.radius, bodyH, mask);
          const okB = !ctx.physics.isBlocked(tryB.x, this.y + 0.04, tryB.z, P.radius, bodyH, mask);
          if (okA && okB) {
            const dA = Math.hypot(tryA.x - this.x, tryA.z - this.z);
            const dB = Math.hypot(tryB.x - this.x, tryB.z - this.z);
            out.x = dA >= dB ? tryA.x : tryB.x; out.z = dA >= dB ? tryA.z : tryB.z;
          } else if (okA) { out.x = tryA.x; out.z = tryA.z; }
          else if (okB) { out.x = tryB.x; out.z = tryB.z; }
          else { out.x = this.x; out.z = this.z; }
        }

        this.x = Math.max(-368, Math.min(368, out.x));
        this.z = Math.max(-368, Math.min(368, out.z));

        // Jump & air actions
        if (input.jumpPressed) {
          if (this.mode === "ground") {
            const wallAhead = ctx.physics.findClimbWall(this.x, this.y, this.z, dirWX || Math.sin(this.yaw), dirWZ || Math.cos(this.yaw), 1.5, mask, 1.85);
            if (wallAhead && (moveMag > 0.15 || ctx.physics.findVault(this.x, this.y, this.z, dirWX || Math.sin(this.yaw), dirWZ || Math.cos(this.yaw), mask) === null)) {
              this.startClimb(wallAhead);
              break;
            }
            const vHit = ctx.physics.findVault(this.x, this.y, this.z, dirWX || Math.sin(this.yaw), dirWZ || Math.cos(this.yaw), mask);
            if (vHit) {
              this.beginVault(vHit);
              break;
            }
            // High ledge running jump -> leap of faith automatically if target hay below!
            if (this.dropHeight > 9 && input.sprint) {
              if (this.tryLeapOfFaith(ctx.world, ctx.physics)) break;
            }
            this.mode = "air";
            this.leapDive = false;
            this.grounded = false;
            this.vy = P.jumpVel * (hasSkill("pk_2") ? 1.14 : 1);
            this.fallStartY = this.y;
            this.airTime = 0;
            this.onEvent({ type: "jump" });
          } else if (this.mode === "air" || this.mode === "glide") {
            // In air: if dive toward hay below possible -> leap, else toggle carpet glide!
            if (this.mode === "air" && this.glideOpen) {
              this.glideOpen = false;
              this.mode = "air";
              this.onEvent({ type: "glideClose" });
            } else {
              const canGlide = ctx.activeWorld === 1 || ctx.cloakGlide > 0 || hasSkill("pk_5");
              // If hay target directly below within 28m, do leap dive
              let hayNear = false;
              for (const lt of ctx.world.leapTargets) {
                if (lt.y < this.y - 4 && Math.hypot(lt.x - this.x, lt.z - this.z) < 18) { hayNear = true; break; }
              }
              if (this.mode === "air" && hayNear && this.airTime > 0.15) {
                if (this.tryLeapOfFaith(ctx.world, ctx.physics, true)) break;
              }
              if (canGlide && this.airTime > 0.18 && this.mode === "air") {
                this.mode = "glide";
                this.glideOpen = true;
                this.onEvent({ type: "glideOpen" });
              } else if (this.mode === "air" && this.airTime > 0.25) {
                // Leap dive even without hay (epic dive pose)
                this.mode = "leap";
                this.leapDive = true;
                this.leapTarget = null;
                this.leapTime = 0;
                this.vy = Math.min(this.vy, 1);
                this.vx = Math.sin(this.camYaw) * -8.5;
                this.vz = Math.cos(this.camYaw) * -8.5;
                this.anim = "leap";
                this.onEvent({ type: "leap", height: Math.max(8, this.dropHeight) });
              }
            }
          }
        }

        // Swim jump out of water onto ledge
        if (this.swimming && input.jumpPressed) {
          this.vy = 8.2;
          this.y += 0.25;
        }

        // Vertical physics
        if (this.mode === "glide") {
          // Carpet cloak glide: gentle sink & forward cruise; updrafts lift!
          let lift = -1.9;
          for (const u of ctx.world.updrafts) {
            if (Math.hypot(u.x - this.x, u.z - this.z) < u.r && this.y < u.topY) lift = 7.5;
          }
          this.vy += (lift - this.vy) * Math.min(1, dt * 4);
          // Glide forward along camera facing (fast & smooth)
          const gx = -Math.sin(this.camYaw), gz = -Math.cos(this.camYaw);
          this.vx += (gx * 11 - this.vx) * Math.min(1, dt * 3);
          this.vz += (gz * 11 - this.vz) * Math.min(1, dt * 3);
          this.x += this.vx * dt;
          this.z += this.vz * dt;
          this.y += this.vy * dt;
          if (moveMag > 0.1) this.yaw = wrapAngle(this.yaw + wrapAngle(Math.atan2(dirWX, dirWZ) - this.yaw) * Math.min(1, dt * 8));
          else this.yaw = wrapAngle(this.yaw + wrapAngle(Math.atan2(gx, gz) - this.yaw) * Math.min(1, dt * 5));
          this.anim = "glide";
          this.capeBillow = 1.0;
          this.bladeOut = 0;
          this.speedRatio = 1;
          this.airTime += dt;

          // Land when reaching ground/ledge or water
          const gY = ctx.physics.groundHeightAt(this.x, this.z, this.y + 0.5, 0.6, mask);
          if (this.y <= gY + 0.15) {
            this.y = gY;
            this.mode = "ground";
            this.glideOpen = false;
            this.vy = 0;
            this.capeBillow = 0;
            this.onEvent({ type: "landSoft", fall: 0 });
          }
        } else if (this.swimming) {
          // Float near surface, swim along input
          const targetY = this.activeWaterY - 1.25;
          this.vy += (targetY - this.y) * 10 * dt - this.vy * 5 * dt;
          this.y += this.vy * dt;
          if (moveMag > 0.1) this.yaw = wrapAngle(this.yaw + wrapAngle(Math.atan2(dirWX, dirWZ) - this.yaw) * Math.min(1, dt * 10));
          this.anim = "run";
          this.speedRatio = 0.5;
          // Auto climb out onto bank / ledge near water surface
          if (moveMag > 0.2) {
            const fx = this.x + dirWX * 1.15, fz = this.z + dirWZ * 1.15;
            const ledgeY = ctx.physics.groundHeightAt(fx, fz, this.activeWaterY + 2.3, 2.4, mask);
            if (ledgeY > this.activeWaterY - 0.4 && ledgeY < this.activeWaterY + 2.6 && !ctx.physics.isBlocked(fx, ledgeY + 0.05, fz, P.radius, 1.7, mask)) {
              this.mode = "mantle";
              this.t0x = this.x; this.t0y = this.y; this.t0z = this.z;
              this.t1x = fx + dirWX * 0.6; this.t1y = ledgeY; this.t1z = fz + dirWZ * 0.6;
              this.tmy = ledgeY + 0.8;
              this.transT = 0; this.transDur = 0.45;
              this.swimming = false;
              this.onEvent({ type: "mantle" });
            }
          }
        } else if (this.mode === "air") {
          this.airTime += dt;
          this.vy -= P.gravity * dt;
          this.y += this.vy * dt;
          // Ceiling bump
          const ceil = ctx.physics.ceilingAbove(this.x, this.z, this.y, bodyH, mask);
          if (this.vy > 0 && this.y + bodyH > ceil) {
            this.y = ceil - bodyH - 0.02;
            this.vy = 0;
          }
          // Try to grab wall in air when pushing toward it
          if (this.airTime > 0.2 && this.climbGrabCd <= 0 && moveMag > 0.2) {
            const wall = ctx.physics.findClimbWall(this.x, this.y, this.z, dirWX, dirWZ, 1.25, mask, 0.55);
            if (wall && dirWX * (-wall.nx) + dirWZ * (-wall.nz) > 0.45) {
              this.startClimb(wall);
              break;
            }
          }
          // Landing check
          const gY = ctx.physics.groundHeightAt(this.x, this.z, this.y, stepUp, mask);
          if (this.y <= gY && this.vy <= 0) {
            const fall = this.fallStartY - gY;
            this.y = gY;
            this.vy = 0;
            this.mode = "ground";
            this.grounded = true;
            this.airTime = 0;
            this.glideOpen = false;
            if (this.leapDive) {
              this.leapDive = false;
              // Leap dive into ground without hay -> forgiving roll, no damage
              this.triggerAttackAnim("vault", 0.4);
              this.onEvent({ type: "landSoft", fall });
            } else {
              let dmg = 0;
              if (fall > 16) {
                dmg = (fall - 16) * 5.5;
                if (hasSkill("pk_3")) dmg *= 0.45;
                if (ctx.cloakGlide > 0) dmg *= 0.5;
                dmg = Math.round(dmg);
              }
              if (dmg > 0) {
                this.onEvent({ type: "landHard", fall, damage: dmg });
                this.onNoise(this.x, this.z, hasSkill("sh_1") ? 3 : 18);
              } else if (fall > 3) {
                this.onEvent({ type: "landSoft", fall });
                if (!hasSkill("sh_1")) this.onNoise(this.x, this.z, this.crouching ? 2 : 10);
              } else {
                this.onEvent({ type: "landSoft", fall: 0 });
              }
            }
          }
          this.capeBillow = Math.max(0, 0.4 - this.airTime * 0.3);
        } else {
          // Grounded on platform / terrain
          const gY = ctx.physics.groundHeightAt(this.x, this.z, this.y, stepUp, mask);
          if (gY < this.y - 0.75) {
            // Walked off an edge -> fall (or leap if sprinting & high with target below? normal air, can press Space to leap/glide)
            this.mode = "air";
            this.vy = 0;
            this.airTime = 0;
            this.fallStartY = this.y;
            this.grounded = false;
            this.leapDive = false;
          } else {
            this.y = gY;
            this.vy = 0;
            this.grounded = true;
            this.fallStartY = this.y;
            // Footsteps & noise by distance traveled
            const moved = Math.hypot(this.vx, this.vz) * dt;
            this.lastStepDist += moved;
            const stride = this.crouching ? 1.35 : input.sprint ? 2.3 : 1.85;
            if (this.lastStepDist > stride && moveMag > 0.1) {
              this.lastStepDist = 0;
              // surface material at current spot
              this.onEvent({ type: "footstep", surface: ctx.activeWorld === 1 ? "sand" : "stone", running: input.sprint });
              if (!this.crouching) {
                const noiseR = input.sprint ? (hasSkill("sh_1") ? 7 : 12) : (hasSkill("sh_1") ? 2 : 4);
                this.onNoise(this.x, this.z, noiseR);
              }
            }
          }
        }

        // Update animation state
        const hSpd = Math.hypot(this.vx, this.vz);
        this.speedRatio = Math.min(1.4, hSpd / P.runSpeed);
        if (this.mode === "air" || this.mode === "glide") {
          if (this.mode !== "glide") this.anim = this.leapDive ? "leap" : "jump";
        } else if (this.actionLockT > 0) {
          // keep triggered combat anim
        } else if (this.combatPose) {
          this.anim = hSpd > 1.2 ? "walk" : "idle";
          this.bladeOut = Math.max(0, this.bladeOut - dt * 1.5);
        } else if (this.hidden || this.crouching) {
          this.anim = hSpd > 0.5 ? "crouch" : "crouch";
          this.bladeOut = 0;
        } else if (hSpd > 8.4) {
          this.anim = "sprint";
          this.bladeOut = 0;
        } else if (hSpd > 1.2) {
          this.anim = "run";
          this.bladeOut = 0;
        } else {
          this.anim = "idle";
          this.bladeOut = Math.max(0, this.bladeOut - dt * 2);
        }
        if (moveMag > 0.12 && this.mode === "ground" && this.actionLockT <= 0) {
          this.yaw = wrapAngle(this.yaw + wrapAngle(Math.atan2(dirWX, dirWZ) - this.yaw) * Math.min(1, dt * 13));
        }
        break;
      }
    }

    // Cache drop height (measure from below feet)
    if (this.mode === "ground") {
      const gb = ctx.physics.dropHeightAt(this.x, this.z, this.y, mask);
      this._dropH = Math.max(0, this.y - gb);
    } else {
      const gb = ctx.physics.dropHeightAt(this.x, this.z, this.y + 0.4, mask);
      this._dropH = Math.max(0, this.y - gb);
    }

    // Blend smooth animTime progression for walk/run cycles
    const cycleMul = this.anim === "sprint" ? 13 : this.anim === "run" ? 10.5 : this.anim === "walk" ? 7 : this.anim === "climb" ? 8.5 : 3.2;
    // animTime is continuous; models.ts uses sin(time*freq)? Check models.ts fillPose uses sin(time) directly -> pass scaled animTime via property below
    void cycleMul;
  }

  /** Effective animation clock expected by models.ts (which uses raw sin(time)) */
  get poseTime(): number {
    // Accumulate phase-based time in game.ts via animTimeScaled instead — provide helper below
    return this._poseClock;
  }
  private _poseClock = 0;

  advancePoseClock(dt: number): void {
    const freq = this.anim === "sprint" ? 13.5 : this.anim === "run" ? 10.8 : this.anim === "walk" ? 7.5 : this.anim === "climb" || this.anim === "shimmy" ? 8.5 : this.anim === "attack" ? 12 : 2.4;
    this._poseClock += dt * freq * (this.anim === "attack" ? 1.4 : 1);
    void this.animTime;
  }
}
