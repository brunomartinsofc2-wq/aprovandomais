import { lsGetJson, lsSetJson } from "./core";
import type { AudioPrefs, SoundId } from "./types";

export interface SoundDef {
  id: SoundId;
  name: string;
  icon: string;
}

export const SOUNDS: ReadonlyArray<SoundDef> = [
  { id: "lofi", name: "Lo-fi", icon: "vinyl" },
  { id: "instr", name: "Instrumental", icon: "piano" },
  { id: "rain", name: "Chuva", icon: "rain" },
  { id: "forest", name: "Floresta", icon: "leaf" },
  { id: "white", name: "Ruído branco", icon: "noise" },
  { id: "cafe", name: "Cafeteria", icon: "coffee" },
  { id: "nature", name: "Natureza (ondas)", icon: "wave" },
];

interface LiveSound {
  out: GainNode;
  nodes: Array<AudioNode>;
  timers: Array<ReturnType<typeof setInterval>>;
}

const AUDIO_KEY = "aprova.audio";

function midi(n: number): number {
  return 440 * 2 ** ((n - 69) / 12);
}

function rnd(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private paused = false;
  private live = new Map<SoundId, LiveSound>();
  private bufs = new Map<"white" | "pink" | "brown", AudioBuffer>();
  private prefs: AudioPrefs = { master: 0.7, vol: {} };
  private loaded = false;
  private listeners = new Set<() => void>();

  private loadPrefs(): void {
    if (this.loaded) {
      return;
    }
    this.loaded = true;
    const saved = lsGetJson<Partial<AudioPrefs>>(AUDIO_KEY, {});
    this.prefs = {
      master: saved.master ?? 0.7,
      vol: saved.vol ?? {},
    };
  }

  private persist(): void {
    lsSetJson(AUDIO_KEY, this.prefs);
  }

  private emit(): void {
    for (const fn of this.listeners) {
      fn();
    }
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  supported(): boolean {
    return globalThis.window !== undefined && globalThis.window.AudioContext !== undefined;
  }

  private ensureCtx(): AudioContext | null {
    this.loadPrefs();
    if (this.ctx === null) {
      if (!this.supported()) {
        return null;
      }
      this.ctx = new window.AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.prefs.master;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private noiseBuffer(c: AudioContext, type: "white" | "pink" | "brown"): AudioBuffer {
    const cached = this.bufs.get(type);
    if (cached !== undefined) {
      return cached;
    }
    const len = c.sampleRate * 5;
    const b = c.createBuffer(1, len, c.sampleRate);
    const d = b.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const w = Math.random() * 2 - 1;
      if (type === "white") {
        d[i] = w;
      } else if (type === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    this.bufs.set(type, b);
    return b;
  }

  private makeSrc(c: AudioContext, type: "white" | "pink" | "brown", nodes: Array<AudioNode>): AudioBufferSourceNode {
    const s = c.createBufferSource();
    s.buffer = this.noiseBuffer(c, type);
    s.loop = true;
    s.start();
    nodes.push(s);
    return s;
  }

  private makeFilt(c: AudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
    const x = c.createBiquadFilter();
    x.type = type;
    x.frequency.value = freq;
    x.Q.value = q;
    return x;
  }

  private makeGain(c: AudioContext, v: number): GainNode {
    const g = c.createGain();
    g.gain.value = v;
    return g;
  }

  private chain(first: AudioNode, ...rest: Array<AudioNode>): AudioNode {
    const nodes = [first, ...rest];
    for (let i = 0; i < nodes.length - 1; i += 1) {
      const cur = nodes[i];
      const next = nodes[i + 1];
      if (cur !== undefined && next !== undefined) {
        cur.connect(next);
      }
    }
    return nodes.at(-1) ?? first;
  }

  private makeLfo(c: AudioContext, freq: number, depth: number, param: AudioParam, nodes: Array<AudioNode>): void {
    const o = c.createOscillator();
    const g = this.makeGain(c, depth);
    o.frequency.value = freq;
    o.connect(g);
    g.connect(param);
    o.start();
    nodes.push(o);
  }

  private playTone(
    c: AudioContext,
    dest: AudioNode,
    f: number,
    t: number,
    dur: number,
    opts?: { type?: OscillatorType; vol?: number; atk?: number; lp?: number },
  ): void {
    const o = c.createOscillator();
    const g = c.createGain();
    const l = this.makeFilt(c, "lowpass", opts?.lp ?? 2200);
    o.type = opts?.type ?? "triangle";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(opts?.vol ?? 0.1, t + (opts?.atk ?? 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(l);
    l.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private playBurst(c: AudioContext, dest: AudioNode, t: number, dur: number, hp: number, vol: number): void {
    const s = c.createBufferSource();
    const g = c.createGain();
    const f = this.makeFilt(c, "bandpass", hp, 1.2);
    s.buffer = this.noiseBuffer(c, "white");
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(dest);
    s.start(t, Math.random() * 3, dur + 0.02);
  }

  private buildSound(c: AudioContext, id: SoundId, out: GainNode, nodes: Array<AudioNode>, timers: Array<ReturnType<typeof setInterval>>): void {
    if (id === "white") {
      this.chain(this.makeSrc(c, "white", nodes), this.makeFilt(c, "lowpass", 12_000), this.makeGain(c, 0.28), out);
      return;
    }
    if (id === "rain") {
      this.chain(this.makeSrc(c, "white", nodes), this.makeFilt(c, "highpass", 900), this.makeFilt(c, "lowpass", 9000), this.makeGain(c, 0.42), out);
      this.chain(this.makeSrc(c, "pink", nodes), this.makeFilt(c, "lowpass", 500), this.makeGain(c, 0.5), out);
      const d = this.makeGain(c, 1);
      d.connect(out);
      timers.push(setInterval(() => {
        const t = c.currentTime;
        const count = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < count; i += 1) {
          this.playBurst(c, d, t + Math.random() * 0.1, 0.03, rnd(2500, 6500), rnd(0.05, 0.16));
        }
      }, 140));
      return;
    }
    if (id === "forest") {
      const w = this.makeGain(c, 0.35);
      this.chain(this.makeSrc(c, "pink", nodes), this.makeFilt(c, "lowpass", 520), w, out);
      this.makeLfo(c, 0.08, 0.2, w.gain, nodes);
      this.chain(this.makeSrc(c, "pink", nodes), this.makeFilt(c, "bandpass", 3000, 0.5), this.makeGain(c, 0.06), out);
      let nextAt = Date.now() + 800;
      timers.push(setInterval(() => {
        if (Date.now() < nextAt) {
          return;
        }
        const t0 = c.currentTime + 0.05;
        const base = rnd(2400, 4200);
        const count = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < count; i += 1) {
          const o = c.createOscillator();
          const g = this.makeGain(c, 0.0001);
          const t = t0 + i * 0.13;
          o.type = "sine";
          o.frequency.setValueAtTime(base, t);
          o.frequency.exponentialRampToValueAtTime(base * rnd(0.7, 1.4), t + 0.09);
          g.gain.linearRampToValueAtTime(0.06, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
          o.connect(g);
          g.connect(out);
          o.start(t);
          o.stop(t + 0.12);
        }
        nextAt = Date.now() + rnd(1500, 5000);
      }, 250));
      return;
    }
    if (id === "cafe") {
      const m = this.makeGain(c, 0.5);
      this.chain(this.makeSrc(c, "pink", nodes), this.makeFilt(c, "bandpass", 650, 0.6), m, out);
      this.makeLfo(c, 0.17, 0.12, m.gain, nodes);
      const m2 = this.makeGain(c, 0.22);
      this.chain(this.makeSrc(c, "pink", nodes), this.makeFilt(c, "bandpass", 1500, 0.8), m2, out);
      this.makeLfo(c, 0.29, 0.1, m2.gain, nodes);
      let nextAt = Date.now() + 1200;
      timers.push(setInterval(() => {
        if (Date.now() < nextAt) {
          return;
        }
        nextAt = Date.now() + rnd(1500, 6000);
        const t = c.currentTime;
        const f = rnd(2200, 3800);
        this.playTone(c, out, f, t, 0.18, { type: "sine", vol: 0.05, lp: 9000 });
        this.playTone(c, out, f * 1.5, t + 0.03, 0.12, { type: "sine", vol: 0.025, lp: 9000 });
      }, 300));
      return;
    }
    if (id === "nature") {
      const a = this.makeGain(c, 0.4);
      this.chain(this.makeSrc(c, "brown", nodes), this.makeFilt(c, "lowpass", 900), a, out);
      this.makeLfo(c, 0.11, 0.32, a.gain, nodes);
      const b = this.makeGain(c, 0.07);
      this.chain(this.makeSrc(c, "pink", nodes), this.makeFilt(c, "bandpass", 3200, 0.5), b, out);
      this.makeLfo(c, 0.11, 0.05, b.gain, nodes);
      return;
    }
    if (id === "lofi") {
      const bus = this.chain(this.makeGain(c, 1), this.makeFilt(c, "lowpass", 3800));
      bus.connect(out);
      const crackle = this.makeGain(c, 0.012);
      this.chain(this.makeSrc(c, "pink", nodes), this.makeFilt(c, "highpass", 3500), crackle, out);
      const beat = 60 / 74;
      const chords: ReadonlyArray<ReadonlyArray<number>> = [
        [48, 52, 55, 59],
        [45, 52, 55, 60],
        [50, 53, 57, 60],
        [43, 53, 55, 59],
      ];
      const roots: ReadonlyArray<number> = [36, 33, 38, 31];
      const pent: ReadonlyArray<number> = [60, 62, 64, 67, 69, 72, 74];
      let step = 0;
      let next = c.currentTime + 0.2;
      const sched = (): void => {
        while (next < c.currentTime + 0.5) {
          const bar = Math.floor(step / 8) % 4;
          const pos = step % 8;
          const t = next + (pos % 2 === 1 ? beat * 0.09 : 0);
          const chord = chords[bar] ?? [];
          const root = roots[bar] ?? 36;
          if (pos === 0) {
            chord.forEach((n, i) => {
              this.playTone(c, bus, midi(n), t + i * 0.018, beat * 3.6, { vol: 0.07, atk: 0.015, lp: 1500 });
              this.playTone(c, bus, midi(n + 12), t + i * 0.018, beat * 2, { type: "sine", vol: 0.025, lp: 1800 });
            });
            this.playTone(c, bus, midi(root), t, beat * 1.8, { type: "sine", vol: 0.2, atk: 0.02, lp: 500 });
          }
          if (pos === 4) {
            this.playTone(c, bus, midi(root + 7), t, beat * 1.2, { type: "sine", vol: 0.14, atk: 0.02, lp: 500 });
          }
          if (pos === 0 || pos === 5) {
            const o = c.createOscillator();
            const g = this.makeGain(c, 0.0001);
            o.frequency.setValueAtTime(130, t);
            o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
            g.gain.linearRampToValueAtTime(0.32, t + 0.005);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
            o.connect(g);
            g.connect(bus);
            o.start(t);
            o.stop(t + 0.32);
          }
          if (pos === 2 || pos === 6) {
            this.playBurst(c, bus, t, 0.13, 1900, 0.2);
          }
          this.playBurst(c, bus, t, 0.035, 7500, pos % 2 === 1 ? 0.035 : 0.06);
          if (pos % 2 === 0 && Math.random() < 0.38) {
            const note = pent[Math.floor(Math.random() * pent.length)] ?? 60;
            this.playTone(c, bus, midi(note), t, beat * 1.4, { vol: 0.07, atk: 0.01, lp: 2400 });
          }
          next += beat / 2;
          step += 1;
        }
      };
      sched();
      timers.push(setInterval(sched, 120));
      return;
    }
    // instr
    const dl = c.createDelay(1);
    const fb = this.makeGain(c, 0.38);
    const bus = this.makeGain(c, 1);
    dl.delayTime.value = 0.42;
    bus.connect(out);
    bus.connect(dl);
    dl.connect(fb);
    fb.connect(dl);
    dl.connect(out);
    nodes.push(dl);
    const chords: ReadonlyArray<ReadonlyArray<number>> = [
      [48, 55, 59, 64],
      [45, 52, 59, 64],
      [41, 48, 57, 64],
      [43, 50, 59, 62],
    ];
    const sc: ReadonlyArray<number> = [60, 62, 64, 67, 69, 72, 74, 76];
    let ci = 0;
    let padT = Date.now();
    let noteT = 0;
    const playPad = (): void => {
      const t = c.currentTime;
      const chord = chords[ci % 4] ?? [];
      for (const n of chord) {
        for (const det of [0, 6]) {
          const o = c.createOscillator();
          const g = this.makeGain(c, 0.0001);
          const l = this.makeFilt(c, "lowpass", 900);
          o.type = "sawtooth";
          o.frequency.value = midi(n);
          o.detune.value = det - 3;
          g.gain.linearRampToValueAtTime(0.018, t + 2.5);
          g.gain.setValueAtTime(0.018, t + 6);
          g.gain.linearRampToValueAtTime(0.0001, t + 9.5);
          o.connect(l);
          l.connect(g);
          g.connect(out);
          o.start(t);
          o.stop(t + 9.8);
        }
      }
      ci += 1;
    };
    playPad();
    timers.push(setInterval(() => {
      const now = Date.now();
      if (now - padT > 8000) {
        padT = now;
        playPad();
      }
      if (now >= noteT) {
        noteT = now + rnd(700, 1700);
        const note = sc[Math.floor(Math.random() * sc.length)] ?? 60;
        this.playTone(c, bus, midi(note), c.currentTime + 0.02, 3.2, { vol: 0.09, atk: 0.008, lp: 3200 });
        this.playTone(c, bus, midi(note + 12), c.currentTime + 0.02, 1.2, { type: "sine", vol: 0.02, lp: 5000 });
      }
    }, 200));
  }

  private startSound(id: SoundId): void {
    if (this.live.has(id)) {
      return;
    }
    const c = this.ensureCtx();
    if (c === null || this.master === null) {
      return;
    }
    const out = c.createGain();
    out.gain.value = 0;
    out.connect(this.master);
    const nodes: Array<AudioNode> = [];
    const timers: Array<ReturnType<typeof setInterval>> = [];
    this.buildSound(c, id, out, nodes, timers);
    out.gain.setTargetAtTime(this.prefs.vol[id] ?? 0.6, c.currentTime, 0.4);
    this.live.set(id, { out, nodes, timers });
  }

  private stopSound(id: SoundId): void {
    const entry = this.live.get(id);
    if (entry === undefined) {
      return;
    }
    this.live.delete(id);
    for (const timer of entry.timers) {
      clearInterval(timer);
    }
    if (this.ctx !== null) {
      entry.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    }
    setTimeout(() => {
      for (const n of entry.nodes) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
      try {
        entry.out.disconnect();
      } catch {
        // ignore
      }
    }, 600);
  }

  isOn(id: SoundId): boolean {
    return this.live.has(id);
  }

  anyOn(): boolean {
    return this.live.size > 0;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getMaster(): number {
    this.loadPrefs();
    return this.prefs.master;
  }

  getVol(id: SoundId): number {
    this.loadPrefs();
    return this.prefs.vol[id] ?? 0.6;
  }

  toggle(id: SoundId): void {
    if (this.isOn(id)) {
      this.stopSound(id);
    } else {
      this.paused = false;
      this.startSound(id);
      if (this.master !== null && this.ctx !== null) {
        this.master.gain.setTargetAtTime(this.prefs.master, this.ctx.currentTime, 0.05);
      }
    }
    this.emit();
  }

  setVol(id: SoundId, v: number): void {
    this.loadPrefs();
    this.prefs.vol[id] = v;
    this.persist();
    const live = this.live.get(id);
    if (live !== undefined && this.ctx !== null) {
      live.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    }
    this.emit();
  }

  setMaster(v: number): void {
    this.loadPrefs();
    this.prefs.master = v;
    this.persist();
    if (this.master !== null && this.ctx !== null && !this.paused) {
      this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    }
    this.emit();
  }

  pause(): void {
    this.paused = true;
    if (this.master !== null && this.ctx !== null) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    this.emit();
  }

  resume(): void {
    this.paused = false;
    const c = this.ensureCtx();
    if (this.master !== null && c !== null) {
      this.master.gain.setTargetAtTime(this.prefs.master, c.currentTime, 0.05);
    }
    this.emit();
  }

  stopAll(): void {
    for (const id of Array.from(this.live.keys())) {
      this.stopSound(id);
    }
    this.emit();
  }

  preset(ids: ReadonlyArray<SoundId>): void {
    for (const id of Array.from(this.live.keys())) {
      this.stopSound(id);
    }
    this.paused = false;
    for (const id of ids) {
      this.startSound(id);
    }
    if (this.master !== null && this.ctx !== null) {
      this.master.gain.setTargetAtTime(this.prefs.master, this.ctx.currentTime, 0.05);
    }
    this.emit();
  }

  chime(): void {
    try {
      const c = this.ensureCtx();
      if (c === null) {
        return;
      }
      const t = c.currentTime;
      [660, 880, 1100].forEach((f, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + i * 0.18);
        g.gain.linearRampToValueAtTime(0.18, t + i * 0.18 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.7);
        o.connect(g);
        g.connect(c.destination);
        o.start(t + i * 0.18);
        o.stop(t + i * 0.18 + 0.75);
      });
    } catch {
      // ignore audio errors
    }
  }
}

export const audioEngine = new AudioEngine();