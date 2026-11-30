// Midnight FM: an original synthwave loop generated live with the Web Audio API (no audio files).
// Am - F - C - G at 96 BPM: four-on-the-floor kick, gated snare, offbeat hats, octave bass,
// detuned pad and a delayed arpeggio. Browsers only allow audio after a user gesture.

const BPM = 96;
const STEP = 60 / BPM / 4; // one 16th note
const PREF_KEY = 'mp-sound';

const PROGRESSION = [
  { root: 45, chord: [57, 60, 64] }, // Am
  { root: 41, chord: [57, 60, 65] }, // F
  { root: 48, chord: [55, 60, 64] }, // C
  { root: 43, chord: [55, 59, 62] } // G
];
const ARP = [0, 1, 2, 3, 2, 1, 0, 2, 1, 2, 3, 2, 0, 1, 2, 3];
const BASS = [0, 0, 12, 0, 0, 12, 0, 12];

const mtof = m => 440 * 2 ** ((m - 69) / 12);

const readPref = () => {
  try {
    return localStorage.getItem(PREF_KEY);
  } catch {
    return null;
  }
};
const writePref = value => {
  try {
    localStorage.setItem(PREF_KEY, value);
  } catch {}
};

export default class MidnightFM {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.energy = 0;
    this.listeners = new Set();
    this.timer = 0;
  }

  /** User wants sound unless they explicitly muted it before. */
  get wanted() {
    return readPref() !== 'off';
  }

  onChange(fn) {
    this.listeners.add(fn);
    fn(this.playing);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    this.listeners.forEach(fn => fn(this.playing));
  }

  /** Start on the first click / key press if the visitor hasn't muted before. */
  armOnGesture() {
    if (!this.wanted) return;
    const go = event => {
      if (event.target?.closest?.('[data-sound-toggle]')) return; // the toggle handles itself
      remove();
      this.play();
    };
    const remove = () => {
      window.removeEventListener('pointerdown', go, true);
      window.removeEventListener('keydown', go, true);
    };
    window.addEventListener('pointerdown', go, true);
    window.addEventListener('keydown', go, true);
  }

  toggle() {
    if (this.playing) this.pause(true);
    else this.play(true);
  }

  /** Scroll speed / interaction energy (0..1) opens the filters a little. */
  setEnergy(value) {
    this.energy = Math.max(0, Math.min(1, value));
  }

  play(remember = false) {
    if (remember) writePref('on');
    if (this.playing) return;
    try {
      if (!this.ctx) this._build();
      this.ctx.resume();
    } catch (error) {
      console.warn('[audio]', error);
      return;
    }
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0.42, now + 2.2);
    this.playing = true;
    this.next = Math.max(this.next || 0, now + 0.08);
    clearInterval(this.timer);
    this.timer = setInterval(() => this._schedule(), 25);
    this._schedule();
    this._emit();
  }

  pause(remember = false) {
    if (remember) writePref('off');
    if (!this.playing || !this.ctx) return;
    this.playing = false;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.5);
    clearInterval(this.timer);
    setTimeout(() => !this.playing && this.ctx?.suspend(), 600);
    this._emit();
  }

  _build() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;
    this.step = 0;
    this.next = 0;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);

    // Reverb from a generated decaying-noise impulse.
    const seconds = 2.8;
    const impulse = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = impulse.getChannelData(c);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2.6;
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    this.reverb.connect(wet).connect(this.master);

    // Dotted-eighth echo for the arp.
    this.delay = ctx.createDelay(1);
    this.delay.delayTime.value = STEP * 3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2600;
    this.delay.connect(tone).connect(feedback).connect(this.delay);
    const echo = ctx.createGain();
    echo.gain.value = 0.45;
    tone.connect(echo).connect(this.master);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

    // Pad bus ducks on every kick for that pumping feel.
    this.padBus = ctx.createGain();
    this.padBus.gain.value = 1;
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 1300;
    this.padBus.connect(this.padFilter);
    this.padFilter.connect(this.master);
    this.padFilter.connect(this.reverb);
  }

  _env(gain, t, peak, attack, decay) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  _kick(t) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    this._env(gain, t, 0.9, 0.004, 0.34);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.4);
    const duck = this.padBus.gain;
    duck.setValueAtTime(0.35, t);
    duck.linearRampToValueAtTime(1, t + STEP * 3);
  }

  _snare(t) {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1400;
    const gain = ctx.createGain();
    this._env(gain, t, 0.38, 0.002, 0.22);
    src.connect(hp).connect(gain);
    gain.connect(this.master);
    gain.connect(this.reverb);
    src.start(t);
    src.stop(t + 0.3);
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(200, t);
    body.frequency.exponentialRampToValueAtTime(120, t + 0.1);
    const bg = ctx.createGain();
    this._env(bg, t, 0.25, 0.002, 0.12);
    body.connect(bg).connect(this.master);
    body.start(t);
    body.stop(t + 0.16);
  }

  _hat(t, level) {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7500;
    const gain = ctx.createGain();
    this._env(gain, t, level, 0.001, 0.05);
    src.connect(hp).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + 0.08);
  }

  _bass(t, midi) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = mtof(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 6;
    lp.frequency.setValueAtTime(900 + this.energy * 900, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + STEP * 1.6);
    const gain = ctx.createGain();
    this._env(gain, t, 0.26, 0.005, STEP * 1.7);
    osc.connect(lp).connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + STEP * 2);
  }

  _arp(t, midi) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = mtof(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500 + this.energy * 2600;
    const gain = ctx.createGain();
    this._env(gain, t, 0.055, 0.004, 0.16);
    osc.connect(lp).connect(gain);
    gain.connect(this.master);
    gain.connect(this.delay);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  _pad(t, chord, length) {
    const { ctx } = this;
    chord.forEach(note => {
      [-8, 8].forEach(cents => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = mtof(note);
        osc.detune.value = cents;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.028, t + 0.5);
        gain.gain.setValueAtTime(0.028, t + length - 0.3);
        gain.gain.linearRampToValueAtTime(0.0001, t + length + 0.4);
        osc.connect(gain).connect(this.padBus);
        osc.start(t);
        osc.stop(t + length + 0.5);
      });
    });
  }

  _schedule() {
    if (!this.ctx || !this.playing) return;
    const horizon = this.ctx.currentTime + 0.14;
    while (this.next < horizon) {
      const t = this.next;
      const s = this.step % 16;
      const bar = Math.floor(this.step / 16) % PROGRESSION.length;
      const { root, chord } = PROGRESSION[bar];
      const loop = Math.floor(this.step / 64);

      if (s % 4 === 0) this._kick(t);
      if (s === 4 || s === 12) this._snare(t);
      if (s % 4 === 2) this._hat(t, 0.11);
      else if (s % 2 === 1 && loop % 2 === 1) this._hat(t, 0.04);
      if (s % 2 === 0) this._bass(t, root + BASS[s / 2]);
      if (loop > 0 || s >= 8) {
        const i = ARP[s];
        this._arp(t, i === 3 ? chord[0] + 24 : chord[i] + 12);
      }
      if (s === 0) this._pad(t, chord, STEP * 16);

      this.step++;
      this.next += STEP;
    }
  }
}
