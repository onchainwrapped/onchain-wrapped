// Ambient synthwave / cyber-chill soundtrack using Web Audio API (zero external copyrighted audio)
class AmbientMusicPlayer {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.playing = false;
    this.muted = false;
    this._timer = 0;
    this._step = 0;
    try {
      this.muted = localStorage.getItem('yappers_music_muted') === '1';
    } catch {}
  }

  _ensureCtx() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1350;
    this.filter.Q.value = 0.7;

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;
    this.filter.connect(this.master);
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  _playVoice(freq, dur, vol, type = 'sine', attack = 0.12) {
    if (!this.ctx || !this.filter || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.filter);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  _tick() {
    if (!this.playing || this.muted || !this.ctx || this.ctx.state !== 'running') return;
    // Dreamy cyber progression: Am9 -> Fmaj7 -> Cmaj9 -> G6
    const chords = [
      { bass: 110.0, pad: [220.0, 261.63, 329.63, 392.0, 493.88], arp: [523.25, 659.25, 493.88, 783.99] },
      { bass: 87.31, pad: [174.61, 220.0, 261.63, 329.63], arp: [440.0, 523.25, 659.25, 523.25] },
      { bass: 130.81, pad: [261.63, 329.63, 392.0, 493.88, 587.33], arp: [659.25, 783.99, 587.33, 987.77] },
      { bass: 98.0,  pad: [196.0, 246.94, 293.66, 329.63], arp: [493.88, 587.33, 659.25, 783.99] }
    ];
    const bar = Math.floor(this._step / 8) % chords.length;
    const sub = this._step % 8;
    const ch = chords[bar];

    if (sub === 0) {
      this._playVoice(ch.bass, 2.75, 0.14, 'triangle', 0.18);
      ch.pad.forEach(f => this._playVoice(f, 2.8, 0.042, 'sine', 0.55));
    }
    if (sub % 2 === 0) {
      const note = ch.arp[(sub / 2) % ch.arp.length];
      this._playVoice(note, 0.65, 0.038, 'triangle', 0.04);
    }
    this._step++;
  }

  async start() {
    if (this.muted) return false;
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try { await ctx.resume(); } catch { return false; }
    }
    if (!this.playing) {
      this.playing = true;
      const t = ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(0.24, t, 0.35);
      this._tick();
      this._timer = setInterval(() => this._tick(), 345);
    }
    return true;
  }

  stop() {
    this.playing = false;
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = 0;
    }
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(0.0001, t, 0.15);
    }
  }

  async toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem('yappers_music_muted', this.muted ? '1' : '0'); } catch {}
    if (this.muted) {
      this.stop();
    } else {
      await this.start();
    }
    return !this.muted;
  }
}

export const siteMusic = new AmbientMusicPlayer();
