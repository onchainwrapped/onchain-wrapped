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
    const step=this._step++, beat=step%16, bar=Math.floor(step/16)%8;
    const note=n=>440*2**((n-69)/12);
    const [root,third,seventh]=[[38,3,10],[34,4,11],[41,4,11],[36,4,10],[38,3,10],[43,3,10],[34,4,11],[33,4,10]][bar];
    if(beat===0||beat===10)this._playVoice(note(root),beat===0?1.86:1.12,.18,'triangle',.045);
    if(!beat)[12,12+third,19,12+seventh].forEach(i=>this._playVoice(note(root+i),3.88,.055,'sine',.46));
    if([0,6,8,14].includes(beat))this._playVoice(52,.19,.16,'sine',.008);
    const melody=[[2,7,9,14],[3,5,10,12],[2,6,11],[1,7,10],[3,6,9,12],[2,5,10,13],[1,4,7],[2,10]][bar];
    const i=melody.indexOf(beat);
    if(i>=0){const n=note(root+24+[7,seventh,12+third,12][i]);this._playVoice(n,.78,.068,'triangle',.025);this._playVoice(n*2,.43,.017,'sine',.03)}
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
      this._timer = setInterval(() => this._tick(), 235);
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
