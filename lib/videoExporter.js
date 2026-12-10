const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const { synthesizeLine, analyzeVoiceSample } = require('./ttsService');

function probeAudioDurationSec(audioPath) {
  return new Promise((resolve) => {
    execFile(ffmpegPath, ['-i', audioPath], { timeout: 20000 }, (_err, _stdout, stderr) => {
      const m = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(String(stderr || ''));
      if (!m) return resolve(3.0);
      const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      resolve(Math.max(0.4, sec));
    });
  });
}

function isVideoFile(filePath) {
  return /\.(mp4|webm|mov|m4v)$/i.test(String(filePath || ''));
}

function computeRmsLevel(floats) {
  if (!floats || !floats.length) return 0.1;
  let sum = 0;
  let activeCount = 0;
  let allSum = 0;
  let allCount = 0;
  const step = Math.max(1, Math.floor(floats.length / 48000));
  for (let i = 0; i < floats.length; i += step) {
    const v = floats[i];
    const sq = v * v;
    allSum += sq;
    allCount++;
    if (Math.abs(v) > 0.0015) {
      sum += sq;
      activeCount++;
    }
  }
  const activeRms = activeCount > 40 ? Math.sqrt(sum / activeCount) : Math.sqrt(allSum / Math.max(1, allCount));
  return Math.max(0.002, activeRms);
}

function computeBgMakeupGain(floats) {
  const rms = computeRmsLevel(floats);
  // Target strong audible background presence (~0.22 RMS) with up to 24x gain for soft nature/birds/snowfall recordings
  return Math.min(24.0, Math.max(1.0, 0.22 / rms));
}

function extractClipFrames(clipPath, outDir, clipDur, durSec, fps, clipSpeed = 'auto', clipMode = 'boomerang') {
  fs.mkdirSync(outDir, { recursive: true });
  return new Promise((resolve, reject) => {
    const pattern = path.join(outDir, 'f_%05d.jpg');
    let stretch = 1.0;
    if (!clipSpeed || clipSpeed === 'auto') {
      // In delay-play mode, hold frame 1 first and then play the clip cleanly at 1.0x once
      stretch = (clipMode === 'delay-play')
        ? 1.0
        : ((clipDur > 0 && durSec > clipDur) ? Math.min(1.48, durSec / clipDur) : 1.0);
    } else {
      const spd = Math.max(0.35, Math.min(2.0, Number(clipSpeed) || 1.0));
      stretch = 1.0 / spd;
    }
    const useBlend = stretch > 1.04;
    const ratePart = useBlend ? `minterpolate=fps=${fps}:mi_mode=blend` : `fps=${fps}`;
    const extractSec = clipDur > 0 ? Math.min(clipDur * stretch + 0.15, durSec + 0.15) : Math.max(0.5, durSec + 0.15);
    const vf = `setpts=(PTS-STARTPTS)*${stretch.toFixed(4)},${ratePart},scale=w='min(1280,iw)':h=-2:flags=lanczos`;
    execFile(
      ffmpegPath,
      [
        '-y', '-loglevel', 'error', '-nostats',
        '-i', clipPath,
        '-t', String(Math.max(0.5, extractSec).toFixed(2)),
        '-vf', vf,
        '-q:v', '2',
        pattern
      ],
      { timeout: 120000, maxBuffer: 16 * 1024 * 1024 },
      (err, _stdout, stderr) => {
        if (err) {
          return reject(new Error(`Clip frame extraction failed: ${String(stderr || err.message).trim().slice(-240)}`));
        }
        const frames = fs.readdirSync(outDir).filter((f) => /^f_\d+\.jpg$/i.test(f));
        if (!frames.length) return reject(new Error('No frames extracted from video clip.'));
        resolve({ clipFrameDir: outDir, clipFrameCount: frames.length });
      }
    );
  });
}

function decodeToPcm24k(audioPath) {
  return new Promise((resolve, reject) => {
    execFile(
      ffmpegPath,
      ['-loglevel', 'error', '-i', audioPath, '-f', 'f32le', '-ac', '1', '-ar', '24000', '-'],
      { encoding: 'buffer', maxBuffer: 128 * 1024 * 1024, timeout: 120000 },
      (err, stdout) => {
        if (err && (!stdout || !stdout.length)) return reject(err);
        resolve(stdout);
      }
    );
  });
}

function resolvePublicOrUploadPath(urlPath, publicDir, uploadsDir, cacheDir) {
  const clean = String(urlPath || '').split('?')[0];
  if (!clean) return null;
  if (clean.startsWith('/uploads/')) return path.join(uploadsDir, clean.replace('/uploads/', ''));
  if (clean.startsWith('/cache/')) return path.join(cacheDir, clean.replace('/cache/', ''));
  return path.join(publicDir, clean.replace(/^\/+/, ''));
}

function resolveAudioSourcePath(urlOrData, publicDir, uploadsDir, cacheDir, jobDir, dataCacheMap) {
  const raw = String(urlOrData || '').trim();
  if (!raw) return null;
  if (raw.startsWith('data:audio/')) {
    if (dataCacheMap && dataCacheMap.has(raw)) return dataCacheMap.get(raw);
    const m = /^data:audio\/([a-z0-9+.-]+);base64,(.+)$/i.exec(raw);
    if (!m) return null;
    const ext = m[1].includes('wav') ? '.wav' : (m[1].includes('ogg') ? '.ogg' : (m[1].includes('webm') ? '.webm' : '.mp3'));
    const outPath = path.join(jobDir, `inline_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`);
    fs.writeFileSync(outPath, Buffer.from(m[2], 'base64'));
    if (dataCacheMap) dataCacheMap.set(raw, outPath);
    return outPath;
  }
  return resolvePublicOrUploadPath(raw, publicDir, uploadsDir, cacheDir);
}

async function renderProjectToMp4({ project, jobDir, exportsDir, publicDir, uploadsDir, cacheDir, onProgress }) {
  fs.mkdirSync(jobDir, { recursive: true });
  const fps = 24;
  const ratio = project.aspectRatio || '16:9';
  const W = ratio === '9:16' ? 720 : (ratio === '1:1' ? 1080 : 1280);
  const H = ratio === '9:16' ? 1280 : (ratio === '1:1' ? 1080 : 720);

  const scenes = Array.isArray(project.scenes) ? project.scenes : [];
  if (!scenes.length) throw new Error('Add at least one scene to export.');

  onProgress(5, 'Synthesizing scene dialogues & voices...');

  // 1. Prepare all lines & resolve audio files + exact durations
  const timelineSegments = [];
  let cursorSec = 0;

  // Tight 0.25s intro breathing room before Scene 1 voice begins (0s in Parallel Narration)
  let introSec = 0.25;
  cursorSec += introSec;

  const totalLinesCount = scenes.length;

  const inlineAudioCache = new Map();
  const isParallelNarration = Boolean(project.parallelNarration && project.masterNarrationUrl);
  let masterNarrationSamples = null;
  let masterNarrationDur = 0;
  if (isParallelNarration) {
    introSec = 0;
    cursorSec = 0;
    const mnPath = resolveAudioSourcePath(project.masterNarrationUrl, publicDir, uploadsDir, cacheDir, jobDir, inlineAudioCache);
    if (mnPath && fs.existsSync(mnPath)) {
      masterNarrationDur = await probeAudioDurationSec(mnPath);
      const mnRaw = await decodeToPcm24k(mnPath);
      masterNarrationSamples = new Float32Array(mnRaw.buffer, mnRaw.byteOffset, Math.floor(mnRaw.byteLength / 4));
    }
  }

  for (let sIdx = 0; sIdx < scenes.length; sIdx++) {
    const sc = scenes[sIdx];
    const ln = (Array.isArray(sc.lines) && sc.lines.length ? sc.lines[0] : sc) || {};
    const imgUrl = sc.imageUrl || sc.images?.[0]?.url || '';
    const imgFile = resolvePublicOrUploadPath(imgUrl, publicDir, uploadsDir, cacheDir);
    if (!imgFile || !fs.existsSync(imgFile)) {
      throw new Error(`Scene ${sIdx + 1} is missing an uploaded image or clip.`);
    }
    const isClip = isVideoFile(imgFile);
    let clipDur = 0;
    if (isClip) {
      clipDur = await probeAudioDurationSec(imgFile);
    }

    const effectivePresetId = ln.presetId || 'f-narrator';
    const resolvedBadgeColor = ln.badgeColor || '#6366F1';
    const resolvedSpeakerLabel = String(ln.speakerLabel || '').trim();

    const effClipDur = (isClip && clipDur > 0)
      ? ((!sc.clipSpeed || sc.clipSpeed === 'auto') ? clipDur : clipDur / Math.max(0.35, Math.min(2.0, Number(sc.clipSpeed) || 1.0)))
      : 0;
    let customHoldSec = Number(sc.holdSec) > 0 ? Number(sc.holdSec) : 0;
    const resolvedSlides = [];
    if (!isClip && Array.isArray(sc.slides) && sc.slides.length) {
      for (let k = 0; k < sc.slides.length; k++) {
        const slObj = sc.slides[k] || {};
        const sf = resolvePublicOrUploadPath(slObj.url || imgUrl, publicDir, uploadsDir, cacheDir);
        if (sf && fs.existsSync(sf)) {
          resolvedSlides.push({
            imageFile: sf,
            animation: slObj.animation || sc.animation || 'ken-burns',
            animSpeed: Math.max(0.3, Math.min(2.2, Number(slObj.animSpeed ?? sc.animSpeed ?? 1.0))),
            transition: slObj.transition || sc.transition || 'crossfade',
            holdSec: Math.max(0, Number(slObj.holdSec) || 0)
          });
        }
      }
    }
    if (!resolvedSlides.length) {
      resolvedSlides.push({
        imageFile: imgFile,
        animation: sc.animation || (isClip ? 'static' : 'ken-burns'),
        animSpeed: Math.max(0.3, Math.min(2.2, Number(sc.animSpeed ?? 1.0))),
        transition: sc.transition || 'crossfade',
        holdSec: customHoldSec
      });
    }
    const slideTimingMode = sc.slideTimingMode === 'manual' ? 'manual' : 'auto';
    if (!isClip && resolvedSlides.length >= 2 && slideTimingMode === 'manual') {
      const manualSum = resolvedSlides.reduce((acc, sl) => acc + Math.max(0.5, sl.holdSec || 3.0), 0);
      customHoldSec = Math.max(customHoldSec, manualSum);
    }

    const segStartSec = cursorSec;
    const txt = String(ln.text || '').trim();
    let audioFilePath = null;
    let speechDur = customHoldSec > 0 ? customHoldSec : (isClip ? Math.max(0.5, effClipDur) : 4.0);

    if (!isParallelNarration) {
      if (ln.isMic && ln.audioUrl) {
        const localMic = resolveAudioSourcePath(ln.audioUrl, publicDir, uploadsDir, cacheDir, jobDir, inlineAudioCache);
        if (localMic && fs.existsSync(localMic) && fs.statSync(localMic).size > 256) {
          audioFilePath = localMic;
        }
      } else if (ln.isCustomVoice && ln.playSampleDirectly && ln.audioUrl) {
        const localCustom = resolveAudioSourcePath(ln.audioUrl, publicDir, uploadsDir, cacheDir, jobDir, inlineAudioCache);
        if (localCustom && fs.existsSync(localCustom) && fs.statSync(localCustom).size > 256) {
          audioFilePath = localCustom;
        }
      } else if (txt) {
        let customVoiceSpec = ln.customVoice || null;
        if (ln.isCustomVoice && !customVoiceSpec?.voiceProfile && !customVoiceSpec?.elevenLabsVoiceId && ln.audioUrl) {
          const localSample = resolveAudioSourcePath(ln.audioUrl, publicDir, uploadsDir, cacheDir, jobDir, inlineAudioCache);
          if (localSample && fs.existsSync(localSample)) {
            const prof = await analyzeVoiceSample(localSample);
            customVoiceSpec = { ...(customVoiceSpec || {}), voiceProfile: prof };
          }
        }
        const ttsRes = await synthesizeLine({
          text: txt,
          presetId: effectivePresetId,
          customVoice: customVoiceSpec,
          elevenLabsKey: project.elevenLabsKey || ''
        });
        audioFilePath = ttsRes.filePath;
      } else if (ln.audioUrl) {
        const localA = resolveAudioSourcePath(ln.audioUrl, publicDir, uploadsDir, cacheDir, jobDir, inlineAudioCache);
        if (localA && (ln.isMic || ln.isCustomVoice || /^v(?:9|10)_/.test(path.basename(localA))) && fs.existsSync(localA) && fs.statSync(localA).size > 256) {
          audioFilePath = localA;
        }
      }

      if (audioFilePath && fs.existsSync(audioFilePath)) {
        speechDur = await probeAudioDurationSec(audioFilePath);
      }
    }

    const hasSpeech = Boolean(audioFilePath);
    const pauseAfter = hasSpeech ? Math.min(0.50, Math.max(0.32, speechDur * 0.16)) : (isParallelNarration ? 0 : 0.25);
    const startSec = segStartSec;
    const voiceEndSec = hasSpeech ? (startSec + speechDur) : startSec;
    const baseSceneSpan = hasSpeech
      ? Math.max(speechDur + pauseAfter, customHoldSec)
      : Math.max(0.8, customHoldSec > 0 ? customHoldSec : (isClip ? Math.max(0.5, effClipDur) : 4.0));
    const totalSceneSpan = isClip ? Math.max(baseSceneSpan, effClipDur) : baseSceneSpan;
    const endSec = startSec + totalSceneSpan;
    cursorSec = endSec;

    onProgress(5 + Math.round(((sIdx + 1) / Math.max(1, totalLinesCount)) * 22), `Prepared scene ${sIdx + 1}/${totalLinesCount}...`);

    const lineEvents = [{
      startFrame: Math.round(startSec * fps),
      voiceEndFrame: Math.round(voiceEndSec * fps),
      endFrame: Math.round(endSec * fps),
      startSec,
      speechDur: hasSpeech ? speechDur : 0,
      text: txt,
      speakerLabel: resolvedSpeakerLabel,
      badgeColor: resolvedBadgeColor,
      audioFilePath
    }];

    timelineSegments.push({
      index: sIdx,
      imageFiles: resolvedSlides.map((s) => s.imageFile),
      slides: resolvedSlides,
      slideTimingMode,
      isClip,
      clipDur,
      clipSpeed: String(sc.clipSpeed || 'auto'),
      clipMode: String(sc.clipMode || 'boomerang'),
      clipFrameDir: '',
      clipFrameCount: 0,
      bgSound: String(sc.bgSound || '').trim(),
      bgAudioUrl: String(sc.bgAudioUrl || '').trim(),
      bgVolume: Math.max(0, Math.min(2.5, Number(sc.bgVolume ?? 1.2))),
      animation: sc.animation || (isClip ? 'static' : 'ken-burns'),
      animSpeed: Math.max(0.3, Math.min(2.2, Number(sc.animSpeed ?? 1.0))),
      effect: sc.effect || 'none',
      transition: sc.transition || 'crossfade',
      startFrame: Math.round(segStartSec * fps),
      endFrame: Math.round(cursorSec * fps),
      lines: lineEvents
    });
  }

  // Adjust first segment startFrame to 0 so intro frames show Scene 1 smoothly
  if (timelineSegments.length) {
    timelineSegments[0].startFrame = 0;
  }
  const outroSec = 0.4;
  cursorSec += outroSec;
  if (isParallelNarration && masterNarrationDur > 0 && masterNarrationDur + 0.35 > cursorSec) {
    cursorSec = masterNarrationDur + 0.35;
  }
  const totalFrames = Math.max(24, Math.ceil(cursorSec * fps));
  if (timelineSegments.length) {
    timelineSegments[timelineSegments.length - 1].endFrame = totalFrames;
    const lastSeg = timelineSegments[timelineSegments.length - 1];
    if (lastSeg.lines.length) lastSeg.lines[lastSeg.lines.length - 1].endFrame = totalFrames;
  }

  // Extract frames for any 3-8s video clip scenes cleanly using FFmpeg (slowed smoothly to match dialogue, no loop jump)
  const clipSegments = timelineSegments.filter((seg) => seg.isClip);
  if (clipSegments.length) {
    onProgress(28, `Extracting frames for ${clipSegments.length} video clip(s)...`);
    for (const seg of clipSegments) {
      const spanSec = Math.max(0.8, (seg.endFrame - seg.startFrame) / fps);
      const res = await extractClipFrames(seg.imageFiles[0], path.join(jobDir, `clip_${seg.index}`), seg.clipDur || 0, spanSec, fps, seg.clipSpeed, seg.clipMode);
      seg.clipFrameDir = res.clipFrameDir;
      seg.clipFrameCount = res.clipFrameCount;
    }
  }

  onProgress(32, 'Mixing voices & background audio...');

  // 2. Mix voice PCM tracks cleanly at 24kHz float32
  const sampleRate = 24000;
  const totalSamples = Math.ceil((totalFrames / fps) * sampleRate);
  const voiceBuf = new Float32Array(totalSamples);

  for (const seg of timelineSegments) {
    for (const ev of seg.lines) {
      if (!ev.audioFilePath) continue;
      const raw = await decodeToPcm24k(ev.audioFilePath);
      const floats = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
      const offset = Math.floor(ev.startSec * sampleRate);
      for (let i = 0; i < floats.length && offset + i < totalSamples; i++) {
        voiceBuf[offset + i] += floats[i];
      }
    }
  }
  if (isParallelNarration && masterNarrationSamples && masterNarrationSamples.length) {
    for (let i = 0; i < masterNarrationSamples.length && i < totalSamples; i++) {
      voiceBuf[i] += masterNarrationSamples[i];
    }
  }

  // Optional custom music MP3 OR built-in gentle tune OR per-scene unmodified background voice collection item
  const musicVol = Math.max(0, Math.min(2.0, Number(project.musicVolume ?? 0.80)));
  const bgPresenceVol = Math.min(2.6, musicVol * 1.45);
  const duckBgUnderSpeech = Boolean(project.duckBgUnderSpeech);
  const musicMood = project.musicMood || 'none';
  let customMusicSamples = null;
  let customMusicGain = 1.0;
  if (project.customMusicUrl) {
    const mPath = resolveAudioSourcePath(project.customMusicUrl, publicDir, uploadsDir, cacheDir, jobDir, inlineAudioCache);
    if (mPath && fs.existsSync(mPath)) {
      const mRaw = await decodeToPcm24k(mPath);
      customMusicSamples = new Float32Array(mRaw.buffer, mRaw.byteOffset, Math.floor(mRaw.byteLength / 4));
      customMusicGain = computeBgMakeupGain(customMusicSamples);
    }
  }
  const sceneBgCache = new Map();
  for (const seg of timelineSegments) {
    if (!seg.bgAudioUrl || sceneBgCache.has(seg.bgAudioUrl)) continue;
    const bPath = resolveAudioSourcePath(seg.bgAudioUrl, publicDir, uploadsDir, cacheDir, jobDir, inlineAudioCache);
    if (bPath && fs.existsSync(bPath)) {
      const bRaw = await decodeToPcm24k(bPath);
      const samples = new Float32Array(bRaw.buffer, bRaw.byteOffset, Math.floor(bRaw.byteLength / 4));
      const gain = computeBgMakeupGain(samples);
      sceneBgCache.set(seg.bgAudioUrl, { samples, gain });
    }
  }

  const mixBuf = new Float32Array(totalSamples);
  const scales = {
    'happy-playful': [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33],
    'adventure': [329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66],
    'calm-bedtime': [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66],
    'village-temple': [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 261.63],
    'dramatic-mystery': [146.83, 146.83, 174.61, 164.81, 146.83, 130.81, 146.83, 196.0],
    'sad-emotional': [220.0, 261.63, 293.66, 329.63, 293.66, 261.63, 246.94, 220.0]
  };
  const pentatonic = scales[musicMood] || scales['happy-playful'];
  const beatDur = musicMood === 'sad-emotional' ? 0.72 : (musicMood === 'village-temple' ? 0.68 : 0.42);
  const beatSamples = Math.floor(beatDur * sampleRate);

  // Smooth pink-noise filter states for waterfall / breeze / rain / chatter ambience
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let lpWater = 0;
  let lpWind = 0;
  let bpRain = 0;
  let bpChat1 = 0;
  let bpChat2 = 0;
  let lcg = 1234567;
  const nextRand = () => {
    lcg = (Math.imul(1664525, lcg) + 1013904223) >>> 0;
    return (lcg / 4294967296) * 2 - 1;
  };

  // Build active speech intervals and per-scene ambience windows
  const activeVoiceIntervals = [];
  const segMoodWindows = [];
  for (const seg of timelineSegments) {
    const bgEntry = seg.bgAudioUrl ? (sceneBgCache.get(seg.bgAudioUrl) || null) : null;
    segMoodWindows.push({
      startSec: seg.startFrame / fps,
      endSec: seg.endFrame / fps,
      startSample: Math.round((seg.startFrame / fps) * sampleRate),
      mood: seg.bgAudioUrl ? 'custom-lib' : (seg.bgSound || musicMood),
      bgSamples: bgEntry ? bgEntry.samples : null,
      bgGain: bgEntry ? bgEntry.gain : 1.0,
      bgVol: Math.max(0, Math.min(2.5, Number(seg.bgVolume ?? 1.2)))
    });
    for (const ev of seg.lines) {
      if (ev.audioFilePath && ev.speechDur > 0) {
        activeVoiceIntervals.push([Math.max(0, ev.startSec - 0.04), ev.startSec + ev.speechDur + 0.08]);
      }
    }
  }
  if (isParallelNarration && masterNarrationDur > 0 && activeVoiceIntervals.length === 0) {
    activeVoiceIntervals.push([0, masterNarrationDur]);
  }
  const duckCoeff = Math.exp(-1 / (0.12 * sampleRate));
  let duck = 1.0;
  let ivIdx = 0;
  let moodIdx = 0;

  for (let i = 0; i < totalSamples; i++) {
    const speech = voiceBuf[i];
    const tSec = i / sampleRate;
    while (ivIdx < activeVoiceIntervals.length && tSec > activeVoiceIntervals[ivIdx][1]) {
      ivIdx++;
    }
    while (moodIdx < segMoodWindows.length - 1 && tSec > segMoodWindows[moodIdx].endSec) {
      moodIdx++;
    }
    const activeWin = segMoodWindows[moodIdx];
    const activeMood = activeWin?.mood || musicMood;
    const isSpeakingNow = ivIdx < activeVoiceIntervals.length && tSec >= activeVoiceIntervals[ivIdx][0];
    const targetDuck = (!duckBgUnderSpeech || !isSpeakingNow) ? 1.0 : (activeWin?.bgSamples ? 0.78 : 0.62);
    duck = duck * duckCoeff + targetDuck * (1 - duckCoeff);

    const white = nextRand();
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    const pink = (b0 + b1 + b2) * 0.25;
    lpWind = lpWind * 0.895 + pink * 0.105;

    const sceneBgScale = Math.max(0, Math.min(2.5, Number(activeWin?.bgVol ?? 1.2)));
    let musicSample = 0;

    if (activeWin?.bgSamples && activeWin.bgSamples.length > 0 && activeMood !== 'none') {
      const relSample = Math.max(0, i - activeWin.startSample);
      const boosted = activeWin.bgSamples[relSample % activeWin.bgSamples.length] * (activeWin.bgGain || 1.0);
      const limited = Math.abs(boosted) <= 0.78 ? boosted : Math.sign(boosted) * (0.78 + 0.14 * Math.tanh((Math.abs(boosted) - 0.78) / 0.14));
      musicSample = limited * bgPresenceVol * sceneBgScale * duck;
    } else if (customMusicSamples && customMusicSamples.length > 0 && activeMood !== 'none') {
      const boosted = customMusicSamples[i % customMusicSamples.length] * customMusicGain;
      const limited = Math.abs(boosted) <= 0.78 ? boosted : Math.sign(boosted) * (0.78 + 0.14 * Math.tanh((Math.abs(boosted) - 0.78) / 0.14));
      musicSample = limited * bgPresenceVol * sceneBgScale * duck;
    } else if (activeMood !== 'none' && musicVol > 0) {
      if (activeMood === 'birds-nature' || activeMood === 'village-morning') {
        const breeze = lpWind * (0.22 + 0.08 * Math.sin(tSec * 0.6));
        const slot = Math.floor(tSec / 1.25);
        const slotT = tSec - slot * 1.25;
        let chirp = 0;
        const chirpDur = 0.22;
        if (slot % 2 === 0 && slotT < chirpDur) {
          const env = Math.sin((slotT / chirpDur) * Math.PI);
          const baseF = 2300 + ((slot * 791) % 900);
          const fSweep = baseF + Math.sin(slotT * 38) * 480;
          chirp = Math.sin(2 * Math.PI * fSweep * slotT) * env * 0.14;
        } else if (slotT > 0.28 && slotT < 0.44) {
          const lt = slotT - 0.28;
          const env = Math.sin((lt / 0.16) * Math.PI);
          const fSweep = 2900 - lt * 2200 + Math.sin(lt * 52) * 320;
          chirp = Math.sin(2 * Math.PI * fSweep * lt) * env * 0.11;
        }
        let rooster = 0;
        if (activeMood === 'village-morning') {
          const rt = tSec % 6.5;
          if (rt > 0.4 && rt < 1.55) {
            const k = rt - 0.4;
            if (k < 0.14) rooster = Math.sin(2 * Math.PI * (720 + k * 900) * k) * Math.sin((k / 0.14) * Math.PI) * 0.11;
            else if (k > 0.18 && k < 0.32) rooster = Math.sin(2 * Math.PI * (790 + (k - 0.18) * 900) * (k - 0.18)) * Math.sin(((k - 0.18) / 0.14) * Math.PI) * 0.11;
            else if (k > 0.36 && k < 0.54) rooster = Math.sin(2 * Math.PI * (880 + (k - 0.36) * 800) * (k - 0.36)) * Math.sin(((k - 0.36) / 0.18) * Math.PI) * 0.12;
            else if (k > 0.58 && k < 1.12) {
              const dt = k - 0.58;
              rooster = Math.sin(2 * Math.PI * (1020 - dt * 520) * dt) * Math.sin((dt / 0.54) * Math.PI) * 0.13;
            }
          }
        }
        musicSample = (breeze + chirp + rooster) * (musicVol * 0.48) * duck;
      } else if (activeMood === 'children-playing' || activeMood === 'school-playground') {
        const breeze = lpWind * 0.2;
        bpChat1 = bpChat1 * 0.85 + pink * 0.15;
        bpChat2 = bpChat2 * 0.94 + bpChat1 * 0.06;
        const chatterMod = 0.55 + 0.45 * Math.sin(tSec * 2.4) * Math.sin(tSec * 0.9);
        const chatter = (bpChat1 - bpChat2) * chatterMod * 0.55;
        const gSlot = Math.floor(tSec / 2.4);
        const gT = tSec - gSlot * 2.4;
        let giggle = 0;
        if (gT > 0.2 && gT < 0.72) {
          const bt = (gT - 0.2) % 0.13;
          const bi = Math.floor((gT - 0.2) / 0.13);
          const bf = (540 + ((gSlot * 173) % 180)) * (1 + (3 - bi) * 0.05);
          const env = Math.sin((bt / 0.13) * Math.PI);
          giggle = Math.sin(2 * Math.PI * (bf + Math.sin(bt * 24) * 55) * bt) * env * 0.11;
        }
        let extra = 0;
        if (activeMood === 'children-playing') {
          const xNotes = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99];
          const xi = Math.floor(tSec / 0.48);
          const xt = tSec - xi * 0.48;
          extra = Math.sin(2 * Math.PI * xNotes[xi % xNotes.length] * xt) * Math.exp(-xt * 7.5) * 0.08;
        } else {
          const scT = tSec % 3.2;
          if (scT < 1.1) {
            const bell1 = Math.sin(2 * Math.PI * 987.77 * scT) * Math.exp(-scT * 3.8) * 0.10;
            const bell2 = scT > 0.22 ? Math.sin(2 * Math.PI * 1318.5 * (scT - 0.22)) * Math.exp(-(scT - 0.22) * 3.8) * 0.10 : 0;
            extra = bell1 + bell2;
          }
        }
        musicSample = (breeze + chatter + giggle + extra) * (musicVol * 0.50) * duck;
      } else if (activeMood === 'rain-thunder') {
        bpRain = bpRain * 0.72 + white * 0.28;
        const rainPatter = (lpWind * 0.35 + (bpRain - lpWind) * 0.22);
        const thCycle = tSec % 6.2;
        let thunder = 0;
        if (thCycle > 1.2 && thCycle < 3.4) {
          const tt = thCycle - 1.2;
          const thEnv = Math.sin((tt / 2.2) * Math.PI);
          thunder = (Math.sin(2 * Math.PI * (64 - tt * 8) * tt) * 0.14 + lpWind * 0.25) * thEnv;
        }
        musicSample = (rainPatter + thunder) * (musicVol * 0.50) * duck;
      } else if (activeMood === 'night-crickets') {
        const breeze = lpWind * 0.18;
        const cSlot = tSec % 0.85;
        let cricket = 0;
        if (cSlot < 0.22) {
          const p = cSlot % 0.055;
          cricket = Math.sin(2 * Math.PI * 3900 * p) * Math.sin((p / 0.055) * Math.PI) * 0.075;
        }
        const oCycle = tSec % 5.4;
        let owl = 0;
        if (oCycle > 0.8 && oCycle < 1.08) {
          const ot = oCycle - 0.8;
          owl = Math.sin(2 * Math.PI * (500 - ot * 260) * ot) * Math.sin((ot / 0.28) * Math.PI) * 0.11;
        } else if (oCycle > 1.22 && oCycle < 1.88) {
          const ot = oCycle - 1.22;
          owl = Math.sin(2 * Math.PI * (450 - ot * 140) * ot) * Math.sin((ot / 0.66) * Math.PI) * 0.12;
        }
        musicSample = (breeze + cricket + owl) * (musicVol * 0.52) * duck;
      } else if (activeMood === 'jungle-animals') {
        const breeze = lpWind * 0.25;
        const jSlot = Math.floor(tSec / 1.8);
        const jT = tSec - jSlot * 1.8;
        let call = 0;
        if (jT < 0.20) {
          call = Math.sin(2 * Math.PI * (2400 + Math.sin(jT * 42) * 500) * jT) * Math.sin((jT / 0.20) * Math.PI) * 0.12;
        } else if (jT > 0.45 && jT < 0.82) {
          const lt = jT - 0.45;
          call = Math.sin(2 * Math.PI * (1350 + Math.sin((lt / 0.37) * Math.PI) * 850) * lt) * Math.sin((lt / 0.37) * Math.PI) * 0.12;
        }
        musicSample = (breeze + call) * (musicVol * 0.48) * duck;
      } else if (activeMood === 'farm-animals') {
        const breeze = lpWind * 0.22;
        const fCycle = tSec % 2.5;
        let bell = 0;
        if (fCycle < 0.45) {
          bell = (Math.sin(2 * Math.PI * 540 * fCycle) * 0.6 + Math.sin(2 * Math.PI * 815 * fCycle) * 0.4) * Math.exp(-fCycle * 6.5) * 0.11;
        }
        const bT = tSec % 1.4;
        const bird = bT < 0.18 ? Math.sin(2 * Math.PI * (2500 + bT * 2200) * bT) * Math.sin((bT / 0.18) * Math.PI) * 0.10 : 0;
        musicSample = (breeze + bell + bird) * (musicVol * 0.50) * duck;
      } else if (activeMood === 'market-fair') {
        bpChat1 = bpChat1 * 0.85 + pink * 0.15;
        bpChat2 = bpChat2 * 0.94 + bpChat1 * 0.06;
        const murmur = (bpChat1 - bpChat2) * (0.6 + 0.3 * Math.sin(tSec * 1.9)) * 0.52;
        const fNotes = [587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 523.25, 587.33];
        const fi = Math.floor(tSec / 0.44);
        const ft = tSec - fi * 0.44;
        const flute = Math.sin(2 * Math.PI * fNotes[fi % fNotes.length] * ft) * Math.sin((ft / 0.44) * Math.PI) * 0.12;
        musicSample = (murmur + flute) * (musicVol * 0.48) * duck;
      } else if (activeMood === 'magic-fairy') {
        const notes = [659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 1318.51, 987.77];
        const mi = Math.floor(tSec / 0.32);
        const mt = tSec - mi * 0.32;
        musicSample = Math.sin(2 * Math.PI * notes[mi % notes.length] * mt) * Math.exp(-mt * 3.8) * (musicVol * 0.35) * duck;
      } else if (activeMood === 'waterfall-river') {
        lpWater = lpWater * 0.82 + pink * 0.18;
        lpWind = lpWind * 0.96 + lpWater * 0.04;
        const flow = (lpWater * 0.55 + lpWind * 0.45) * (0.55 + 0.12 * Math.sin(tSec * 0.9));
        const dropSlot = Math.floor(tSec / 0.85);
        const dropT = tSec - dropSlot * 0.85;
        let droplet = 0;
        if (dropT < 0.14) {
          const env = Math.exp(-dropT * 24) * Math.min(1, dropT / 0.008);
          const f = 980 + ((dropSlot * 313) % 520) + dropT * 850;
          droplet = Math.sin(2 * Math.PI * f * dropT) * env * 0.10;
        }
        musicSample = (flow * 0.42 + droplet) * (musicVol * 0.50) * duck;
      } else if (activeMood === 'village-temple') {
        const drone = (Math.sin(2 * Math.PI * 130.81 * tSec) * 0.4 + Math.sin(2 * Math.PI * 196.0 * tSec) * 0.25) * 0.22;
        const bellCycle = tSec % 2.8;
        const bellEnv = Math.exp(-bellCycle * 2.2) * Math.min(1, bellCycle / 0.01);
        const bell = (Math.sin(2 * Math.PI * 783.99 * tSec) * 0.5 + Math.sin(2 * Math.PI * 1567.98 * tSec) * 0.25) * bellEnv * 0.28;
        musicSample = (drone + bell) * (musicVol * 0.55) * duck;
      } else {
        const modScale = scales[activeMood] || scales['happy-playful'];
        const modBeatDur = activeMood === 'sad-emotional' ? 0.72 : (activeMood === 'calm-bedtime' ? 0.52 : 0.42);
        const modBeatSamples = Math.floor(modBeatDur * sampleRate);
        const beatIdx = Math.floor(i / modBeatSamples);
        const localS = (i % modBeatSamples) / sampleRate;
        const freq = modScale[beatIdx % modScale.length];
        const decay = activeMood === 'sad-emotional' ? 2.4 : (activeMood === 'dramatic-mystery' ? 4.2 : 5.0);
        const env = Math.exp(-localS * decay) * Math.min(1, localS / 0.015);
        const tone = Math.sin(2 * Math.PI * freq * tSec) * 0.45
          + Math.sin(2 * Math.PI * (freq * 0.5) * tSec) * 0.25;
        musicSample = tone * env * (musicVol * 0.28) * duck;
      }
      musicSample *= sceneBgScale;
    }

    const rawSample = speech + musicSample;
    const absRaw = Math.abs(rawSample);
    const s = absRaw <= 0.9 ? rawSample : Math.sign(rawSample) * (0.9 + 0.08 * Math.tanh((absRaw - 0.9) / 0.08));
    mixBuf[i] = s;
  }

  const voicePcmPath = path.join(jobDir, 'mixed_24k.f32');
  const mixedAudioPath = path.join(jobDir, 'mixed.m4a');
  fs.writeFileSync(voicePcmPath, Buffer.from(mixBuf.buffer));

  await new Promise((resolve, reject) => {
    execFile(
      ffmpegPath,
      ['-y', '-loglevel', 'error', '-nostats', '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', voicePcmPath, '-c:a', 'aac', '-b:a', '128k', mixedAudioPath],
      { timeout: Math.max(300000, totalFrames * 40), maxBuffer: 32 * 1024 * 1024 },
      (err, _stdout, stderr) => {
        if (err) {
          const msg = String(stderr || err.message || 'Audio AAC encoding failed').trim().slice(-300);
          return reject(new Error(`Audio mix failed: ${msg}`));
        }
        resolve();
      }
    );
  });

  // 3. Build render manifest JSON for high-speed 8-thread GDI+ C# compositor
  let watermarkLogoFile = '';
  if (project.watermark?.logoUrl) {
    const lp = resolvePublicOrUploadPath(project.watermark.logoUrl, publicDir, uploadsDir, cacheDir);
    if (lp && fs.existsSync(lp)) watermarkLogoFile = lp;
  }

  const outFileName = `${(String(project.title || 'story_video').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'story_video')}_${Date.now()}.mp4`;
  const outMp4Path = path.join(exportsDir, outFileName);
  const specPath = path.join(jobDir, 'render_spec.json');

  const flatBeats = [];
  const imageSlices = [];
  timelineSegments.forEach((seg, segPos) => {
    const slidesList = (Array.isArray(seg.slides) && seg.slides.length) ? seg.slides : seg.imageFiles.map((f) => ({
      imageFile: f,
      animation: seg.animation,
      animSpeed: seg.animSpeed ?? 1.0,
      transition: seg.transition,
      holdSec: 0
    }));
    const nImgs = slidesList.length;
    const totalF = Math.max(1, seg.endFrame - seg.startFrame);
    let weights = slidesList.map(() => 1);
    if (seg.slideTimingMode === 'manual' && nImgs > 1) {
      weights = slidesList.map((sl) => Math.max(0.5, Number(sl.holdSec) || 3.0));
    }
    const weightSum = weights.reduce((a, b) => a + b, 0) || nImgs;
    let cumW = 0;

    slidesList.forEach((sl, k) => {
      let sf = seg.startFrame + Math.round((cumW / weightSum) * totalF);
      cumW += weights[k];
      if (segPos > 0 && k === 0) {
        const prevSlice = imageSlices[imageSlices.length - 1];
        const prevSpan = prevSlice ? (prevSlice.endFrame - prevSlice.startFrame) : 0;
        const leadIn = Math.min(7, Math.floor(prevSpan * 0.25));
        if (leadIn > 1 && prevSlice) {
          sf -= leadIn;
          prevSlice.endFrame = sf;
        }
      }
      const ef = k === nImgs - 1 ? seg.endFrame : seg.startFrame + Math.round((cumW / weightSum) * totalF);
      imageSlices.push({
        sceneIndex: seg.index,
        imageFile: sl.imageFile,
        clipFrameDir: seg.clipFrameDir || '',
        clipFrameCount: seg.clipFrameCount || 0,
        clipMode: seg.clipMode || 'boomerang',
        animation: sl.animation || seg.animation,
        animSpeed: Math.max(0.3, Math.min(2.2, Number(sl.animSpeed ?? seg.animSpeed ?? 1.0))),
        effect: seg.effect,
        transition: sl.transition || seg.transition,
        startFrame: sf,
        endFrame: Math.max(sf + 1, ef)
      });
    });

    seg.lines.forEach((ev) => {
      flatBeats.push({
        sceneIndex: seg.index,
        imageFile: seg.imageFiles[0],
        isClip: Boolean(seg.isClip),
        animation: seg.animation,
        effect: seg.effect,
        transition: seg.transition,
        sceneStartFrame: seg.startFrame,
        sceneEndFrame: seg.endFrame,
        startFrame: ev.startFrame,
        voiceEndFrame: ev.voiceEndFrame,
        endFrame: ev.endFrame,
        text: ev.text,
        speakerLabel: ev.speakerLabel,
        badgeColor: ev.badgeColor
      });
    });
  });

  const spec = {
    width: W,
    height: H,
    fps,
    totalFrames,
    zoomMode: String(project.zoomMode === 'close' ? 'close' : 'normal'),
    title: String(project.title || '').trim(),
    showTitleBanner: Boolean(project.showTitleBanner),
    showSubtitles: project.showSubtitles !== false,
    showSubtitlesOnClips: Boolean(project.showSubtitlesOnClips),
    mixedAudioPath,
    outMp4Path,
    ffmpegExe: ffmpegPath,
    watermark: {
      text: String(project.watermark?.text || '').trim(),
      logoFile: watermarkLogoFile,
      position: project.watermark?.position || 'top-right',
      x: Number.isFinite(Number(project.watermark?.x)) ? Number(project.watermark.x) : 0.90,
      y: Number.isFinite(Number(project.watermark?.y)) ? Number(project.watermark.y) : 0.90,
      style: project.watermark?.style || 'pill',
      opacity: Math.max(0.15, Math.min(1, Number(project.watermark?.opacity ?? 0.85))),
      size: project.watermark?.size || 'lg'
    },
    imageSlices,
    beats: flatBeats
  };
  fs.writeFileSync(specPath, JSON.stringify(spec), 'utf8');

  onProgress(40, `Rendering ${totalFrames} HD frames with watermark & animations...`);

  const psScriptPath = path.join(jobDir, 'render_mp4.ps1');
  fs.writeFileSync(psScriptPath, buildPowerShellCompositorCode(), 'utf8');

  const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  await new Promise((resolve, reject) => {
    const child = spawn(psExe, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psScriptPath, specPath], {
      windowsHide: true
    });
    let errText = '';
    child.stdout.on('data', (chunk) => {
      const lines = chunk.toString('utf8').split(/\r?\n/);
      for (const l of lines) {
        const m = /^PROGRESS:(\d+)/.exec(l.trim());
        if (m) {
          const pct = 40 + Math.round(Number(m[1]) * 0.58);
          onProgress(Math.min(99, pct), `Encoding HD video (${m[1]}%)...`);
        }
      }
    });
    child.stderr.on('data', (d) => { errText += d.toString('utf8'); });
    child.on('close', (code) => {
      if (code === 0 && fs.existsSync(outMp4Path)) return resolve();
      reject(new Error(`Video render failed (exit ${code}): ${errText.slice(-300)}`));
    });
  });

  // Cleanup temp job intermediates cleanly
  try { fs.rmSync(jobDir, { recursive: true, force: true }); } catch (_) {}

  onProgress(100, 'MP4 ready!');
  return { filename: outFileName, downloadUrl: `/exports/${outFileName}` };
}

function buildPowerShellCompositorCode() {
  return String.raw`param([string]$SpecPath)
$ErrorActionPreference = 'Stop'
$csCode = @'
using System;
using System.IO;
using System.Text;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

public class StoryMp4Renderer {
  public class Beat {
    public int sceneIndex;
    public string imageFile;
    public string clipFrameDir;
    public int clipFrameCount;
    public string clipMode;
    public string animation;
    public double animSpeed;
    public string effect;
    public string transition;
    public int sceneStartFrame;
    public int sceneEndFrame;
    public int startFrame;
    public int voiceEndFrame;
    public int endFrame;
    public string text;
    public string speakerLabel;
    public string badgeColor;
    public bool isClip;
  }

  public class WorkerCtx : IDisposable {
    public Dictionary<string, Bitmap> bitmaps = new Dictionary<string, Bitmap>();
    public Dictionary<string, Bitmap> bgBitmaps = new Dictionary<string, Bitmap>();
    public Bitmap wmLogo;
    public Bitmap frameBmp;
    public Font titleFont, subFont, tagFont, wmFont;
    public SolidBrush subBg, whiteBr, goldBr, darkScrim;
    public Pen subBorder;
    public StringFormat centerFmt, leftFmt;

    public WorkerCtx(int W, int H, Dictionary<string, Bitmap> templateBmps, Dictionary<string, Bitmap> templateBgs, Bitmap templateWm, float wmPxSize) {
      foreach (var kv in templateBmps) bitmaps[kv.Key] = (Bitmap)kv.Value.Clone();
      foreach (var kv in templateBgs) bgBitmaps[kv.Key] = (Bitmap)kv.Value.Clone();
      if (templateWm != null) wmLogo = (Bitmap)templateWm.Clone();
      frameBmp = new Bitmap(W, H, PixelFormat.Format32bppPArgb);
      float scaleH = H / 720.0f;
      titleFont = new Font("Nirmala UI", 22 * scaleH, FontStyle.Bold);
      subFont = new Font("Nirmala UI", 17 * scaleH, FontStyle.Bold);
      tagFont = new Font("Trebuchet MS", 10.5f * scaleH, FontStyle.Bold);
      wmFont = new Font("Segoe UI", wmPxSize * scaleH, FontStyle.Bold);
      subBg = new SolidBrush(Color.FromArgb(205, 15, 23, 42));
      darkScrim = new SolidBrush(Color.FromArgb(145, 15, 23, 42));
      whiteBr = new SolidBrush(Color.White);
      goldBr = new SolidBrush(Color.FromArgb(255, 250, 204, 21));
      subBorder = new Pen(Color.FromArgb(165, 99, 102, 241), Math.Max(1.5f, 2.0f * scaleH));
      centerFmt = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center };
      leftFmt = new StringFormat { Alignment = StringAlignment.Near, LineAlignment = StringAlignment.Center };
    }

    public void Dispose() {
      frameBmp.Dispose();
      titleFont.Dispose(); subFont.Dispose(); tagFont.Dispose(); wmFont.Dispose();
      subBg.Dispose(); darkScrim.Dispose(); whiteBr.Dispose(); goldBr.Dispose();
      subBorder.Dispose(); centerFmt.Dispose(); leftFmt.Dispose();
      if (wmLogo != null) wmLogo.Dispose();
      foreach (var b in bitmaps.Values) b.Dispose();
      foreach (var bg in bgBitmaps.Values) bg.Dispose();
    }
  }

  static Bitmap ToFastPArgb(Bitmap src) {
    Bitmap dst = new Bitmap(src.Width, src.Height, PixelFormat.Format32bppPArgb);
    using (Graphics g = Graphics.FromImage(dst)) {
      g.CompositingMode = CompositingMode.SourceCopy;
      g.DrawImage(src, 0, 0, src.Width, src.Height);
    }
    return dst;
  }

  static Bitmap ToAmbientBlur(Bitmap src) {
    int bw = 120;
    int bh = Math.Max(68, (int)Math.Round(120.0 * src.Height / Math.Max(1, src.Width)));
    Bitmap dst = new Bitmap(bw, bh, PixelFormat.Format32bppPArgb);
    using (Graphics g = Graphics.FromImage(dst)) {
      g.InterpolationMode = InterpolationMode.HighQualityBilinear;
      g.DrawImage(src, 0, 0, bw, bh);
      using (SolidBrush dim = new SolidBrush(Color.FromArgb(145, 2, 6, 23))) {
        g.FillRectangle(dim, 0, 0, bw, bh);
      }
    }
    return dst;
  }

  static Color ParseHex(string hex, Color fb) {
    try { return ColorTranslator.FromHtml(hex); } catch { return fb; }
  }

  static void FillRoundRect(Graphics g, Brush br, float x, float y, float w, float h, float r) {
    float d = Math.Max(2, Math.Min(w, Math.Min(h, r * 2)));
    using (GraphicsPath p = new GraphicsPath()) {
      p.AddArc(x, y, d, d, 180, 90);
      p.AddArc(x + w - d, y, d, d, 270, 90);
      p.AddArc(x + w - d, y + h - d, d, d, 0, 90);
      p.AddArc(x, y + h - d, d, d, 90, 90);
      p.CloseFigure();
      g.FillPath(br, p);
    }
  }

  static void DrawRoundRect(Graphics g, Pen pen, float x, float y, float w, float h, float r) {
    float d = Math.Max(2, Math.Min(w, Math.Min(h, r * 2)));
    using (GraphicsPath p = new GraphicsPath()) {
      p.AddArc(x, y, d, d, 180, 90);
      p.AddArc(x + w - d, y, d, d, 270, 90);
      p.AddArc(x + w - d, y + h - d, d, d, 0, 90);
      p.AddArc(x, y + h - d, d, d, 90, 90);
      p.CloseFigure();
      g.DrawPath(pen, p);
    }
  }

  static void ComputeCamera(string anim, double prog, int W, int H, double zm, double animSpeed, out double scale, out double panX, out double panY, out float rotDeg) {
    double t = Math.Max(0.0, Math.Min(1.0, prog));
    double ease = t * t * (3.0 - 2.0 * t);
    double spd = Math.Max(0.3, Math.Min(2.2, animSpeed <= 0 ? 1.0 : animSpeed));
    double panScale = Math.Max(1.03, 1.0 + Math.Min(0.11, 0.05 * spd));
    double panTravel = Math.Min(0.09, 0.045 * spd);
    scale = zm; panX = 0; panY = 0; rotDeg = 0;
    if (anim == "static") return;
    if (anim == "zoom-in") { scale = (1.0 + Math.Min(0.18, 0.08 * spd) * ease) * zm; panY = -H * 0.008 * spd * ease; return; }
    if (anim == "zoom-out") { scale = (1.0 + Math.Min(0.18, 0.09 * spd) * (1.0 - ease)) * zm; return; }
    if (anim == "pan-right") { scale = panScale * zm; panX = (0.5 - ease) * W * panTravel; return; }
    if (anim == "pan-left") { scale = panScale * zm; panX = (ease - 0.5) * W * panTravel; return; }
    if (anim == "tilt-up") { scale = panScale * zm; panY = (ease - 0.5) * H * panTravel; return; }
    if (anim == "tilt-down") { scale = panScale * zm; panY = (0.5 - ease) * H * panTravel; return; }
    if (anim == "handheld-walk") {
      int f = Math.Max(1, (int)Math.Round(spd * 4.0));
      scale = (1.03 + 0.03 * spd * ease) * zm;
      panX = Math.Sin(t * Math.PI * f) * W * 0.014;
      panY = Math.Abs(Math.Sin(t * Math.PI * f * 2)) * -H * 0.011;
      rotDeg = (float)(Math.Sin(t * Math.PI * f) * 0.45);
      return;
    }
    if (anim == "heartbeat-pulse") {
      double pulse = Math.Pow(Math.Max(0.0, Math.Sin(t * Math.PI * Math.Max(2.0, 6.0 * spd))), 2.0);
      scale = (1.01 + pulse * 0.045) * zm;
      panX = Math.Sin(t * Math.PI * Math.Max(1.0, 3.0 * spd)) * W * 0.009;
      return;
    }
    if (anim == "dramatic-tilt") {
      scale = (1.04 + 0.03 * spd * ease) * zm;
      panX = (0.5 - ease) * W * 0.028 * spd;
      panY = -ease * H * 0.011 * spd;
      rotDeg = (float)((ease - 0.5) * 1.85 * Math.Min(1.5, spd));
      return;
    }
    if (anim == "float") {
      int cyc = Math.Max(1, (int)Math.Round(2.0 * spd));
      scale = (1.025 + 0.02 * Math.Sin(t * Math.PI * cyc)) * zm;
      panX = Math.Cos(t * Math.PI * cyc) * W * 0.012;
      panY = Math.Sin(t * Math.PI * cyc) * H * 0.012;
      rotDeg = (float)(Math.Sin(t * Math.PI * cyc) * 0.30);
      return;
    }
    // ken-burns
    scale = (1.0 + Math.Min(0.14, 0.06 * spd) * (1.0 - ease)) * zm;
    panX = (0.5 - ease) * W * Math.Min(0.06, 0.028 * spd);
    panY = (0.5 - ease) * H * Math.Min(0.04, 0.016 * spd);
    rotDeg = (float)((ease - 0.5) * 0.55 * Math.Min(1.5, spd));
  }

  static void DrawImageWithAlpha(Graphics g, Bitmap bmp, float x, float y, float w, float h, float alpha) {
    if (alpha >= 0.995f) {
      g.DrawImage(bmp, x, y, w, h);
    } else {
      using (ImageAttributes ia = new ImageAttributes()) {
        ColorMatrix cm = new ColorMatrix { Matrix33 = alpha };
        ia.SetColorMatrix(cm, ColorMatrixFlag.Default, ColorAdjustType.Bitmap);
        PointF[] pts = new PointF[] { new PointF(x, y), new PointF(x + w, y), new PointF(x, y + h) };
        g.DrawImage(bmp, pts, new RectangleF(0, 0, bmp.Width, bmp.Height), GraphicsUnit.Pixel, ia);
      }
    }
  }

  static Bitmap ResolveSliceFrame(WorkerCtx ctx, Beat sl, int f, out Bitmap tempBmp) {
    tempBmp = null;
    if (!string.IsNullOrEmpty(sl.clipFrameDir) && sl.clipFrameCount > 0) {
      int count = sl.clipFrameCount;
      int rel = Math.Max(0, f - sl.startFrame);
      if (sl.clipMode == "delay-play") {
        int totalSliceF = Math.Max(count, sl.endFrame - sl.startFrame);
        int delayF = Math.Max(0, totalSliceF - count);
        int shifted = rel - delayF;
        rel = shifted <= 0 ? 0 : Math.Min(count - 1, shifted);
      } else if (count > 1 && rel >= count) {
        if (sl.clipMode == "hold") {
          rel = count - 1;
        } else if (sl.clipMode == "loop") {
          rel = rel % count;
        } else {
          int cycle = (count - 1) * 2;
          int pos = rel % cycle;
          rel = pos < count ? pos : (cycle - pos);
        }
      } else if (rel >= count) {
        rel = count - 1;
      }
      string fPath = Path.Combine(sl.clipFrameDir, string.Format("f_{0:D5}.jpg", rel + 1));
      if (File.Exists(fPath)) {
        using (Bitmap raw = new Bitmap(fPath)) {
          tempBmp = ToFastPArgb(raw);
          return tempBmp;
        }
      }
    }
    return ctx.bitmaps.ContainsKey(sl.imageFile) ? ctx.bitmaps[sl.imageFile] : null;
  }

  static void DrawImageCover(Graphics g, Bitmap img, Bitmap bgImg, int W, int H, string anim, double prog, double zm, float alpha, float offsetX = 0, double extraScale = 1.0, double animSpeed = 1.0) {
    if (img == null || alpha <= 0.004f) return;
    double scale, panX, panY;
    float rotDeg;
    ComputeCamera(anim, prog, W, H, zm, animSpeed, out scale, out panX, out panY, out rotDeg);

    double imgRatio = (double)img.Width / img.Height;
    double cRatio = (double)W / H;
    double totalScale = Math.Max(1.0, scale) * extraScale;
    double drawW = (imgRatio > cRatio) ? H * totalScale * imgRatio : W * totalScale;
    double drawH = (imgRatio > cRatio) ? H * totalScale : (W * totalScale) / imgRatio;

    var st = g.Save();
    g.TranslateTransform((float)(W / 2.0 + panX + offsetX), (float)(H / 2.0 + panY));
    if (Math.Abs(rotDeg) > 0.01f) g.RotateTransform(rotDeg);
    DrawImageWithAlpha(g, img, (float)(-drawW / 2.0), (float)(-drawH / 2.0), (float)drawW, (float)drawH, alpha);
    g.Restore(st);
  }

  static void DrawSceneEffect(Graphics g, string effect, double t, int W, int H) {
    if (string.IsNullOrEmpty(effect) || effect == "none") return;
    float sH = H / 720.0f;

    if (effect == "sunbeams") {
      using (GraphicsPath gp = new GraphicsPath()) {
        float rad = Math.Max(W, H) * 0.75f;
        gp.AddEllipse(W * 0.18f - rad, H * 0.12f - rad, rad * 2, rad * 2);
        using (PathGradientBrush pgb = new PathGradientBrush(gp)) {
          pgb.CenterPoint = new PointF(W * 0.18f, H * 0.12f);
          pgb.CenterColor = Color.FromArgb(72, 254, 240, 138);
          pgb.SurroundColors = new Color[] { Color.FromArgb(0, 254, 240, 138) };
          g.FillRectangle(pgb, 0, 0, W, H);
        }
      }
      for (int i = 0; i < 24; i++) {
        float px = (float)(((i * 137.5 + t * (16 + (i % 5) * 6)) % (W + 60)) - 30);
        float py = (float)(H - (((i * 97 + t * (22 + (i % 4) * 8)) % (H + 40)) - 20));
        int pa = (int)(255 * (0.25 + 0.5 * Math.Abs(Math.Sin(t * 2.2 + i))));
        float pr = (2.5f + (i % 3) * 1.4f) * sH;
        using (SolidBrush br = new SolidBrush(Color.FromArgb(pa, 254, 240, 138))) {
          g.FillEllipse(br, px - pr, py - pr, pr * 2, pr * 2);
        }
      }
    } else if (effect == "petals") {
      Color[] cols = new Color[] { Color.FromArgb(204, 251, 207, 232), Color.FromArgb(204, 253, 164, 175), Color.FromArgb(204, 253, 230, 138), Color.FromArgb(204, 187, 247, 208) };
      for (int i = 0; i < 22; i++) {
        double speedY = 42 + (i % 5) * 14;
        float py = (float)(((i * 63 + t * speedY) % (H + 50)) - 25);
        float px = (float)((((i * 119 + Math.Sin(t * 1.6 + i) * 48) % (W + 40)) + W + 40) % (W + 40) - 20);
        var st = g.Save();
        g.TranslateTransform(px, py);
        g.RotateTransform((float)((t * 1.8 + i) * 57.2958));
        using (SolidBrush br = new SolidBrush(cols[i % cols.Length])) {
          g.FillEllipse(br, -7 * sH, -3.8f * sH, 14 * sH, 7.6f * sH);
        }
        g.Restore(st);
      }
    } else if (effect == "rain") {
      using (SolidBrush mist = new SolidBrush(Color.FromArgb(46, 15, 23, 42))) g.FillRectangle(mist, 0, 0, W, H);
      using (Pen rp = new Pen(Color.FromArgb(132, 186, 230, 253), Math.Max(1.2f, 1.5f * sH))) {
        for (int i = 0; i < 55; i++) {
          float rx = (float)(((i * 73 + t * 180) % (W + 80)) - 40);
          float ry = (float)(((i * 131 + t * 620) % (H + 80)) - 40);
          g.DrawLine(rp, rx, ry, rx - 9 * sH, ry + 26 * sH);
        }
      }
    } else if (effect == "sparkles") {
      for (int i = 0; i < 24; i++) {
        float px = ((i * 193) % (W - 80)) + 40;
        float py = ((i * 107) % (H - 100)) + 40;
        double tw = Math.Pow(Math.Max(0, Math.Sin(t * 3.2 + i * 0.9)), 3.0);
        if (tw < 0.08) continue;
        float sz = (float)((4 + (i % 3) * 3.5) * tw * sH);
        int pa = Math.Min(255, (int)(tw * 255));
        using (Pen sp = new Pen(Color.FromArgb(pa, 254, 240, 138), 2.0f * sH)) {
          g.DrawLine(sp, px - sz, py, px + sz, py);
          g.DrawLine(sp, px, py - sz, px, py + sz);
        }
      }
    } else if (effect == "cinema-vignette") {
      using (GraphicsPath gp = new GraphicsPath()) {
        gp.AddEllipse(-W * 0.1f, -H * 0.1f, W * 1.2f, H * 1.2f);
        using (PathGradientBrush pgb = new PathGradientBrush(gp)) {
          pgb.CenterColor = Color.FromArgb(0, 0, 0, 0);
          pgb.SurroundColors = new Color[] { Color.FromArgb(155, 2, 6, 23) };
          g.FillRectangle(pgb, 0, 0, W, H);
        }
      }
    }
  }

  static Bitmap PrepareCircularLogoBitmap(Bitmap src) {
    int natW = src.Width;
    int natH = src.Height;
    int minSide = Math.Min(natW, natH);
    int step = Math.Max(1, minSide / 128);
    Color corner = src.GetPixel(Math.Min(2, natW - 1), Math.Min(2, natH - 1));
    int minX = natW, maxX = -1, minY = natH, maxY = -1;
    for (int y = (int)(natH * 0.42); y <= (int)(natH * 0.58); y += step * 2) {
      for (int x = 0; x < natW; x += step) {
        Color c = src.GetPixel(x, y);
        bool fg = corner.A < 30 ? c.A > 30 : (c.A > 30 && Math.Max(Math.Abs(c.R - corner.R), Math.Max(Math.Abs(c.G - corner.G), Math.Abs(c.B - corner.B))) > 32);
        if (fg) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
    for (int x = (int)(natW * 0.42); x <= (int)(natW * 0.58); x += step * 2) {
      for (int y = 0; y < natH; y += step) {
        Color c = src.GetPixel(x, y);
        bool fg = corner.A < 30 ? c.A > 30 : (c.A > 30 && Math.Max(Math.Abs(c.R - corner.R), Math.Max(Math.Abs(c.G - corner.G), Math.Abs(c.B - corner.B))) > 32);
        if (fg) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    double sx = (natW - minSide) / 2.0;
    double sy = (natH - minSide) / 2.0;
    double side = minSide;
    int bw = maxX - minX + step;
    int bh = maxY - minY + step;
    if (bw >= natW * 0.30 && bh >= natH * 0.30) {
      double cx = (minX + maxX + step) / 2.0;
      double cy = (minY + maxY + step) / 2.0;
      side = Math.Min((double)minSide, Math.Max((double)bw, (double)bh) * 0.992);
      sx = Math.Max(0, Math.Min(natW - side, cx - side / 2.0));
      sy = Math.Max(0, Math.Min(natH - side, cy - side / 2.0));
    }
    int outDim = Math.Max(128, Math.Min(512, (int)Math.Round(side)));
    Bitmap dst = new Bitmap(outDim, outDim, PixelFormat.Format32bppPArgb);
    using (Graphics g = Graphics.FromImage(dst)) {
      g.Clear(Color.Transparent);
      g.SmoothingMode = SmoothingMode.AntiAlias;
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      using (GraphicsPath gp = new GraphicsPath()) {
        gp.AddEllipse(0, 0, outDim, outDim);
        g.SetClip(gp);
        g.DrawImage(src, new RectangleF(0, 0, outDim, outDim), new RectangleF((float)sx, (float)sy, (float)side, (float)side), GraphicsUnit.Pixel);
      }
    }
    return dst;
  }

  static void DrawWatermark(
    Graphics g, WorkerCtx ctx, int W, int H,
    string wmText, string wmPos, string wmStyle, float wmOpacity, float wmSizeMult, float wmX, float wmY
  ) {
    if (string.IsNullOrEmpty(wmText) && ctx.wmLogo == null) return;
    bool isCircle = wmStyle == "circle";
    float sH = H / 720.0f;
    float pad = 16.0f * sH;
    float logoH = (ctx.wmLogo != null) ? (wmSizeMult * sH) : 0;
    float logoW = (ctx.wmLogo != null)
      ? (isCircle ? logoH : (float)Math.Min(logoH * 2.6, logoH * ((double)ctx.wmLogo.Width / Math.Max(1, ctx.wmLogo.Height))))
      : 0;
    SizeF textSz = string.IsNullOrEmpty(wmText) ? SizeF.Empty : g.MeasureString(wmText, ctx.wmFont);

    float padX = isCircle ? 0 : 20.0f * sH;
    float padY = isCircle ? 0 : 12.0f * sH;
    float boxW = (ctx.wmLogo != null ? logoW + (string.IsNullOrEmpty(wmText) ? 0 : 8 * sH) : 0) + (string.IsNullOrEmpty(wmText) ? 0 : textSz.Width) + padX;
    float boxH = Math.Max(logoH, textSz.Height) + padY;

    float bx = W - boxW - pad;
    float by = pad;
    if (wmPos == "top-left") { bx = pad; by = pad; }
    else if (wmPos == "top-center") { bx = (W - boxW) / 2.0f; by = pad; }
    else if (wmPos == "bottom-left") { bx = pad; by = H - boxH - pad; }
    else if (wmPos == "bottom-right") { bx = W - boxW - pad; by = H - boxH - pad; }
    else if (wmPos == "custom") {
      float cx = wmX * W;
      float cy = wmY * H;
      bx = Math.Max(0, Math.Min(W - boxW, cx - boxW / 2.0f));
      by = Math.Max(0, Math.Min(H - boxH, cy - boxH / 2.0f));
    }

    int alphaBg = (int)Math.Round(175 * wmOpacity);
    int alphaFg = (int)Math.Round(255 * wmOpacity);

    if (wmStyle == "solid") {
      using (SolidBrush bg = new SolidBrush(Color.FromArgb(245, 9, 15, 29))) {
        FillRoundRect(g, bg, bx, by, boxW, boxH, 10 * sH);
      }
      using (Pen bd = new Pen(Color.FromArgb(145, 148, 163, 184), 1.4f)) {
        DrawRoundRect(g, bd, bx, by, boxW, boxH, 10 * sH);
      }
    } else if (wmStyle == "pill") {
      using (SolidBrush bg = new SolidBrush(Color.FromArgb(alphaBg, 15, 23, 42))) {
        FillRoundRect(g, bg, bx, by, boxW, boxH, boxH / 2.0f);
      }
      using (Pen bd = new Pen(Color.FromArgb(alphaBg, 148, 163, 184), 1.2f)) {
        DrawRoundRect(g, bd, bx, by, boxW, boxH, boxH / 2.0f);
      }
    } else if (wmStyle == "ribbon") {
      using (SolidBrush bg = new SolidBrush(Color.FromArgb(alphaBg, 37, 99, 235))) {
        FillRoundRect(g, bg, bx, by, boxW, boxH, 8 * sH);
      }
    }

    float curX = bx + (isCircle ? 0 : 10 * sH);
    if (ctx.wmLogo != null) {
      float ly = by + (boxH - logoH) / 2.0f;
      using (ImageAttributes ia = new ImageAttributes()) {
        ColorMatrix cm = new ColorMatrix { Matrix33 = wmOpacity };
        ia.SetColorMatrix(cm, ColorMatrixFlag.Default, ColorAdjustType.Bitmap);
        g.DrawImage(ctx.wmLogo, new Rectangle((int)curX, (int)ly, (int)logoW, (int)logoH), 0, 0, ctx.wmLogo.Width, ctx.wmLogo.Height, GraphicsUnit.Pixel, ia);
      }
      curX += logoW + 8 * sH;
    }

    if (!string.IsNullOrEmpty(wmText)) {
      if (wmStyle == "shadow" || isCircle) {
        using (SolidBrush sh = new SolidBrush(Color.FromArgb(alphaBg, 0, 0, 0))) {
          g.DrawString(wmText, ctx.wmFont, sh, new RectangleF(curX + 2, by + 2, textSz.Width + 10, boxH), ctx.leftFmt);
        }
      }
      using (SolidBrush fg = new SolidBrush(Color.FromArgb(alphaFg, 255, 255, 255))) {
        g.DrawString(wmText, ctx.wmFont, fg, new RectangleF(curX, by, textSz.Width + 10, boxH), ctx.leftFmt);
      }
    }
  }

  public static void Render(string specPath) {
    JavaScriptSerializer jss = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    var spec = jss.Deserialize<Dictionary<string, object>>(File.ReadAllText(specPath, Encoding.UTF8));

    int W = Convert.ToInt32(spec["width"]);
    int H = Convert.ToInt32(spec["height"]);
    double fps = Convert.ToDouble(spec["fps"]);
    int totalFrames = Convert.ToInt32(spec["totalFrames"]);
    string zoomModeStr = spec.ContainsKey("zoomMode") ? Convert.ToString(spec["zoomMode"]) : "normal";
    double zm = zoomModeStr == "close" ? 1.06 : 1.0;
    string storyTitle = Convert.ToString(spec["title"]);
    bool showTitle = Convert.ToBoolean(spec["showTitleBanner"]);
    bool showSubs = Convert.ToBoolean(spec["showSubtitles"]);
    bool showSubsOnClips = spec.ContainsKey("showSubtitlesOnClips") && Convert.ToBoolean(spec["showSubtitlesOnClips"]);
    string audioPath = Convert.ToString(spec["mixedAudioPath"]);
    string outMp4 = Convert.ToString(spec["outMp4Path"]);
    string ffmpegExe = Convert.ToString(spec["ffmpegExe"]);

    var wmDict = (Dictionary<string, object>)spec["watermark"];
    string wmText = Convert.ToString(wmDict["text"]);
    string wmLogoFile = Convert.ToString(wmDict["logoFile"]);
    string wmPos = Convert.ToString(wmDict["position"]);
    float wmX = wmDict.ContainsKey("x") ? (float)Convert.ToDouble(wmDict["x"]) : 0.90f;
    float wmY = wmDict.ContainsKey("y") ? (float)Convert.ToDouble(wmDict["y"]) : 0.90f;
    string wmStyle = Convert.ToString(wmDict["style"]);
    float wmOpacity = (float)Convert.ToDouble(wmDict["opacity"]);
    string wmSizeStr = Convert.ToString(wmDict["size"]);
    float wmSizeMult = wmSizeStr == "sm" ? 44.0f : (wmSizeStr == "md" ? 64.0f : (wmSizeStr == "xl" ? 126.0f : (wmSizeStr == "2xl" ? 168.0f : 92.0f)));
    float wmPxSize = wmSizeStr == "sm" ? 11.5f : (wmSizeStr == "md" ? 14.5f : (wmSizeStr == "xl" ? 22.0f : (wmSizeStr == "2xl" ? 27.0f : 18.0f)));

    var slicesArr = (System.Collections.ArrayList)spec["imageSlices"];
    List<Beat> slices = new List<Beat>();
    Dictionary<string, Bitmap> templateBmps = new Dictionary<string, Bitmap>();
    Dictionary<string, Bitmap> templateBgs = new Dictionary<string, Bitmap>();
    foreach (Dictionary<string, object> sObj in slicesArr) {
      Beat sl = new Beat {
        sceneIndex = Convert.ToInt32(sObj["sceneIndex"]),
        imageFile = Convert.ToString(sObj["imageFile"]),
        clipFrameDir = sObj.ContainsKey("clipFrameDir") ? Convert.ToString(sObj["clipFrameDir"]) : "",
        clipFrameCount = sObj.ContainsKey("clipFrameCount") ? Convert.ToInt32(sObj["clipFrameCount"]) : 0,
        clipMode = sObj.ContainsKey("clipMode") ? Convert.ToString(sObj["clipMode"]) : "boomerang",
        animation = Convert.ToString(sObj["animation"]),
        animSpeed = sObj.ContainsKey("animSpeed") ? Convert.ToDouble(sObj["animSpeed"]) : 1.0,
        effect = Convert.ToString(sObj["effect"]),
        transition = Convert.ToString(sObj["transition"]),
        startFrame = Convert.ToInt32(sObj["startFrame"]),
        endFrame = Convert.ToInt32(sObj["endFrame"])
      };
      slices.Add(sl);
      if (string.IsNullOrEmpty(sl.clipFrameDir) && !templateBmps.ContainsKey(sl.imageFile)) {
        using (Bitmap raw = new Bitmap(sl.imageFile)) {
          templateBmps[sl.imageFile] = ToFastPArgb(raw);
          templateBgs[sl.imageFile] = ToAmbientBlur(raw);
        }
      }
    }

    var beatsArr = (System.Collections.ArrayList)spec["beats"];
    List<Beat> beats = new List<Beat>();
    foreach (Dictionary<string, object> b in beatsArr) {
      Beat bt = new Beat {
        sceneIndex = Convert.ToInt32(b["sceneIndex"]),
        imageFile = Convert.ToString(b["imageFile"]),
        animation = Convert.ToString(b["animation"]),
        effect = Convert.ToString(b["effect"]),
        transition = Convert.ToString(b["transition"]),
        sceneStartFrame = Convert.ToInt32(b["sceneStartFrame"]),
        sceneEndFrame = Convert.ToInt32(b["sceneEndFrame"]),
        startFrame = Convert.ToInt32(b["startFrame"]),
        voiceEndFrame = Convert.ToInt32(b["voiceEndFrame"]),
        endFrame = Convert.ToInt32(b["endFrame"]),
        text = Convert.ToString(b["text"]),
        speakerLabel = Convert.ToString(b["speakerLabel"]),
        badgeColor = Convert.ToString(b["badgeColor"]),
        isClip = b.ContainsKey("isClip") && Convert.ToBoolean(b["isClip"])
      };
      beats.Add(bt);
    }

    Bitmap templateWm = null;
    if (!string.IsNullOrEmpty(wmLogoFile) && File.Exists(wmLogoFile)) {
      using (Bitmap rawWm = new Bitmap(wmLogoFile)) {
        Bitmap pargb = ToFastPArgb(rawWm);
        if (wmStyle == "circle") {
          templateWm = PrepareCircularLogoBitmap(pargb);
          pargb.Dispose();
        } else {
          templateWm = pargb;
        }
      }
    }

    int[] frameBeat = new int[totalFrames];
    int[] frameSlice = new int[totalFrames];
    int bIdx = 0;
    int sIdx = 0;
    for (int f = 0; f < totalFrames; f++) {
      while (bIdx < beats.Count - 1 && f >= beats[bIdx].endFrame) bIdx++;
      while (sIdx < slices.Count - 1 && f >= slices[sIdx].endFrame) sIdx++;
      frameBeat[f] = bIdx;
      frameSlice[f] = sIdx;
    }

    int workers = Math.Max(2, Math.Min(8, Environment.ProcessorCount));
    int batchSize = workers * 6;
    WorkerCtx[] ctxs = new WorkerCtx[workers];
    for (int w = 0; w < workers; w++) ctxs[w] = new WorkerCtx(W, H, templateBmps, templateBgs, templateWm, wmPxSize);

    byte[][] bufs = new byte[batchSize][];
    for (int i = 0; i < batchSize; i++) bufs[i] = new byte[W * H * 4];

    ProcessStartInfo psi = new ProcessStartInfo {
      FileName = ffmpegExe,
      Arguments = string.Format("-y -f rawvideo -pix_fmt bgra -s {0}x{1} -r {2} -i - -i \"{3}\" -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a copy -shortest -movflags +faststart \"{4}\"", W, H, fps, audioPath, outMp4),
      UseShellExecute = false,
      RedirectStandardInput = true,
      RedirectStandardError = true,
      CreateNoWindow = true
    };

    Process proc = Process.Start(psi);
    proc.ErrorDataReceived += (s, ev) => { };
    proc.BeginErrorReadLine();
    Stream pipe = proc.StandardInput.BaseStream;

    int xfadeFrames = (int)Math.Round(0.85 * fps);
    int lastPct = -1;

    for (int startF = 0; startF < totalFrames; startF += batchSize) {
      int count = Math.Min(batchSize, totalFrames - startF);
      Parallel.For(0, workers, w => {
        for (int k = w; k < count; k += workers) {
          int f = startF + k;
          Beat bt = beats[frameBeat[f]];
          int slIdx = frameSlice[f];
          Beat sl = slices[slIdx];
          Beat pSl = slIdx > 0 ? slices[slIdx - 1] : null;
          WorkerCtx ctx = ctxs[w];

          double scLen = Math.Max(1.0, (double)(sl.endFrame - sl.startFrame));
          double scProg = (f - sl.startFrame) / scLen;

          using (Graphics g = Graphics.FromImage(ctx.frameBmp)) {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.Bilinear;
            g.CompositingQuality = CompositingQuality.HighSpeed;
            g.Clear(Color.Black);

            int dtSinceSlide = f - sl.startFrame;
            int prevLen = pSl != null ? Math.Max(1, pSl.endFrame - pSl.startFrame) : xfadeFrames;
            int curLen = Math.Max(1, sl.endFrame - sl.startFrame);
            int effXfade = Math.Max(6, Math.Min(xfadeFrames, (int)Math.Floor(Math.Min(prevLen, curLen) * 0.48)));
            Bitmap tempCur = null;
            Bitmap tempPrev = null;
            try {
              Bitmap curBmp = ResolveSliceFrame(ctx, sl, f, out tempCur);
              Bitmap curBg = ctx.bgBitmaps.ContainsKey(sl.imageFile) ? ctx.bgBitmaps[sl.imageFile] : null;
              if (pSl != null && sl.transition != "cut" && dtSinceSlide >= 0 && dtSinceSlide < effXfade) {
                Bitmap prevBmp = ResolveSliceFrame(ctx, pSl, f, out tempPrev);
                Bitmap prevBg = ctx.bgBitmaps.ContainsKey(pSl.imageFile) ? ctx.bgBitmaps[pSl.imageFile] : null;
                double tf = dtSinceSlide / (double)effXfade;
                double tEase = tf * tf * (3.0 - 2.0 * tf);
                if (sl.transition == "slide-left") {
                  DrawImageCover(g, prevBmp, prevBg, W, H, pSl.animation, 1.0, zm, 1.0f, (float)(-W * tEase), 1.0, pSl.animSpeed);
                  DrawImageCover(g, curBmp, curBg, W, H, sl.animation, scProg, zm, 1.0f, (float)(W * (1.0 - tEase)), 1.0, sl.animSpeed);
                } else if (sl.transition == "slide-right") {
                  DrawImageCover(g, prevBmp, prevBg, W, H, pSl.animation, 1.0, zm, 1.0f, (float)(W * tEase), 1.0, pSl.animSpeed);
                  DrawImageCover(g, curBmp, curBg, W, H, sl.animation, scProg, zm, 1.0f, (float)(-W * (1.0 - tEase)), 1.0, sl.animSpeed);
                } else if (sl.transition == "page-flip") {
                  DrawImageCover(g, curBmp, curBg, W, H, sl.animation, scProg, zm, 1.0f, 0, 1.0, sl.animSpeed);
                  float foldX = Math.Max(0.0f, Math.Min((float)W, (float)(W * (1.0 - tEase))));
                  if (foldX > 2.0f) {
                    var gst = g.Save();
                    g.SetClip(new RectangleF(0, 0, foldX, H));
                    DrawImageCover(g, prevBmp, prevBg, W, H, pSl.animation, 1.0, zm, 1.0f, (float)(-W * tEase * 0.25), 1.0, pSl.animSpeed);
                    float shW = Math.Min(42.0f, foldX);
                    using (LinearGradientBrush lbg = new LinearGradientBrush(new RectangleF(foldX - shW - 1, 0, shW + 2, H), Color.FromArgb(0, 0, 0, 0), Color.FromArgb(145, 2, 6, 23), 0.0f)) {
                      g.FillRectangle(lbg, foldX - shW, 0, shW, H);
                    }
                    g.Restore(gst);
                  }
                } else if (sl.transition == "zoom-blur") {
                  DrawImageCover(g, prevBmp, prevBg, W, H, pSl.animation, 1.0, zm, (float)(1.0 - tEase), 0, 1.0 + tEase * 0.08, pSl.animSpeed);
                  DrawImageCover(g, curBmp, curBg, W, H, sl.animation, scProg, zm, (float)tEase, 0, 1.05 - tEase * 0.05, sl.animSpeed);
                } else if (sl.transition == "dip-black") {
                  if (tf < 0.5) DrawImageCover(g, prevBmp, prevBg, W, H, pSl.animation, 1.0, zm, (float)(1.0 - tf * 2.0), 0, 1.0, pSl.animSpeed);
                  else DrawImageCover(g, curBmp, curBg, W, H, sl.animation, scProg, zm, (float)((tf - 0.5) * 2.0), 0, 1.0, sl.animSpeed);
                } else {
                  DrawImageCover(g, prevBmp, prevBg, W, H, pSl.animation, 1.0, zm, 1.0f, 0, 1.0, pSl.animSpeed);
                  DrawImageCover(g, curBmp, curBg, W, H, sl.animation, scProg, zm, (float)tEase, 0, 1.0, sl.animSpeed);
                }
              } else {
                DrawImageCover(g, curBmp, curBg, W, H, sl.animation, scProg, zm, 1.0f, 0, 1.0, sl.animSpeed);
              }
            } finally {
              if (tempCur != null) tempCur.Dispose();
              if (tempPrev != null) tempPrev.Dispose();
            }

            DrawSceneEffect(g, sl.effect, (f - sl.startFrame) / fps, W, H);

            bool allowTextOverlay = !bt.isClip || showSubsOnClips;
            if (showTitle && allowTextOverlay && !string.IsNullOrEmpty(storyTitle) && f < (int)(fps * 3.2)) {
              FillRoundRect(g, ctx.darkScrim, W * 0.14f, H * 0.08f, W * 0.72f, H * 0.095f, 16);
              g.DrawString(storyTitle, ctx.titleFont, ctx.goldBr, new RectangleF(W * 0.14f, H * 0.08f, W * 0.72f, H * 0.095f), ctx.centerFmt);
            }

            bool hasSubText = showSubs && allowTextOverlay && !string.IsNullOrEmpty(bt.text) && f >= bt.startFrame && f <= bt.voiceEndFrame + (int)Math.Round(fps * 0.55);
            if (hasSubText) {
              float sw = W * 0.88f;
              float sh = Math.Max(78, H * 0.125f);
              float sx = (W - sw) / 2.0f;
              float sy = H - sh - H * 0.03f;
              FillRoundRect(g, ctx.subBg, sx, sy, sw, sh, 16);
              DrawRoundRect(g, ctx.subBorder, sx, sy, sw, sh, 16);

              if (!string.IsNullOrEmpty(bt.speakerLabel)) {
                Color bc = ParseHex(bt.badgeColor, Color.Indigo);
                using (SolidBrush bcb = new SolidBrush(bc)) {
                  FillRoundRect(g, bcb, sx + 14, sy - 12, 168, 24, 12);
                }
                g.DrawString(bt.speakerLabel.ToUpper(), ctx.tagFont, ctx.whiteBr, new RectangleF(sx + 14, sy - 12, 168, 24), ctx.centerFmt);
              }
              g.DrawString(bt.text, ctx.subFont, ctx.whiteBr, new RectangleF(sx + 18, sy + 12, sw - 36, sh - 18), ctx.centerFmt);
            }

            DrawWatermark(g, ctx, W, H, wmText, wmPos, wmStyle, wmOpacity, wmSizeMult, wmX, wmY);
          }

          BitmapData bd = ctx.frameBmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.ReadOnly, PixelFormat.Format32bppPArgb);
          Marshal.Copy(bd.Scan0, bufs[k], 0, bufs[k].Length);
          ctx.frameBmp.UnlockBits(bd);
        }
      });

      for (int k = 0; k < count; k++) pipe.Write(bufs[k], 0, bufs[k].Length);
      int pct = (int)((startF + count) * 100.0 / totalFrames);
      if (pct >= lastPct + 10 || startF + count == totalFrames) {
        lastPct = pct;
        Console.WriteLine("PROGRESS:" + pct);
        Console.Out.Flush();
      }
    }

    pipe.Flush();
    pipe.Close();
    proc.WaitForExit();
    for (int w = 0; w < workers; w++) ctxs[w].Dispose();
    if (templateWm != null) templateWm.Dispose();
    foreach (var b in templateBmps.Values) b.Dispose();
    foreach (var bg in templateBgs.Values) bg.Dispose();
    if (proc.ExitCode != 0) throw new Exception("FFmpeg failed with exit code " + proc.ExitCode);
  }
}
'@

Add-Type -TypeDefinition $csCode -ReferencedAssemblies System.Drawing, System.Web.Extensions
[StoryMp4Renderer]::Render($SpecPath)
`;
}

module.exports = {
  renderProjectToMp4,
  resolvePublicOrUploadPath
};
