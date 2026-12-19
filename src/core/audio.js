// Procedural WebAudio soundscape: ship engine, sea ambience and interface / horn synthesis. No audio assets.
export class AudioEngine {
  constructor() {
    this.ctx = null; this.master = null; this.volume = 0.7; this.muted = false; this.started = false;
    this.engine = null; this.amb = null; this.engineTarget = { rpm: 0.2, load: 0.2, sea: 0.4 };
  }
  start() {
    if (this.started) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.volume; this.master.connect(this.ctx.destination);
      this._buildNoise(); this._buildEngine(); this._buildAmbience(); this.started = true;
    } catch (e) { console.warn('audio init failed', e); }
  }
  _noiseBuffer(seconds = 2.5) {
    const ctx = this.ctx; const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate); const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + 0.029 * w; b1 = 0.985 * b1 + 0.032 * w; b2 = 0.95 * b2 + 0.048 * w; d[i] = (b0 + b1 + b2 + w * 0.12) * 0.5; }
    return buf;
  }
  _buildNoise() { this.noiseBuf = this._noiseBuffer(3); }
  _buildEngine() {
    const ctx = this.ctx; const g = ctx.createGain(); g.gain.value = 0; g.connect(this.master);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.7; lp.connect(g);
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 44;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 88;
    const o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.value = 22;
    const g2 = ctx.createGain(); g2.gain.value = 0.5; o2.connect(g2); g2.connect(lp); o1.connect(lp);
    const g3 = ctx.createGain(); g3.gain.value = 0.35; o3.connect(g3); g3.connect(g);
    // rumble noise
    const ns = ctx.createBufferSource(); ns.buffer = this.noiseBuf; ns.loop = true; const nlp = ctx.createBiquadFilter(); nlp.type = 'lowpass'; nlp.frequency.value = 140; const ng = ctx.createGain(); ng.gain.value = 0.5; ns.connect(nlp); nlp.connect(ng); ng.connect(g);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.27; const lg = ctx.createGain(); lg.gain.value = 0.012; lfo.connect(lg); lg.connect(g.gain);
    o1.start(); o2.start(); o3.start(); ns.start(); lfo.start();
    this.engine = { gain: g, lp, o1, o2, o3, lfo };
  }
  _buildAmbience() {
    const ctx = this.ctx; const g = ctx.createGain(); g.gain.value = 0.0; g.connect(this.master);
    const ns = ctx.createBufferSource(); ns.buffer = this.noiseBuf; ns.loop = true; ns.playbackRate.value = 0.8;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.45;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700;
    ns.connect(bp); bp.connect(lp); lp.connect(g);
    // slow swell modulation
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; const lg = ctx.createGain(); lg.gain.value = 240; lfo.connect(lg); lg.connect(bp.frequency);
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.17; const lg2 = ctx.createGain(); lg2.gain.value = 0.035; lfo2.connect(lg2); lg2.connect(g.gain);
    ns.start(); lfo.start(); lfo2.start();
    // high wind layer
    const ns2 = ctx.createBufferSource(); ns2.buffer = this.noiseBuf; ns2.loop = true; ns2.playbackRate.value = 1.4;
    const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1500; hp.Q.value = 0.6; const wg = ctx.createGain(); wg.gain.value = 0; ns2.connect(hp); hp.connect(wg); wg.connect(this.master); ns2.start();
    this.amb = { gain: g, wind: wg, bp };
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = this.muted ? 0 : v; }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : this.volume; }
  setScene({ engine = 0.15, enginePitch = 0.6, sea = 0.4, wind = 0.1 }) { this.engineTarget = { engine, enginePitch, sea, wind }; }
  update(dt) {
    if (!this.started) return; const t = performance.now() / 1000; const e = this.engine, a = this.amb, tg = this.engineTarget;
    if (e) {
      e.gain.gain.setTargetAtTime(tg.engine * 0.11, this.ctx.currentTime, 0.25);
      const f = 30 + tg.enginePitch * 28; e.o1.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.3); e.o2.frequency.setTargetAtTime(f * 2.02, this.ctx.currentTime, 0.3); e.o3.frequency.setTargetAtTime(f * 0.5, this.ctx.currentTime, 0.3);
      e.lp.frequency.setTargetAtTime(150 + tg.enginePitch * 260, this.ctx.currentTime, 0.3);
    }
    if (a) { a.gain.gain.setTargetAtTime(tg.sea * 0.10, this.ctx.currentTime, 0.5); a.wind.gain.setTargetAtTime(tg.wind * 0.06, this.ctx.currentTime, 0.6); }
  }
  _env(g, t0, a, d, peak) { g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); }
  play(name) {
    if (!this.started || !this.ctx || this.muted) return; const ctx = this.ctx, t = ctx.currentTime;
    const tone = (freq, dur, type = 'sine', peak = 0.15, when = 0, slide = null) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t + when); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + when + dur);
      o.connect(g); g.connect(this.master); this._env(g, t + when, 0.008, dur, peak); o.start(t + when); o.stop(t + when + dur + 0.08);
    };
    const noiseBurst = (dur, freq, q, peak, type = 'bandpass') => { const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); s.connect(f); f.connect(g); g.connect(this.master); this._env(g, t, 0.006, dur, peak); s.start(t); s.stop(t + dur + 0.1); };
    switch (name) {
      case 'click': tone(880, 0.05, 'triangle', 0.05); break;
      case 'accept': tone(523, 0.09, 'triangle', 0.1); tone(659, 0.09, 'triangle', 0.1, 0.08); tone(784, 0.16, 'triangle', 0.11, 0.16); break;
      case 'success': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.11, i * 0.09)); break;
      case 'upgrade': [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'sawtooth', 0.06, i * 0.08)); break;
      case 'horn': {
        const g = ctx.createGain(); g.gain.value = 0; g.connect(this.master); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 1.2; lp.connect(g);
        [98, 123.5, 146.8].forEach((f) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const gg = ctx.createGain(); gg.gain.value = 0.33; o.connect(gg); gg.connect(lp); o.start(t); o.stop(t + 2.6); });
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2, t + 0.18); g.gain.setValueAtTime(0.18, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
        break;
      }
      case 'thud': noiseBurst(0.4, 90, 0.8, 0.5, 'lowpass'); tone(58, 0.35, 'sine', 0.3, 0, 34); break;
      case 'alarm': for (let i = 0; i < 3; i++) { tone(880, 0.13, 'square', 0.05, i * 0.22); tone(660, 0.13, 'square', 0.05, i * 0.22 + 0.11); } break;
      case 'craneBeep': tone(1180, 0.05, 'square', 0.022); break;
      case 'crane': tone(660, 0.12, 'square', 0.05); tone(880, 0.12, 'square', 0.05, 0.18); tone(660, 0.12, 'square', 0.05, 0.36); break;
      case 'radio': noiseBurst(0.12, 1800, 2, 0.05); tone(1320, 0.05, 'sine', 0.04); break;
      default: tone(700, 0.05, 'triangle', 0.05);
    }
  }
}
