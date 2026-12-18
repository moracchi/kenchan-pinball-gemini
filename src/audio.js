// Web Audio API Synthesizer for けんちゃんピンボール (iPad Safari safe!)
// Produces crisp arcade sound effects, "キュイン!" jackpot alerts, Sobu line departure melody,
// combo ascending scale, slot reels, and upbeat Fever BGM without external audio files.

const SCALE_FREQ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
  1760.0, // A6
  2093.0, // C7
];

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.unlocked = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.feverMode = false;
    this.bgmPlaying = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.masterGain);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.24;
      this.bgmGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Play a 1-sample silent buffer to fully unlock iOS/iPadOS Safari audio
    if (!this.unlocked && this.ctx) {
      try {
        const buffer = this.ctx.createBuffer(1, 1, 22050);
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.ctx.destination);
        source.start(0);
        this.unlocked = true;
      } catch {
        // ignore
      }
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _ready() {
    if (this.muted) return false;
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  _tone({ type = 'triangle', freq = 440, endFreq = null, start = 0, duration = 0.12, gain = 0.3, target = null }) {
    if (!this._ready()) return;
    const t0 = this.ctx.currentTime + start;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.012, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    g.connect(target || this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  _noise({ start = 0, duration = 0.1, gain = 0.25, highpass = 600, lowpass = 6000 }) {
    if (!this._ready()) return;
    const t0 = this.ctx.currentTime + start;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = highpass;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lowpass;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(t0);
  }

  playFlipper() {
    this._tone({ type: 'triangle', freq: 210, endFreq: 95, duration: 0.055, gain: 0.34 });
    this._noise({ duration: 0.035, gain: 0.16, highpass: 900, lowpass: 3400 });
  }

  playLaunch(power = 1) {
    const p = Math.max(0.3, Math.min(1, power));
    this._tone({ type: 'sawtooth', freq: 140, endFreq: 480 + p * 420, duration: 0.24, gain: 0.25 });
    this._tone({ type: 'sine', freq: 260, endFreq: 780 + p * 400, duration: 0.2, gain: 0.22, start: 0.03 });
    this._noise({ duration: 0.12, gain: 0.14, highpass: 1200, lowpass: 5000 });
  }

  playBumper(combo = 1, kind = 'diamond') {
    const idx = Math.min(SCALE_FREQ.length - 1, Math.max(0, (combo - 1) % SCALE_FREQ.length));
    const base = SCALE_FREQ[idx];
    if (kind === 'tnt') {
      this._tone({ type: 'sawtooth', freq: 170, endFreq: 42, duration: 0.26, gain: 0.45 });
      this._noise({ duration: 0.22, gain: 0.36, highpass: 120, lowpass: 1600 });
      this._tone({ type: 'square', freq: base, endFreq: base * 1.5, duration: 0.12, gain: 0.2, start: 0.02 });
    } else if (kind === 'diamond') {
      this._tone({ type: 'sine', freq: base * 1.5, endFreq: base * 2, duration: 0.14, gain: 0.32 });
      this._tone({ type: 'triangle', freq: base * 2, endFreq: base * 3, duration: 0.16, gain: 0.2, start: 0.025 });
    } else {
      // grass/creeper pop
      this._tone({ type: 'square', freq: base * 0.75, endFreq: base * 1.25, duration: 0.11, gain: 0.25 });
      this._tone({ type: 'sine', freq: base, endFreq: base * 1.5, duration: 0.12, gain: 0.22, start: 0.02 });
    }
  }

  playNumberblock(num = 1) {
    const f = SCALE_FREQ[Math.min(SCALE_FREQ.length - 1, Math.max(0, num - 1))];
    this._tone({ type: 'square', freq: f, endFreq: f * 1.02, duration: 0.09, gain: 0.2 });
    this._tone({ type: 'triangle', freq: f * 1.5, endFreq: f * 2, duration: 0.14, gain: 0.22, start: 0.06 });
  }

  playCornSoup() {
    // Warm bubbling bloop + happy chime
    this._tone({ type: 'sine', freq: 280, endFreq: 680, duration: 0.12, gain: 0.34 });
    this._tone({ type: 'sine', freq: 420, endFreq: 920, duration: 0.14, gain: 0.3, start: 0.07 });
    this._tone({ type: 'triangle', freq: 1046.5, endFreq: 1318.5, duration: 0.18, gain: 0.24, start: 0.13 });
  }

  playPencil(colorIndex = 0) {
    const f = SCALE_FREQ[(colorIndex + 2) % SCALE_FREQ.length];
    this._tone({ type: 'triangle', freq: f, endFreq: f * 1.25, duration: 0.1, gain: 0.26 });
    this._tone({ type: 'sine', freq: f * 2, endFreq: f * 2.5, duration: 0.08, gain: 0.16, start: 0.02 });
  }

  playETCBoost() {
    // Iconic Japanese ETC beep-beep + turbo whoosh!
    this._tone({ type: 'square', freq: 1760, duration: 0.065, gain: 0.24, start: 0 });
    this._tone({ type: 'square', freq: 2217, duration: 0.09, gain: 0.26, start: 0.085 });
    this._tone({ type: 'sawtooth', freq: 320, endFreq: 1480, duration: 0.35, gain: 0.22, start: 0.14 });
    this._noise({ duration: 0.26, gain: 0.15, highpass: 1400, lowpass: 5500, start: 0.14 });
  }

  playSobuDeparture() {
    // Cheerful JR Yamanote/Sobu-style station departure jingle!
    const notes = [587.33, 739.99, 880.0, 1174.66, 987.77, 1174.66, 1479.98];
    notes.forEach((n, i) => {
      this._tone({ type: 'triangle', freq: n, duration: 0.14, gain: 0.28, start: i * 0.085 });
      this._tone({ type: 'sine', freq: n * 2, duration: 0.12, gain: 0.12, start: i * 0.085 });
    });
  }

  playSlingshot() {
    this._tone({ type: 'triangle', freq: 320, endFreq: 640, duration: 0.075, gain: 0.26 });
  }

  playKickback() {
    this._tone({ type: 'sawtooth', freq: 220, endFreq: 880, duration: 0.18, gain: 0.32 });
    this._tone({ type: 'sine', freq: 660, endFreq: 1320, duration: 0.16, gain: 0.26, start: 0.05 });
  }

  playSlotTick(step = 0) {
    const f = 580 + (step % 6) * 90;
    this._tone({ type: 'square', freq: f, duration: 0.032, gain: 0.14 });
  }

  playSlotStop(index = 0) {
    const freqs = [523.25, 659.25, 783.99];
    const f = freqs[index % freqs.length];
    this._tone({ type: 'triangle', freq: f, endFreq: f * 1.1, duration: 0.14, gain: 0.32 });
  }

  playReach() {
    // Dramatic rising tension arpeggio for "激アツ リーチ!!"
    const notes = [523.25, 622.25, 740.0, 880.0, 1046.5, 1244.5, 1480.0, 1760.0];
    notes.forEach((f, i) => {
      this._tone({ type: 'sawtooth', freq: f, duration: 0.1, gain: 0.2, start: i * 0.07 });
      this._tone({ type: 'sine', freq: f * 1.5, duration: 0.09, gain: 0.14, start: i * 0.07 });
    });
  }

  // Iconic "キュイン！キュイン！キュイーーーン！！" arcade/pachinko jackpot confirmation alert
  playKyuin() {
    if (!this._ready()) return;
    const bursts = [
      { start: 0.0, dur: 0.18, f1: 1100, f2: 3400 },
      { start: 0.19, dur: 0.18, f1: 1200, f2: 3600 },
      { start: 0.38, dur: 0.42, f1: 1300, f2: 4200 },
    ];
    bursts.forEach((b) => {
      const t0 = this.ctx.currentTime + b.start;
      const carrier = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const outGain = this.ctx.createGain();

      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(b.f1, t0);
      carrier.frequency.exponentialRampToValueAtTime(b.f2, t0 + b.dur * 0.65);
      carrier.frequency.exponentialRampToValueAtTime(b.f2 * 0.88, t0 + b.dur);

      mod.type = 'sine';
      mod.frequency.setValueAtTime(42, t0);
      modGain.gain.setValueAtTime(360, t0);

      outGain.gain.setValueAtTime(0.001, t0);
      outGain.gain.linearRampToValueAtTime(0.42, t0 + 0.015);
      outGain.gain.exponentialRampToValueAtTime(0.001, t0 + b.dur);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(outGain);
      outGain.connect(this.sfxGain);

      carrier.start(t0);
      mod.start(t0);
      carrier.stop(t0 + b.dur + 0.02);
      mod.stop(t0 + b.dur + 0.02);
    });
  }

  playJackpotFanfare() {
    this.playKyuin();
    const melody = [
      { f: 523.25, t: 0.45, d: 0.12 },
      { f: 659.25, t: 0.56, d: 0.12 },
      { f: 783.99, t: 0.67, d: 0.12 },
      { f: 1046.5, t: 0.78, d: 0.22 },
      { f: 880.0,  t: 1.0,  d: 0.12 },
      { f: 1046.5, t: 1.12, d: 0.12 },
      { f: 1318.5, t: 1.24, d: 0.16 },
      { f: 1567.98, t: 1.4, d: 0.45 },
    ];
    melody.forEach((m) => {
      this._tone({ type: 'square', freq: m.f, duration: m.d, gain: 0.24, start: m.t });
      this._tone({ type: 'triangle', freq: m.f * 0.5, duration: m.d, gain: 0.26, start: m.t });
      this._tone({ type: 'sine', freq: m.f * 2, duration: m.d * 0.9, gain: 0.14, start: m.t });
    });
  }

  playBallSave() {
    this._tone({ type: 'triangle', freq: 440, endFreq: 880, duration: 0.14, gain: 0.3 });
    this._tone({ type: 'triangle', freq: 659.25, endFreq: 1318.5, duration: 0.18, gain: 0.3, start: 0.09 });
  }

  playBallLost() {
    this._tone({ type: 'sawtooth', freq: 360, endFreq: 110, duration: 0.38, gain: 0.25 });
    this._tone({ type: 'triangle', freq: 240, endFreq: 85, duration: 0.42, gain: 0.22, start: 0.08 });
  }

  playCoinShower() {
    for (let i = 0; i < 6; i++) {
      this._tone({
        type: 'sine',
        freq: 1480 + (i % 3) * 240,
        endFreq: 2400 + (i % 2) * 400,
        duration: 0.09,
        gain: 0.15,
        start: i * 0.055,
      });
    }
  }

  playSpinnerTick(step = 0) {
    const f = SCALE_FREQ[step % SCALE_FREQ.length];
    this._tone({ type: 'triangle', freq: f * 1.25, endFreq: f * 1.6, duration: 0.055, gain: 0.19 });
  }

  playMinecartHit() {
    // Metallic cart clank + sparkling diamond chime!
    this._tone({ type: 'square', freq: 310, endFreq: 190, duration: 0.09, gain: 0.28 });
    this._tone({ type: 'sine', freq: 1046.5, endFreq: 1567.98, duration: 0.14, gain: 0.3, start: 0.03 });
    this._tone({ type: 'triangle', freq: 1567.98, endFreq: 2093.0, duration: 0.18, gain: 0.24, start: 0.08 });
  }

  playChancePush() {
    // Dramatic arcade "CHANCE!" button slam + shimmer!
    this._tone({ type: 'sawtooth', freq: 180, endFreq: 55, duration: 0.18, gain: 0.38 });
    this._tone({ type: 'sine', freq: 880, endFreq: 2637, duration: 0.24, gain: 0.32, start: 0.02 });
    this._noise({ duration: 0.12, gain: 0.22, highpass: 800, lowpass: 4500 });
  }

  playSoupChargeLaunch() {
    // Bubbly suction swirl followed by warm cannon pop!
    this._tone({ type: 'sine', freq: 340, endFreq: 1180, duration: 0.28, gain: 0.3 });
    this._tone({ type: 'triangle', freq: 523.25, endFreq: 1567.98, duration: 0.22, gain: 0.32, start: 0.26 });
  }

  setFever(active) {
    this.feverMode = active;
  }

  startBGM() {
    if (this.bgmPlaying) return;
    this.bgmPlaying = true;
    this.bgmStep = 0;

    const normalLead = [523.25, 0, 659.25, 783.99, 659.25, 0, 880.0, 783.99, 659.25, 587.33, 523.25, 0, 587.33, 659.25, 783.99, 0];
    const normalBass = [130.81, 130.81, 196.0, 196.0, 146.83, 146.83, 196.0, 196.0, 164.81, 164.81, 130.81, 130.81, 174.61, 174.61, 196.0, 196.0];
    const feverLead  = [1046.5, 1174.66, 1318.51, 1567.98, 1318.51, 1567.98, 1760.0, 1567.98, 1318.51, 1174.66, 1046.5, 1318.51, 1567.98, 1760.0, 2093.0, 1567.98];
    const feverBass  = [130.81, 261.63, 146.83, 293.66, 164.81, 329.63, 196.0, 392.0, 174.61, 349.23, 164.81, 329.63, 146.83, 293.66, 196.0, 392.0];

    const tick = () => {
      if (!this.bgmPlaying) return;
      const interval = this.feverMode ? 128 : 175;
      if (this._ready()) {
        const s = this.bgmStep % 16;
        const lead = this.feverMode ? feverLead[s] : normalLead[s];
        const bass = this.feverMode ? feverBass[s] : normalBass[s];
        if (lead > 0) {
          this._tone({
            type: this.feverMode ? 'square' : 'triangle',
            freq: lead,
            duration: this.feverMode ? 0.11 : 0.14,
            gain: this.feverMode ? 0.16 : 0.14,
            target: this.bgmGain,
          });
        }
        if (bass > 0 && (this.feverMode || s % 2 === 0)) {
          this._tone({
            type: 'sine',
            freq: bass,
            duration: 0.13,
            gain: 0.24,
            target: this.bgmGain,
          });
        }
        this.bgmStep++;
      }
      this.bgmTimer = window.setTimeout(tick, interval);
    };
    tick();
  }

  stopBGM() {
    this.bgmPlaying = false;
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
