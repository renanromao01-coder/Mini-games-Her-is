import { CHARACTER_MAP, PowerSoundProfile } from '../data/characters';

export type CharacterSoundEvent = 'tap' | 'ult' | 'spawn';

class ArcadeAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private mp3Cache = new Map<string, HTMLAudioElement | 'missing'>();

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playCharacterSound(charId: string, event: CharacterSoundEvent) {
    if (this.muted) return;
    const key = `${charId}_${event}`;
    const cached = this.mp3Cache.get(key);

    if (cached && cached !== 'missing') {
      const clone = cached.cloneNode(true) as HTMLAudioElement;
      clone.volume = event === 'ult' ? 0.85 : 0.65;
      clone.play().catch(() => {
        this.playSynthForCharacter(charId, event);
      });
      return;
    }

    if (cached === 'missing') {
      this.playSynthForCharacter(charId, event);
      return;
    }

    // Attempt to probe local MP3 once; meanwhile play synth immediately for zero latency
    this.playSynthForCharacter(charId, event);

    const url = `./assets/sounds/${key}.mp3`;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.oncanplaythrough = () => {
      this.mp3Cache.set(key, audio);
    };
    audio.onerror = () => {
      this.mp3Cache.set(key, 'missing');
    };
    audio.src = url;
  }

  private playSynthForCharacter(charId: string, event: CharacterSoundEvent) {
    const char = CHARACTER_MAP[charId];
    const profile: PowerSoundProfile = char?.soundProfile || 'laser';

    if (event === 'spawn') {
      this.synthSpawn(profile);
      return;
    }
    if (event === 'ult') {
      this.synthUltimate(profile);
      return;
    }
    this.synthTap(profile);
  }

  private synthTap(profile: PowerSoundProfile) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    switch (profile) {
      case 'laser': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1120, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.14);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      }
      case 'heavy': {
        // Seismic punch + noise thump
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(170, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
        this.noiseBurst(ctx, now, 0.14, 0.18, 420);
        break;
      }
      case 'slash': {
        // Metallic adamantium/sword slice
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(1900, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.11);
        this.noiseBurst(ctx, now, 0.08, 0.14, 2400);
        break;
      }
      case 'lightning': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.setValueAtTime(1450, now + 0.03);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.18);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
        this.noiseBurst(ctx, now, 0.16, 0.15, 1600);
        break;
      }
      case 'web_bio': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(860, now + 0.06);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.13);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
      }
      case 'magic': {
        [523.25, 659.25, 987.77].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + i * 0.025);
          gain.gain.setValueAtTime(0.1, now + i * 0.025);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + i * 0.025);
          osc.stop(now + 0.19);
        });
        break;
      }
      case 'water': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
        this.noiseBurst(ctx, now, 0.12, 0.11, 900);
        break;
      }
      case 'gadget':
      default: {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(680, now);
        osc.frequency.exponentialRampToValueAtTime(300, now + 0.09);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
        break;
      }
    }
  }

  private synthUltimate(profile: PowerSoundProfile) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Dramatic 16-bit rising power chord + deep explosion
    const baseFreq = profile === 'heavy' ? 110 : profile === 'lightning' ? 220 : 165;
    [1, 1.25, 1.5, 2].forEach((mult, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq * mult, now + i * 0.05);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * mult * 2.1, now + 0.42);
      gain.gain.setValueAtTime(0.12, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.05);
      osc.stop(now + 0.58);
    });

    this.noiseBurst(ctx, now + 0.1, 0.42, 0.25, 650);
  }

  private synthSpawn(profile: PowerSoundProfile) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = profile === 'heavy' ? [261, 329, 392] : [392, 523, 659];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      gain.gain.setValueAtTime(0.1, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.13);
    });
  }

  private noiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    volume: number,
    filterFreq: number,
  ) {
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(startTime);
    source.stop(startTime + duration + 0.01);
  }

  public playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.setValueAtTime(980, now + 0.03);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playCapsuleTick(pitchStep: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280 + pitchStep * 65, now);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [523.25, 659.25, 783.99, 1046.5];
    melody.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playHit() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.06);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  // ===================== DUELO: sons de golpe =====================

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    f0: number,
    f1: number,
    start: number,
    dur: number,
    vol: number,
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + dur);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  /** Zumbido subindo enquanto a carta vencedora junta energia. */
  public playStrikeCharge() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'sawtooth', 140, 620, now, 0.32, 0.07);
    this.tone(ctx, 'sine', 280, 1240, now, 0.32, 0.05);
  }

  /** Som do golpe saindo da carta, conforme o tipo de golpe. */
  public playStrikeLaunch(kind: string) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    switch (kind) {
      case 'beam':
        this.tone(ctx, 'sawtooth', 900, 600, now, 0.45, 0.09);
        this.tone(ctx, 'square', 1800, 1500, now, 0.45, 0.03);
        break;
      case 'bolt':
      case 'sky':
        this.noiseBurst(ctx, now, 0.3, 0.2, 5200);
        this.tone(ctx, 'square', 1400, 90, now, 0.28, 0.07);
        break;
      case 'breath':
        this.noiseBurst(ctx, now, 0.5, 0.18, 1400);
        break;
      case 'slash':
        this.tone(ctx, 'square', 2400, 500, now, 0.12, 0.06);
        this.noiseBurst(ctx, now, 0.1, 0.12, 6000);
        break;
      case 'snap':
        this.tone(ctx, 'square', 2600, 2200, now, 0.05, 0.12);
        break;
      case 'quake':
        this.tone(ctx, 'triangle', 90, 30, now, 0.5, 0.3);
        this.noiseBurst(ctx, now, 0.45, 0.2, 300);
        break;
      default:
        // punch / projectile: assobio rápido
        this.tone(ctx, 'sine', 500, 1500, now, 0.18, 0.08);
        this.noiseBurst(ctx, now, 0.16, 0.08, 2600);
    }
  }

  /** Impacto forte: estalo grave + ruído. */
  public playStrikeImpact(heavy = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'triangle', 190, 32, now, 0.32, 0.34 * heavy);
    this.tone(ctx, 'square', 120, 40, now, 0.12, 0.12 * heavy);
    this.noiseBurst(ctx, now, 0.22, 0.26 * heavy, 900);
  }

  /** Assobio caindo: a carta perdedora sai voando. */
  public playCardFlyOff() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'sine', 1300, 180, now, 0.55, 0.07);
  }

  public playCorrect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 987.77].forEach((f, i) => this.tone(ctx, 'square', f, f, now + i * 0.09, 0.16, 0.09));
  }

  public playWrong() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.tone(ctx, 'sawtooth', 220, 110, now, 0.35, 0.1);
  }

  /** Faixa de encontro temático entrando. */
  public playEncounterSting() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.noiseBurst(ctx, now, 0.25, 0.12, 3000);
    [392, 523.25, 783.99].forEach((f, i) => this.tone(ctx, 'square', f, f, now + 0.05 + i * 0.07, 0.2, 0.08));
  }

  public playGameOver() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 349, 311, 261].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.12;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }
}

export const audioEngine = new ArcadeAudioEngine();
