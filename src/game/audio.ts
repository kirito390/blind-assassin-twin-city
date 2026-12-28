type Mood = "title" | "earth" | "zycron" | "combat";

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private stepIdx = 0;
  private mood: Mood = "title";
  private danger = 0;
  private muted = false;
  private volume = 0.8;
  private lastStepSound = 0;

  get isMuted(): boolean {
    return this.muted;
  }

  init(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 4;
      comp.connect(ctx.destination);

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(comp);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.85;
      this.sfxBus.connect(this.master);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.42;
      this.musicBus.connect(this.master);

      // Hall reverb impulse
      const len = Math.floor(ctx.sampleRate * 2.2);
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const ch = ir.getChannelData(c);
        for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
      }
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = ir;
      const revGain = ctx.createGain();
      revGain.gain.value = 0.32;
      this.reverb.connect(reGainSafe(revGain));
      revGain.connect(this.master);

      // White noise buffer
      const nlen = ctx.sampleRate * 2;
      this.noiseBuf = ctx.createBuffer(1, nlen, ctx.sampleRate);
      const nd = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;

      this.nextTime = ctx.currentTime + 0.1;
      this.timer = window.setInterval(() => this.schedule(), 130);
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    } catch {
      // audio unsupported: game remains playable
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.06);
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx && !this.muted) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.06);
  }

  setMood(m: Mood): void {
    if (this.mood !== m) {
      this.mood = m;
      this.stepIdx = 0;
    }
  }

  setDanger(d: number): void {
    this.danger = Math.max(0, Math.min(1, d));
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running" || this.muted) return;
    const stepDur =
      this.mood === "zycron" ? (60 / 116) / 2 :
      this.mood === "combat" || this.danger > 0.55 ? (60 / 138) / 2 :
      (60 / 64) / 2;

    while (this.nextTime < ctx.currentTime + 0.35) {
      this.playMusicStep(this.nextTime, this.stepIdx, stepDur);
      this.nextTime += stepDur;
      this.stepIdx++;
    }
  }

  private playMusicStep(t: number, idx: number, stepDur: number): void {
    if (this.mood === "zycron") {
      const s = idx % 14; // two 7/8 bars
      const pos = s % 7;
      // Hijaz on D3
      const scale = [0, 1, 4, 5, 7, 8, 11, 12, 13, 16];
      const melodyPattern = [0, -1, 1, 3, -1, 2, -1, 0, -1, 4, 3, -1, 1, 0];
      const deg = melodyPattern[s];
      if (deg >= 0 || s === 0) {
        const noteIdx = deg >= 0 ? deg : 0;
        const f = midi(50 + scale[noteIdx % scale.length]);
        this.pluck(f, t, 0.55, 0.2 + this.danger * 0.08, true);
        if (s === 3 || s === 10) this.pluck(f * 0.5, t, 0.8, 0.14, false);
      }
      // Doum on 0 and 3, tek on 2 and 5 (7/8 aksak)
      if (pos === 0 || pos === 4) this.drum(t, true, 0.22 + this.danger * 0.12);
      if (pos === 2 || pos === 5 || (this.danger > 0.3 && pos === 6)) this.drum(t, false, 0.13 + this.danger * 0.08);
    } else if (this.mood === "title" || (this.mood === "earth" && this.danger < 0.45)) {
      // Slow 4-chord cycle Dm -> Bbmaj7 -> Gm -> A7
      const chords = [
        [50, 57, 62, 65, 69],
        [46, 53, 58, 62, 65],
        [43, 50, 55, 58, 62],
        [45, 52, 57, 61, 64],
      ];
      const bar = Math.floor(idx / 16) % 4;
      const pos = idx % 16;
      if (pos === 0) {
        this.padNote(midi(chords[bar][0] - 12), t, stepDur * 15, 0.12);
        for (let k = 1; k < 4; k++) this.padNote(midi(chords[bar][k]), t + k * 0.08, stepDur * 13, 0.05);
      }
      if (pos === 4 || pos === 10 || pos === 13) {
        const n = chords[bar][(pos * 7) % 5];
        this.bell(midi(n + 12), t, 0.035, 2.6);
      }
      if (this.mood === "earth" && this.danger > 0.12 && pos % 4 === 0) {
        this.pluck(midi(chords[bar][0]), t, 0.3, 0.05 + this.danger * 0.12, false);
      }
    } else {
      // Combat / high danger ostinato in D minor
      const pattern = [38, 38, 50, 38, 41, 38, 45, 44];
      const n = pattern[idx % 8] + (this.mood === "combat" && idx % 16 >= 8 ? 2 : 0);
      this.pluck(midi(n), t, 0.22, 0.14 + this.danger * 0.1, false, 1800);
      if (idx % 2 === 0) this.drum(t, true, 0.18 + this.danger * 0.14);
      if (idx % 4 === 2) this.drum(t, false, 0.15);
    }
  }

  private padNote(freq: number, t: number, dur: number, vol: number): void {
    const ctx = this.ctx!;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = "sawtooth";
    o2.type = "sawtooth";
    o1.frequency.value = freq;
    o2.frequency.value = freq * 1.004;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o1.connect(f); o2.connect(f); f.connect(g);
    g.connect(this.musicBus!);
    if (this.reverb) g.connect(this.reverb);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  private bell(freq: number, t: number, vol: number, decay: number, dest?: AudioNode): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const mg = ctx.createGain();
    o.type = "sine";
    mod.type = "sine";
    o.frequency.value = freq;
    mod.frequency.value = freq * 2.76;
    mg.gain.setValueAtTime(freq * 1.4, t);
    mg.gain.exponentialRampToValueAtTime(1, t + decay * 0.7);
    mod.connect(mg); mg.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g);
    g.connect(dest || this.musicBus!);
    if (this.reverb && !dest) g.connect(this.reverb);
    o.start(t); mod.start(t);
    o.stop(t + decay + 0.05); mod.stop(t + decay + 0.05);
  }

  private pluck(freq: number, t: number, dur: number, vol: number, oudBend: boolean, cutoff = 2400): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = oudBend ? "triangle" : "sawtooth";
    o.frequency.setValueAtTime(oudBend ? freq * 0.93 : freq, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.055);
    const o2 = ctx.createOscillator();
    o2.type = "sawtooth";
    o2.frequency.value = freq * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(320, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g);
    g.connect(this.musicBus!);
    if (this.reverb) g.connect(this.reverb);
    o.start(t); o2.start(t);
    o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  private drum(t: number, low: boolean, vol: number, dest?: AudioNode): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(low ? 135 : 240, t);
    o.frequency.exponentialRampToValueAtTime(low ? 48 : 105, t + (low ? 0.14 : 0.07));
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (low ? 0.26 : 0.11));
    o.connect(g);
    g.connect(dest || this.musicBus!);
    o.start(t);
    o.stop(t + 0.3);
  }

  private noiseBurst(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q = 1, endFreq?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxBus!);
    src.start(t, Math.random() * 1.2);
    src.stop(t + dur + 0.03);
  }

  private toneSweep(t: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = "sine"): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.sfxBus!);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  sfx(name: string, intensity = 1): void {
    if (!this.ctx || !this.sfxBus || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + 0.004;
    const v = Math.min(1.5, Math.max(0.1, intensity));
    switch (name) {
      case "stepStone":
        this.noiseBurst(t, 0.07, 0.06 * v, "bandpass", 900, 1.4); break;
      case "stepWood":
        this.toneSweep(t, 150, 80, 0.07, 0.07 * v, "triangle"); break;
      case "stepSand":
        this.noiseBurst(t, 0.11, 0.05 * v, "lowpass", 650, 0.8); break;
      case "swing":
        this.noiseBurst(t, 0.18, 0.18 * v, "bandpass", 1800, 2.2, 600); break;
      case "stab":
      case "assassinate":
        this.noiseBurst(t, 0.22, 0.26 * v, "bandpass", 1500, 1.6, 300);
        this.toneSweep(t, 320, 70, 0.24, 0.22 * v, "triangle"); break;
      case "parryClang":
        this.bell(1240, t, 0.2 * v, 0.5, this.sfxBus);
        this.bell(1870, t, 0.12 * v, 0.35, this.sfxBus);
        this.noiseBurst(t, 0.08, 0.15 * v, "highpass", 3000); break;
      case "counter":
        this.noiseBurst(t, 0.28, 0.3 * v, "bandpass", 1100, 1.2, 180);
        this.bell(880, t + 0.03, 0.14 * v, 0.4, this.sfxBus); break;
      case "bodyFall":
        this.drum(t, true, 0.3 * v, this.sfxBus);
        this.noiseBurst(t, 0.2, 0.12 * v, "lowpass", 400); break;
      case "whistle":
        this.toneSweep(t, 1550, 2050, 0.16, 0.09 * v);
        this.toneSweep(t + 0.17, 2050, 1380, 0.22, 0.09 * v); break;
      case "vault":
        this.noiseBurst(t, 0.16, 0.11 * v, "bandpass", 1200, 1.2); break;
      case "climb":
        this.noiseBurst(t, 0.09, 0.09 * v, "bandpass", 700 + Math.random() * 300, 2); break;
      case "landSoft":
        this.noiseBurst(t, 0.13, 0.12 * v, "lowpass", 800, 1, 200); break;
      case "landHard":
        this.drum(t, true, 0.4 * v, this.sfxBus);
        this.noiseBurst(t, 0.3, 0.25 * v, "lowpass", 900, 1, 150); break;
      case "leapWhoosh":
      case "glideOpen":
        this.noiseBurst(t, 0.65, 0.22 * v, "bandpass", 600, 0.9, 1600); break;
      case "hayRustle":
        this.noiseBurst(t, 0.55, 0.26 * v, "bandpass", 3200, 0.7, 1400); break;
      case "dartThrow":
        this.noiseBurst(t, 0.11, 0.18 * v, "highpass", 2600, 1.5, 900); break;
      case "dartHit":
        this.toneSweep(t, 600, 120, 0.09, 0.2 * v, "square"); break;
      case "smokeHiss":
        this.noiseBurst(t, 1.2, 0.22 * v, "lowpass", 2400, 0.6, 500); break;
      case "cameraClick":
        this.noiseBurst(t, 0.04, 0.3 * v, "highpass", 4000);
        this.toneSweep(t + 0.05, 900, 400, 0.06, 0.15 * v, "square"); break;
      case "polaroid":
        this.noiseBurst(t, 0.35, 0.09 * v, "highpass", 2600, 1, 4200); break;
      case "sonar":
        this.bell(523.25, t, 0.18 * v, 2.2, this.sfxBus);
        this.toneSweep(t, 220, 110, 0.9, 0.14 * v, "sine"); break;
      case "pageTurn":
        this.noiseBurst(t, 0.42, 0.2 * v, "bandpass", 1800, 0.7, 800); break;
      case "bellAlarm":
        this.bell(392, t, 0.32 * v, 1.8, this.sfxBus);
        this.bell(1046, t, 0.14 * v, 1.2, this.sfxBus); break;
      case "coin":
        this.bell(1568, t, 0.12 * v, 0.32, this.sfxBus);
        this.bell(2093, t + 0.06, 0.1 * v, 0.4, this.sfxBus); break;
      case "pickup":
        this.bell(784, t, 0.12 * v, 0.5, this.sfxBus);
        this.bell(1175, t + 0.07, 0.1 * v, 0.6, this.sfxBus); break;
      case "manuscript":
        this.bell(587.33, t, 0.13 * v, 1.2, this.sfxBus);
        this.bell(880, t + 0.1, 0.11 * v, 1.4, this.sfxBus); break;
      case "uiClick":
        this.toneSweep(t, 880, 660, 0.05, 0.06 * v, "triangle"); break;
      case "uiOpen":
        this.noiseBurst(t, 0.22, 0.09 * v, "bandpass", 1500, 1, 900);
        this.bell(659, t, 0.07 * v, 0.6, this.sfxBus); break;
      case "hurt":
        this.toneSweep(t, 190, 60, 0.28, 0.26 * v, "sawtooth");
        this.noiseBurst(t, 0.18, 0.16 * v, "lowpass", 700); break;
      case "heal":
        this.bell(523.25, t, 0.12 * v, 0.9, this.sfxBus);
        this.bell(659.25, t + 0.1, 0.1 * v, 1.0, this.sfxBus);
        this.bell(783.99, t + 0.2, 0.1 * v, 1.2, this.sfxBus); break;
      case "levelUp":
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.bell(f, t + i * 0.09, 0.15 * v, 1.3, this.sfxBus || undefined)); break;
      case "synchronize":
        this.bell(293.66, t, 0.2 * v, 3.2, this.sfxBus);
        this.bell(440, t + 0.18, 0.18 * v, 3.0, this.sfxBus);
        this.bell(587.33, t + 0.36, 0.18 * v, 3.5, this.sfxBus);
        this.bell(880, t + 0.54, 0.14 * v, 3.8, this.sfxBus); break;
      case "typing":
        this.noiseBurst(t, 0.03, 0.16 * v, "bandpass", 2400 + Math.random() * 1200, 3);
        this.toneSweep(t, 220, 140, 0.03, 0.07 * v, "square"); break;
      case "typewriterBell":
        this.bell(2093, t, 0.18 * v, 1.2, this.sfxBus); break;
      case "wolfHowl":
        this.toneSweep(t, 380, 620, 0.6, 0.12 * v, "triangle");
        this.toneSweep(t + 0.6, 620, 310, 0.9, 0.1 * v, "triangle"); break;
      case "unlock":
        this.noiseBurst(t, 0.06, 0.15 * v, "bandpass", 1800, 4);
        this.noiseBurst(t + 0.1, 0.06, 0.15 * v, "bandpass", 2300, 4); break;
      case "explosion":
        this.drum(t, true, 0.5 * v, this.sfxBus);
        this.noiseBurst(t, 0.9, 0.35 * v, "lowpass", 900, 0.7, 120); break;
      default:
        this.bell(660, t, 0.08 * v, 0.3, this.sfxBus);
    }
  }

  footstep(surface: string, running: boolean): void {
    const now = this.ctx?.currentTime || 0;
    if (now - this.lastStepSound < (running ? 0.24 : 0.34)) return;
    this.lastStepSound = now;
    if (surface === "wood") this.sfx("stepWood", running ? 1.2 : 0.8);
    else if (surface === "sand" || surface === "carpet") this.sfx("stepSand", running ? 1.1 : 0.7);
    else this.sfx("stepStone", running ? 1.15 : 0.75);
  }

  dispose(): void {
    if (this.timer !== null) { window.clearInterval(this.timer); this.timer = null; }
    if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; }
  }
}

function reGainSafe(g: GainNode): GainNode {
  return g;
}
