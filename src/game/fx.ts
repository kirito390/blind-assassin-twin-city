import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

interface Particle {
  active: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
  size: number; grow: number;
  gravity: number;
  drag: number;
  r: number; g: number; b: number;
  rot: number; vr: number;
}

interface SmokeZone {
  x: number; y: number; z: number;
  r: number; life: number; maxLife: number;
  emitAcc: number;
}

interface SlashArc {
  mesh: THREE.Mesh;
  life: number; maxLife: number;
  baseScale: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function makeHumanoidSilhouetteGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    const ng = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(ng.attributes)) if (k !== "position") ng.deleteAttribute(k);
    ng.computeVertexNormals();
    parts.push(ng);
  };
  add(new THREE.BoxGeometry(0.48, 0.66, 0.28), 0, 1.12, 0);
  add(new THREE.SphereGeometry(0.14, 8, 6), 0, 1.6, 0);
  add(new THREE.BoxGeometry(0.16, 0.8, 0.18), -0.12, 0.4, 0);
  add(new THREE.BoxGeometry(0.16, 0.8, 0.18), 0.12, 0.4, 0);
  add(new THREE.BoxGeometry(0.13, 0.62, 0.16), -0.32, 1.1, 0);
  add(new THREE.BoxGeometry(0.13, 0.62, 0.16), 0.32, 1.1, 0);
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

function makeSoftDotTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export class FxManager {
  private scene: THREE.Scene;
  private poolAdd: Particle[] = [];
  private poolSmoke: Particle[] = [];
  private meshAdd: THREE.InstancedMesh;
  private meshSmoke: THREE.InstancedMesh;
  private smokeZones: SmokeZone[] = [];

  private slashes: SlashArc[] = [];
  private rings: { mesh: THREE.Mesh; life: number; maxLife: number; startR: number; endR: number }[] = [];

  // Sonar / Eagle sense through-wall silhouettes (2 draw calls, depthTest false)
  private senseHuman: THREE.InstancedMesh;
  private senseItem: THREE.InstancedMesh;

  // Projectiles instanced mesh
  private projMesh: THREE.InstancedMesh;

  // Weather: Earth rain streaks (instanced) & Zycron embers/motes (points)
  private rainMesh: THREE.InstancedMesh;
  private rainDrops: { x: number; y: number; z: number; spd: number }[] = [];
  private motePoints: THREE.Points;
  private motePos: Float32Array;
  private moteSeeds: Float32Array;
  activeWorld = 0;
  particleScale = 1.0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    const makePool = (n: number, additive: boolean) => {
      const geo = additive ? new THREE.BoxGeometry(1, 1, 1) : new THREE.SphereGeometry(0.5, 7, 5);
      const mat = additive
        ? new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
        : new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.24, depthWrite: false });
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      for (let i = 0; i < n; i++) mesh.setColorAt(i, _c.setHex(0xffffff));
      mesh.count = 0;
      this.scene.add(mesh);
      const arr: Particle[] = Array.from({ length: n }, () => ({
        active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1,
        size: 0.1, grow: 0, gravity: 0, drag: 0, r: 1, g: 1, b: 1, rot: 0, vr: 0,
      }));
      return { mesh, arr };
    };

    const pa = makePool(720, true);
    this.meshAdd = pa.mesh; this.poolAdd = pa.arr;
    const ps = makePool(620, false);
    this.meshSmoke = ps.mesh; this.poolSmoke = ps.arr;

    // Slash arc meshes (pool of 8)
    const slashGeo = new THREE.RingGeometry(0.85, 1.5, 24, 1, -0.9, 1.8);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(slashGeo, new THREE.MeshBasicMaterial({ color: 0xffe4a8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false;
      m.renderOrder = 20;
      this.scene.add(m);
      this.slashes.push({ mesh: m, life: 0, maxLife: 0.22, baseScale: 1 });
    }

    // Expanding ring pool (sonar, parry shockwave, sync wave)
    const ringGeo = new THREE.RingGeometry(0.88, 1.0, 56);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd56a, transparent: true, opacity: 0.75, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false;
      this.scene.add(m);
      this.rings.push({ mesh: m, life: 0, maxLife: 1, startR: 1, endR: 20 });
    }

    // Through-wall sense silhouettes
    const senseMatH = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    this.senseHuman = new THREE.InstancedMesh(makeHumanoidSilhouetteGeo(), senseMatH, 220);
    this.senseHuman.renderOrder = 999;
    this.senseHuman.frustumCulled = false;
    for (let i = 0; i < 220; i++) this.senseHuman.setColorAt(i, _c.setHex(0xffffff));
    this.senseHuman.count = 0;
    this.scene.add(this.senseHuman);

    const senseMatI = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    this.senseItem = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.55), senseMatI, 220);
    this.senseItem.renderOrder = 999;
    this.senseItem.frustumCulled = false;
    for (let i = 0; i < 220; i++) this.senseItem.setColorAt(i, _c.setHex(0xffffff));
    this.senseItem.count = 0;
    this.scene.add(this.senseItem);

    // Projectiles
    const projGeo = new THREE.ConeGeometry(0.055, 0.46, 6);
    projGeo.rotateX(Math.PI / 2);
    this.projMesh = new THREE.InstancedMesh(projGeo, new THREE.MeshBasicMaterial({ color: 0xffe7b0 }), 80);
    this.projMesh.frustumCulled = false;
    this.projMesh.count = 0;
    this.scene.add(this.projMesh);

    // Rain (Earth): slanted thin streaks
    const rainGeo = new THREE.BoxGeometry(0.018, 0.95, 0.018);
    this.rainMesh = new THREE.InstancedMesh(rainGeo, new THREE.MeshBasicMaterial({ color: 0xa9bfd4, transparent: true, opacity: 0.34, depthWrite: false }), 850);
    this.rainMesh.frustumCulled = false;
    for (let i = 0; i < 850; i++) {
      this.rainDrops.push({ x: (Math.random() - 0.5) * 56, y: Math.random() * 32, z: (Math.random() - 0.5) * 56, spd: 22 + Math.random() * 8 });
      this.rainMesh.setColorAt(i, _c.setHex(0xa9bfd4));
    }
    this.scene.add(this.rainMesh);

    // Zycron golden dust & purple ember motes
    const mCount = 700;
    this.motePos = new Float32Array(mCount * 3);
    this.moteSeeds = new Float32Array(mCount);
    const mCols = new Float32Array(mCount * 3);
    for (let i = 0; i < mCount; i++) {
      this.motePos[i * 3] = (Math.random() - 0.5) * 70;
      this.motePos[i * 3 + 1] = Math.random() * 28;
      this.motePos[i * 3 + 2] = (Math.random() - 0.5) * 70;
      this.moteSeeds[i] = Math.random() * 100;
      const gold = i % 3 !== 0;
      _c.setHex(gold ? 0xffd27a : 0xc98aff);
      mCols[i * 3] = _c.r; mCols[i * 3 + 1] = _c.g; mCols[i * 3 + 2] = _c.b;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute("position", new THREE.BufferAttribute(this.motePos, 3));
    mGeo.setAttribute("color", new THREE.BufferAttribute(mCols, 3));
    this.motePoints = new THREE.Points(mGeo, new THREE.PointsMaterial({ size: 0.2, map: makeSoftDotTexture(), vertexColors: true, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.motePoints.frustumCulled = false;
    this.scene.add(this.motePoints);
  }

  private allocParticle(pool: Particle[]): Particle | null {
    for (let i = 0; i < pool.length; i++) if (!pool[i].active) return pool[i];
    return null;
  }

  burst(x: number, y: number, z: number, opts: {
    count?: number; color?: number; color2?: number; speed?: number; up?: number;
    life?: number; size?: number; grow?: number; gravity?: number; smoke?: boolean; spread?: number;
  } = {}): void {
    const count = Math.max(1, Math.round((opts.count ?? 14) * this.particleScale));
    const spd = opts.speed ?? 4.5, up = opts.up ?? 2.5, life = opts.life ?? 0.75;
    const size = opts.size ?? 0.12, grow = opts.grow ?? 0;
    const grav = opts.gravity ?? 9, spread = opts.spread ?? 0.3;
    const c1 = new THREE.Color(opts.color ?? 0xffcc66);
    const c2 = new THREE.Color(opts.color2 ?? opts.color ?? 0xff8833);
    for (let i = 0; i < count; i++) {
      const p = this.allocParticle(opts.smoke ? this.poolSmoke : this.poolAdd);
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      const v = spd * (0.35 + Math.random() * 0.85);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * spread;
      p.y = y + (Math.random() - 0.5) * spread;
      p.z = z + (Math.random() - 0.5) * spread;
      p.vx = Math.cos(a) * v;
      p.vz = Math.sin(a) * v;
      p.vy = up * (0.4 + Math.random() * 0.9);
      p.life = p.maxLife = life * (0.65 + Math.random() * 0.6);
      p.size = size * (0.7 + Math.random() * 0.7);
      p.grow = grow;
      p.gravity = grav;
      p.drag = opts.smoke ? 1.8 : 1.2;
      p.r = c1.r + (c2.r - c1.r) * Math.random();
      p.g = c1.g + (c2.g - c1.g) * Math.random();
      p.b = c1.b + (c2.b - c1.b) * Math.random();
      p.rot = Math.random() * 6.28;
      p.vr = (Math.random() - 0.5) * 6;
    }
  }

  slash(x: number, y: number, z: number, yaw: number, color = 0xffe4a8, scale = 1): void {
    const s = this.slashes.find((it) => it.life <= 0) || this.slashes[0];
    s.life = s.maxLife = 0.22;
    s.baseScale = scale;
    s.mesh.visible = true;
    s.mesh.position.set(x + Math.sin(yaw) * 0.7, y + 1.15, z + Math.cos(yaw) * 0.7);
    s.mesh.rotation.set(0.25, yaw + Math.PI * 0.5, -0.5, "YXZ");
    (s.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    s.mesh.scale.setScalar(scale);
  }

  ring(x: number, y: number, z: number, endR: number, duration = 1.2, color = 0xffd56a, startR = 0.6): void {
    const r = this.rings.find((it) => it.life <= 0) || this.rings[0];
    r.life = r.maxLife = duration;
    r.startR = startR;
    r.endR = endR;
    r.mesh.position.set(x, y + 0.15, z);
    r.mesh.visible = true;
    (r.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    r.mesh.scale.setScalar(startR);
  }

  smokeScreen(x: number, y: number, z: number, radius = 6.5, duration = 8.5): void {
    this.smokeZones.push({ x, y, z, r: radius, life: duration, maxLife: duration, emitAcc: 0 });
    this.ring(x, y, z, radius, 0.7, 0x9fb4c8);
    // Immediate dense smoke puffs so smoke screen is instant & visible
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2, rr = Math.random() * radius * 0.8;
      const p = this.allocParticle(this.poolSmoke);
      if (!p) break;
      p.active = true;
      p.x = x + Math.cos(a) * rr; p.y = y + 0.5 + Math.random() * 2.2; p.z = z + Math.sin(a) * rr;
      p.vx = Math.cos(a) * 1.2; p.vz = Math.sin(a) * 1.2; p.vy = 0.4 + Math.random() * 0.6;
      p.life = p.maxLife = duration * (0.6 + Math.random() * 0.4);
      p.size = 2.4 + Math.random() * 1.6; p.grow = 0.35; p.gravity = -0.05; p.drag = 1.5;
      p.r = 0.22; p.g = 0.23; p.b = 0.27; p.rot = 0; p.vr = 0.4;
    }
  }

  isInSmoke(x: number, z: number, y?: number): boolean {
    for (const s of this.smokeZones) {
      if (Math.hypot(s.x - x, s.z - z) < s.r) {
        if (y === undefined || Math.abs(s.y - y) < 6) return true;
      }
    }
    return false;
  }

  /** Write through-wall sense silhouettes */
  updateSense(active: boolean, humanTargets: { x: number; y: number; z: number; color: number }[], itemTargets: { x: number; y: number; z: number; color: number }[], time: number): void {
    if (!active) {
      this.senseHuman.count = 0;
      this.senseItem.count = 0;
      return;
    }
    const nh = Math.min(humanTargets.length, 220);
    for (let i = 0; i < nh; i++) {
      const t = humanTargets[i];
      _p.set(t.x, t.y, t.z);
      _q.identity();
      const pulse = 1.05 + Math.sin(time * 6 + i) * 0.08;
      _s.set(pulse, pulse, pulse);
      _m.compose(_p, _q, _s);
      this.senseHuman.setMatrixAt(i, _m);
      this.senseHuman.setColorAt(i, _c.setHex(t.color));
    }
    this.senseHuman.count = nh;
    this.senseHuman.instanceMatrix.needsUpdate = true;
    if (this.senseHuman.instanceColor) this.senseHuman.instanceColor.needsUpdate = true;

    const ni = Math.min(itemTargets.length, 220);
    for (let i = 0; i < ni; i++) {
      const t = itemTargets[i];
      _p.set(t.x, t.y + 1.4 + Math.sin(time * 2.5 + i) * 0.25, t.z);
      _e.set(0, time * 1.8 + i, 0);
      _q.setFromEuler(_e);
      _s.set(1, 1.35, 1);
      _m.compose(_p, _q, _s);
      this.senseItem.setMatrixAt(i, _m);
      this.senseItem.setColorAt(i, _c.setHex(t.color));
    }
    this.senseItem.count = ni;
    this.senseItem.instanceMatrix.needsUpdate = true;
    if (this.senseItem.instanceColor) this.senseItem.instanceColor.needsUpdate = true;
  }

  updateProjectiles(list: { x: number; y: number; z: number; vx: number; vy: number; vz: number; color?: number }[]): void {
    const n = Math.min(80, list.length);
    for (let i = 0; i < n; i++) {
      const p = list[i];
      _p.set(p.x, p.y, p.z);
      _p.x -= 0; // orientation along velocity
      const yaw = Math.atan2(p.vx, p.vz);
      const pitch = -Math.atan2(p.vy, Math.hypot(p.vx, p.vz));
      _e.set(pitch, yaw, 0, "YXZ");
      _q.setFromEuler(_e);
      _s.set(1, 1, 1);
      _m.compose(_p, _q, _s);
      this.projMesh.setMatrixAt(i, _m);
      this.projMesh.setColorAt(i, _c.setHex(p.color ?? 0xffe7b0));
    }
    this.projMesh.count = n;
    this.projMesh.instanceMatrix.needsUpdate = true;
    if (this.projMesh.instanceColor) this.projMesh.instanceColor.needsUpdate = true;
  }

  update(dt: number, time: number, px: number, py: number, pz: number): void {
    // Smoke emitters
    for (let i = this.smokeZones.length - 1; i >= 0; i--) {
      const s = this.smokeZones[i];
      s.life -= dt;
      s.emitAcc += dt;
      while (s.emitAcc > 0.08) {
        s.emitAcc -= 0.08;
        const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * s.r * 0.9;
        const p = this.allocParticle(this.poolSmoke);
        if (p) {
          p.active = true;
          p.x = s.x + Math.cos(a) * rr; p.y = s.y + 0.4 + Math.random() * 1.5; p.z = s.z + Math.sin(a) * rr;
          p.vx = (Math.random() - 0.5) * 0.6; p.vz = (Math.random() - 0.5) * 0.6; p.vy = 0.3;
          p.life = p.maxLife = 2.6; p.size = 2.0 + Math.random(); p.grow = 0.6; p.gravity = -0.02; p.drag = 1.5;
          p.r = 0.2; p.g = 0.21; p.b = 0.25; p.rot = 0; p.vr = 0.3;
        }
      }
      if (s.life <= 0) this.smokeZones.splice(i, 1);
    }

    const updatePool = (pool: Particle[], mesh: THREE.InstancedMesh, isSmoke: boolean) => {
      let n = 0;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) { p.active = false; continue; }
        const drag = Math.max(0, 1 - p.drag * dt);
        p.vx *= drag; p.vz *= drag;
        p.vy = p.vy * drag - p.gravity * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rot += p.vr * dt;
        const t = p.life / p.maxLife;
        const s = Math.max(0.02, p.size * (1 + (1 - t) * p.grow * 2) * (isSmoke ? Math.min(1, t * 2.5) : Math.min(1, t * 2)));
        _p.set(p.x, p.y, p.z);
        _e.set(isSmoke ? p.rot * 0.3 : p.rot, p.rot, isSmoke ? 0 : p.rot * 0.7);
        _q.setFromEuler(_e);
        _s.set(s, isSmoke ? s * 0.85 : s, s);
        _m.compose(_p, _q, _s);
        mesh.setMatrixAt(n, _m);
        mesh.setColorAt(n, _c.setRGB(p.r, p.g, p.b));
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    updatePool(this.poolAdd, this.meshAdd, false);
    updatePool(this.poolSmoke, this.meshSmoke, true);

    for (const s of this.slashes) {
      if (s.life <= 0) { s.mesh.visible = false; continue; }
      s.life -= dt;
      const t = 1 - s.life / s.maxLife;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      s.mesh.scale.setScalar(s.baseScale * (0.8 + t * 0.65));
      s.mesh.rotation.z -= dt * 9;
      if (s.life <= 0) s.mesh.visible = false;
    }

    for (const r of this.rings) {
      if (r.life <= 0) { r.mesh.visible = false; continue; }
      r.life -= dt;
      const t = 1 - Math.max(0, r.life) / r.maxLife;
      const rad = r.startR + (r.endR - r.startR) * (1 - Math.pow(1 - t, 2));
      r.mesh.scale.set(rad, 1, rad);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.78;
      if (r.life <= 0) r.mesh.visible = false;
    }

    // Weather around player
    if (this.activeWorld === 0) {
      this.rainMesh.visible = true;
      this.motePoints.visible = false;
      const n = Math.floor(850 * Math.min(1, this.particleScale));
      for (let i = 0; i < 850; i++) {
        if (i >= n) {
          _m.makeScale(0, 0, 0);
          this.rainMesh.setMatrixAt(i, _m);
          continue;
        }
        const d = this.rainDrops[i];
        d.y -= d.spd * dt;
        d.x -= 3.5 * dt; // wind slant
        if (d.y < -4) { d.y += 34; d.x = (Math.random() - 0.5) * 56; d.z = (Math.random() - 0.5) * 56; }
        if (d.x < -28) d.x += 56;
        _p.set(px + d.x, py + d.y, pz + d.z);
        _e.set(0, 0, 0.14);
        _q.setFromEuler(_e);
        _s.set(1, 1, 1);
        _m.compose(_p, _q, _s);
        this.rainMesh.setMatrixAt(i, _m);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.rainMesh.visible = false;
      this.motePoints.visible = true;
      const pos = this.motePos;
      for (let i = 0; i < this.moteSeeds.length; i++) {
        const seed = this.moteSeeds[i];
        pos[i * 3] += Math.sin(time * 0.6 + seed) * 0.9 * dt + 0.35 * dt;
        pos[i * 3 + 1] += (0.35 + (i % 5) * 0.12) * dt;
        pos[i * 3 + 2] += Math.cos(time * 0.5 + seed) * 0.7 * dt;
        // Wrap around player
        let dx = pos[i * 3] - px, dy = pos[i * 3 + 1] - py, dz = pos[i * 3 + 2] - pz;
        if (dx > 35) pos[i * 3] -= 70; else if (dx < -35) pos[i * 3] += 70;
        if (dz > 35) pos[i * 3 + 2] -= 70; else if (dz < -35) pos[i * 3 + 2] += 70;
        if (dy > 28) pos[i * 3 + 1] -= 28; else if (dy < -4) pos[i * 3 + 1] += 28;
      }
      (this.motePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  dispose(): void {
    for (const m of [this.meshAdd, this.meshSmoke, this.senseHuman, this.senseItem, this.projMesh, this.rainMesh]) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
    for (const s of this.slashes) { this.scene.remove(s.mesh); (s.mesh.material as THREE.Material).dispose(); }
    for (const r of this.rings) { this.scene.remove(r.mesh); (r.mesh.material as THREE.Material).dispose(); }
    this.scene.remove(this.motePoints);
    this.motePoints.geometry.dispose();
    (this.motePoints.material as THREE.Material).dispose();
  }
}
