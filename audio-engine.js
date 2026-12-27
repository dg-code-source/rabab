export const SUR_ORDER = ['low', 'medium', 'high'];

export const SUR_PRESETS = {
  low: { id: 'low', label: 'Low', note: 'A#3', freq: 233.08 },
  medium: { id: 'medium', label: 'Medium', note: 'C#4', freq: 277.18 },
  high: { id: 'high', label: 'High', note: 'E4', freq: 329.63 }
};

export const DEFAULT_SUR = 'medium';

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Computes exact fractional delay length in samples for the Karplus-Strong loop
 * including phase delay compensation for both the 2-point averaging filter and
 * the extra one-pole gut-string damping filter.
 */
export function computeDelaySamples(freq, sampleRate, damping) {
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const avgDelay = 0.5;
  const dampDelay = Math.atan2(damping * Math.sin(w0), 1 - damping * Math.cos(w0)) / w0;
  return Math.max(4, sampleRate / freq - avgDelay - dampDelay);
}

/**
 * Pre-renders a warm, dry, woody Punjabi rabab pluck into a Float32Array.
 * Avoids live DelayNode feedback loops so upper notes remain accurately tuned.
 */
export function synthesizeRababNote(freq, sampleRate, seed = 1337) {
  const clampedFreq = Math.max(80, Math.min(1800, freq));
  const durationSec = Math.max(1.25, Math.min(2.05, 1.9 - (clampedFreq - 200) * 0.0011));
  const length = Math.ceil(durationSec * sampleRate);
  const out = new Float32Array(length);

  // Stronger gut-string damping and shorter effective decay than metallic sitar strings,
  // eased slightly on upper notes so सां/रें sustain naturally during holds and meend glides.
  const pitchNorm = Math.max(0, Math.min(1, (clampedFreq - 180) / 520));
  const damping = 0.08 + 0.12 * (1 - pitchNorm);
  const decaySec = 1.75 - 0.22 * pitchNorm;
  const loopGain = Math.min(0.996, Math.pow(0.002, 1 / (clampedFreq * decaySec)));

  const delaySamples = computeDelaySamples(clampedFreq, sampleRate, damping);
  const periodLen = Math.max(4, Math.ceil(delaySamples));
  const stringBuf = new Float32Array(length);
  const rand = createSeededRandom((seed + Math.round(clampedFreq * 100)) >>> 0);

  // Warm filtered noise excitation for a soft wooden plectrum pluck.
  const exc = new Float32Array(periodLen);
  const excCutoff = 1350 + 650 * pitchNorm;
  const excAlpha = Math.min(0.45, Math.max(0.08, (2 * Math.PI * excCutoff) / sampleRate));
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < periodLen; i++) {
    const white = rand() * 2 - 1;
    lp1 += excAlpha * (white - lp1);
    lp2 += excAlpha * (lp1 - lp2);
    // Gentle onset/offset taper to avoid sharp brittle transients.
    const env = Math.sin((Math.PI * (i + 0.5)) / periodLen);
    exc[i] = lp2 * (0.45 + 0.55 * env);
  }

  // Subtle pluck-position comb filter for round wooden body tone.
  const pluckOffset = Math.max(1, Math.round(periodLen * 0.24));
  for (let i = 0; i < periodLen; i++) {
    stringBuf[i] = exc[i] - 0.32 * exc[(i - pluckOffset + periodLen) % periodLen];
  }

  let prevAvgInput = stringBuf[0];
  let prevDamp = stringBuf[0];
  let dcX = 0;
  let dcY = 0;

  // Very subtle skin-resonator attack knock ("tock" around 240-290 Hz).
  const bodyFreq = 245 + 38 * pitchNorm;
  const bodyOmega = (2 * Math.PI * bodyFreq) / sampleRate;
  const bodyDecay = Math.exp(-1 / (0.022 * sampleRate));
  let bodyEnv = 0.055;

  for (let i = 0; i < length; i++) {
    if (i >= periodLen) {
      const readPos = i - delaySamples;
      const idx0 = Math.floor(readPos);
      const frac = readPos - idx0;
      const delayed = stringBuf[idx0] * (1 - frac) + stringBuf[idx0 + 1] * frac;

      // 2-point averaging filter (kills Nyquist completely) + one-pole gut damping.
      const avg = 0.5 * (delayed + prevAvgInput);
      prevAvgInput = delayed;

      const damped = (1 - damping) * avg + damping * prevDamp;
      prevDamp = damped;

      stringBuf[i] = damped * loopGain;
    }

    const knock = bodyEnv * Math.sin(bodyOmega * i);
    bodyEnv *= bodyDecay;

    // Gentle DC blocker keeps the waveform centered.
    const mixed = stringBuf[i] + knock;
    const dcFree = mixed - dcX + 0.995 * dcY;
    dcX = mixed;
    dcY = dcFree;
    out[i] = dcFree;
  }

  // Smooth fade-in (3 ms) and tail fade-out (65 ms) + consistent peak normalization.
  const fadeInLen = Math.min(length, Math.max(8, Math.round(0.003 * sampleRate)));
  const fadeOutLen = Math.min(length, Math.max(32, Math.round(0.065 * sampleRate)));
  let peak = 0;
  for (let i = 0; i < length; i++) {
    let gain = 1;
    if (i < fadeInLen) {
      gain = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeInLen);
    } else if (i >= length - fadeOutLen) {
      const rem = (length - 1 - i) / fadeOutLen;
      gain = Math.max(0, 0.5 - 0.5 * Math.cos(Math.PI * rem));
    }
    const sample = out[i] * gain;
    out[i] = sample;
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
  }

  if (peak > 1e-6) {
    const scale = 0.78 / peak;
    for (let i = 0; i < length; i++) {
      out[i] *= scale;
    }
  }

  return out;
}

export class RababAudioEngine {
  constructor() {
    this.ctx = null;
    this.sur = DEFAULT_SUR;
    this.buffers = new Map();
    this.bodyInput = null;
    this.cleanInput = null;
    this.masterGain = null;
    this.tanpura = null;
    this.tanpuraEnabled = false;
    this.customBuffer = null;
    this.customFileName = '';
    this.customFineTuneSemitones = 0;
    this._resetPromise = null;
  }

  getSurPreset() {
    return SUR_PRESETS[this.sur] || SUR_PRESETS[DEFAULT_SUR];
  }

  getFrequency(swar) {
    return this.getSurPreset().freq * swar.ratio;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this._buildGraph();
    }
    return this.ctx;
  }

  _buildGraph() {
    const ctx = this.ctx;

    // Shared woody resonator bus (gentle 270 Hz warmth, subtle scoop, smooth 2.5 kHz roll-off).
    const bodyWarmth = ctx.createBiquadFilter();
    bodyWarmth.type = 'peaking';
    bodyWarmth.frequency.value = 270;
    bodyWarmth.Q.value = 1.35;
    bodyWarmth.gain.value = 4.5;

    const midSoftener = ctx.createBiquadFilter();
    midSoftener.type = 'peaking';
    midSoftener.frequency.value = 1150;
    midSoftener.Q.value = 1.2;
    midSoftener.gain.value = -2.2;

    const topRollOff = ctx.createBiquadFilter();
    topRollOff.type = 'lowpass';
    topRollOff.frequency.value = 2500;
    topRollOff.Q.value = 0.7;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.12;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;

    bodyWarmth.connect(midSoftener);
    midSoftener.connect(topRollOff);
    topRollOff.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.bodyInput = bodyWarmth;
    this.cleanInput = compressor;
    this.masterGain = masterGain;
  }

  async unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      try {
        await ctx.resume();
      } catch {
        // Ignore transient resume rejections until next gesture.
      }
    }
    return ctx.state === 'running';
  }

  async resumeIfNeeded() {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      try {
        await this.ctx.resume();
      } catch {
        // Android may require the next touch gesture if blocked.
      }
    }
  }

  async loadCustomWav(file) {
    if (!file) return { ok: false, error: 'No file selected.' };
    await this.unlock();
    const ctx = this.ensureContext();
    if (!ctx) return { ok: false, error: 'Web Audio is unavailable on this browser.' };

    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      if (!decoded || decoded.duration <= 0) {
        return { ok: false, error: 'Could not read audio samples from that file.' };
      }
      this.customBuffer = decoded;
      this.customFileName = file.name || 'Custom sample';
      return { ok: true, name: this.customFileName, duration: decoded.duration };
    } catch {
      return { ok: false, error: 'Could not decode that audio file. Please try a standard .wav file.' };
    }
  }

  setCustomFineTune(semitones) {
    const val = Number(semitones);
    if (!Number.isFinite(val)) return this.customFineTuneSemitones;
    this.customFineTuneSemitones = Math.max(-12, Math.min(12, val));
    return this.customFineTuneSemitones;
  }

  clearCustomWav() {
    this.customBuffer = null;
    this.customFileName = '';
  }

  async resetAudio(swarsToPreload = []) {
    if (this._resetPromise) return this._resetPromise;

    this._resetPromise = (async () => {
      const wasTanpuraOn = this.tanpuraEnabled;
      const oldCtx = this.ctx;

      this.tanpura = null;
      this.bodyInput = null;
      this.cleanInput = null;
      this.masterGain = null;
      this.buffers.clear();
      this.ctx = null;

      if (oldCtx) {
        try {
          await oldCtx.close();
        } catch {
          // Ignore close errors on stalled contexts.
        }
      }

      const unlocked = await this.unlock();
      if (swarsToPreload.length > 0 && !this.customBuffer) {
        this.preload(swarsToPreload);
      }
      if (wasTanpuraOn && this.tanpuraEnabled) {
        await this.setTanpuraEnabled(true);
      }
      return unlocked;
    })();

    try {
      return await this._resetPromise;
    } finally {
      this._resetPromise = null;
    }
  }

  _getBuffer(swar) {
    const key = `${this.sur}:${swar.id}`;
    let buffer = this.buffers.get(key);
    if (buffer) return buffer;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const freq = this.getFrequency(swar);
    const pcm = synthesizeRababNote(freq, ctx.sampleRate);
    buffer = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
    buffer.copyToChannel(pcm, 0);
    this.buffers.set(key, buffer);
    return buffer;
  }

  preload(swars) {
    if (!this.ensureContext()) return;
    for (const swar of swars) {
      this._getBuffer(swar);
    }
  }

  cycleSur() {
    const idx = SUR_ORDER.indexOf(this.sur);
    const next = SUR_ORDER[(idx + 1) % SUR_ORDER.length];
    return this.setSur(next);
  }

  setSur(surId) {
    if (!SUR_PRESETS[surId]) return this.getSurPreset();
    this.sur = surId;
    this._retuneTanpura();
    return this.getSurPreset();
  }

  _buildTanpura() {
    const ctx = this.ctx;
    if (!ctx || this.tanpura) return this.tanpura;

    const saFreq = this.getSurPreset().freq;
    const output = ctx.createGain();
    output.gain.setValueAtTime(0.0001, ctx.currentTime);

    const breatheGain = ctx.createGain();
    breatheGain.gain.setValueAtTime(0.16, ctx.currentTime);

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(520, ctx.currentTime);
    droneFilter.Q.setValueAtTime(1.1, ctx.currentTime);

    // Gentle low-volume Sa (lower), Pa (mandra), and Sa (madhya) harmonic hum.
    const voiceSpecs = [
      { mult: 0.5, type: 'sine', gain: 0.42 },
      { mult: 0.5, type: 'triangle', gain: 0.08 },
      { mult: 0.75, type: 'sine', gain: 0.28 },
      { mult: 1.0, type: 'sine', gain: 0.24 },
      { mult: 1.0, type: 'triangle', gain: 0.06 },
      { mult: 1.5, type: 'sine', gain: 0.06 }
    ];

    const oscillators = [];
    for (const spec of voiceSpecs) {
      const osc = ctx.createOscillator();
      osc.type = spec.type;
      osc.frequency.setValueAtTime(saFreq * spec.mult, ctx.currentTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(spec.gain, ctx.currentTime);
      osc.connect(g);
      g.connect(droneFilter);
      osc.start(ctx.currentTime);
      oscillators.push({ osc, mult: spec.mult });
    }

    // Slow filter movement and subtle breathing amplitude keep the drone organic.
    const filterLfo = ctx.createOscillator();
    filterLfo.type = 'sine';
    filterLfo.frequency.setValueAtTime(0.09, ctx.currentTime);
    const filterLfoDepth = ctx.createGain();
    filterLfoDepth.gain.setValueAtTime(135, ctx.currentTime);
    filterLfo.connect(filterLfoDepth);
    filterLfoDepth.connect(droneFilter.frequency);
    filterLfo.start(ctx.currentTime);

    const ampLfo = ctx.createOscillator();
    ampLfo.type = 'sine';
    ampLfo.frequency.setValueAtTime(0.06, ctx.currentTime);
    const ampLfoDepth = ctx.createGain();
    ampLfoDepth.gain.setValueAtTime(0.025, ctx.currentTime);
    ampLfo.connect(ampLfoDepth);
    ampLfoDepth.connect(breatheGain.gain);
    ampLfo.start(ctx.currentTime);

    droneFilter.connect(breatheGain);
    breatheGain.connect(output);
    output.connect(this.cleanInput);

    this.tanpura = { output, breatheGain, droneFilter, oscillators, filterLfo, ampLfo };
    return this.tanpura;
  }

  _retuneTanpura() {
    if (!this.tanpura || !this.ctx) return;
    const now = this.ctx.currentTime;
    const saFreq = this.getSurPreset().freq;
    for (const item of this.tanpura.oscillators) {
      const target = Math.max(20, saFreq * item.mult);
      item.osc.frequency.cancelScheduledValues(now);
      item.osc.frequency.setValueAtTime(Math.max(20, item.osc.frequency.value), now);
      item.osc.frequency.exponentialRampToValueAtTime(target, now + 0.2);
    }
  }

  async setTanpuraEnabled(enabled) {
    const targetEnabled = Boolean(enabled);
    this.tanpuraEnabled = targetEnabled;

    if (targetEnabled) {
      await this.unlock();
      // Abort if the user toggled tanpura off or reset audio while unlocking.
      if (!this.tanpuraEnabled || !this.ctx) return false;
      const drone = this._buildTanpura();
      const now = this.ctx.currentTime;
      drone.output.gain.cancelScheduledValues(now);
      drone.output.gain.setValueAtTime(Math.max(0.0001, drone.output.gain.value), now);
      drone.output.gain.linearRampToValueAtTime(1.0, now + 0.45);
      return true;
    }

    if (this.tanpura && this.ctx) {
      const now = this.ctx.currentTime;
      const g = this.tanpura.output.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(0.0001, now + 0.35);
    }
    return false;
  }

  playNote(swar, { gain = 1.0 } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().catch(() => {});
    }

    const useCustom = Boolean(this.customBuffer);
    const buffer = useCustom ? this.customBuffer : this._getBuffer(swar);
    if (!buffer) return null;

    const now = ctx.currentTime;
    const baseRate = useCustom
      ? Math.max(0.25, Math.min(4.0, swar.ratio * Math.pow(2, this.customFineTuneSemitones / 12)))
      : 1.0;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.setValueAtTime(baseRate, now);

    const noteGain = ctx.createGain();
    noteGain.gain.setValueAtTime(Math.max(0.01, gain), now);

    source.connect(noteGain);
    noteGain.connect(useCustom ? this.cleanInput : this.bodyInput);

    const voice = {
      source,
      gainNode: noteGain,
      anchorSwar: swar,
      currentSwar: swar,
      baseRate,
      active: true,
      stop: (fadeSec = 0.04) => {
        if (!voice.active || !this.ctx) return;
        voice.active = false;
        const t = this.ctx.currentTime;
        noteGain.gain.cancelScheduledValues(t);
        noteGain.gain.setValueAtTime(Math.max(0.0001, noteGain.gain.value), t);
        noteGain.gain.linearRampToValueAtTime(0.0001, t + fadeSec);
        try {
          source.stop(t + fadeSec + 0.01);
        } catch {
          // Node may already have stopped.
        }
      }
    };

    source.onended = () => {
      voice.active = false;
      try {
        source.disconnect();
        noteGain.disconnect();
      } catch {
        // Safe to ignore if context was already torn down.
      }
    };

    source.start(now);
    return voice;
  }

  /**
   * Smoothly glides an active voice to a neighboring swar (up to 3 semitones
   * from its anchor pitch). Returns false when a fresh pluck is preferable.
   */
  glideVoice(voice, targetSwar, { glideSec = 0.055 } = {}) {
    if (!voice || !voice.active || !this.ctx) return false;
    const semitoneDist = Math.abs(targetSwar.semitone - voice.anchorSwar.semitone);
    if (semitoneDist > 3) return false;

    const ratioScale = targetSwar.ratio / voice.anchorSwar.ratio;
    const targetRate = Math.max(0.25, Math.min(4.0, voice.baseRate * ratioScale));
    const param = voice.source.playbackRate;
    const now = this.ctx.currentTime;
    const currentRate = Math.max(0.25, param.value || voice.baseRate);

    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
    }
    param.setValueAtTime(currentRate, now);
    param.exponentialRampToValueAtTime(targetRate, now + glideSec);
    voice.currentSwar = targetSwar;
    return true;
  }
}
