class AudioPlayerEngine {
  constructor() {
    this.ctx = null;
    this.musicGain = null;
    this.voiceGain = null;
    this.musicVolume = 0.80;
    this.sceneBgVolume = 1.2;
    this.duckUnderVoice = false;
    this.sceneBgLevelGain = null;
    this.sceneBgBaseGain = 1.0;
    this.isSpeakingNow = false;
    this.bgCompressor = null;
    this.musicPlaying = false;
    this.musicTimer = null;
    this.extraTimers = [];
    this.noiseSource = null;
    this.extraSources = [];
    this.currentMood = 'none';
    this.currentBgKey = '';
    this.customMusicUrl = null;
    this.customMusicBuffer = null;
    this.customMusicSource = null;
    this.sceneBgSource = null;
    this.currentVoiceSource = null;
    this.masterVoiceSource = null;
    this.bufferCache = new Map();
    this.captureDest = null;
    this._captureWired = false;
    this.keepAliveSource = null;
    this.keepAliveGain = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVolume;
      this.bgCompressor = this.ctx.createDynamicsCompressor ? this.ctx.createDynamicsCompressor() : null;
      if (this.bgCompressor) {
        this.bgCompressor.threshold.value = -7;
        this.bgCompressor.knee.value = 12;
        this.bgCompressor.ratio.value = 8;
        this.bgCompressor.attack.value = 0.003;
        this.bgCompressor.release.value = 0.14;
        this.bgCompressor.connect(this.musicGain);
      }
      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 1.0;
      this.musicGain.connect(this.ctx.destination);
      this.voiceGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') return this.ctx.resume();
    return Promise.resolve();
  }

  getCaptureStream() {
    if (!this.ctx) this.ensureContext();
    if (!this.captureDest && this.ctx?.createMediaStreamDestination) {
      this.captureDest = this.ctx.createMediaStreamDestination();
    }
    if (this.captureDest && !this._captureWired) {
      this.musicGain.connect(this.captureDest);
      this.voiceGain.connect(this.captureDest);
      // Feed continuous silent PCM frames so MediaRecorder audio timestamps stay locked to canvas video frames
      try {
        const silentBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const kaSrc = this.ctx.createBufferSource();
        kaSrc.buffer = silentBuf;
        kaSrc.loop = true;
        const kaGain = this.ctx.createGain();
        kaGain.gain.value = 0;
        kaSrc.connect(kaGain);
        kaGain.connect(this.captureDest);
        kaSrc.start();
        this.keepAliveSource = kaSrc;
        this.keepAliveGain = kaGain;
      } catch (_) {}
      this._captureWired = true;
    }
    return this.captureDest ? this.captureDest.stream : null;
  }

  computeTargetMusicGain(speaking = this.isSpeakingNow) {
    const duckRatio = (!this.duckUnderVoice || !speaking)
      ? 1.0
      : ((this.sceneBgSource || this.customMusicSource) ? 0.78 : 0.62);
    const nonCustomScale = this.sceneBgSource ? 1.0 : this.sceneBgVolume;
    return Math.max(0, Math.min(3.5, this.musicVolume * duckRatio * nonCustomScale));
  }

  refreshMusicGain(timeConstant = 0.08) {
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.computeTargetMusicGain(), this.ctx.currentTime, timeConstant);
    }
    if (this.sceneBgLevelGain && this.ctx) {
      const target = this.sceneBgBaseGain * this.sceneBgVolume;
      this.sceneBgLevelGain.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
    }
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(2.0, Number(v)));
    this.refreshMusicGain(0.06);
  }

  setSceneBgVolume(v) {
    this.sceneBgVolume = Math.max(0, Math.min(2.5, Number(v ?? 1.2)));
    this.refreshMusicGain(0.06);
  }

  setDuckUnderVoice(enabled) {
    this.duckUnderVoice = Boolean(enabled);
    this.refreshMusicGain(0.08);
  }

  duckMusic(speaking) {
    this.isSpeakingNow = Boolean(speaking);
    if (!this.musicGain || !this.ctx) return;
    this.musicGain.gain.setTargetAtTime(this.computeTargetMusicGain(this.isSpeakingNow), this.ctx.currentTime, 0.12);
  }

  computeBufferGain(buf) {
    try {
      const ch = buf.getChannelData(0);
      if (!ch || !ch.length) return 1.0;
      const step = Math.max(1, Math.floor(ch.length / 48000));
      let sum = 0;
      let activeCount = 0;
      let allSum = 0;
      let allCount = 0;
      for (let i = 0; i < ch.length; i += step) {
        const v = ch[i];
        const sq = v * v;
        allSum += sq;
        allCount++;
        if (Math.abs(v) > 0.0015) {
          sum += sq;
          activeCount++;
        }
      }
      const rms = activeCount > 40 ? Math.sqrt(sum / activeCount) : Math.sqrt(allSum / Math.max(1, allCount));
      // Target strong 0.22 RMS with up to 24x makeup so quiet birds/river/snowfall backgrounds are clearly hearable
      return Math.min(24.0, Math.max(1.0, 0.22 / Math.max(0.002, rms)));
    } catch (_) {
      return 1.0;
    }
  }

  async loadBuffer(url) {
    await this.ensureContext();
    if (this.bufferCache.has(url)) return this.bufferCache.get(url);
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('Audio load failed: ' + url);
    const arr = await resp.arrayBuffer();
    const buf = await this.ctx.decodeAudioData(arr);
    this.bufferCache.set(url, buf);
    return buf;
  }

  async setCustomMusic(url) {
    this.customMusicUrl = url || null;
    this.customMusicBuffer = url ? await this.loadBuffer(url) : null;
  }

  startAmbientNoiseLoop(type) {
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const buf = this.ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = (b0 + b1 + b2) * 0.25;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    if (type === 'waterfall') {
      filter.type = 'bandpass'; filter.frequency.value = 950; filter.Q.value = 0.6;
    } else if (type === 'rain') {
      filter.type = 'bandpass'; filter.frequency.value = 1850; filter.Q.value = 0.45;
    } else if (type === 'chatter') {
      filter.type = 'bandpass'; filter.frequency.value = 680; filter.Q.value = 1.1;
    } else {
      filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 0.9;
    }

    const gain = this.ctx.createGain();
    gain.gain.value = type === 'waterfall' ? 0.42 : (type === 'rain' ? 0.36 : (type === 'chatter' ? 0.22 : 0.22));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start();
    if (!this.noiseSource) this.noiseSource = src;
    else this.extraSources.push(src);
    return { src, gain, filter };
  }

  playBirdChirp(bright = false) {
    if (!this.ctx || !this.musicPlaying) return;
    const now = this.ctx.currentTime;
    const chirps = Math.random() > 0.4 ? 2 : 1;
    for (let c = 0; c < chirps; c++) {
      const t = now + c * 0.16;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const baseF = (bright ? 2600 : 2100) + Math.random() * 1100;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseF, t);
      osc.frequency.exponentialRampToValueAtTime(baseF * 1.38, t + 0.07);
      osc.frequency.exponentialRampToValueAtTime(baseF * 0.85, t + 0.15);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.18);
    }
  }

  playChildGiggleBurst() {
    if (!this.ctx || !this.musicPlaying) return;
    const now = this.ctx.currentTime;
    const bursts = 3 + Math.floor(Math.random() * 2);
    const pitchBase = 520 + Math.random() * 240;
    for (let b = 0; b < bursts; b++) {
      const t = now + b * 0.13;
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const f = pitchBase * (1 + (bursts - b) * 0.06);
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, t + 0.05);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, t + 0.11);
      filt.type = 'bandpass';
      filt.frequency.value = 1350;
      filt.Q.value = 2.2;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.115);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.125);
    }
  }

  playRoosterCrow() {
    if (!this.ctx || !this.musicPlaying) return;
    const now = this.ctx.currentTime;
    const notes = [
      { t: 0, dur: 0.13, f1: 680, f2: 880 },
      { t: 0.17, dur: 0.13, f1: 760, f2: 940 },
      { t: 0.34, dur: 0.16, f1: 860, f2: 1020 },
      { t: 0.54, dur: 0.52, f1: 1040, f2: 640 }
    ];
    notes.forEach((n) => {
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f1, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.f2, now + n.t + n.dur);
      filt.type = 'bandpass';
      filt.frequency.value = 1450;
      filt.Q.value = 2.4;
      g.gain.setValueAtTime(0.001, now + n.t);
      g.gain.linearRampToValueAtTime(0.09, now + n.t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.dur);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.musicGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.02);
    });
  }

  playCricketBurst() {
    if (!this.ctx || !this.musicPlaying) return;
    const now = this.ctx.currentTime;
    for (let c = 0; c < 4; c++) {
      const t = now + c * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 3850 + (c % 2) * 140;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.042);
    }
  }

  startMusic(mood = 'happy-playful', sceneBgUrl = null, sceneBgVol = 1.2) {
    this.stopMusic();
    this.sceneBgVolume = Math.max(0, Math.min(2.5, Number(sceneBgVol ?? 1.2)));
    this.currentMood = sceneBgUrl ? 'custom-lib' : (mood || 'none');
    const bgKey = sceneBgUrl ? `url:${sceneBgUrl}` : `mood:${this.currentMood}`;
    this.currentBgKey = bgKey;
    if (!sceneBgUrl && mood === 'none' && !this.customMusicBuffer) return;
    this.ensureContext();
    this.musicPlaying = true;
    this.refreshMusicGain(0.03);

    if (sceneBgUrl) {
      const startBuf = (buf) => {
        if (!this.musicPlaying || this.currentBgKey !== bgKey || !buf || !this.ctx) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const levelGain = this.ctx.createGain();
        this.sceneBgBaseGain = this.computeBufferGain(buf) * 1.45;
        levelGain.gain.value = this.sceneBgBaseGain * this.sceneBgVolume;
        src.connect(levelGain);
        levelGain.connect(this.bgCompressor || this.musicGain);
        src.start();
        this.sceneBgLevelGain = levelGain;
        this.sceneBgSource = src;
        this.refreshMusicGain(0.03);
      };
      const cached = this.bufferCache.get(sceneBgUrl);
      if (cached) {
        startBuf(cached);
      } else {
        this.loadBuffer(sceneBgUrl).then(startBuf).catch(() => {});
      }
      return;
    }

    if (this.customMusicBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.customMusicBuffer;
      src.loop = true;
      const levelGain = this.ctx.createGain();
      levelGain.gain.value = this.computeBufferGain(this.customMusicBuffer) * 1.4;
      src.connect(levelGain);
      levelGain.connect(this.bgCompressor || this.musicGain);
      src.start();
      this.customMusicSource = src;
      return;
    }

    if (mood === 'birds-nature') {
      this.startAmbientNoiseLoop('breeze');
      const tick = () => {
        if (!this.musicPlaying) return;
        this.playBirdChirp(true);
        this.musicTimer = setTimeout(tick, 900 + Math.random() * 1400);
      };
      tick();
      return;
    }

    if (mood === 'village-morning') {
      this.startAmbientNoiseLoop('breeze');
      const birdTick = () => {
        if (!this.musicPlaying) return;
        this.playBirdChirp(true);
        this.musicTimer = setTimeout(birdTick, 850 + Math.random() * 1200);
      };
      birdTick();
      const roosterTick = () => {
        if (!this.musicPlaying) return;
        this.playRoosterCrow();
        this.extraTimers.push(setTimeout(roosterTick, 5500 + Math.random() * 3500));
      };
      this.extraTimers.push(setTimeout(roosterTick, 600));
      return;
    }

    if (mood === 'children-playing') {
      this.startAmbientNoiseLoop('breeze');
      this.startAmbientNoiseLoop('chatter');
      const giggleTick = () => {
        if (!this.musicPlaying) return;
        this.playChildGiggleBurst();
        if (Math.random() > 0.45) this.playBirdChirp(true);
        this.musicTimer = setTimeout(giggleTick, 1600 + Math.random() * 1800);
      };
      giggleTick();
      const notes = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99];
      let step = 0;
      const xylTick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = notes[step % notes.length];
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.38);
        step++;
        this.extraTimers.push(setTimeout(xylTick, 480));
      };
      xylTick();
      return;
    }

    if (mood === 'school-playground') {
      this.startAmbientNoiseLoop('breeze');
      this.startAmbientNoiseLoop('chatter');
      const tick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        if (Math.random() > 0.4) this.playChildGiggleBurst();
        const now = this.ctx.currentTime;
        [987.77, 1318.5].forEach((f, idx) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = f;
          g.gain.setValueAtTime(0.001, now + idx * 0.22);
          g.gain.linearRampToValueAtTime(0.08, now + idx * 0.22 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.9);
          osc.connect(g);
          g.connect(this.musicGain);
          osc.start(now + idx * 0.22);
          osc.stop(now + idx * 0.22 + 0.95);
        });
        this.musicTimer = setTimeout(tick, 2800 + Math.random() * 1400);
      };
      tick();
      return;
    }

    if (mood === 'rain-thunder') {
      this.startAmbientNoiseLoop('breeze');
      this.startAmbientNoiseLoop('rain');
      const tick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(78, now);
        osc.frequency.exponentialRampToValueAtTime(46, now + 1.8);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.22, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 2.2);
        this.musicTimer = setTimeout(tick, 5200 + Math.random() * 3500);
      };
      this.musicTimer = setTimeout(tick, 1200);
      return;
    }

    if (mood === 'night-crickets') {
      this.startAmbientNoiseLoop('breeze');
      const crickTick = () => {
        if (!this.musicPlaying) return;
        this.playCricketBurst();
        this.musicTimer = setTimeout(crickTick, 550 + Math.random() * 450);
      };
      crickTick();
      const owlTick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        [0, 0.42].forEach((off, idx) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(idx === 0 ? 520 : 470, now + off);
          osc.frequency.exponentialRampToValueAtTime(380, now + off + (idx === 0 ? 0.25 : 0.6));
          g.gain.setValueAtTime(0.001, now + off);
          g.gain.linearRampToValueAtTime(0.11, now + off + 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, now + off + (idx === 0 ? 0.28 : 0.65));
          osc.connect(g);
          g.connect(this.musicGain);
          osc.start(now + off);
          osc.stop(now + off + 0.7);
        });
        this.extraTimers.push(setTimeout(owlTick, 4500 + Math.random() * 2500));
      };
      this.extraTimers.push(setTimeout(owlTick, 1000));
      return;
    }

    if (mood === 'jungle-animals') {
      this.startAmbientNoiseLoop('breeze');
      const tick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        this.playBirdChirp(false);
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1250, now + 0.35);
        osc.frequency.exponentialRampToValueAtTime(2150, now + 0.52);
        osc.frequency.exponentialRampToValueAtTime(1100, now + 0.7);
        g.gain.setValueAtTime(0.001, now + 0.35);
        g.gain.linearRampToValueAtTime(0.1, now + 0.42);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now + 0.35);
        osc.stop(now + 0.75);
        this.musicTimer = setTimeout(tick, 1400 + Math.random() * 1400);
      };
      tick();
      return;
    }

    if (mood === 'farm-animals') {
      this.startAmbientNoiseLoop('breeze');
      const tick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        this.playBirdChirp(true);
        const now = this.ctx.currentTime;
        [540, 815].forEach((f) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = f;
          g.gain.setValueAtTime(0.001, now + 0.25);
          g.gain.linearRampToValueAtTime(0.075, now + 0.265);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
          osc.connect(g);
          g.connect(this.musicGain);
          osc.start(now + 0.25);
          osc.stop(now + 0.72);
        });
        this.musicTimer = setTimeout(tick, 2100 + Math.random() * 1400);
      };
      tick();
      return;
    }

    if (mood === 'market-fair') {
      this.startAmbientNoiseLoop('chatter');
      const fluteNotes = [587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 523.25, 587.33];
      let step = 0;
      const tick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = fluteNotes[step % fluteNotes.length];
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.45);
        step++;
        this.musicTimer = setTimeout(tick, 440);
      };
      tick();
      return;
    }

    if (mood === 'magic-fairy') {
      const notes = [659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 1318.51, 987.77];
      let step = 0;
      const tick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = notes[step % notes.length];
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.9);
        step++;
        this.musicTimer = setTimeout(tick, 320);
      };
      tick();
      return;
    }

    if (mood === 'waterfall-river') {
      this.startAmbientNoiseLoop('waterfall');
      const tick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const f = 920 + Math.random() * 620;
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.45, now + 0.11);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.15);
        this.musicTimer = setTimeout(tick, 650 + Math.random() * 750);
      };
      tick();
      return;
    }

    if (mood === 'village-temple') {
      const drone = this.ctx.createOscillator();
      const dg = this.ctx.createGain();
      drone.type = 'sine';
      drone.frequency.value = 130.81;
      dg.gain.value = 0.08;
      drone.connect(dg);
      dg.connect(this.musicGain);
      drone.start();
      this.noiseSource = drone;

      const tick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        [783.99, 1567.98].forEach((f, idx) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = f;
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.13 : 0.05, now + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
          osc.connect(g);
          g.connect(this.musicGain);
          osc.start(now);
          osc.stop(now + 1.9);
        });
        this.musicTimer = setTimeout(tick, 2700);
      };
      tick();
      return;
    }

    const scales = {
      'happy-playful': [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33],
      'calm-bedtime': [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66],
      'adventure': [329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66],
      'dramatic-mystery': [146.83, 146.83, 174.61, 164.81, 146.83, 130.81, 146.83, 196.0],
      'sad-emotional': [220.0, 261.63, 293.66, 329.63, 293.66, 261.63, 246.94, 220.0]
    };
    const notes = scales[mood] || scales['happy-playful'];
    const intervalMs = mood === 'sad-emotional' ? 720 : (mood === 'calm-bedtime' ? 520 : 420);
    let step = 0;

    const tick = () => {
      if (!this.musicPlaying || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freq = notes[step % notes.length];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = mood === 'sad-emotional' || mood === 'dramatic-mystery' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + (intervalMs / 1000) * 0.9);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + (intervalMs / 1000));
      step++;
      this.musicTimer = setTimeout(tick, intervalMs);
    };
    tick();
  }

  stopMusic() {
    this.musicPlaying = false;
    this.currentMood = 'none';
    this.currentBgKey = '';
    if (this.musicTimer) { clearTimeout(this.musicTimer); this.musicTimer = null; }
    if (this.extraTimers && this.extraTimers.length) {
      this.extraTimers.forEach((id) => clearTimeout(id));
      this.extraTimers = [];
    }
    if (this.noiseSource) {
      try { this.noiseSource.stop(); } catch (_) {}
      this.noiseSource = null;
    }
    if (this.extraSources && this.extraSources.length) {
      this.extraSources.forEach((s) => { try { s.stop(); } catch (_) {} });
      this.extraSources = [];
    }
    if (this.sceneBgSource) {
      try { this.sceneBgSource.stop(); } catch (_) {}
      this.sceneBgSource = null;
    }
    this.sceneBgLevelGain = null;
    this.sceneBgBaseGain = 1.0;
    if (this.customMusicSource) {
      try { this.customMusicSource.stop(); } catch (_) {}
      this.customMusicSource = null;
    }
  }

  playUrl(url) {
    return new Promise(async (resolve) => {
      try {
        const buf = await this.loadBuffer(url);
        this.stopVoice();
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.voiceGain);
        this.currentVoiceSource = src;
        this.duckMusic(true);
        src.onended = () => {
          if (this.currentVoiceSource === src) this.currentVoiceSource = null;
          this.duckMusic(false);
          resolve(buf.duration || 2.5);
        };
        src.start();
      } catch (_) {
        this.duckMusic(false);
        resolve(2.5);
      }
    });
  }

  playSlice(url, startSec = 0, endSec = 0) {
    return new Promise(async (resolve) => {
      try {
        this.ensureContext();
        const buf = await this.loadBuffer(url);
        this.stopVoice();
        const s = Math.max(0, Math.min(buf.duration - 0.05, Number(startSec) || 0));
        const e = endSec > s ? Math.min(buf.duration, Number(endSec)) : buf.duration;
        const dur = Math.max(0.05, e - s);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.voiceGain);
        this.currentVoiceSource = src;
        this.duckMusic(true);
        src.onended = () => {
          if (this.currentVoiceSource === src) this.currentVoiceSource = null;
          this.duckMusic(false);
          resolve(dur);
        };
        src.start(0, s, dur);
      } catch (_) {
        this.duckMusic(false);
        resolve(1.0);
      }
    });
  }

  async startMasterVoice(url, offsetSec = 0) {
    this.stopMasterVoice();
    if (!url) return 0;
    try {
      this.ensureContext();
      const buf = await this.loadBuffer(url);
      const off = Math.max(0, Math.min(buf.duration, Number(offsetSec) || 0));
      if (off >= buf.duration - 0.05) return buf.duration;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.voiceGain);
      this.masterVoiceSource = src;
      this.duckMusic(true);
      src.onended = () => {
        if (this.masterVoiceSource === src) {
          this.masterVoiceSource = null;
          this.duckMusic(false);
        }
      };
      src.start(0, off);
      return buf.duration;
    } catch (_) {
      return 0;
    }
  }

  stopMasterVoice() {
    if (this.masterVoiceSource) {
      try { this.masterVoiceSource.onended = null; this.masterVoiceSource.stop(); } catch (_) {}
      this.masterVoiceSource = null;
    }
  }

  async detectSilencesClient(url, count = 2) {
    this.ensureContext();
    const buf = await this.loadBuffer(url);
    const totalDur = buf.duration || 0;
    const n = Math.max(1, Number(count) || 1);
    const ch = buf.getChannelData(0);
    const sr = buf.sampleRate;
    const step = Math.floor(sr * 0.05);
    const silences = [];
    let silStart = -1;
    for (let i = 0; i < ch.length; i += step) {
      let sum = 0;
      const end = Math.min(ch.length, i + step);
      for (let j = i; j < end; j++) sum += ch[j] * ch[j];
      const rms = Math.sqrt(sum / Math.max(1, end - i));
      const t = i / sr;
      if (rms < 0.015) {
        if (silStart < 0) silStart = t;
      } else {
        if (silStart >= 0 && (t - silStart) >= 0.28) {
          const mid = Number(((silStart + t) / 2).toFixed(2));
          if (mid > 0.45 && mid < totalDur - 0.45) silences.push(mid);
        }
        silStart = -1;
      }
    }
    const cuts = [0];
    let lastCut = 0;
    for (let k = 1; k < n; k++) {
      const ideal = (totalDur * k) / n;
      const minA = lastCut + 0.45;
      const maxA = totalDur - (n - k) * 0.45;
      const cands = silences.filter((m) => m >= minA && m <= maxA);
      let chosen = cands.length
        ? cands.reduce((b, c) => (Math.abs(c - ideal) < Math.abs(b - ideal) ? c : b), cands[0])
        : Math.min(maxA, Math.max(minA, ideal));
      if (Math.abs(chosen - ideal) > (totalDur / n) * 0.85) chosen = Math.min(maxA, Math.max(minA, ideal));
      chosen = Number(chosen.toFixed(2));
      cuts.push(chosen);
      lastCut = chosen;
    }
    cuts.push(Number(totalDur.toFixed(2)));
    const segments = [];
    for (let i = 0; i < cuts.length - 1; i++) {
      segments.push({ startSec: cuts[i], endSec: Math.max(Number((cuts[i] + 0.1).toFixed(2)), cuts[i + 1]) });
    }
    return { totalDurationSec: Number(totalDur.toFixed(2)), segments };
  }

  async sliceBufferToWavBlob(url, startSec, endSec) {
    this.ensureContext();
    const buf = await this.loadBuffer(url);
    const sr = buf.sampleRate;
    const sIdx = Math.max(0, Math.floor((Number(startSec) || 0) * sr));
    const eIdx = Math.min(buf.length, Math.max(sIdx + Math.floor(0.1 * sr), Math.floor((Number(endSec) || buf.duration) * sr)));
    const len = eIdx - sIdx;
    const ch = buf.getChannelData(0);
    const out = new ArrayBuffer(44 + len * 2);
    const v = new DataView(out);
    const ws = (off, str) => { for (let i = 0; i < str.length; i++) v.setUint8(off + i, str.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); ws(8, 'WAVEfmt ');
    v.setUint32(12, 16, true); v.setUint16(16, 1, true); v.setUint16(18, 1, true);
    v.setUint32(20, sr, true); v.setUint32(24, sr * 2, true);
    v.setUint16(28, 2, true); v.setUint16(30, 16, true);
    ws(32, 'data'); v.setUint32(36, len * 2, true);
    for (let i = 0; i < len; i++) {
      const s = Math.max(-1, Math.min(1, ch[sIdx + i]));
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([out], { type: 'audio/wav' });
  }

  stopVoice() {
    this.stopMasterVoice();
    if (this.currentVoiceSource) {
      try { this.currentVoiceSource.onended = null; this.currentVoiceSource.stop(); } catch (_) {}
      this.currentVoiceSource = null;
    }
    this.duckMusic(false);
  }
}

window.AudioPlayerEngine = AudioPlayerEngine;
