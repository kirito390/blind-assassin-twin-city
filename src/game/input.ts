const KEYMAP: Record<string, ["moveX" | "moveZ", 1 | -1]> = {
  KeyW: ["moveZ", 1], ArrowUp: ["moveZ", 1],
  KeyS: ["moveZ", -1], ArrowDown: ["moveZ", -1],
  KeyA: ["moveX", -1], ArrowLeft: ["moveX", -1],
  KeyD: ["moveX", 1], ArrowRight: ["moveX", 1],
};

/**
 * Input mapping contract:
 * - W: moveZ = +1 (forward). With default camera yaw = 0, forward is -Z.
 * - D: moveX = +1 (right, +X at yaw = 0).
 * - Mouse drag (left or right button) rotates camera (right drag -> yaw decreases).
 * - Left click (down+up without drag, <420ms) => action "MouseLeft" (attack / tool).
 * - Right click (down+up without drag, <260ms) => action "Parry" (guard / counter).
 * - Clicking UI inside #ui-overlay never triggers game mouse actions.
 */
export class Input {
  moveX = 0;
  moveZ = 0;
  yawDelta = 0;
  pitchDelta = 0;
  wheelDelta = 0;
  sensitivity = 1;
  invertY = false;
  enabled = true;

  readonly actions = new Set<string>();
  private held = new Set<string>();
  private ignoredUntilRelease = new Set<string>();
  private virtualHeld = new Set<string>();
  private vx = 0;
  private vz = 0;

  private leftDown = false;
  private rightDown = false;
  private leftT = 0;
  private rightT = 0;
  private leftStart = { x: 0, y: 0 };
  private rightStart = { x: 0, y: 0 };
  private leftDrag = false;
  private rightDrag = false;
  private last = { x: 0, y: 0 };
  private pointerLocked = false;
  private unsubscribe: Array<() => void> = [];

  constructor(private target: HTMLElement = document.body) {
    const on = <E extends Event>(el: Window | Document | HTMLElement, type: string, fn: (e: E) => void, opts?: AddEventListenerOptions) => {
      const h = fn as EventListener;
      el.addEventListener(type, h, opts);
      this.unsubscribe.push(() => el.removeEventListener(type, h, opts));
    };

    on<KeyboardEvent>(window, "keydown", (e) => {
      if (!this.enabled) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && (t as HTMLInputElement).type === "text"))) return;
      if (["Space", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        if (this.ignoredUntilRelease.has(e.code)) return;
        this.held.add(e.code);
        this.actions.add(e.code);
        this.recompute();
      }
    });
    on<KeyboardEvent>(window, "keyup", (e) => {
      this.ignoredUntilRelease.delete(e.code);
      this.held.delete(e.code);
      this.recompute();
    });
    on(window, "blur", () => this.resetAll());
    on(document, "visibilitychange", () => { if (document.hidden) this.resetAll(); });
    on(document, "pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === this.target;
    });

    on<MouseEvent>(window, "mousedown", (e) => {
      if (!this.enabled) return;
      const el = e.target as HTMLElement | null;
      if (!this.pointerLocked && el && el !== this.target) {
        if (el.closest("#ui-overlay") && !el.closest("[data-game-mouse]")) {
          this.leftDown = this.rightDown = false;
          return;
        }
        if (el.closest("button, input, label, a, canvas.map-canvas")) return;
      }
      if (e.button === 0) { this.leftDown = true; this.leftDrag = false; this.leftT = performance.now(); this.leftStart = { x: e.clientX, y: e.clientY }; }
      if (e.button === 2) { this.rightDown = true; this.rightDrag = false; this.rightT = performance.now(); this.rightStart = { x: e.clientX, y: e.clientY }; }
      this.last = { x: e.clientX, y: e.clientY };
    });

    on<MouseEvent>(window, "mouseup", (e) => {
      if (e.button === 0 && this.leftDown) {
        this.leftDown = false;
        const dt = performance.now() - this.leftT;
        const dist = Math.hypot(e.clientX - this.leftStart.x, e.clientY - this.leftStart.y);
        if (!this.leftDrag && dist < 8 && dt < 420) this.actions.add("MouseLeft");
      }
      if (e.button === 2 && this.rightDown) {
        this.rightDown = false;
        const dt = performance.now() - this.rightT;
        const dist = Math.hypot(e.clientX - this.rightStart.x, e.clientY - this.rightStart.y);
        if (!this.rightDrag && dist < 10 && dt < 260) this.actions.add("Parry");
      }
    });

    on<MouseEvent>(window, "mousemove", (e) => {
      if (!this.enabled) return;
      let dx = 0, dy = 0;
      if (this.pointerLocked) {
        dx = e.movementX;
        dy = e.movementY;
      } else if (this.leftDown || this.rightDown) {
        dx = e.clientX - this.last.x;
        dy = e.clientY - this.last.y;
        if (Math.abs(e.clientX - this.leftStart.x) + Math.abs(e.clientY - this.leftStart.y) > 10) this.leftDrag = true;
        if (Math.abs(e.clientX - this.rightStart.x) + Math.abs(e.clientY - this.rightStart.y) > 10) this.rightDrag = true;
      } else {
        this.last = { x: e.clientX, y: e.clientY };
        return;
      }
      this.last = { x: e.clientX, y: e.clientY };
      const s = this.sensitivity;
      this.yawDelta -= dx * 0.0025 * s;
      this.pitchDelta += dy * 0.0021 * s * (this.invertY ? -1 : 1);
      this.pitchDelta = Math.max(-0.6, Math.min(0.6, this.pitchDelta));
    });

    on<WheelEvent>(this.target, "wheel", (e) => {
      if (!this.enabled) return;
      this.wheelDelta += e.deltaY;
    }, { passive: true });
    on<Event>(this.target, "contextmenu", (e) => e.preventDefault());
  }

  get lockActive(): boolean {
    return this.pointerLocked;
  }

  togglePointerLock(): void {
    try {
      if (this.pointerLocked) document.exitPointerLock();
      else this.target.requestPointerLock?.();
    } catch {
      // ignore browser denial
    }
  }

  exitLock(): void {
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch {}
  }

  isDown(code: string): boolean {
    return this.held.has(code) || this.virtualHeld.has(code);
  }

  press(code: string): void {
    this.actions.add(code);
  }

  clearActions(): void {
    this.actions.clear();
  }

  ignoreUntilRelease(code: string): void {
    this.ignoredUntilRelease.add(code);
    this.held.delete(code);
    this.actions.delete(code);
    this.recompute();
  }

  releaseKey(code: string): void {
    this.held.delete(code);
    this.virtualHeld.delete(code);
    this.recompute();
  }

  setVirtualMove(x: number, z: number): void {
    this.vx = x;
    this.vz = z;
    this.recompute();
  }

  setVirtualHeld(code: string, down: boolean): void {
    if (down) { this.virtualHeld.add(code); this.actions.add(code); }
    else this.virtualHeld.delete(code);
    this.recompute();
  }

  consumeAction(code: string): boolean {
    const has = this.actions.has(code);
    if (has) this.actions.delete(code);
    return has;
  }

  consumeLook(): { yaw: number; pitch: number; wheel: number } {
    const r = { yaw: this.yawDelta, pitch: this.pitchDelta, wheel: this.wheelDelta };
    this.yawDelta = 0;
    this.pitchDelta = 0;
    this.wheelDelta = 0;
    return r;
  }

  private recompute(): void {
    let x = 0, z = 0;
    for (const code of this.held) {
      const m = KEYMAP[code];
      if (m) {
        if (m[0] === "moveX") x += m[1];
        else z += m[1];
      }
    }
    this.moveX = Math.max(-1, Math.min(1, x + this.vx));
    this.moveZ = Math.max(-1, Math.min(1, z + this.vz));
  }

  private resetAll(): void {
    this.held.clear();
    this.ignoredUntilRelease.clear();
    this.virtualHeld.clear();
    this.leftDown = this.rightDown = false;
    this.vx = this.vz = 0;
    this.yawDelta = this.pitchDelta = this.wheelDelta = 0;
    this.recompute();
  }

  dispose(): void {
    for (const u of this.unsubscribe) u();
    this.unsubscribe = [];
    this.resetAll();
    this.actions.clear();
  }
}
