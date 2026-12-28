import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GeoBatch } from "./meshbuilder";
import { PhysicsWorld, type OBB } from "./collision";
import type { InteractableSpot, WorldId } from "./types";

export interface WorldRegion { name: string; nameEn: string; x: number; z: number; r: number; color: string }
export interface HideSpot { x: number; y: number; z: number; r: number; type: "haycart" | "laundry" | "bush" | "locker" }
export interface LeapTarget { x: number; y: number; z: number; r: number; kind: "hay" | "water" | "awning" }
export interface Zipline { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
export interface Updraft { x: number; z: number; r: number; topY: number }
export interface LampPoint { x: number; y: number; z: number; color: number; intensity: number; dist: number }

export interface GuardSpawnSpec {
  x: number; z: number; y?: number;
  archetype: string; kind: "guard" | "elite" | "archer" | "target" | "wolf" | "civilian";
  patrol?: [number, number][];
  stationary?: boolean;
  hasLantern?: boolean;
  contractId?: number;
  id?: string;
  name?: string;
  cloth?: number;
  canClimb?: boolean;
  questTag?: string;
}

export interface StoryNPCSpec {
  x: number; z: number; y?: number;
  questTag: string; name: string; archetype: string; cloth: number; skin?: number;
  patrol?: [number, number][];
}

export interface PersistentProp {
  spotId: string;
  group: THREE.Group;
  animPart?: THREE.Object3D;
}

export interface WorldBuild {
  world: WorldId;
  key: "earth" | "zycron";
  name: string;
  nameEn: string;
  group: THREE.Group;
  batch: GeoBatch;
  physics: PhysicsWorld;
  regions: WorldRegion[];
  spots: InteractableSpot[];
  hideSpots: HideSpot[];
  leapTargets: LeapTarget[];
  ziplines: Zipline[];
  updrafts: Updraft[];
  lamps: LampPoint[];
  grassPatches: { x: number; z: number; r: number }[];
  guards: GuardSpawnSpec[];
  npcs: StoryNPCSpec[];
  persistentProps: PersistentProp[];
  mapFootprints: { x: number; z: number; w: number; d: number; h: number; yaw: number }[];
  roofRecords: { x: number; y: number; z: number; w: number; d: number }[];
  waterMeshes: THREE.Mesh[];
}

export class CityContext {
  world: WorldId;
  group = new THREE.Group();
  batch: GeoBatch;
  physics = new PhysicsWorld();
  spots: InteractableSpot[] = [];
  hideSpots: HideSpot[] = [];
  leapTargets: LeapTarget[] = [];
  ziplines: Zipline[] = [];
  updrafts: Updraft[] = [];
  lamps: LampPoint[] = [];
  grassPatches: { x: number; z: number; r: number }[] = [];
  guards: GuardSpawnSpec[] = [];
  npcs: StoryNPCSpec[] = [];
  persistentProps: PersistentProp[] = [];
  mapFootprints: { x: number; z: number; w: number; d: number; h: number; yaw: number }[] = [];
  roofRecords: { x: number; y: number; z: number; w: number; d: number }[] = [];
  waterMeshes: THREE.Mesh[] = [];
  regions: WorldRegion[] = [];

  constructor(world: WorldId, chunkSize = 56) {
    this.world = world;
    this.batch = new GeoBatch(chunkSize);
  }

  phaseMask(): number {
    // Only collide in own world; PhysicsWorld is per-world so mask 3 works, set own bit anyway
    return 1 << this.world;
  }

  mask(): number {
    return 1 << this.world;
  }

  gy(x: number, z: number): number {
    return this.physics.terrainY(x, z);
  }

  obb(opts: Parameters<PhysicsWorld["addBox"]>[0]): OBB {
    return this.physics.addBox({ ...opts, phaseMask: this.mask() });
  }

  spot(s: InteractableSpot): InteractableSpot {
    this.spots.push(s);
    return s;
  }

  finish(materials: Record<string, THREE.Material>, meta: { key: "earth" | "zycron"; name: string; nameEn: string }): WorldBuild {
    this.batch.build(materials, this.group, { castShadow: true, receiveShadow: true });
    // Single-draw-call additive lamp halos (cinematic glow without postprocessing passes)
    if (this.lamps.length) {
      const pos = new Float32Array(this.lamps.length * 3);
      const col = new Float32Array(this.lamps.length * 3);
      const tmpC = new THREE.Color();
      for (let i = 0; i < this.lamps.length; i++) {
        const l = this.lamps[i];
        pos[i * 3] = l.x; pos[i * 3 + 1] = l.y; pos[i * 3 + 2] = l.z;
        tmpC.setHex(l.color);
        col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
      }
      const hg = new THREE.BufferGeometry();
      hg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      hg.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const hm = new THREE.PointsMaterial({
        size: 1.65, sizeAttenuation: true, vertexColors: true,
        transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false,
      });
      // Attach shared radial glow texture lazily via materials lookup
      const anyM = materials as Record<string, THREE.Material>;
      const pmMat = anyM.lampGlow as unknown as { map?: THREE.Texture };
      if (pmMat && (pmMat as unknown as { userData?: { glowTex?: THREE.Texture } }).userData?.glowTex) {
        hm.map = (pmMat as unknown as { userData: { glowTex: THREE.Texture } }).userData.glowTex;
      }
      hm.needsUpdate = true;
      const pts = new THREE.Points(hg, hm);
      pts.name = "lamp-halos";
      pts.renderOrder = 5;
      this.group.add(pts);
    }
    return {
      world: this.world,
      key: meta.key,
      name: meta.name,
      nameEn: meta.nameEn,
      group: this.group,
      batch: this.batch,
      physics: this.physics,
      regions: this.regions,
      spots: this.spots,
      hideSpots: this.hideSpots,
      leapTargets: this.leapTargets,
      ziplines: this.ziplines,
      updrafts: this.updrafts,
      lamps: this.lamps,
      grassPatches: this.grassPatches,
      guards: this.guards,
      npcs: this.npcs,
      persistentProps: this.persistentProps,
      mapFootprints: this.mapFootprints,
      roofRecords: this.roofRecords,
      waterMeshes: this.waterMeshes,
    };
  }
}

// Helper to build detailed standalone 3D prop groups (persistent interactive objects)
class PropBuilder {
  geos: Record<string, THREE.BufferGeometry[]> = {};
  add(mat: string, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, color = 0xffffff) {
    const gg = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(gg.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") gg.deleteAttribute(k);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    gg.applyMatrix4(m);
    const col = new THREE.Color(color);
    const cnt = gg.attributes.position.count;
    const cols = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) { cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b; }
    gg.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    if (!this.geos[mat]) this.geos[mat] = [];
    this.geos[mat].push(gg);
  }
  box(mat: string, x: number, y: number, z: number, w: number, h: number, d: number, color = 0xffffff, rx = 0, ry = 0, rz = 0) {
    this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz, color);
  }
  cyl(mat: string, x: number, y: number, z: number, rt: number, rb: number, h: number, color = 0xffffff, segs = 10, rx = 0, ry = 0, rz = 0) {
    this.add(mat, new THREE.CylinderGeometry(rt, rb, h, segs), x, y, z, rx, ry, rz, color);
  }
  sphereLocal(mat: string, x: number, y: number, z: number, r: number, color = 0xffffff) {
    this.add(mat, new THREE.SphereGeometry(r, 12, 10), x, y, z, 0, 0, 0, color);
  }
  hipTop(mat: string, x: number, y: number, z: number) {
    const g = new THREE.ConeGeometry(1.7, 1.0, 4);
    g.rotateY(Math.PI / 4);
    this.add(mat, g, x, y + 0.5, z, 0, 0, 0, 0x3c4658);
  }
  build(mats: Record<string, THREE.Material>): THREE.Group {
    const grp = new THREE.Group();
    for (const [k, arr] of Object.entries(this.geos)) {
      if (!arr.length || !mats[k]) continue;
      const m = new THREE.Mesh(mergeGeometries(arr, false)!, mats[k]);
      m.castShadow = k !== "windowGlow" && k !== "lampGlow";
      m.receiveShadow = true;
      grp.add(m);
      for (const g of arr) g.dispose();
    }
    this.geos = {};
    return grp;
  }
}

// Shared materials for standalone prop groups (set once by world builders)
export let PROP_MATS: Record<string, THREE.Material> = {};
export function initPropMats(mats: Record<string, THREE.Material>) {
  PROP_MATS = mats;
}

// ---------------------------------------------------------------------------
// Stairs (visual + OBB steps so player walks right up with stepUp)
// ---------------------------------------------------------------------------
export function stairs(c: CityContext, x0: number, y0: number, z0: number, dirX: number, dirZ: number, width: number, stepH: number, stepD: number, count: number, matKey: string, color: number, buttress = false, yawAlign = true): void {
  const len = Math.hypot(dirX, dirZ) || 1;
  const dx = dirX / len, dz = dirZ / len;
  const yaw = yawAlign ? Math.atan2(dx, dz) : Math.atan2(dx, dz);
  for (let i = 0; i < count; i++) {
    const runCenter = (i + 0.5) * stepD;
    const top = y0 + (i + 1) * stepH;
    const cx = x0 + dx * runCenter, cz = z0 + dz * runCenter;
    const h = buttress ? top - Math.min(y0, c.gy(cx, cz)) + 0.4 : stepH + 0.12;
    const bottomY = buttress ? top - h : top - stepH - 0.1;
    // Visual box oriented along direction: w across direction, d along direction
    c.batch.box(matKey, cx, bottomY + h * 0.5, cz, width, h, stepD + 0.05, color, yaw, 2.5);
    c.obb({ x: cx, z: cz, w: width, d: stepD + 0.06, y0: bottomY - 0.2, y1: top, yaw, climbable: true, kind: "platform", surface: "stone" });
  }
}

// ---------------------------------------------------------------------------
// Victorian building with full facade detail & rooftop traversal features
// ---------------------------------------------------------------------------
export interface VictorianOpts {
  x: number; z: number; w: number; d: number; floors: number;
  yaw?: number;
  wallMat?: string; wallColor?: number; trimColor?: number; roofColor?: number;
  roofStyle?: "mansard" | "gable" | "flat" | "hip";
  shopFront?: boolean;
  fireEscape?: boolean;
  name?: string;
  landmark?: boolean;
}

export function victorianBuilding(c: CityContext, o: VictorianOpts): { x: number; z: number; w: number; d: number; baseY: number; topY: number; yaw: number } {
  const x = o.x, z = o.z, w = o.w, d = o.d, yaw = o.yaw || 0;
  const fh = 3.55;
  const h = o.floors * fh;
  const baseY = Math.max(c.gy(x, z), c.gy(x - w * 0.4, z - d * 0.4), c.gy(x + w * 0.4, z - d * 0.4));
  const wallMat = o.wallMat || "brick";
  const wallColor = o.wallColor ?? 0x9e6452;
  const trimColor = o.trimColor ?? 0xcfc2a8;
  const roofColor = o.roofColor ?? 0x515d72;

  // Foundation plinth (extends down into ground so hills never expose hollow bottoms)
  c.batch.boxB("stone", x, baseY - 4, z, w + 0.5, 4.85, d + 0.5, 0x8c8272, yaw, 3.2);
  c.batch.boxB("stone", x, baseY + 0.85, z, w + 0.24, 0.35, d + 0.24, trimColor, yaw);

  // Main solid building volume (climbable, walkable roof top = baseY + h + 0.2)
  const roofDeckY = baseY + h + 0.25;
  c.obb({ x, z, w, d, y0: baseY - 4, y1: roofDeckY, yaw, climbable: true, surface: "brick" });
  c.mapFootprints.push({ x, z, w, d, h, yaw });
  c.roofRecords.push({ x, y: roofDeckY, z, w, d });

  // Wall body (slightly inset plinth)
  c.batch.boxB(wallMat, x, baseY + 1.1, z, w, h - 1.1 + 0.25, d, wallColor, yaw, 2.8);

  // Belt courses, corner quoins, pilasters & dentil cornice
  for (let f = 1; f <= o.floors; f++) {
    const yy = baseY + f * fh;
    c.batch.box("trim", x, yy, z, w + 0.32, 0.22, d + 0.32, trimColor, yaw);
  }
  // Corner quoins
  const quoinRows = Math.floor(h / 0.65);
  for (let r = 0; r < quoinRows; r++) {
    const qy = baseY + 1.3 + r * 0.65;
    const off = r % 2 === 0 ? 0.15 : -0.15;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = sx * (w * 0.5 - 0.25 + off * sx * 0.3);
      const lz = sz * (d * 0.5 - 0.25 + off * sz * 0.3);
      const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
      c.batch.box("trim", wx, qy, wz, 0.85, 0.3, 0.85, trimColor, yaw);
    }
  }
  // Dentil row under top cornice
  const dentils = Math.floor(w / 0.62);
  for (let i = 0; i < dentils; i++) {
    const lx = -w * 0.5 + 0.35 + (i + 0.5) * ((w - 0.7) / dentils);
    for (const sz of [-1, 1]) {
      const [wx, wz] = localToWorld(x, z, lx, sz * (d * 0.5 + 0.28), yaw);
      c.batch.box("trim", wx, baseY + h - 0.15, wz, 0.24, 0.22, 0.28, trimColor, yaw);
    }
  }
  for (const [sx, sz, horiz] of [[-1, 0, false], [1, 0, false], [0, -1, true], [0, 1, true]] as const) {
    const [wx, wz] = localToWorld(x, z, sx * (w * 0.5 + 0.22), sz * (d * 0.5 + 0.22), yaw);
    if (horiz) c.batch.box("trim", wx, baseY + h + 0.05, wz, w + 0.9, 0.34, 0.95, trimColor, yaw);
    else c.batch.box("trim", wx, baseY + h + 0.05, wz, 0.95, 0.34, d + 0.9, trimColor, yaw);
  }

  // Windows on 4 facades
  const addWindow = (lx: number, ly: number, lz: number, wyaw: number, winW: number, winH: number, lit: boolean) => {
    const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
    const rotY = yaw + wyaw;
    const pushOut = (dxl: number, dzl: number): [number, number] => {
      const [ax, az] = localToWorld(wx, wz, dxl, dzl, rotY);
      return [ax, az];
    };
    // Surround backing (trim)
    c.batch.box("trim", wx, ly, wz, winW + 0.42, winH + 0.32, 0.2, trimColor, rotY);
    // Glass plane slightly proud of backing
    const [gx, gz] = pushOut(0, 0.12);
    c.batch.box(lit ? "windowGlow" : "windowDark", gx, ly, gz, winW, winH, 0.05, 0xffffff, rotY, 2);
    // Sill & lintel & keystone
    const [sx, sz] = pushOut(0, 0.2);
    c.batch.box("trim", sx, ly - winH * 0.5 - 0.12, sz, winW + 0.6, 0.16, 0.42, trimColor, rotY);
    c.batch.box("trim", sx, ly + winH * 0.5 + 0.12, sz, winW + 0.5, 0.22, 0.34, trimColor, rotY);
    c.batch.box("trim", sx, ly + winH * 0.5 + 0.22, sz, 0.26, 0.32, 0.38, 0xe5d9bf, rotY);
  };

  const colsX = Math.max(2, Math.floor(w / 3.6));
  const colsZ = Math.max(2, Math.floor(d / 3.6));
  for (let f = 0; f < o.floors; f++) {
    const wy = baseY + f * fh + 2.05;
    for (let i = 0; i < colsX; i++) {
      const lx = -w * 0.5 + (i + 0.5) * (w / colsX);
      // Front (+Z local)
      const isShopDoor = o.shopFront && f === 0 && Math.abs(lx) < 1.5;
      if (!isShopDoor) addWindow(lx, wy, d * 0.5, 0, 1.45, 2.05, Math.abs(i * 7 + f * 3 + Math.round(x)) % 9 < 5);
      addWindow(lx, wy, -d * 0.5, Math.PI, 1.45, 2.05, Math.abs(i * 5 + f * 11 + Math.round(z)) % 9 < 5);
    }
    for (let i = 0; i < colsZ; i++) {
      const lz = -d * 0.5 + (i + 0.5) * (d / colsZ);
      addWindow(w * 0.5, wy, lz, Math.PI / 2, 1.4, 2.0, Math.abs(i * 3 + f * 7 + Math.round(z)) % 9 < 5);
      addWindow(-w * 0.5, wy, lz, -Math.PI / 2, 1.4, 2.0, Math.abs(i * 9 + f * 2 + Math.round(x)) % 9 < 5);
    }
  }

  // Shop front (door, awning, hanging sign)
  if (o.shopFront) {
    const [dx, dz] = localToWorld(x, z, 0, d * 0.5 + 0.1, yaw);
    c.batch.box("wood", dx, baseY + 1.55, dz, 2.1, 3.0, 0.25, 0x3c2a1e, yaw);
    // Brass door handle
    c.batch.box("gold", ...xyz3(localToWorld(x, z, 0.7, d * 0.5 + 0.28, yaw), baseY + 1.4), 0.12, 0.12, 0.08, 0xffffff, yaw);
    // Striped awning (colored boxes angled)
    const awnColor = pickAwnColor(Math.round(x * 13 + z));
    const [ax, az] = localToWorld(x, z, 0, d * 0.5 + 1.3, yaw);
    c.batch.box("trim", ax, baseY + 3.45, az, Math.min(w - 1.5, 9), 0.12, 2.8, awnColor, yaw, 2);
    // Tilt visually using pitch via add
    // Valance scallops
    for (let k = -4; k <= 4; k++) {
      const [vx, vz] = localToWorld(x, z, k * 0.85, d * 0.5 + 2.65, yaw);
      c.batch.box("trim", vx, baseY + 3.25, vz, 0.78, 0.38, 0.08, k % 2 === 0 ? 0xf1e8d2 : awnColor, yaw);
    }
    // Awning walkable platform collider (parkour hop!)
    c.obb({ x: ax, z: az, w: Math.min(w - 1.5, 9), d: 2.4, y0: baseY + 3.2, y1: baseY + 3.5, yaw, climbable: false, kind: "platform", surface: "wood" });
    // Hanging wrought iron sign bracket + board
    const [bx, bz] = localToWorld(x, z, w * 0.28, d * 0.5 + 1.2, yaw);
    c.batch.box("darkIron", bx, baseY + 4.6, bz, 0.06, 0.06, 2.0, 0x222222, yaw);
    c.batch.box("wood", bx, baseY + 4.0, bz, 0.12, 0.85, 1.5, 0x2a4a44, yaw);
    c.batch.box("gold", bx, baseY + 4.0, bz, 0.14, 0.6, 1.2, 0xffffff, yaw);
  }

  // Roof by style
  const rStyle = o.roofStyle || "flat";
  if (rStyle === "mansard") {
    const mh = 4.6;
    c.batch.mansardRoof("slate", x, roofDeckY, z, w, mh, d, roofColor, yaw);
    // Walkable top cap platform
    const inset = Math.min(w, d) * 0.16;
    const topW = w - inset * 2 - 0.6, topD = d - inset * 2 - 0.6;
    const capY = roofDeckY + mh - 0.5 + 0.5;
    c.obb({ x, z, w: topW, d: topD, y0: roofDeckY + mh - 1.2, y1: capY, yaw, climbable: true, kind: "platform", surface: "stone" });
    c.roofRecords.push({ x, y: capY, z, w: topW, d: topD });
    // Dormers on front/back
    for (let i = -1; i <= 1; i++) {
      const lx = i * (w * 0.26);
      for (const s of [-1, 1]) {
        const [dx2, dz2] = localToWorld(x, z, lx, s * (d * 0.5 - 0.7), yaw);
        c.batch.box("slate", dx2, roofDeckY + 1.5, dz2, 1.9, 2.1, 2.0, roofColor, yaw);
        c.batch.box("windowGlow", ...xyz3(localToWorld(x, z, lx, s * (d * 0.5 + 0.32), yaw), roofDeckY + 1.5), 1.2, 1.4, 0.1, 0xffffff, yaw);
        c.batch.gableRoof("slate", dx2, roofDeckY + 2.55, dz2, 2.2, 0.9, 2.3, roofColor, yaw + Math.PI / 2, 0.15);
      }
    }
  } else if (rStyle === "gable") {
    const gh = Math.min(w, d) * 0.42;
    c.batch.gableRoof("slate", x, roofDeckY, z, w, gh, d, roofColor, yaw, 0.5);
    // Stepped invisible slope colliders so player can run up gable roof to ridge!
    const stepsN = 8;
    for (let s = 0; s < stepsN; s++) {
      const frac = (s + 0.5) / stepsN; // 0..1 across half-width
      const lx = (w * 0.5) * (1 - frac);
      const ly = roofDeckY + frac * gh;
      for (const side of [-1, 1]) {
        const [sx, sz] = localToWorld(x, z, lx * side, 0, yaw);
        c.obb({ x: sx, z: sz, w: w / stepsN + 0.2, d: d, y0: roofDeckY, y1: ly + 0.3, yaw, climbable: true, kind: "platform", surface: "stone" });
      }
    }
    // Ridge chimney stacks
    for (const cxo of [-w * 0.32, w * 0.32]) {
      const [cx, cz] = localToWorld(x, z, cxo, 0, yaw);
      c.batch.box("brick", cx, roofDeckY + gh + 0.8, cz, 1.2, 2.8, 1.8, wallColor, yaw);
      c.batch.cyl("stone", cx - 0.3, roofDeckY + gh + 2.2, cz, 0.22, 0.26, 0.8, 0x9c5a44, 8);
      c.batch.cyl("stone", cx + 0.3, roofDeckY + gh + 2.2, cz, 0.22, 0.26, 0.8, 0x9c5a44, 8);
    }
    // Walkable ridge cap
    c.obb({ x, z, w: 2.4, d, y0: roofDeckY + gh - 0.4, y1: roofDeckY + gh + 0.4, yaw, climbable: true, kind: "platform", surface: "stone" });
    c.roofRecords.push({ x, y: roofDeckY + gh + 0.4, z, w: 2.4, d });
  } else {
    // Flat or hip
    if (rStyle === "hip") {
      c.batch.hipRoof("slate", x, roofDeckY, z, w, 3.2, d, roofColor, yaw, 0.45);
      const topCap = roofDeckY + 3.2 - 0.3;
      c.obb({ x, z, w: Math.max(3, w * 0.22), d: Math.max(3, d * 0.22), y0: topCap - 1, y1: topCap, yaw, climbable: true, kind: "platform", surface: "stone" });
      c.roofRecords.push({ x, y: topCap, z, w: Math.max(3, w * 0.22), d: Math.max(3, d * 0.22) });
    } else {
      c.batch.box("stone", x, roofDeckY - 0.05, z, w, 0.18, d, 0x7c766d, yaw, 4);
      // Parapet walls around perimeter (vaultable cover, walkable ledges)
      addParapets(c, x, roofDeckY, z, w, d, yaw, trimColor, 0.95);
      // Rooftop stair bulkhead + skylights + water tank
      const [bx, bz] = localToWorld(x, z, -w * 0.25, -d * 0.22, yaw);
      c.batch.box("brick", bx, roofDeckY + 1.3, bz, 3.6, 2.6, 3.2, wallColor, yaw);
      c.batch.box("slate", bx, roofDeckY + 2.68, bz, 3.9, 0.2, 3.5, roofColor, yaw);
      c.obb({ x: bx, z: bz, w: 3.6, d: 3.2, y0: roofDeckY, y1: roofDeckY + 2.75, yaw, climbable: true, kind: "solid", surface: "brick" });
      // Skylights (glowing glass curbs)
      for (let s = 0; s < 2; s++) {
        const [kx, kz] = localToWorld(x, z, w * 0.22, (s - 0.5) * d * 0.35, yaw);
        c.batch.box("darkIron", kx, roofDeckY + 0.3, kz, 2.6, 0.6, 2.2, 0x3a4048, yaw);
        c.batch.box(s === 0 ? "windowDark" : "glass", kx, roofDeckY + 0.62, kz, 2.4, 0.1, 2.0, 0xffffff, yaw);
        for (let m = -1; m <= 1; m++) {
          const [mx2, mz2] = localToWorld(kx, kz, m * 0.8, 0, yaw);
          c.batch.box("darkIron", mx2, roofDeckY + 0.69, mz2, 0.08, 0.06, 2.05, 0x2b3038, yaw);
        }
      }
      // Chimneys
      for (const cxo of [-w * 0.4, w * 0.4]) {
        const [cx, cz] = localToWorld(x, z, cxo, -d * 0.36, yaw);
        c.batch.box("brick", cx, roofDeckY + 1.2, cz, 1.0, 2.4, 1.5, wallColor, yaw);
        c.batch.cyl("stone", cx, roofDeckY + 2.4, cz, 0.2, 0.24, 0.7, 0x9c5a44, 8);
      }
      // Wooden rooftop water tank on taller buildings
      if (o.floors >= 4) {
        const [tx, tz] = localToWorld(x, z, w * 0.26, d * 0.26, yaw);
        for (const [ox, oz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
          const [px, pz] = localToWorld(tx, tz, ox, oz, yaw);
          c.batch.box("wood", px, roofDeckY + 1.2, pz, 0.18, 2.4, 0.18, 0x4a3422, yaw);
        }
        c.batch.cyl("wood", tx, roofDeckY + 2.3, tz, 1.75, 1.75, 2.8, 0x6a4b32, 14);
        c.batch.cone("slate", tx, roofDeckY + 5.1, tz, 1.9, 0.9, roofColor, 14);
        c.obb({ x: tx, z: tz, w: 3.2, d: 3.2, y0: roofDeckY, y1: roofDeckY + 5.1, yaw, climbable: true, kind: "solid", surface: "wood" });
      }
    }
  }

  // Drainpipes at corners (climb visual cue)
  for (const [sx, sz] of [[-1, -1], [1, 1]]) {
    const [px, pz] = localToWorld(x, z, sx * (w * 0.5 - 0.3), sz * (d * 0.5 + 0.18), yaw);
    c.batch.cyl("darkIron", px, baseY, pz, 0.11, 0.11, h, 0x2d3138, 8);
  }

  // Fire escape (ladder rungs + landings up one side to roof — climbable platforms)
  if (o.fireEscape) {
    const fx = w * 0.5 + 0.65;
    for (let f = 0; f < o.floors; f++) {
      const ly = baseY + (f + 1) * fh - 0.3;
      const [lx, lz] = localToWorld(x, z, fx, -d * 0.25, yaw);
      c.batch.box("darkIron", lx, ly, lz, 1.3, 0.08, 3.2, 0x252930, yaw);
      c.obb({ x: lx, z: lz, w: 1.3, d: 3.2, y0: ly - 0.1, y1: ly + 0.04, yaw, climbable: false, kind: "platform", surface: "metal" });
      // diagonal stair steps to next level (oriented with building yaw)
      const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
      const [sx0, sz0] = localToWorld(x, z, fx, -d * 0.25 - 1.3, yaw);
      stairs(c, sx0, ly, sz0, dirX, dirZ, 1.1, (fh - 0.3) / 7, 0.38, 7, "darkIron", 0x2d323b, false);
    }
    // Vertical ladder rail rungs at very top
    const [lx, lz] = localToWorld(x, z, fx, d * 0.12, yaw);
    c.batch.cyl("darkIron", lx - 0.25, baseY, lz, 0.035, 0.035, h + 1.2, 0x22262c, 6);
    c.batch.cyl("darkIron", lx + 0.25, baseY, lz, 0.035, 0.035, h + 1.2, 0x22262c, 6);
  }

  return { x, z, w, d, baseY, topY: roofDeckY, yaw };
}

function xyz3(pair: [number, number], y: number): [number, number, number] {
  return [pair[0], y, pair[1]];
}

export function localToWorld(cx: number, cz: number, lx: number, lz: number, yaw: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}

function pickAwnColor(seed: number): number {
  const list = [0x8b2d35, 0x26544e, 0x2d4468, 0x7a5522, 0x4b2e58, 0x3c6b46];
  return list[Math.abs(seed) % list.length];
}

export function addParapets(c: CityContext, x: number, y: number, z: number, w: number, d: number, yaw: number, color: number, ph = 0.95): void {
  const t = 0.35;
  const put = (lx: number, lz: number, bw: number, bd: number) => {
    const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
    c.batch.box("stone", wx, y + ph * 0.5, wz, bw, ph, bd, color, yaw);
    c.batch.box("stone", wx, y + ph + 0.06, wz, bw + 0.08, 0.12, bd + 0.08, color + 0x080604, yaw);
    c.obb({ x: wx, z: wz, w: bw, d: bd, y0: y, y1: y + ph + 0.12, yaw, climbable: true, kind: "parapet", surface: "stone" });
  };
  put(0, -d * 0.5 + t * 0.5, w, t);
  put(0, d * 0.5 - t * 0.5, w, t);
  put(-w * 0.5 + t * 0.5, 0, t, d - t * 2);
  put(w * 0.5 - t * 0.5, 0, t, d - t * 2);
}

// ---------------------------------------------------------------------------
// Clock tower / viewpoint spire
// ---------------------------------------------------------------------------
export function clockTower(c: CityContext, x: number, z: number, height: number, color = 0x9b8c76): number {
  const baseY = c.gy(x, z);
  // Base shaft solid
  c.batch.boxB("stone", x, baseY - 3, z, 9.5, height - 10, 9.5, color, 0, 3.2);
  c.obb({ x, z, w: 9.5, d: 9.5, y0: baseY - 3, y1: baseY + height - 10, yaw: 0, climbable: true, kind: "solid", surface: "stone" });
  c.mapFootprints.push({ x, z, w: 9.5, d: 9.5, h: height, yaw: 0 });

  // Lancet windows & pilasters on shaft
  for (let f = 1; f < Math.floor((height - 12) / 3.8); f++) {
    const y = baseY + f * 3.8;
    for (const s of [-1, 1]) {
      c.batch.box("windowGlow", x + s * 2.2, y, z + 4.78, 1.1, 2.4, 0.1, 0xffffff);
      c.batch.box("windowGlow", x + s * 2.2, y, z - 4.78, 1.1, 2.4, 0.1, 0xffffff);
      c.batch.box("windowGlow", x + 4.78, y, z + s * 2.2, 0.1, 2.4, 1.1, 0xffffff);
      c.batch.box("windowGlow", x - 4.78, y, z + s * 2.2, 0.1, 2.4, 1.1, 0xffffff);
    }
  }

  // Observation gallery platform at height - 10
  const galY = baseY + height - 10;
  c.batch.boxB("stone", x, galY - 0.6, z, 12.4, 0.6, 12.4, 0xb5a88e);
  c.obb({ x, z, w: 12.4, d: 12.4, y0: galY - 0.6, y1: galY, yaw: 0, climbable: true, kind: "platform", surface: "stone" });
  // Balustrade around gallery
  addParapets(c, x, galY, z, 12.2, 12.2, 0, 0xd0c3a6, 1.0);
  // Corner pinnacles on gallery
  for (const [sx, sz] of [[-5.7, -5.7], [5.7, -5.7], [5.7, 5.7], [-5.7, 5.7]]) {
    c.batch.box("stone", x + sx, galY + 1.8, z + sz, 1.0, 3.6, 1.0, color);
    c.batch.cone("slate", x + sx, galY + 3.6, z + sz, 0.85, 2.4, 0x3c4658, 8);
  }

  // Clock / belfry room above gallery (smaller 7.5x7.5 so gallery rim walkable)
  const belfryY = galY;
  c.batch.boxB("stone", x, belfryY, z, 7.6, 7.5, 7.6, color);
  c.obb({ x, z, w: 7.6, d: 7.6, y0: belfryY, y1: belfryY + 7.5, yaw: 0, climbable: true, kind: "solid", surface: "stone" });
  // Clock faces on 4 sides (cream disc + dark hands)
  for (let k = 0; k < 4; k++) {
    const ang = k * Math.PI * 0.5;
    const nx = Math.sin(ang), nz = Math.cos(ang);
    const fx = x + nx * 3.86, fz = z + nz * 3.86;
    c.batch.cyl("trim", fx, belfryY + 4.2 - 1.35, fz, 1.62, 1.62, 0.12, 0xefe4c6, 28, ang, Math.PI / 2);
    // Brass bezel ring
    const rim = new THREE.TorusGeometry(1.58, 0.065, 8, 32);
    rim.rotateY(ang);
    c.batch.add("gold", rim, fx + nx * 0.08, belfryY + 4.2, fz + nz * 0.08, 0, 0xc89c46, 0, 0, 1);
    // 12 hour ticks in dial plane
    for (let h = 0; h < 12; h++) {
      const ha = (h / 12) * Math.PI * 2;
      const tick = new THREE.BoxGeometry(h % 3 === 0 ? 0.11 : 0.065, h % 3 === 0 ? 0.32 : 0.2, 0.05);
      tick.translate(0, 1.32, 0);
      tick.rotateZ(-ha);
      tick.rotateY(ang);
      c.batch.add("darkIron", tick, fx + nx * 0.09, belfryY + 4.2, fz + nz * 0.09, 0, 0x2a2620, 0, 0, 1);
    }
    // Hands pointing 10:10 (elegant classic clock pose)
    const hourH = new THREE.BoxGeometry(0.11, 0.95, 0.06);
    hourH.translate(0, 0.38, 0); hourH.rotateZ(-0.92); hourH.rotateY(ang);
    c.batch.add("darkIron", hourH, fx + nx * 0.12, belfryY + 4.2, fz + nz * 0.12, 0, 0x1e1b18, 0, 0, 1);
    const minH = new THREE.BoxGeometry(0.08, 1.32, 0.06);
    minH.translate(0, 0.54, 0); minH.rotateZ(1.05); minH.rotateY(ang);
    c.batch.add("darkIron", minH, fx + nx * 0.14, belfryY + 4.2, fz + nz * 0.14, 0, 0x1e1b18, 0, 0, 1);
    c.batch.sphere("gold", fx + nx * 0.16, belfryY + 4.2, fz + nz * 0.16, 0.11, 0.11, 0.11, 0xd8ae4c, 10);
  }
  // Spire on top
  c.batch.hipRoof("slate", x, belfryY + 7.5, z, 9.0, 6.5, 9.0, 0x3a4458, 0, 0.3);
  c.batch.cyl("gold", x, belfryY + 14, z, 0.08, 0.2, 3.2, 0xd8b254, 8);
  c.roofRecords.push({ x, y: galY, z, w: 12.2, d: 12.2 });
  return galY;
}

// ---------------------------------------------------------------------------
// Adobes / Sumerian brick building for Zycron with awning platforms & badgir wind tower
// ---------------------------------------------------------------------------
export interface AdobeOpts {
  x: number; z: number; w: number; d: number; h: number;
  yaw?: number; lapisBand?: boolean; dome?: boolean; badgir?: boolean;
  awning?: boolean; ladder?: boolean; color?: number;
}

export function adobeBuilding(c: CityContext, o: AdobeOpts): { topY: number; baseY: number; w: number; d: number } {
  const { x, z, w, d, h, yaw = 0 } = o;
  const baseY = Math.max(c.gy(x, z), c.gy(x - w * 0.4, z), c.gy(x + w * 0.4, z));
  const color = o.color ?? 0xd6b07e;

  c.batch.boxB("sandstone", x, baseY - 4, z, w, h + 4 + 0.35, d, color, yaw, 3.0);
  const topY = baseY + h + 0.35;
  c.obb({ x, z, w, d, y0: baseY - 4, y1: topY, yaw, climbable: true, kind: "solid", surface: "sand" });
  c.mapFootprints.push({ x, z, w, d, h, yaw });
  c.roofRecords.push({ x, y: topY, z, w, d });

  // Recessed doorway + lintel + wooden beam ends (vigas) around top
  const [dx, dz] = localToWorld(x, z, 0, d * 0.5 + 0.05, yaw);
  c.batch.box("wood", dx, baseY + 1.4, dz, 2.0, 2.8, 0.18, 0x3e2818, yaw);
  c.batch.box("wood", dx, baseY + 2.9, dz, 2.6, 0.22, 0.32, 0x5b3b22, yaw);

  const beamCountX = Math.floor(w / 1.35), beamCountZ = Math.floor(d / 1.35);
  for (let i = 0; i < beamCountX; i++) {
    const lx = -w * 0.5 + (i + 0.5) * (w / beamCountX);
    for (const s of [-1, 1]) {
      const [bx, bz] = localToWorld(x, z, lx, s * (d * 0.5 + 0.3), yaw);
      c.batch.cyl("wood", bx, baseY + h - 0.5, bz, 0.09, 0.09, 0.8, 0x4b311d, 6, 0, Math.PI / 2);
      // fix cylinder orientation: default vertical; pitch pi/2 makes lie along local Z (rotated by yaw)
    }
  }
  for (let i = 0; i < beamCountZ; i++) {
    const lz = -d * 0.5 + (i + 0.5) * (d / beamCountZ);
    for (const s of [-1, 1]) {
      const [bx, bz] = localToWorld(x, z, s * (w * 0.5 + 0.3), lz, yaw);
      c.batch.cyl("wood", bx, baseY + h - 0.5, bz, 0.09, 0.09, 0.8, 0x4b311d, 6, 0, 0, Math.PI / 2);
    }
  }

  // Lapis frieze band for prestigious buildings
  if (o.lapisBand) {
    c.batch.box("lapis", x, baseY + h - 0.9, z, w + 0.12, 0.95, d + 0.12, 0xffffff, yaw, 3.2);
  }
  // Carved windows with mashrabiya lattice bars
  const cols = Math.max(1, Math.floor(w / 4.2));
  for (let i = 0; i < cols; i++) {
    const lx = -w * 0.5 + (i + 0.5) * (w / cols);
    const [wx, wz] = localToWorld(x, z, lx, d * 0.5 + 0.04, yaw);
    c.batch.box("wood", wx, baseY + h * 0.55, wz, 1.35, 1.5, 0.12, 0x4a301d, yaw);
    for (let b = -2; b <= 2; b++) c.batch.box("wood", ...xyz3(localToWorld(x, z, lx + b * 0.24, d * 0.5 + 0.1, yaw), baseY + h * 0.55), 0.04, 1.35, 0.05, 0x2e1d12, yaw);
    c.batch.box("trim", wx, baseY + h * 0.55 + 0.82, wz, 1.6, 0.16, 0.3, 0xe0c495, yaw);
  }

  // Low parapet coping on roof (flat roof run-friendly)
  addParapets(c, x, topY, z, w, d, yaw, 0xc9a472, 0.55);

  // Awning shade cloth on south facade (parkour platform!)
  if (o.awning) {
    const aw = Math.min(w - 1.5, 9);
    const [ax, az] = localToWorld(x, z, 0, d * 0.5 + 1.8, yaw);
    c.batch.box("carpet" + (Math.abs(Math.round(x)) % 4), ax, baseY + 3.3, az, aw, 0.08, 3.6, 0xffffff, yaw);
    // poles
    for (const s of [-1, 1]) {
      const [px, pz] = localToWorld(x, z, s * (aw * 0.48), d * 0.5 + 3.4, yaw);
      c.batch.cyl("wood", px, baseY, pz, 0.06, 0.07, 3.3, 0x6e4a2b, 6);
    }
    c.obb({ x: ax, z: az, w: aw, d: 3.4, y0: baseY + 3.1, y1: baseY + 3.35, yaw, climbable: false, kind: "platform", surface: "carpet" });
    c.leapTargets.push({ x: ax, y: baseY + 3.35, z: az, r: 3.2, kind: "awning" });
  }

  // Dome on some roofs
  if (o.dome) {
    c.batch.cyl("sandstone", x, topY, z, Math.min(w, d) * 0.24, Math.min(w, d) * 0.25, 1.2, color, 16);
    const r = Math.min(w, d) * 0.24;
    const domeGeo = new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    c.batch.add("sandstone", domeGeo, x, topY + 1.2, z, 0, color);
    c.obb({ x, z, w: r * 1.5, d: r * 1.5, y0: topY, y1: topY + 1.2 + r, yaw, climbable: true, kind: "solid", surface: "sand" });
  }

  // Badgir wind-catcher tower
  if (o.badgir) {
    const bx = x - w * 0.22, bz = z - d * 0.2;
    c.batch.boxB("sandstone", bx, topY, bz, 3.6, 7.5, 3.6, color);
    c.obb({ x: bx, z: bz, w: 3.6, d: 3.6, y0: topY, y1: topY + 7.5, yaw, climbable: true, kind: "solid", surface: "sand" });
    for (let k = -1; k <= 1; k++) {
      c.batch.box("darkIron", bx + k * 1.0, topY + 5.5, bz + 1.81, 0.4, 2.8, 0.05, 0x1c1712);
      c.batch.box("darkIron", bx + k * 1.0, topY + 5.5, bz - 1.81, 0.4, 2.8, 0.05, 0x1c1712);
    }
    c.batch.hipRoof("sandstone", bx, topY + 7.5, bz, 4.2, 1.2, 4.2, color, yaw, 0.2);
  }

  // Exterior wooden ladder (visible rungs from ground to roof)
  if (o.ladder) {
    const [lx, lz] = localToWorld(x, z, w * 0.32, d * 0.5 + 0.35, yaw);
    for (const side of [-0.32, 0.32]) {
      const [rx, rz] = localToWorld(lx, lz, side, 0, yaw);
      c.batch.cyl("wood", rx, baseY, rz, 0.045, 0.045, h + 1.6, 0x6b4728, 6);
    }
    for (let y = baseY + 0.4; y < baseY + h + 1; y += 0.38) {
      c.batch.cyl("wood", lx, y, lz, 0.032, 0.032, 0.64, 0x7d5634, 6, 0, 0, Math.PI / 2);
    }
  }

  return { topY, baseY, w, d };
}

// ---------------------------------------------------------------------------
// Enterable hall with door openings, roof skylight, columns & mezzanine stairs
// ---------------------------------------------------------------------------
export interface HallOpts {
  x: number; z: number; w: number; d: number; h: number;
  yaw?: number; wallMat?: string; wallColor?: number; roofColor?: number;
  doors?: ("n" | "s" | "e" | "w")[]; doorW?: number;
  skylight?: number; columns?: boolean; mezzanine?: boolean;
  carpetFloor?: boolean; name?: string;
}

export function enterableHall(c: CityContext, o: HallOpts): { floorY: number; roofY: number } {
  const { x, z, w, d, h, yaw = 0 } = o;
  const baseY = Math.max(c.gy(x, z), c.gy(x - w * 0.45, z), c.gy(x + w * 0.45, z), c.gy(x, z - d * 0.45), c.gy(x, z + d * 0.45));
  const wallMat = o.wallMat || "sandstone";
  const wallColor = o.wallColor ?? 0xd4b07c;
  const doors = o.doors || ["s", "n"];
  const doorW = o.doorW ?? 6.5;
  const doorH = 4.6;
  const wallT = 0.85;
  const floorY = baseY + 0.15;
  const roofY = baseY + h;

  // Floor platform slab (walkable & clean level interior)
  c.batch.boxB("stone", x, baseY - 2.5, z, w + 1, 2.5 + 0.15, d + 1, 0x8d8373, yaw);
  c.obb({ x, z, w: w + 1, d: d + 1, y0: baseY - 3, y1: floorY, yaw, climbable: false, kind: "platform", surface: "stone" });
  if (o.carpetFloor) {
    // Rich carpets on floor (visual thin boxes with carpet material)
    const n = Math.max(1, Math.floor(w / 9));
    for (let i = 0; i < n; i++) {
      const lx = -w * 0.35 + (i / Math.max(1, n - 1)) * w * 0.7 * (n > 1 ? 1 : 0);
      const [rx, rz] = localToWorld(x, z, lx, 0, yaw);
      c.batch.box("carpet" + (i % 4), rx, floorY + 0.025, rz, 5.2, 0.03, d * 0.7, 0xffffff, yaw, 5.2);
    }
  }

  // Build 4 walls with door gaps
  const buildSide = (side: "n" | "s" | "e" | "w") => {
    const isNS = side === "n" || side === "s";
    const span = isNS ? w : d;
    const fixed = side === "n" ? -d * 0.5 : side === "s" ? d * 0.5 : side === "w" ? -w * 0.5 : w * 0.5;
    const hasDoor = doors.includes(side);
    const segs: [number, number][] = hasDoor ? [[-span * 0.5, -doorW * 0.5], [doorW * 0.5, span * 0.5]] : [[-span * 0.5, span * 0.5]];
    for (const [a, b] of segs) {
      const segW = b - a;
      if (segW <= 0.2) continue;
      const mid = (a + b) * 0.5;
      const lx = isNS ? mid : fixed;
      const lz = isNS ? fixed : mid;
      const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
      const bw = isNS ? segW : wallT, bd = isNS ? wallT : segW;
      c.batch.boxB(wallMat, wx, baseY, wz, bw, h, bd, wallColor, yaw);
      c.obb({ x: wx, z: wz, w: bw, d: bd, y0: baseY - 1, y1: roofY + 0.55, yaw, climbable: true, kind: "wall", surface: "sand" });
    }
    if (hasDoor) {
      // Lintel above door (bottom at baseY + doorH)
      const lx = isNS ? 0 : fixed, lz = isNS ? fixed : 0;
      const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
      const lintelH = h - doorH;
      const bw = isNS ? doorW + 0.4 : wallT, bd = isNS ? wallT : doorW + 0.4;
      c.batch.boxB(wallMat, wx, baseY + doorH, wz, bw, lintelH, bd, wallColor, yaw);
      c.obb({ x: wx, z: wz, w: bw, d: bd, y0: baseY + doorH, y1: roofY + 0.55, yaw, climbable: true, kind: "wall", surface: "sand" });
      // Door frame pillars & cornice accent
      for (const s of [-1, 1]) {
        const plx = isNS ? s * (doorW * 0.5 + 0.25) : fixed;
        const plz = isNS ? fixed : s * (doorW * 0.5 + 0.25);
        const [px, pz] = localToWorld(x, z, plx, plz, yaw);
        c.batch.box("trim", px, baseY + doorH * 0.5, pz, isNS ? 0.5 : wallT + 0.3, doorH, isNS ? wallT + 0.3 : 0.5, 0xe4c892, yaw);
      }
    }
    // Exterior top trim band
    const [bx, bz] = localToWorld(x, z, isNS ? 0 : fixed, isNS ? fixed : 0, yaw);
    c.batch.box("trim", bx, roofY - 0.3, bz, isNS ? span + 0.4 : wallT + 0.4, 0.35, isNS ? wallT + 0.4 : span + 0.4, 0xe6cb94, yaw);
  };
  buildSide("n"); buildSide("s"); buildSide("e"); buildSide("w");

  // Roof slabs with central skylight hole
  const sk = o.skylight ?? 8;
  if (sk > 0) {
    const sideD = (d - sk) * 0.5;
    const sideW = (w - sk) * 0.5;
    const slabs: [number, number, number, number][] = [
      [0, -(sk * 0.5 + sideD * 0.5), w, sideD],
      [0, sk * 0.5 + sideD * 0.5, w, sideD],
      [-(sk * 0.5 + sideW * 0.5), 0, sideW, sk],
      [sk * 0.5 + sideW * 0.5, 0, sideW, sk],
    ];
    for (const [lx, lz, bw, bd] of slabs) {
      const [wx, wz] = localToWorld(x, z, lx, lz, yaw);
      c.batch.boxB(o.roofColor ? "slate" : wallMat, wx, roofY, wz, bw, 0.55, bd, o.roofColor || 0xc8a46f, yaw);
      c.obb({ x: wx, z: wz, w: bw, d: bd, y0: roofY, y1: roofY + 0.55, yaw, climbable: true, kind: "platform", surface: "stone" });
      c.roofRecords.push({ x: wx, y: roofY + 0.55, z: wz, w: bw, d: bd });
    }
    // Roof skylight hole inside — player falls onto floor (make interior safe: no fall damage from <15m for players landing inside? handled globally)
  } else {
    c.batch.boxB(o.roofColor ? "slate" : wallMat, x, roofY, z, w, 0.55, d, o.roofColor || 0xc8a46f, yaw);
    c.obb({ x, z, w, d, y0: roofY, y1: roofY + 0.55, yaw, climbable: true, kind: "platform", surface: "stone" });
    c.roofRecords.push({ x, y: roofY + 0.55, z, w, d });
  }

  c.mapFootprints.push({ x, z, w, d, h, yaw });

  // Interior columns with capitals (climbable!)
  if (o.columns) {
    const colsX = Math.max(2, Math.floor(w / 10));
    for (let i = 0; i < colsX; i++) {
      const lx = -w * 0.5 + 5 + i * ((w - 10) / Math.max(1, colsX - 1));
      for (const lz of [-d * 0.25, d * 0.25]) {
        const [cx, cz] = localToWorld(x, z, lx, lz, yaw);
        c.batch.cyl("stone", cx, floorY, cz, 0.55, 0.68, h - 0.5, 0xdfd0b4, 12);
        c.batch.box("trim", cx, floorY + h - 0.7, cz, 1.6, 0.4, 1.6, 0xe8d6a8, yaw);
        c.obb({ x: cx, z: cz, w: 1.15, d: 1.15, y0: floorY, y1: roofY, yaw, climbable: true, kind: "solid", surface: "stone" });
      }
    }
  }

  // Mezzanine loft with stairs along north wall
  if (o.mezzanine) {
    const mezW = w - 4, mezD = 6.5, mezH = 4.4;
    const [mx, mz] = localToWorld(x, z, 0, -d * 0.5 + mezD * 0.5 + 1.2, yaw);
    c.batch.boxB("wood", mx, floorY + mezH - 0.3, mz, mezW, 0.3, mezD, 0x7a5230, yaw);
    c.obb({ x: mx, z: mz, w: mezW, d: mezD, y0: floorY + mezH - 0.3, y1: floorY + mezH, yaw, climbable: false, kind: "platform", surface: "wood" });
    // Support posts
    for (let s = -2; s <= 2; s++) {
      const [px, pz] = localToWorld(x, z, s * mezW * 0.22, -d * 0.5 + mezD + 0.9, yaw);
      c.batch.cyl("wood", px, floorY, pz, 0.16, 0.18, mezH, 0x4b301b, 8);
    }
    // Stairs climbing north from floor up to mezzanine front edge (top meets mezzanine lip)
    const mezEdgeLocalZ = -d * 0.5 + mezD + 1.2;
    const [sx, sz] = localToWorld(x, z, -mezW * 0.36, mezEdgeLocalZ + 13 * 0.52, yaw);
    const dirWorld = [-Math.sin(yaw), -Math.cos(yaw)];
    stairs(c, sx, floorY, sz, dirWorld[0], dirWorld[1], 2.2, mezH / 13, 0.52, 13, "wood", 0x8a5d37, false);
  }

  return { floorY, roofY };
}

// ---------------------------------------------------------------------------
// Props: Hay carts, street lamps, cages, typewriters, viewpoints, bells, trees
// ---------------------------------------------------------------------------
export function hayCart(c: CityContext, x: number, z: number, yaw = 0): void {
  const y = c.gy(x, z);
  // Cart bed & side boards
  c.batch.box("wood", x, y + 0.95, z, 2.3, 0.18, 4.0, 0x6b482b, yaw);
  for (const s of [-1, 1]) {
    const [bx, bz] = localToWorld(x, z, s * 1.12, 0, yaw);
    c.batch.box("wood", bx, y + 1.28, bz, 0.1, 0.6, 4.0, 0x7a5332, yaw);
  }
  // Wheels with spokes resting exactly on ground (radius 0.56 -> center y + 0.56)
  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-1.3, 1.3]) {
      const [wx, wz] = localToWorld(x, z, sx, sz, yaw);
      c.batch.cyl("wood", wx, y + 0.56 - 0.06, wz, 0.56, 0.56, 0.12, 0x4b301c, 14, yaw, 0, Math.PI / 2);
      c.batch.cyl("darkIron", wx, y + 0.56 - 0.07, wz, 0.14, 0.14, 0.14, 0x222222, 8, yaw, 0, Math.PI / 2);
    }
  }
  // Pull shafts sloping gently down to ground
  for (const sx of [-0.78, 0.78]) {
    for (let seg = 0; seg < 4; seg++) {
      const lz = 2.1 + (seg + 0.5) * 0.6;
      const ly = y + 0.82 - (seg + 0.5) * 0.18;
      const [px, pz] = localToWorld(x, z, sx, lz, yaw);
      c.batch.box("wood", px, ly, pz, 0.09, 0.09, 0.66, 0x5b3b22, yaw);
    }
  }
  // Textured straw mound nested inside side boards (low, layered, matte ochre)
  const [hx, hz] = localToWorld(x, z, 0, 0.08, yaw);
  c.batch.sphere("trim", hx, y + 1.3, hz, 1.0, 0.56, 1.78, 0xb28f42, 14);
  for (let k = 0; k < 26; k++) {
    const a = k * 2.399;
    const rr = Math.sqrt((k + 0.5) / 26);
    const [ox, oz] = localToWorld(x, z, Math.cos(a) * rr * 0.88, 0.08 + Math.sin(a) * rr * 1.55, yaw);
    const topH = 0.56 * Math.sqrt(Math.max(0.08, 1 - rr * rr * 0.85));
    c.batch.box("trim", ox, y + 1.3 + topH, oz, 0.07, 0.06, 0.52, k % 3 === 0 ? 0xc8a75c : k % 3 === 1 ? 0x9e7d38 : 0xba994d, yaw + a, 1, 0.95);
  }
  // Low chassis collider only (player stands in hay; no ceiling OBB so you can drop INTO hay!)
  c.obb({ x, z, w: 2.2, d: 3.8, y0: y, y1: y + 0.95, yaw, climbable: false, kind: "platform", surface: "wood" });
  c.hideSpots.push({ x: hx, y: y + 1.05, z: hz, r: 2.6, type: "haycart" });
  c.leapTargets.push({ x: hx, y: y + 1.15, z: hz, r: 3.6, kind: "hay" });
}

export function laundryCart(c: CityContext, x: number, z: number, yaw = 0): void {
  const y = c.gy(x, z);
  c.batch.box("wood", x, y + 0.86, z, 1.96, 0.62, 3.2, 0x8b6844, yaw);
  for (const sz of [-1.2, 1.2]) {
    const [wx, wz] = localToWorld(x, z, 0, sz, yaw);
    c.batch.cyl("darkIron", wx, y + 0.42, wz, 0.035, 0.035, 2.2, 0x2a2d33, 6, 0, 0, Math.PI / 2);
    for (const sx of [-1.1, 1.1]) {
      const [ox, oz] = localToWorld(x, z, sx, sz, yaw);
      c.batch.cyl("wood", ox, y + 0.42 - 0.06, oz, 0.42, 0.42, 0.12, 0x3e2818, 12, yaw, 0, Math.PI / 2);
    }
  }
  for (let k = 0; k < 5; k++) {
    const [lx, lz] = localToWorld(x, z, (k % 2 ? 0.4 : -0.38), (k - 2) * 0.55, yaw);
    c.batch.sphere("clothPlain", lx, y + 1.26, lz, 0.62, 0.42, 0.66, k % 2 ? 0xe6dfd2 : 0xcfd8d4, 10);
  }
  c.hideSpots.push({ x, y: y + 1.0, z, r: 2.2, type: "laundry" });
  c.leapTargets.push({ x, y: y + 1.1, z, r: 3.2, kind: "hay" });
}

export function streetLamp(c: CityContext, x: number, z: number, zycron = false): void {
  const y = c.gy(x, z);
  const poleColor = zycron ? 0x6e4e28 : 0x22262d;
  c.batch.cyl("darkIron", x, y, z, 0.18, 0.26, 0.8, poleColor, 8);
  c.batch.cyl("darkIron", x, y + 0.8, z, 0.08, 0.12, 3.9, poleColor, 8);
  c.batch.box("darkIron", x, y + 4.72, z, 0.7, 0.06, 0.7, poleColor, 0);
  // Glowing lantern core + 4 glass sides + cap
  c.batch.box("lampGlow", x, y + 5.08, z, 0.34, 0.52, 0.34, zycron ? 0xffb457 : 0xffd38e);
  c.batch.cone("darkIron", x, y + 5.35, z, 0.48, 0.45, poleColor, 4, Math.PI / 4);
  c.lamps.push({ x, y: y + 5.08, z, color: zycron ? 0xff9f43 : 0xffca7a, intensity: zycron ? 22 : 20, dist: 24 });
}

export function brazier(c: CityContext, x: number, z: number, blue = false): void {
  const y = c.gy(x, z);
  c.batch.cyl("gold", x, y + 0.9, z, 0.85, 0.45, 0.55, blue ? 0x3a5a7a : 0x9d7030, 10);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    c.batch.cyl("darkIron", x + Math.cos(a) * 0.45, y, z + Math.sin(a) * 0.45, 0.05, 0.07, 0.95, 0x2a231b, 6, 0, 0, 0);
  }
  c.lamps.push({ x, y: y + 1.68, z, color: blue ? 0x58c8ff : 0xff8633, intensity: 26, dist: 26 });
}

export function viewpointPedestal(c: CityContext, id: string, name: string, x: number, y: number, z: number): void {
  // White feather / falcon perch carved posts with fluttering white banner
  c.batch.cyl("stone", x, y, z, 0.7, 0.9, 0.5, 0xe0d4bc, 10);
  c.batch.cyl("wood", x, y + 0.5, z, 0.09, 0.11, 2.8, 0x6b4a2c, 8);
  // Brass falcon silhouette on top (body + wings)
  c.batch.box("gold", x, y + 3.4, z, 0.25, 0.38, 0.2, 0xffffff);
  c.batch.box("gold", x, y + 3.45, z, 1.3, 0.12, 0.3, 0xffffff, 0, 0, 0.22);
  // White cloth banners on two side posts
  for (const s of [-1, 1]) {
    c.batch.cyl("wood", x + s * 1.3, y, z, 0.06, 0.07, 3.2, 0x7a5736, 6);
    c.batch.clothPanel(x + s * 1.3 + 0.35, y + 3.15, z, 0.65, 1.5, 0xf6f0e4, 0);
  }
  // Ring marker
  c.batch.add("lampGlow", new THREE.RingGeometry(1.2, 1.45, 32).rotateX(-Math.PI / 2), x, y + 0.06, z, 0, 0xffe08a);
  c.spot({ id, kind: "viewpoint", world: c.world, x, y, z, label: `同步俯瞰 · ${name}`, radius: 6.5 });
}

export function typewriterAnchor(c: CityContext, id: string, x: number, z: number, label: string): void {
  const y = c.gy(x, z);
  const pb = new PropBuilder();
  // Desk
  pb.box("wood", 0, 0.42, 0, 2.3, 0.08, 1.2, 0x6b472b);
  for (const [lx, lz] of [[-1.05, -0.52], [1.05, -0.52], [-1.05, 0.52], [1.05, 0.52]]) pb.cyl("wood", lx, 0.2, lz, 0.05, 0.06, 0.4, 0x4c311d, 8);
  // Typewriter body (dark enamel + sloped key bed)
  pb.box("darkIron", -0.15, 0.56, 0.05, 0.95, 0.2, 0.65, 0x1c1e22);
  pb.box("darkIron", -0.15, 0.69, -0.18, 0.88, 0.18, 0.28, 0x23262b, -0.4);
  // Platen roller & paper sheet
  pb.cyl("darkIron", -0.15, 0.82, -0.24, 0.08, 0.08, 1.12, 0x151618, 12, 0, 0, Math.PI / 2);
  pb.box("trim", -0.15, 1.05, -0.25, 0.78, 0.46, 0.02, 0xf5eedc, -0.12);
  // 36 individual typewriter keys in staggered rows
  for (let r = 0; r < 4; r++) {
    const cols = r === 3 ? 8 : 10;
    for (let k = 0; k < cols; k++) {
      const kx = -0.52 + k * 0.082 + (r % 2) * 0.03;
      const kz = 0.29 - r * 0.105;
      pb.cyl("trim", kx - 0.15, 0.675 + r * 0.03, kz, 0.032, 0.032, 0.025, 0xf3ead2, 8);
    }
  }
  // Banker's lamp (brass stem + emerald green shade + warm bulb)
  pb.cyl("gold", 0.78, 0.55, -0.25, 0.14, 0.18, 0.05, 0xd6b156, 12);
  pb.cyl("gold", 0.78, 0.58, -0.25, 0.025, 0.025, 0.72, 0xd6b156, 8);
  pb.add("stone", new THREE.CylinderGeometry(0.16, 0.32, 0.26, 14, 1, true), 0.78, 1.3, -0.25, 0, 0, 0, 0x1d7a4c);
  pb.sphereLocal("lampGlow", 0.78, 1.2, -0.25, 0.11, 0xffe2a0);
  // Inkwell & extra manuscript stack
  pb.box("trim", 0.5, 0.5, 0.3, 0.5, 0.1, 0.64, 0xe9dfc4, 0, 0.25, 0);

  const grp = pb.build(PROP_MATS);
  grp.position.set(x, y, z);
  grp.rotation.y = Math.PI; // face desk towards north (player approaches from north)
  c.group.add(grp);
  c.persistentProps.push({ spotId: id, group: grp });
  c.obb({ x, z, w: 2.3, d: 1.2, y0: y, y1: y + 0.85, yaw: 0, climbable: false, kind: "platform", surface: "wood" });
  c.lamps.push({ x: x - 0.7, y: y + 1.5, z, color: 0x8effb5, intensity: 10, dist: 10 });
  c.spot({ id, kind: "typewriter", world: c.world, x, y, z, label, radius: 3.4 });
}

export function loomShrineAnchor(c: CityContext, id: string, x: number, z: number, label: string): void {
  const y = c.gy(x, z);
  const pb = new PropBuilder();
  // Stone stepped platform + carved arch frame with golden warp threads & glowing loom shuttle
  pb.box("sandstone", 0, 0.2, 0, 3.6, 0.4, 2.6, 0xcaa575);
  for (const sx of [-1.4, 1.4]) pb.box("lapis", sx, 1.8, -0.5, 0.55, 3.2, 0.55, 0xffffff);
  pb.box("lapis", 0, 3.5, -0.5, 3.6, 0.45, 0.7, 0xffffff);
  pb.box("gold", 0, 3.85, -0.5, 3.9, 0.18, 0.85, 0xffffff);
  // Golden warp threads hanging inside shrine (shimmering strings)
  for (let i = -6; i <= 6; i++) pb.cyl("gold", i * 0.19, 0.5, -0.45, 0.015, 0.015, 2.9, 0xf6cf65, 6);
  // Loom bench & shuttle
  pb.box("wood", 0, 0.7, 0.3, 2.4, 0.18, 0.85, 0x6c4527);
  pb.box("gold", 0, 0.9, 0.3, 0.85, 0.14, 0.22, 0xffffff);
  // Glowing golden lamp
  pb.sphereLocal("lampGlow", 0, 3.15, -0.45, 0.2, 0xffd275);
  const grp = pb.build(PROP_MATS);
  grp.position.set(x, y, z);
  c.group.add(grp);
  c.persistentProps.push({ spotId: id, group: grp });
  c.obb({ x, z, w: 3.4, d: 2.4, y0: y, y1: y + 0.4, yaw: 0, climbable: false, kind: "platform", surface: "stone" });
  c.lamps.push({ x, y: y + 2.8, z, color: 0xffc768, intensity: 24, dist: 18 });
  c.spot({ id, kind: "loomShrine", world: c.world, x, y, z, label, radius: 3.8 });
}



export function cagePen(c: CityContext, id: string, label: string, x: number, z: number, yaw = 0): void {
  const y = c.gy(x, z);
  const grp = new THREE.Group();
  // Outer stone plinth & back/side bars static; front door hinged in animPart
  const doorPB = new PropBuilder();
  for (let i = -5; i <= 5; i++) doorPB.cyl("darkIron", i * 0.34, 1.2, 0, 0.03, 0.03, 2.3, 0x343840, 6);
  doorPB.box("darkIron", 0, 2.32, 0, 3.8, 0.09, 0.09, 0x343840);
  doorPB.box("darkIron", 0, 0.15, 0, 3.8, 0.09, 0.09, 0x343840);
  doorPB.box("gold", 0, 1.2, 0.08, 0.18, 0.24, 0.08, 0xffffff); // lock
  const doorGroup = doorPB.build(PROP_MATS);
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-1.95, 0.1, 2.0);
  doorGroup.position.set(1.95, 0, 0);
  doorPivot.add(doorGroup);

  // Build static pen without solid roof top: use manual bars
  const pb2 = new PropBuilder();
  pb2.box("stone", 0, 0.1, 0, 4.2, 0.2, 4.2, 0x8e8271);
  for (let i = -6; i <= 6; i++) {
    const t = i * 0.31;
    pb2.cyl("darkIron", t, 1.3, -2.0, 0.03, 0.03, 2.4, 0x30343c, 6); // back
    pb2.cyl("darkIron", -2.0, 1.3, t, 0.03, 0.03, 2.4, 0x30343c, 6); // left
    pb2.cyl("darkIron", 2.0, 1.3, t, 0.03, 0.03, 2.4, 0x30343c, 6); // right
  }
  for (let i = -6; i <= 6; i++) pb2.cyl("darkIron", i * 0.31, 2.5, 0, 0.028, 0.028, 4.0, 0x30343c, 6, Math.PI / 2);
  pb2.box("darkIron", 0, 2.5, -2.0, 4.1, 0.12, 0.12, 0x30343c);
  pb2.box("darkIron", -2.0, 2.5, 0, 0.12, 0.12, 4.1, 0x30343c);
  pb2.box("darkIron", 2.0, 2.5, 0, 0.12, 0.12, 4.1, 0x30343c);

  const staticGrp = pb2.build(PROP_MATS);
  grp.add(staticGrp, doorPivot);
  grp.position.set(x, y, z);
  grp.rotation.y = yaw;
  c.group.add(grp);
  c.persistentProps.push({ spotId: id, group: grp, animPart: doorPivot });
  // Only side/back low colliders (door blocks until freed? Keep cage interior walkable after free)
  c.spot({ id, kind: "cage", world: c.world, x: x + Math.sin(yaw) * 2.4, y, z: z + Math.cos(yaw) * 2.4, label, radius: 3.6 });
}

export function bellPost(c: CityContext, id: string, x: number, z: number, label: string): void {
  const y = c.gy(x, z);
  const grp = new THREE.Group();
  const pb = new PropBuilder();
  pb.box("wood", -1.0, 1.8, 0, 0.22, 3.6, 0.22, 0x5b3b22);
  pb.box("wood", 1.0, 1.8, 0, 0.22, 3.6, 0.22, 0x5b3b22);
  pb.box("wood", 0, 3.65, 0, 2.6, 0.24, 0.32, 0x5b3b22);
  pb.hipTop("slate", 0, 3.85, 0);
  const staticG = pb.build(PROP_MATS);
  grp.add(staticG);

  // Hanging bell (lathe) on pivot
  const bellPts = [new THREE.Vector2(0.0, 0.55), new THREE.Vector2(0.22, 0.5), new THREE.Vector2(0.38, 0.3), new THREE.Vector2(0.5, 0.05), new THREE.Vector2(0.56, 0.0), new THREE.Vector2(0.48, 0.0), new THREE.Vector2(0.3, 0.2)];
  const bellGeo = new THREE.LatheGeometry(bellPts, 18);
  const bellMesh = new THREE.Mesh(bellGeo, PROP_MATS.gold || new THREE.MeshStandardMaterial({ color: 0xd4a844, metalness: 0.85, roughness: 0.3 }));
  bellMesh.castShadow = true;
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, 2.85, 0);
  bellMesh.position.y = -0.55;
  bellPivot.add(bellMesh);
  // Pull rope down to y=0.6
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 6), new THREE.MeshStandardMaterial({ color: 0xb8a07a, roughness: 0.9 }));
  rope.position.set(0.3, -1.65, 0);
  bellPivot.add(rope);
  grp.add(bellPivot);

  grp.position.set(x, y, z);
  c.group.add(grp);
  c.persistentProps.push({ spotId: id, group: grp, animPart: bellPivot });
  c.obb({ x: x - 1, z, w: 0.3, d: 0.3, y0: y, y1: y + 3.6, yaw: 0, climbable: true, kind: "prop", surface: "wood" });
  c.obb({ x: x + 1, z, w: 0.3, d: 0.3, y0: y, y1: y + 3.6, yaw: 0, climbable: true, kind: "prop", surface: "wood" });
  c.spot({ id, kind: "bell", world: c.world, x, y, z, label, radius: 3.6 });
}



export function oakTree(c: CityContext, x: number, z: number, scale = 1, autumn = true, makeObstacle = true): void {
  const y = c.gy(x, z);
  c.batch.cyl("wood", x, y, z, 0.18 * scale, 0.32 * scale, 3.6 * scale, 0x4b3422, 8);
  const colors = autumn ? [0x8a6d2b, 0xa37b2e, 0x6f7634, 0xb05e2a] : [0x3f6834, 0x4d783c, 0x35582c];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + x;
    const r = 1.2 * scale;
    const cy = y + (4.3 + (k % 2) * 0.9) * scale;
    c.batch.sphere("foliage", x + Math.cos(a) * r, cy, z + Math.sin(a) * r, 2.2 * scale, 1.7 * scale, 2.2 * scale, colors[k % colors.length], 9);
  }
  c.batch.sphere("foliage", x, y + 5.6 * scale, z, 2.4 * scale, 2.0 * scale, 2.4 * scale, colors[0], 9);
  if (makeObstacle) c.obb({ x, z, w: 0.7 * scale, d: 0.7 * scale, y0: y, y1: y + 3.6 * scale, yaw: 0, climbable: true, kind: "prop", surface: "wood", blocksSight: false });
}

export function pineTree(c: CityContext, x: number, z: number, scale = 1): void {
  const y = c.gy(x, z);
  c.batch.cyl("wood", x, y, z, 0.15 * scale, 0.26 * scale, 3.2 * scale, 0x3c291c, 7);
  c.batch.cone("foliage", x, y + 1.8 * scale, z, 2.3 * scale, 4.2 * scale, 0x29452f, 9);
  c.batch.cone("foliage", x, y + 4.0 * scale, z, 1.85 * scale, 3.8 * scale, 0x2f5137, 9);
  c.batch.cone("foliage", x, y + 6.0 * scale, z, 1.25 * scale, 3.2 * scale, 0x365d3e, 8);
  c.obb({ x, z, w: 0.6 * scale, d: 0.6 * scale, y0: y, y1: y + 3 * scale, yaw: 0, climbable: false, kind: "prop", surface: "wood", blocksSight: false });
}

export function palmTree(c: CityContext, x: number, z: number, scale = 1): void {
  const y = c.gy(x, z);
  for (let s = 0; s < 5; s++) {
    const off = Math.sin(s * 0.28) * 0.6 * scale;
    c.batch.cyl("wood", x + off, y + s * 1.2 * scale, z, 0.19 * scale, 0.24 * scale, 1.25 * scale, 0x735236, 7);
  }
  const topY = y + 6.0 * scale;
  const topX = x + Math.sin(1.4) * 0.6 * scale;
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * Math.PI * 2;
    const fx = topX + Math.cos(a) * 1.6 * scale, fz = z + Math.sin(a) * 1.6 * scale;
    c.batch.box("foliage", fx, topY - 0.4 * scale, fz, 0.65 * scale, 0.08 * scale, 3.6 * scale, f % 2 ? 0x4e7a3a : 0x3d6830, Math.PI / 2 - a, 0, 0.35);
  }
  c.obb({ x, z, w: 0.55 * scale, d: 0.55 * scale, y0: y, y1: y + 4 * scale, yaw: 0, climbable: true, kind: "prop", surface: "wood", blocksSight: false });
}

export function tallGrass(c: CityContext, x: number, z: number, r: number): void {
  c.grassPatches.push({ x, z, r });
  // Small tufts of golden-green grass blades (instanced style via merged boxes)
  for (let i = 0; i < 28; i++) {
    const a = (i * 2.399) % (Math.PI * 2);
    const rr = Math.sqrt((i + 0.5) / 28) * r;
    const gx = x + Math.cos(a) * rr, gz = z + Math.sin(a) * rr;
    const gy = c.gy(gx, gz);
    for (let b = 0; b < 3; b++) {
      const ba = a + b * 2.1;
      c.batch.cone("foliage", gx + Math.cos(ba) * 0.14, gy, gz + Math.sin(ba) * 0.14, 0.1, 0.55 + ((i + b) % 4) * 0.12, (i + b) % 3 === 0 ? 0x4e6836 : (i + b) % 3 === 1 ? 0x5d7a3d : 0x6c8648, 4, ba);
    }
  }
}
