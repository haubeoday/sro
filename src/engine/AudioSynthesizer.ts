// Studio-Grade Offline Ancient Wuxia Web Audio Synthesizer
// - DynamicsCompressorNode master bus + Algorithmic ConvolverNode Reverb (warm temple/hall acoustics)
// - Realistic Virtual Instruments: Karplus-Strong Guzheng/Oud, Breath-filtered Dizi Bamboo Flute with vibrato,
//   Pitch-Envelope War/Darbuka Drums, Warm Lowpass Pad, Crystal Wind Chimes
// - 4 Regional BGM Themes with smooth 2-second crossfade (Jangan, Desert, Karakoram Snow, Qin Tomb / Boss Combat)
// - Layered Foley Combat SFX (Transient + Body + Tail) with ±8% pitch randomization

export type BgmTheme = 'jangan' | 'desert' | 'snow' | 'boss_tomb';

export type SfxName =
  | 'slash'
  | 'spear'
  | 'crit'
  | 'bow'
  | 'fire'
  | 'fire_nuke'
  | 'lightning'
  | 'cold'
  | 'ice_shatter'
  | 'heal'
  | 'debuff'
  | 'levelup'
  | 'rare_drop'
  | 'pickup'
  | 'potion'
  | 'footstep'
  | 'zerk'
  | 'alchemy_forge'
  | 'alchemy_success'
  | 'alchemy_fail'
  | 'boss_spawn'
  | 'click';

export class AudioSynthesizer {
  private ctx: AudioContext | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private bgmBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Crossfade theme gains
  private themeGains: Record<BgmTheme, GainNode | null> = {
    jangan: null,
    desert: null,
    snow: null,
    boss_tomb: null,
  };
  private currentTheme: BgmTheme = 'jangan';
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  public bgmVolume = 0.28;
  public sfxVolume = 0.58;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      // Master DynamicsCompressor prevents any clipping/crackling in heavy AoE fights
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;
      comp.connect(ctx.destination);
      this.masterComp = comp;

      // Algorithmic Stereo Reverb Impulse Response (~1.6s warm ancient hall tail)
      const reverb = ctx.createConvolver();
      const irLen = Math.floor(ctx.sampleRate * 1.6);
      const irBuf = ctx.createBuffer(2, irLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = irBuf.getChannelData(ch);
        for (let i = 0; i < irLen; i++) {
          const decay = Math.pow(1 - i / irLen, 2.6);
          data[i] = (Math.random() * 2 - 1) * decay * 0.35;
        }
      }
      reverb.buffer = irBuf;
      const reverbWet = ctx.createGain();
      reverbWet.gain.value = 0.26;
      reverb.connect(reverbWet);
      reverbWet.connect(comp);
      this.reverbNode = reverb;

      // Reusable 2s white noise buffer for Foley whooshes, breath, drums & fire crackle
      const nBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let i = 0; i < nData.length; i++) nData[i] = Math.random() * 2 - 1;
      this.noiseBuffer = nBuf;

      // BGM & SFX buses
      this.bgmBus = ctx.createGain();
      this.bgmBus.connect(comp);
      this.bgmBus.connect(reverb);

      this.sfxBus = ctx.createGain();
      this.sfxBus.connect(comp);
      this.sfxBus.connect(reverb);

      // 4 Independent Theme Sub-Buses for Smooth 2-Second Crossfade
      for (const theme of ['jangan', 'desert', 'snow', 'boss_tomb'] as BgmTheme[]) {
        const g = ctx.createGain();
        g.gain.value = theme === this.currentTheme ? 1 : 0.0001;
        g.connect(this.bgmBus);
        this.themeGains[theme] = g;
      }

      this.applyVolumes();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.bgmBus) {
      this.bgmBus.gain.setTargetAtTime(this.muted ? 0 : this.bgmVolume * 0.55, now, 0.04);
    }
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume * 0.65, now, 0.03);
    }
  }

  public unlock() {
    this.ensureContext();
    this.startBGM();
  }

  public setTheme(theme: BgmTheme) {
    if (theme === this.currentTheme) return;
    this.currentTheme = theme;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Smooth 2-second crossfade between regions/boss battle
    for (const key of ['jangan', 'desert', 'snow', 'boss_tomb'] as BgmTheme[]) {
      const g = this.themeGains[key];
      if (!g) continue;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      g.gain.linearRampToValueAtTime(key === theme ? 1.0 : 0.0001, now + 2.0);
    }
  }

  // ==================== REALISTIC VIRTUAL INSTRUMENTS ====================

  // 1. Karplus-Strong Plucked String (Guzheng / Pipa / Silk Road Oud)
  private playPluckedString(freq: number, dur: number, vol: number, brightness: number, dest: AudioNode, delay = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    const sr = ctx.sampleRate;
    const samples = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, samples, sr);
    const out = buf.getChannelData(0);
    const period = Math.max(8, Math.round(sr / freq));
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) ring[i] = (Math.random() * 2 - 1) * 0.9;

    const damp = 0.992 + brightness * 0.006;
    let ptr = 0;
    for (let i = 0; i < samples; i++) {
      const nextPtr = (ptr + 1) % period;
      const avg = 0.5 * (ring[ptr] + ring[nextPtr]) * damp;
      out[i] = ring[ptr];
      ring[ptr] = avg;
      ptr = nextPtr;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1200 + brightness * 2800;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(ctx.currentTime + delay);
  }

  // 2. Dizi Bamboo Flute (Soft Triangle + Sine + Breath Noise + Vibrato LFO)
  private playDiziFlute(freq: number, dur: number, vol: number, dest: AudioNode, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const start = ctx.currentTime + delay;

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, start);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, start);

    // Subtle vibrato on sustained tail
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 5.4;
    lfoGain.gain.setValueAtTime(0, start);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.012, start + dur * 0.55);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    // Airy breath noise layer
    const breath = ctx.createBufferSource();
    breath.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq * 2.2;
    bp.Q.value = 4;
    const bGain = ctx.createGain();
    bGain.gain.value = 0.045;
    breath.connect(bp);
    bp.connect(bGain);

    const mix = ctx.createGain();
    mix.gain.setValueAtTime(0.001, start);
    mix.gain.linearRampToValueAtTime(vol, start + 0.14);
    mix.gain.setValueAtTime(vol * 0.85, start + dur * 0.7);
    mix.gain.exponentialRampToValueAtTime(0.001, start + dur);

    const overGain = ctx.createGain();
    overGain.gain.value = 0.14;
    osc1.connect(mix);
    osc2.connect(overGain);
    overGain.connect(mix);
    bGain.connect(mix);
    mix.connect(dest);

    osc1.start(start);
    osc2.start(start);
    lfo.start(start);
    breath.start(start);
    osc1.stop(start + dur + 0.05);
    osc2.stop(start + dur + 0.05);
    lfo.stop(start + dur + 0.05);
    breath.stop(start + dur + 0.05);
  }

  // 3. War Drum / Darbuka Percussion
  private playDrum(baseFreq: number, endFreq: number, dur: number, vol: number, dest: AudioNode, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), t + dur * 0.65);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);

    // Drum skin slap transient
    const slap = ctx.createBufferSource();
    slap.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = baseFreq * 5;
    hp.Q.value = 1.5;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(vol * 0.25, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    slap.connect(hp);
    hp.connect(sg);
    sg.connect(dest);
    slap.start(t);
    slap.stop(t + 0.08);
  }

  // 4. Crystal Chime / Bronze Bell
  private playChime(freq: number, dur: number, vol: number, dest: AudioNode, delay = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    for (const [mult, amp] of [[1, 1], [2.76, 0.3], [5.4, 0.1]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mult, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol * amp, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur / mult);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }
  }

  // 5. Warm Atmospheric Pad
  private playPad(freq: number, dur: number, vol: number, dest: AudioNode) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, t);
    lp.frequency.linearRampToValueAtTime(750, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(280, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // ==================== 4-THEME DYNAMIC BGM SEQUENCER ====================
  public startBGM() {
    if (this.bgmTimer !== null) return;

    // Scales:
    // Jangan: D Major Pentatonic (D4, E4, F#4, A4, B4, D5, E5)
    const janganSeq = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 493.88, 440.0, 369.99, 329.63, 293.66, 440.0, 587.33, 659.25, 587.33, 440.0];
    // Desert: D Hijaz / Phrygian Dominant (D3, Eb3, F#3, G3, A3, Bb3, C4, D4)
    const desertSeq = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 220.0, 185.0, 155.56, 146.83, 220.0, 261.63, 293.66, 233.08, 220.0, 185.0];
    // Snow: High A Minor Pentatonic Crystal Chimes (A4, C5, D5, E5, G5, A5)
    const snowSeq = [440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 659.25, 587.33];
    // Boss/Tomb: Dramatic D Minor Tension (D3, F3, G3, A3, Bb3, D4)
    const bossSeq = [146.83, 146.83, 174.61, 146.83, 196.0, 220.0, 233.08, 220.0];

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || this.bgmVolume <= 0.01) return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const step = this.bgmStep++;

      // Only trigger voices for themes whose gain is currently audible (> 0.02)
      const gJangan = this.themeGains.jangan;
      if (gJangan && gJangan.gain.value > 0.02) {
        const note = janganSeq[step % janganSeq.length];
        this.playPluckedString(note, 1.5, 0.24, 0.72, gJangan);
        if (step % 4 === 0) {
          this.playDiziFlute(note * 1.5 > 900 ? note : note * 2, 1.8, 0.14, gJangan, 0.18);
          this.playPad(146.83, 3.2, 0.08, gJangan);
        }
      }

      const gDesert = this.themeGains.desert;
      if (gDesert && gDesert.gain.value > 0.02) {
        const note = desertSeq[step % desertSeq.length];
        this.playPluckedString(note, 1.2, 0.28, 0.45, gDesert);
        // Darbuka hand-drum groove
        if (step % 2 === 0) this.playDrum(115, 52, 0.24, 0.24, gDesert);
        else this.playDrum(240, 130, 0.12, 0.12, gDesert);
        if (step % 4 === 0) this.playPad(146.83, 2.8, 0.09, gDesert);
      }

      const gSnow = this.themeGains.snow;
      if (gSnow && gSnow.gain.value > 0.02) {
        if (step % 2 === 0) {
          const note = snowSeq[(step / 2) % snowSeq.length];
          this.playChime(note * 2, 2.1, 0.1, gSnow);
        }
        if (step % 4 === 1) {
          this.playDiziFlute(snowSeq[step % snowSeq.length], 2.2, 0.12, gSnow);
          this.playPad(220, 3.6, 0.08, gSnow);
        }
      }

      const gBoss = this.themeGains.boss_tomb;
      if (gBoss && gBoss.gain.value > 0.02) {
        const note = bossSeq[step % bossSeq.length];
        this.playDrum(95, 38, 0.34, 0.36, gBoss);
        this.playDrum(135, 55, 0.18, 0.22, gBoss, 0.28);
        this.playPluckedString(note * 2, 0.65, 0.26, 0.85, gBoss);
        this.playPluckedString(note * 2, 0.55, 0.2, 0.8, gBoss, 0.28);
        if (step % 4 === 0) this.playPad(73.42, 2.5, 0.14, gBoss);
      }
    }, 560);
  }

  public stopBGM() {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  // ==================== LAYERED FOLEY COMBAT SFX (±8% PITCH VARIATION) ====================
  private playNoiseSweep(fStart: number, fEnd: number, dur: number, vol: number, Q = 2.0, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer || !this.sfxBus) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = Q;
    flt.frequency.setValueAtTime(fStart, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  public play(sfx: SfxName) {
    if (this.muted || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const dest = this.sfxBus;
    const t = ctx.currentTime;
    // ±8% natural pitch variation so repeated combat sounds stay fresh
    const pv = 0.92 + Math.random() * 0.16;

    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0 * pv, t + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1 * pv), t + delay + dur);
      g.gain.setValueAtTime(vol, t + delay);
      g.gain.exponentialRampToValueAtTime(0.001, t + delay + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(t + delay);
      osc.stop(t + delay + dur + 0.02);
    };

    switch (sfx) {
      case 'slash':
        // Whoosh + steel slice + body thud
        this.playNoiseSweep(2400 * pv, 520 * pv, 0.13, 0.24, 1.8);
        tone('triangle', 920, 260, 0.09, 0.14);
        this.playDrum(120 * pv, 48, 0.1, 0.2, dest, 0.03);
        break;

      case 'spear':
        // Deeper heavy polearm air tear + deep impact punch
        this.playNoiseSweep(1300 * pv, 260 * pv, 0.17, 0.28, 1.4);
        this.playDrum(98 * pv, 38, 0.16, 0.3, dest, 0.02);
        break;

      case 'crit':
        // Heavy sub-bass impact + crisp cold steel ring
        this.playDrum(110 * pv, 34, 0.22, 0.42, dest);
        this.playNoiseSweep(3400 * pv, 600 * pv, 0.15, 0.26, 2.2);
        this.playChime(1480 * pv, 0.36, 0.18, dest, 0.01);
        break;

      case 'bow':
        // Bowstring twang + arrow whistle + impact thwack
        this.playPluckedString(210 * pv, 0.16, 0.26, 0.65, dest);
        this.playNoiseSweep(3200 * pv, 1200 * pv, 0.1, 0.16, 4.5, 0.02);
        break;

      case 'fire':
        // Filtered crackle blaze + low whoosh
        this.playNoiseSweep(950 * pv, 220 * pv, 0.34, 0.3, 1.0);
        this.playDrum(130 * pv, 42, 0.26, 0.28, dest);
        break;

      case 'fire_nuke':
        // Dragon roar + booming sub-bass meteor detonation!
        this.playNoiseSweep(1400 * pv, 140 * pv, 0.55, 0.36, 0.8);
        this.playDrum(92 * pv, 28, 0.52, 0.52, dest);
        this.playDrum(140 * pv, 36, 0.38, 0.34, dest, 0.12);
        break;

      case 'cold':
        // Icy wind howl + high crystal shimmer
        this.playNoiseSweep(2800 * pv, 900 * pv, 0.28, 0.18, 3.2);
        this.playChime(1680 * pv, 0.45, 0.14, dest);
        this.playChime(2240 * pv, 0.38, 0.1, dest, 0.05);
        break;

      case 'ice_shatter':
        this.playChime(2100 * pv, 0.25, 0.14, dest);
        this.playChime(2950 * pv, 0.22, 0.12, dest, 0.03);
        this.playNoiseSweep(4500 * pv, 1400 * pv, 0.14, 0.16, 2.5);
        break;

      case 'lightning':
        // Sharp thunder crack + deep rolling thunder tail + electric zap
        this.playNoiseSweep(5200 * pv, 420 * pv, 0.14, 0.35, 1.2);
        this.playDrum(85 * pv, 28, 0.55, 0.44, dest, 0.04);
        this.playNoiseSweep(720 * pv, 110 * pv, 0.52, 0.22, 0.9, 0.06);
        break;

      case 'heal':
        // Soft harp & bronze bell chord
        this.playChime(587.33, 0.7, 0.16, dest, 0);
        this.playChime(880.0, 0.85, 0.14, dest, 0.08);
        this.playChime(1174.66, 0.9, 0.12, dest, 0.16);
        break;

      case 'debuff':
        tone('triangle', 320, 140, 0.28, 0.22);
        this.playNoiseSweep(1200, 380, 0.24, 0.14, 3.0);
        break;

      case 'pickup':
        this.playChime(1180 * pv, 0.18, 0.13, dest);
        break;

      case 'potion':
        tone('sine', 420, 680, 0.12, 0.16);
        tone('sine', 560, 880, 0.14, 0.12, 0.06);
        break;

      case 'footstep':
        this.playNoiseSweep(520 * pv, 180 * pv, 0.05, 0.07, 1.5);
        break;

      case 'rare_drop':
        // Iconic sparkling Golden Chime Arpeggio for SOS/SOM/SUN!
        this.playChime(880, 0.9, 0.24, dest, 0);
        this.playChime(1174.66, 1.0, 0.24, dest, 0.09);
        this.playChime(1479.98, 1.1, 0.24, dest, 0.18);
        this.playChime(1760, 1.35, 0.26, dest, 0.27);
        break;

      case 'levelup':
        // Ascending Pentatonic Harp + Bell Fanfare
        [587.33, 659.25, 739.99, 880, 1174.66].forEach((f, idx) => {
          this.playPluckedString(f, 0.9, 0.24, 0.85, dest, idx * 0.075);
        });
        this.playChime(1174.66, 1.4, 0.22, dest, 0.32);
        break;

      case 'zerk':
        // Deep gathering roar + shockwave burst
        tone('triangle', 95, 320, 0.42, 0.26);
        this.playNoiseSweep(320, 2600, 0.36, 0.24, 1.2);
        this.playDrum(82, 26, 0.55, 0.5, dest, 0.12);
        break;

      case 'alchemy_forge':
        // Rhythmic anvil hammer clangs
        this.playChime(1320, 0.32, 0.2, dest, 0);
        this.playChime(1420, 0.32, 0.2, dest, 0.45);
        this.playChime(1520, 0.36, 0.22, dest, 0.9);
        break;

      case 'alchemy_success':
        this.playChime(587.33, 1.0, 0.24, dest, 0);
        this.playChime(739.99, 1.0, 0.24, dest, 0.1);
        this.playChime(880.0, 1.2, 0.26, dest, 0.2);
        this.playChime(1174.66, 1.5, 0.28, dest, 0.32);
        break;

      case 'alchemy_fail':
        // Ceramic/crystal shatter
        this.playNoiseSweep(3800, 620, 0.28, 0.28, 1.5);
        this.playChime(460, 0.32, 0.18, dest);
        this.playChime(310, 0.4, 0.18, dest, 0.07);
        break;

      case 'boss_spawn':
        // Deep ancient war horn
        tone('triangle', 146.83, 138.59, 0.9, 0.34);
        tone('sine', 220.0, 207.65, 0.95, 0.22, 0.08);
        this.playDrum(72, 28, 0.7, 0.46, dest);
        break;

      case 'click':
        this.playChime(980, 0.07, 0.09, dest);
        break;
    }
  }
}

export const audioSys = new AudioSynthesizer();
