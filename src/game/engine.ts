export interface LoopHooks {
  update: (dt: number) => void;
  render: (alpha: number, realDt: number) => void;
}

export class FixedLoop {
  static readonly STEP = 1 / 60;
  static readonly MAX_FRAME = 0.2;
  private acc = 0;
  private last = 0;
  private raf = 0;
  private running = false;

  constructor(private hooks: LoopHooks) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const realDt = Math.max(0, (now - this.last) / 1000);
      let dt = realDt;
      if (dt > FixedLoop.MAX_FRAME) dt = FixedLoop.MAX_FRAME;
      this.acc += dt;
      let steps = 0;
      while (this.acc >= FixedLoop.STEP && steps < 10) {
        this.hooks.update(FixedLoop.STEP);
        this.acc -= FixedLoop.STEP;
        steps++;
      }
      if (steps >= 10) this.acc = 0;
      this.hooks.render(Math.max(0, Math.min(1, this.acc / FixedLoop.STEP)), realDt);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
