import { PhaseKey, SoundStyle, VoiceLang, VoicePrompts } from '../types/breathing';

export function splitVoiceSegments(rawText: string): string[] {
  const raw = rawText.trim();
  if (!raw) return [];
  const parts = raw
    .split(/\s*(?:\/{2,}|\/\s+\/|／／+|\\{2,})\s*/)
    .map((p) => p.trim());
  while (parts.length > 0 && parts[parts.length - 1] === '') {
    parts.pop();
  }
  return parts.some((p) => p.length > 0) ? parts : [];
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private activeGlideNodes: { osc: OscillatorNode; gain: GainNode } | null = null;
  private activeWaterNodes: {
    sources: (AudioBufferSourceNode | OscillatorNode)[];
    gain: GainNode;
  } | null = null;
  private waterBuffer: AudioBuffer | null = null;
  private activeNoiseNode: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private keepAliveNode: { osc: OscillatorNode; gain: GainNode } | null = null;
  private cachedVoices: Partial<Record<VoiceLang, SpeechSynthesisVoice>> = {};

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getDefaultPhaseLang(phase: PhaseKey): VoiceLang {
    if (phase === 'hold1') return 'pt';
    if (phase === 'exhale') return 'en';
    if (phase === 'hold2') return 'nl';
    return 'es';
  }

  private getFallbackLocale(lang: VoiceLang): string {
    if (lang === 'en') return 'en-US';
    if (lang === 'pt') return 'pt-BR';
    if (lang === 'nl') return 'nl-NL';
    return 'es-MX';
  }

  private getVoiceForLang(lang: VoiceLang): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) {
      return this.cachedVoices[lang] ?? null;
    }

    const candidates = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
    if (!candidates.length) return null;

    let preferred: SpeechSynthesisVoice;
    if (lang === 'en') {
      preferred =
        candidates.find((v) =>
          /google|natural|samantha|daniel|karen|serena|aria|jenny|guy|alex/i.test(v.name)
        ) ||
        candidates.find((v) => v.lang.toLowerCase().includes('us')) ||
        candidates[0];
    } else if (lang === 'pt') {
      preferred =
        candidates.find((v) =>
          /google|natural|luciana|fernanda|felipe|francisca|antonio|joana|catarina/i.test(v.name)
        ) ||
        candidates.find((v) => v.lang.toLowerCase().includes('br')) ||
        candidates[0];
    } else if (lang === 'nl') {
      preferred =
        candidates.find((v) =>
          /google|natural|xander|ellen|claire|fleur|colette|maarten|fenna/i.test(v.name)
        ) ||
        candidates.find((v) => v.lang.toLowerCase().includes('nl')) ||
        candidates[0];
    } else {
      preferred =
        candidates.find((v) =>
          /google|natural|paulina|monica|helena|sabina|juan|diego/i.test(v.name)
        ) ||
        candidates.find(
          (v) => v.lang.toLowerCase().includes('mx') || v.lang.toLowerCase().includes('419')
        ) ||
        candidates[0];
    }

    this.cachedVoices[lang] = preferred;
    return preferred;
  }

  public unlock() {
    this.ensureContext();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  }

  public startKeepAlive() {
    const ctx = this.ensureContext();
    if (!ctx || this.keepAliveNode) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(20, ctx.currentTime);
      gain.gain.setValueAtTime(0.00001, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.keepAliveNode = { osc, gain };
    } catch {
      // Ignore if AudioContext is not ready
    }
  }

  public stopKeepAlive() {
    if (!this.keepAliveNode) return;
    try {
      this.keepAliveNode.osc.stop();
      this.keepAliveNode.osc.disconnect();
      this.keepAliveNode.gain.disconnect();
    } catch {
      // Ignore cleanup errors
    }
    this.keepAliveNode = null;
  }

  public stopVoice() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public speakText(text: string, lang: VoiceLang = 'es', cancelCurrent = true) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const cleanText = text
      .replace(/[/\\／]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!cleanText) return;
    try {
      if (cancelCurrent && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
        window.speechSynthesis.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(cleanText);
      const voice = this.getVoiceForLang(lang);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = this.getFallbackLocale(lang);
      }
      utterance.rate = 0.95;
      utterance.pitch = 1.0;
      utterance.volume = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis errors on unsupported browsers
    }
  }

  public getPhaseSegments(phase: PhaseKey, prompts: VoicePrompts): string[] {
    const config = prompts[phase];
    if (!config.enabled) return [];
    return splitVoiceSegments(config.text);
  }

  public speakPhaseSegment(
    phase: PhaseKey,
    prompts: VoicePrompts,
    segmentIndex = 0
  ): boolean {
    const segments = this.getPhaseSegments(phase, prompts);
    const text = segments[segmentIndex];
    if (!text) return false;
    const lang: VoiceLang = prompts[phase].lang ?? this.getDefaultPhaseLang(phase);
    this.speakText(text, lang);
    return true;
  }

  public speakPhase(phase: PhaseKey, prompts: VoicePrompts): boolean {
    return this.speakPhaseSegment(phase, prompts, 0);
  }

  public formatCheckInText(template: string, cyclesCompleted: number): string {
    const trimmed = template.trim();
    if (!trimmed) return '';
    return trimmed.replace(/\{ciclos\}/gi, String(cyclesCompleted));
  }

  public speakCheckIn(
    cyclesCompleted: number,
    prompts: VoicePrompts,
    firstPhase: PhaseKey
  ): boolean {
    const checkInText = prompts.checkIn.enabled
      ? this.formatCheckInText(prompts.checkIn.text, cyclesCompleted)
      : '';
    const firstSegments = this.getPhaseSegments(firstPhase, prompts);
    const phaseText = firstSegments[0] ?? '';
    const phaseLang: VoiceLang =
      prompts[firstPhase].lang ?? this.getDefaultPhaseLang(firstPhase);
    const checkInLang: VoiceLang = prompts.checkIn.lang ?? 'es';

    if (!phaseText && !checkInText) return false;

    if (phaseText && checkInText && phaseLang !== checkInLang) {
      this.speakText(phaseText, phaseLang, true);
      this.speakText(checkInText, checkInLang, false);
      return true;
    }

    const combined = [phaseText, checkInText].filter(Boolean).join('. ');
    const lang = phaseText ? phaseLang : checkInLang;
    this.speakText(combined, lang, true);
    return true;
  }

  public testPhrase(text: string, lang: VoiceLang = 'es') {
    this.unlock();
    const parts = splitVoiceSegments(text).filter((p) => p.length > 0);
    if (parts.length === 0) return;
    const joined = parts.join('. ');
    this.speakText(this.formatCheckInText(joined, 5), lang);
  }

  public testPhaseSound(sound: SoundStyle, phase: PhaseKey) {
    this.unlock();
    const previewDuration =
      sound === 'tibetan_bell'
        ? 4.2
        : sound === 'deep_water'
          ? 4.2
          : sound === 'continuous_beep'
            ? 3.2
            : 1.8;
    this.playPhaseCue(sound, phase, previewDuration, 1);
  }

  public previewSynthBreath(phase: 'inhale' | 'exhale', durationSeconds = 3.6) {
    this.unlock();
    this.stopActiveGlide();
    this.stopSynthBreathIntro();
    this.startSynthBreath(phase, durationSeconds, 1.0);
  }

  public playSynthBreathIntro(
    phase: PhaseKey,
    durationSeconds: number,
    volumeScale = 1
  ) {
    this.stopSynthBreathIntro();
    if (phase !== 'inhale' && phase !== 'exhale') return;
    const safeDur = Math.min(10, Math.max(0.2, durationSeconds));
    if (safeDur <= 0.15) return;
    this.startSynthBreath(phase, safeDur, volumeScale);
  }

  public stopSynthBreathIntro() {
    if (!this.activeNoiseNode || !this.ctx) return;
    try {
      const { source, gain } = this.activeNoiseNode;
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      source.stop(now + 0.09);
    } catch {
      // Ignore already stopped noise source
    }
    this.activeNoiseNode = null;
  }

  private startSynthBreath(
    phase: 'inhale' | 'exhale',
    durationSeconds: number,
    volumeScale = 1
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const safeDur = Math.max(0.2, Math.min(12, durationSeconds));
    const scale = Math.max(0.15, Math.min(1, volumeScale));
    const now = ctx.currentTime;
    const sampleCount = Math.ceil(ctx.sampleRate * (safeDur + 0.15));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Paul Kellet pink-noise approximation for warm, organic airflow
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < sampleCount; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    // Primary vocal-tract / mouth-throat resonance filter
    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.Q.setValueAtTime(phase === 'inhale' ? 1.8 : 1.15, now);

    // Secondary airy whisper band
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.Q.setValueAtTime(2.0, now);

    const bodyGain = ctx.createGain();
    const airGain = ctx.createGain();
    const masterGain = ctx.createGain();

    if (phase === 'inhale') {
      bodyFilter.frequency.setValueAtTime(480, now);
      bodyFilter.frequency.exponentialRampToValueAtTime(1150, now + safeDur * 0.6);
      bodyFilter.frequency.exponentialRampToValueAtTime(860, now + safeDur);

      airFilter.frequency.setValueAtTime(1900, now);
      airFilter.frequency.exponentialRampToValueAtTime(3100, now + safeDur * 0.7);
      airFilter.frequency.exponentialRampToValueAtTime(2400, now + safeDur);

      bodyGain.gain.setValueAtTime(0.85, now);
      airGain.gain.setValueAtTime(0.28, now);

      const peak = 0.82 * scale;
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.exponentialRampToValueAtTime(peak, now + Math.min(1.4, safeDur * 0.28));
      masterGain.gain.setValueAtTime(peak, now + Math.max(0.15, safeDur * 0.75));
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
    } else {
      bodyFilter.frequency.setValueAtTime(880, now);
      bodyFilter.frequency.exponentialRampToValueAtTime(560, now + safeDur * 0.45);
      bodyFilter.frequency.exponentialRampToValueAtTime(290, now + safeDur);

      airFilter.frequency.setValueAtTime(2400, now);
      airFilter.frequency.exponentialRampToValueAtTime(1350, now + safeDur);

      bodyGain.gain.setValueAtTime(1.0, now);
      airGain.gain.setValueAtTime(0.22, now);

      const peak = 0.9 * scale;
      const mid = Math.max(0.05, 0.45 * scale);
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.exponentialRampToValueAtTime(peak, now + Math.min(0.8, safeDur * 0.14));
      masterGain.gain.exponentialRampToValueAtTime(mid, now + safeDur * 0.6);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
    }

    source.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(masterGain);

    source.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(masterGain);

    masterGain.connect(ctx.destination);

    source.onended = () => {
      if (this.activeNoiseNode?.source === source) {
        this.activeNoiseNode = null;
      }
    };

    source.start(now);
    source.stop(now + safeDur + 0.08);
    this.activeNoiseNode = { source, gain: masterGain };
  }

  private stopActiveWater() {
    if (!this.activeWaterNodes || !this.ctx) return;
    try {
      const { sources, gain } = this.activeWaterNodes;
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      for (const node of sources) {
        try {
          node.stop(now + 0.1);
        } catch {
          // Ignore already stopped source
        }
      }
    } catch {
      // Ignore cleanup errors
    }
    this.activeWaterNodes = null;
  }

  public stopActiveGlide() {
    this.stopActiveWater();
    if (!this.activeGlideNodes || !this.ctx) return;
    try {
      const { osc, gain } = this.activeGlideNodes;
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.stop(now + 0.09);
    } catch {
      // Ignore already stopped oscillators
    }
    this.activeGlideNodes = null;
  }

  public playPhaseCue(
    sound: SoundStyle,
    phase: PhaseKey,
    durationSeconds: number,
    volumeScale = 1
  ) {
    this.stopActiveGlide();
    if (sound === 'none' || durationSeconds <= 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const scale = Math.max(0.1, Math.min(1, volumeScale));

    if (sound === 'beeps') {
      const freqMap: Record<PhaseKey, number> = {
        inhale: 528,
        hold1: 440,
        exhale: 396,
        hold2: 417,
      };
      this.playTone(ctx, freqMap[phase], now, 0.18, 0.12 * scale, 'sine');
      return;
    }

    if (sound === 'triple_beep') {
      const freqMap: Record<PhaseKey, number> = {
        inhale: 528,
        hold1: 440,
        exhale: 396,
        hold2: 417,
      };
      const freq = freqMap[phase];
      [0, 0.22, 0.44].forEach((offset) => {
        this.playTone(ctx, freq, now + offset, 0.14, 0.11 * scale, 'sine');
      });
      return;
    }

    if (sound === 'continuous_beep') {
      this.startContinuousBeep(ctx, phase, durationSeconds, scale);
      return;
    }

    if (sound === 'bell') {
      const freqMap: Record<PhaseKey, number> = {
        inhale: 432,
        hold1: 540,
        exhale: 324,
        hold2: 486,
      };
      const base = freqMap[phase];
      this.playBell(
        ctx,
        base,
        now,
        Math.min(2.2, Math.max(0.8, durationSeconds * 0.7)),
        scale
      );
      return;
    }

    if (sound === 'tibetan_bell') {
      const freqMap: Record<PhaseKey, number> = {
        inhale: 220,
        hold1: 261.63,
        exhale: 174.61,
        hold2: 196,
      };
      const decay = Math.min(7.5, Math.max(3.6, durationSeconds * 1.15));
      this.playTibetanBell(ctx, freqMap[phase], now, decay, scale);
      return;
    }

    if (sound === 'chime') {
      const chordMap: Record<PhaseKey, number[]> = {
        inhale: [523.25, 659.25],
        hold1: [587.33, 783.99],
        exhale: [493.88, 392.0],
        hold2: [440.0, 523.25],
      };
      const notes = chordMap[phase];
      notes.forEach((freq, idx) => {
        this.playTone(ctx, freq, now + idx * 0.09, 0.75, 0.08 * scale, 'triangle');
      });
      return;
    }

    if (sound === 'glide') {
      this.startGlide(ctx, phase, durationSeconds, scale);
      return;
    }

    if (sound === 'deep_water') {
      this.startDeepWater(ctx, phase, durationSeconds, scale);
    }
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    type: OscillatorType
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playBell(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    decay: number,
    scale = 1
  ) {
    const partials = [
      { ratio: 1, amp: 0.14 * scale },
      { ratio: 2, amp: 0.045 * scale },
      { ratio: 2.98, amp: 0.02 * scale },
    ];

    partials.forEach(({ ratio, amp }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * ratio, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(amp, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + decay + 0.03);
    });
  }

  private playTibetanBell(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    decay: number,
    scale = 1
  ) {
    // Deep fundamental + beating harmonic shimmer + metallic bowl overtones
    const partials = [
      { ratio: 1, amp: 0.14 * scale, durFactor: 1.0 },
      { ratio: 1.004, amp: 0.09 * scale, durFactor: 0.96 },
      { ratio: 2.0, amp: 0.045 * scale, durFactor: 0.75 },
      { ratio: 2.756, amp: 0.03 * scale, durFactor: 0.58 },
      { ratio: 5.404, amp: 0.012 * scale, durFactor: 0.35 },
    ];

    partials.forEach(({ ratio, amp, durFactor }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const partialDecay = Math.max(1.2, decay * durFactor);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * ratio, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(amp, startTime + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + partialDecay);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + partialDecay + 0.05);
    });
  }

  private startGlide(
    ctx: AudioContext,
    phase: PhaseKey,
    durationSeconds: number,
    scale = 1
  ) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);

    const safeDur = Math.max(0.2, durationSeconds);

    if (phase === 'inhale') {
      osc.frequency.setValueAtTime(196, now);
      osc.frequency.exponentialRampToValueAtTime(329.63, now + safeDur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.085 * scale, now + Math.min(0.35, safeDur * 0.25));
      gain.gain.setValueAtTime(0.085 * scale, now + Math.max(0.05, safeDur - 0.15));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
    } else if (phase === 'exhale') {
      osc.frequency.setValueAtTime(329.63, now);
      osc.frequency.exponentialRampToValueAtTime(174.61, now + safeDur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.085 * scale, now + Math.min(0.3, safeDur * 0.2));
      gain.gain.setValueAtTime(0.085 * scale, now + Math.max(0.05, safeDur - 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
    } else {
      const holdFreq = phase === 'hold1' ? 329.63 : 174.61;
      osc.frequency.setValueAtTime(holdFreq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.035 * scale, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
    }

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + safeDur + 0.04);

    this.activeGlideNodes = { osc, gain };
  }

  private startContinuousBeep(
    ctx: AudioContext,
    phase: PhaseKey,
    durationSeconds: number,
    scale = 1
  ) {
    // Deep, soothing subwoofer heartbeat base frequencies per phase
    const baseFreqMap: Record<PhaseKey, number> = {
      inhale: 68,
      hold1: 58,
      exhale: 52,
      hold2: 55,
    };

    const now = ctx.currentTime;
    const safeDur = Math.max(0.3, durationSeconds);
    const baseFreq = baseFreqMap[phase];

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);

    // Warm lowpass keeps the pulse soft, rounded, and chest-felt without ear fatigue
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140, now);
    filter.Q.setValueAtTime(0.8, now);

    const lubPeak = 0.28 * scale;
    const dubPeak = 0.19 * scale;
    const cycleInterval = 1.18;
    const maxBeats = 160;

    gain.gain.setValueAtTime(0.0001, now);

    const scheduleThump = (start: number, peak: number, attack: number, decay: number, fStart: number, fEnd: number) => {
      osc.frequency.setValueAtTime(fStart, start);
      osc.frequency.exponentialRampToValueAtTime(fEnd, start + Math.min(0.14, decay));

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    };

    for (let i = 0; i < maxBeats; i++) {
      const offset = i * cycleInterval;
      if (offset >= safeDur - 0.1) break;

      // First thump ("lub")
      const lubStart = now + offset;
      const lubDecay = Math.min(0.24, safeDur - offset - 0.02);
      if (lubDecay > 0.06) {
        scheduleThump(lubStart, lubPeak, 0.028, lubDecay, baseFreq * 1.38, baseFreq);
      }

      // Second softer thump ("dub")
      const dubOffset = offset + 0.25;
      if (dubOffset < safeDur - 0.08) {
        const dubStart = now + dubOffset;
        const dubDecay = Math.min(0.2, safeDur - dubOffset - 0.02);
        if (dubDecay > 0.06) {
          scheduleThump(
            dubStart,
            dubPeak,
            0.024,
            dubDecay,
            baseFreq * 1.24,
            baseFreq * 0.94
          );
        }
      }
    }

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + safeDur + 0.05);

    this.activeGlideNodes = { osc, gain };
  }

  private getOrCreateWaterBuffer(ctx: AudioContext): AudioBuffer {
    if (this.waterBuffer && this.waterBuffer.sampleRate === ctx.sampleRate) {
      return this.waterBuffer;
    }

    const durationSec = 5;
    const totalSamples = Math.floor(ctx.sampleRate * durationSec);
    const fadeSamples = Math.floor(ctx.sampleRate * 0.45);
    const rawLength = totalSamples + fadeSamples;
    const raw = new Float32Array(rawLength);

    // Warm deep brown noise layered with subtle pink noise for natural flowing water body
    let lastBrown = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < rawLength; i++) {
      const white = Math.random() * 2 - 1;
      lastBrown = (lastBrown + 0.028 * white) / 1.028;
      const brown = lastBrown * 3.1;

      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.075;
      b6 = white * 0.115926;

      raw[i] = Math.max(-1, Math.min(1, brown * 0.72 + pink * 0.34));
    }

    // Crossfade tail into head so looping is seamless with zero click
    const buffer = ctx.createBuffer(1, totalSamples, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < totalSamples; i++) {
      if (i < fadeSamples) {
        const t = i / fadeSamples;
        out[i] = raw[totalSamples + i] * (1 - t) + raw[i] * t;
      } else {
        out[i] = raw[i];
      }
    }

    this.waterBuffer = buffer;
    return buffer;
  }

  private startDeepWater(
    ctx: AudioContext,
    phase: PhaseKey,
    durationSeconds: number,
    scale = 1
  ) {
    const now = ctx.currentTime;
    const safeDur = Math.max(0.4, durationSeconds);

    const source = ctx.createBufferSource();
    source.buffer = this.getOrCreateWaterBuffer(ctx);
    source.loop = true;

    // Deep river body filter
    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.Q.setValueAtTime(0.75, now);

    // Swirling low-mid current filter for flowing water texture
    const flowFilter = ctx.createBiquadFilter();
    flowFilter.type = 'bandpass';
    flowFilter.Q.setValueAtTime(1.5, now);

    // Subtle warm bass boost
    const bassShelf = ctx.createBiquadFilter();
    bassShelf.type = 'lowshelf';
    bassShelf.frequency.setValueAtTime(105, now);
    bassShelf.gain.setValueAtTime(5.5, now);

    const bodyGain = ctx.createGain();
    const flowGain = ctx.createGain();
    const masterGain = ctx.createGain();

    // Gentle organic motion LFOs so water rolls instead of sounding static
    const waveLfo = ctx.createOscillator();
    waveLfo.type = 'sine';
    waveLfo.frequency.setValueAtTime(0.24, now);
    const waveToBody = ctx.createGain();
    const waveToFlow = ctx.createGain();
    waveToBody.gain.setValueAtTime(36, now);
    waveToFlow.gain.setValueAtTime(68, now);
    waveLfo.connect(waveToBody);
    waveLfo.connect(waveToFlow);
    waveToBody.connect(bodyFilter.frequency);
    waveToFlow.connect(flowFilter.frequency);

    const rippleLfo = ctx.createOscillator();
    rippleLfo.type = 'sine';
    rippleLfo.frequency.setValueAtTime(0.58, now);
    const rippleDepth = ctx.createGain();
    rippleDepth.gain.setValueAtTime(0.18, now);
    rippleLfo.connect(rippleDepth);
    rippleDepth.connect(flowGain.gain);

    bodyGain.gain.setValueAtTime(1.25, now);
    flowGain.gain.setValueAtTime(0.68, now);

    if (phase === 'exhale') {
      // Smooth bass-forward descrescendo mimicking calm deep flowing water releasing tension
      bodyFilter.frequency.setValueAtTime(420, now);
      bodyFilter.frequency.exponentialRampToValueAtTime(210, now + safeDur * 0.5);
      bodyFilter.frequency.exponentialRampToValueAtTime(102, now + safeDur);

      flowFilter.frequency.setValueAtTime(330, now);
      flowFilter.frequency.exponentialRampToValueAtTime(165, now + safeDur * 0.52);
      flowFilter.frequency.exponentialRampToValueAtTime(92, now + safeDur);

      const peak = 0.85 * scale;
      const mid = Math.max(0.06, 0.36 * scale);
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(peak, now + Math.min(0.42, safeDur * 0.14));
      masterGain.gain.exponentialRampToValueAtTime(mid, now + safeDur * 0.55);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
    } else if (phase === 'inhale') {
      bodyFilter.frequency.setValueAtTime(118, now);
      bodyFilter.frequency.exponentialRampToValueAtTime(360, now + safeDur * 0.78);
      bodyFilter.frequency.exponentialRampToValueAtTime(300, now + safeDur);

      flowFilter.frequency.setValueAtTime(105, now);
      flowFilter.frequency.exponentialRampToValueAtTime(295, now + safeDur * 0.8);
      flowFilter.frequency.exponentialRampToValueAtTime(240, now + safeDur);

      const peak = 0.78 * scale;
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.exponentialRampToValueAtTime(peak, now + safeDur * 0.68);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
    } else {
      const holdCutoff = phase === 'hold1' ? 185 : 130;
      bodyFilter.frequency.setValueAtTime(holdCutoff, now);
      bodyFilter.frequency.exponentialRampToValueAtTime(Math.max(85, holdCutoff * 0.65), now + safeDur);

      flowFilter.frequency.setValueAtTime(holdCutoff * 0.88, now);
      flowFilter.frequency.exponentialRampToValueAtTime(Math.max(75, holdCutoff * 0.6), now + safeDur);

      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.32 * scale, now + Math.min(0.3, safeDur * 0.25));
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
    }

    source.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(bassShelf);

    source.connect(flowFilter);
    flowFilter.connect(flowGain);
    flowGain.connect(bassShelf);

    bassShelf.connect(masterGain);
    masterGain.connect(ctx.destination);

    source.onended = () => {
      if (this.activeWaterNodes?.gain === masterGain) {
        this.activeWaterNodes = null;
      }
    };

    source.start(now, Math.random() * 2.5);
    waveLfo.start(now);
    rippleLfo.start(now);

    const stopAt = now + safeDur + 0.08;
    source.stop(stopAt);
    waveLfo.stop(stopAt);
    rippleLfo.stop(stopAt);

    this.activeWaterNodes = {
      sources: [source, waveLfo, rippleLfo],
      gain: masterGain,
    };
  }
}

export const soundEngine = new SoundEngine();
