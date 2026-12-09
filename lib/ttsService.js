const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

const IS_VERCEL = Boolean(process.env.VERCEL || process.env.NOW_REGION);
const TTS_CACHE_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'kids-cartoon-studio', 'tts')
  : path.join(__dirname, '..', 'cache', 'tts');
fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });

// 10 warm, soft, studio-mastered Hindi voices grouped into Female, Male, and Child
const VOICE_PRESETS = [
  // Female (4)
  {
    id: 'f-narrator',
    group: 'Female',
    label: '👩 Female 1 — Warm Soft Narrator',
    voice: 'hi-IN-SwaraNeural',
    gender: 'female',
    pitch: '-1%',
    rate: '-4%',
    badge: '#6366F1',
    af: 'highpass=f=80,equalizer=f=240:width_type=h:width=160:g=2.5,equalizer=f=4000:width_type=h:width=1600:g=-2.0,lowpass=f=7400,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'f-mother',
    group: 'Female',
    label: '👩 Female 2 — Maa / Caring Mother',
    voice: 'hi-IN-SwaraNeural',
    gender: 'female',
    pitch: '+4%',
    rate: '-4%',
    badge: '#16A34A',
    af: 'highpass=f=85,equalizer=f=270:width_type=h:width=160:g=2.5,equalizer=f=4000:width_type=h:width=1700:g=-2.2,lowpass=f=7200,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'f-girl',
    group: 'Female',
    label: '🌸 Female 3 — Didi / Young Lady',
    voice: 'hi-IN-SwaraNeural',
    gender: 'female',
    pitch: '+9%',
    rate: '-1%',
    badge: '#F472B6',
    af: 'highpass=f=90,equalizer=f=290:width_type=h:width=160:g=2.2,equalizer=f=4000:width_type=h:width=1700:g=-2.3,lowpass=f=7200,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'f-dadi',
    group: 'Female',
    label: '👵 Female 4 — Dadi / Grandmother',
    voice: 'hi-IN-SwaraNeural',
    gender: 'female',
    pitch: '-7%',
    rate: '-11%',
    badge: '#9333EA',
    af: 'highpass=f=80,equalizer=f=220:width_type=h:width=150:g=2.5,equalizer=f=3600:width_type=h:width=1500:g=-2.0,lowpass=f=6400,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },

  // Male (5) — featuring Suhail signature storyteller
  {
    id: 'm-suhail',
    group: 'Male',
    label: '🎙️ Suhail — Warm Heavy Slow Narrator (With Pauses)',
    voice: 'hi-IN-MadhurNeural',
    geminiVoice: 'Charon',
    geminiStyle: 'Narrate slowly in a warm, heavy, gentle, deeply soothing and crystal clear storytelling voice with calm natural pauses between phrases:',
    storyPauses: true,
    gender: 'male',
    pitch: '-6%',
    rate: '-16%',
    badge: '#0EA5E9',
    af: 'highpass=f=65,equalizer=f=130:width_type=h:width=110:g=3.6,equalizer=f=240:width_type=h:width=140:g=1.8,equalizer=f=2900:width_type=h:width=1400:g=1.6,equalizer=f=6500:width_type=h:width=2000:g=-1.5,lowpass=f=7600,acompressor=threshold=-20dB:ratio=2.0:attack=15:release=170,loudnorm=I=-16:TP=-1.5:LRA=8'
  },
  {
    id: 'm-viraj',
    group: 'Male',
    label: '👨 Male 1 — Viraj Style Narrator',
    voice: 'hi-IN-MadhurNeural',
    gender: 'male',
    pitch: '-3%',
    rate: '-4%',
    badge: '#2563EB',
    af: 'highpass=f=75,equalizer=f=175:width_type=h:width=140:g=2.4,equalizer=f=3200:width_type=h:width=1500:g=2.2,acompressor=threshold=-20dB:ratio=2:attack=12:release=140,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'm-raju',
    group: 'Male',
    label: '👨 Male 2 — Raju Style Hero / Farmer',
    voice: 'hi-IN-MadhurNeural',
    gender: 'male',
    pitch: '+3%',
    rate: '-3%',
    badge: '#0284C7',
    af: 'highpass=f=80,equalizer=f=210:width_type=h:width=150:g=2.5,equalizer=f=3800:width_type=h:width=1600:g=-2.2,lowpass=f=7000,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'm-dada',
    group: 'Male',
    label: '👴 Male 3 — Dada / Wise Old Elder',
    voice: 'hi-IN-MadhurNeural',
    gender: 'male',
    pitch: '-6%',
    rate: '-9%',
    badge: '#D97706',
    af: 'highpass=f=70,equalizer=f=160:width_type=h:width=130:g=2.8,equalizer=f=3600:width_type=h:width=1500:g=-2.2,lowpass=f=6400,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'm-seth',
    group: 'Male',
    label: '🧔 Male 4 — Seth / King Deep Voice',
    voice: 'hi-IN-MadhurNeural',
    gender: 'male',
    pitch: '-9%',
    rate: '-7%',
    badge: '#DC2626',
    af: 'highpass=f=65,equalizer=f=135:width_type=h:width=110:g=3.2,equalizer=f=3600:width_type=h:width=1500:g=-2.0,lowpass=f=6600,acompressor=threshold=-20dB:ratio=2.2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },

  // Child (2)
  {
    id: 'c-gudiya',
    group: 'Child',
    label: '👧 Child 1 — Gudiya Cute Little Girl',
    voice: 'hi-IN-SwaraNeural',
    gender: 'female',
    pitch: '+15%',
    rate: '+1%',
    badge: '#EC4899',
    af: 'highpass=f=100,equalizer=f=340:width_type=h:width=180:g=2.2,equalizer=f=3900:width_type=h:width=1800:g=-2.5,lowpass=f=7200,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'c-boy',
    group: 'Child',
    label: '👦 Child 2 — Chintu Little Boy',
    voice: 'hi-IN-MadhurNeural',
    gender: 'male',
    pitch: '+14%',
    rate: '+1%',
    badge: '#0EA5E9',
    af: 'highpass=f=95,equalizer=f=290:width_type=h:width=160:g=2.2,equalizer=f=3700:width_type=h:width=1600:g=-2.2,lowpass=f=7000,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },

  // Google AI Studio / Gemini Story Voices (8)
  {
    id: 'g-charon',
    group: 'Google AI',
    label: '✨ Google AI: Charon — Deep Calm Narrator',
    voice: 'hi-IN-MadhurNeural',
    geminiVoice: 'Charon',
    geminiStyle: 'Speak warmly, calmly, and clearly as a deep informative storyteller:',
    storyPauses: true,
    gender: 'male',
    pitch: '-5%',
    rate: '-8%',
    badge: '#2563EB',
    af: 'highpass=f=70,equalizer=f=150:width_type=h:width=120:g=3.0,equalizer=f=3000:width_type=h:width=1400:g=1.8,lowpass=f=7600,acompressor=threshold=-20dB:ratio=2:attack=14:release=150,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'g-orus',
    group: 'Google AI',
    label: '✨ Google AI: Orus — Warm Firm Storyteller',
    voice: 'hi-IN-MadhurNeural',
    geminiVoice: 'Orus',
    geminiStyle: 'Narrate with a warm, firm, confident storyteller voice:',
    gender: 'male',
    pitch: '-3%',
    rate: '-4%',
    badge: '#4F46E5',
    af: 'highpass=f=75,equalizer=f=180:width_type=h:width=140:g=2.4,equalizer=f=3100:width_type=h:width=1500:g=2.0,acompressor=threshold=-20dB:ratio=2:attack=12:release=140,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'g-fenrir',
    group: 'Google AI',
    label: '✨ Google AI: Fenrir — Excitable Bold Heavy',
    voice: 'hi-IN-MadhurNeural',
    geminiVoice: 'Fenrir',
    geminiStyle: 'Speak with deep bold expressive storytelling energy:',
    gender: 'male',
    pitch: '-8%',
    rate: '-5%',
    badge: '#DC2626',
    af: 'highpass=f=65,equalizer=f=140:width_type=h:width=120:g=3.2,equalizer=f=3200:width_type=h:width=1500:g=1.5,lowpass=f=7200,acompressor=threshold=-20dB:ratio=2.2:attack=14:release=150,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'g-aoede',
    group: 'Google AI',
    label: '✨ Google AI: Aoede — Warm Soft Storyteller',
    voice: 'hi-IN-SwaraNeural',
    geminiVoice: 'Aoede',
    geminiStyle: 'Speak in a warm, breezy, natural soft storyteller voice:',
    gender: 'female',
    pitch: '+0%',
    rate: '-5%',
    badge: '#EC4899',
    af: 'highpass=f=80,equalizer=f=240:width_type=h:width=160:g=2.4,equalizer=f=3800:width_type=h:width=1600:g=-1.8,lowpass=f=7500,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'g-kore',
    group: 'Google AI',
    label: '✨ Google AI: Kore — Clear Gentle Female',
    voice: 'hi-IN-SwaraNeural',
    geminiVoice: 'Kore',
    geminiStyle: 'Speak softly, gently, and clearly for a children story:',
    gender: 'female',
    pitch: '+3%',
    rate: '-4%',
    badge: '#8B5CF6',
    af: 'highpass=f=85,equalizer=f=260:width_type=h:width=160:g=2.2,equalizer=f=3900:width_type=h:width=1600:g=-1.8,lowpass=f=7500,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'g-zephyr',
    group: 'Google AI',
    label: '✨ Google AI: Zephyr — Bright Calm Female',
    voice: 'hi-IN-SwaraNeural',
    geminiVoice: 'Zephyr',
    geminiStyle: 'Speak brightly and pleasantly as a warm story narrator:',
    gender: 'female',
    pitch: '+6%',
    rate: '-2%',
    badge: '#06B6D4',
    af: 'highpass=f=85,equalizer=f=280:width_type=h:width=160:g=2.0,equalizer=f=3800:width_type=h:width=1600:g=-1.6,lowpass=f=7600,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'g-puck',
    group: 'Google AI',
    label: '✨ Google AI: Puck — Lively Upbeat Hero',
    voice: 'hi-IN-MadhurNeural',
    geminiVoice: 'Puck',
    geminiStyle: 'Speak in a friendly, cheerful, lively hero voice:',
    gender: 'male',
    pitch: '+5%',
    rate: '-1%',
    badge: '#F59E0B',
    af: 'highpass=f=85,equalizer=f=230:width_type=h:width=150:g=2.0,equalizer=f=3400:width_type=h:width=1500:g=1.4,lowpass=f=7400,acompressor=threshold=-20dB:ratio=2:attack=14:release=150,loudnorm=I=-16:TP=-1.5:LRA=9'
  },
  {
    id: 'g-leda',
    group: 'Google AI',
    label: '✨ Google AI: Leda — Youthful Storytelling',
    voice: 'hi-IN-SwaraNeural',
    geminiVoice: 'Leda',
    geminiStyle: 'Speak softly like a cheerful young girl in a storybook:',
    gender: 'female',
    pitch: '+11%',
    rate: '+0%',
    badge: '#F472B6',
    af: 'highpass=f=95,equalizer=f=320:width_type=h:width=170:g=2.0,equalizer=f=3800:width_type=h:width=1700:g=-2.0,lowpass=f=7400,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
  }
];

const LEGACY_PRESET_MAP = {
  'm-narrator': 'm-viraj',
  'm-villager': 'm-raju',
  'm-young': 'm-raju',
  'm-calm': 'm-viraj',
  'm-king': 'm-seth',
  'm-villain': 'm-seth',
  'f-wife': 'f-mother',
  'f-sweet': 'f-mother',
  'f-bright': 'f-mother',
  'f-village': 'f-mother',
  'f-elder': 'f-dadi',
  'c-girl-1': 'c-gudiya',
  'c-girl-2': 'c-gudiya',
  'c-girl-3': 'c-gudiya',
  'c-boy-1': 'c-boy',
  'c-boy-2': 'c-boy',
  'c-boy-3': 'c-boy',
  'hi-narrator-f': 'f-narrator',
  'hi-narrator-m': 'm-viraj',
  'hi-woman': 'f-mother',
  'hi-village-lady': 'f-mother',
  'hi-queen': 'f-mother',
  'hi-old-woman': 'f-dadi',
  'hi-witch': 'f-dadi',
  'hi-male': 'm-viraj',
  'hi-young-boy': 'm-raju',
  'hi-funny': 'm-raju',
  'hi-guard': 'm-viraj',
  'hi-old-villager': 'm-seth',
  'hi-wise': 'm-seth',
  'hi-king': 'm-seth',
  'hi-deep': 'm-seth',
  'hi-girl-child': 'c-gudiya',
  'hi-child': 'c-boy',
  'en-narrator-f': 'f-narrator',
  'en-in-narrator': 'f-mother',
  'en-woman': 'f-mother',
  'en-old-woman': 'f-dadi',
  'en-male': 'm-raju',
  'en-in-male': 'm-viraj',
  'en-old-villager': 'm-seth',
  'en-deep': 'm-seth',
  'en-child': 'c-gudiya',
  'en-boy-child': 'c-boy',
  'en-young-boy': 'm-raju'
};

function findPreset(presetId) {
  const mappedId = LEGACY_PRESET_MAP[presetId] || presetId;
  return VOICE_PRESETS.find((v) => v.id === mappedId) || VOICE_PRESETS[0];
}

function getCacheKey({ text, voice, rate, pitch, af, extra = '' }) {
  return crypto.createHash('md5').update(`v11|${voice}|${rate}|${pitch}|${af || ''}|${extra}|${text}`).digest('hex');
}

function normalizeRate(rate) {
  if (!rate || rate === '0%') return '+0%';
  return /^[+-]/.test(rate) ? rate : `+${rate}`;
}

function normalizePitch(pitch) {
  if (!pitch || pitch === '0%' || pitch === '0Hz') return '+0%';
  return /^[+-]/.test(pitch) ? pitch : `+${pitch}`;
}

function windowsSapiFallback(text, mp3Path) {
  return new Promise((resolve, reject) => {
    const wavPath = mp3Path.replace(/\.mp3$/i, '.wav');
    const safeText = String(text || '').replace(/'/g, "''");
    const psScript = [
      'Add-Type -AssemblyName System.Speech;',
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
      `$s.SetOutputToWaveFile('${wavPath.replace(/'/g, "''")}');`,
      `$s.Speak('${safeText}');`,
      '$s.Dispose();'
    ].join(' ');
    const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    execFile(psExe, ['-NoProfile', '-Command', psScript], { timeout: 25000 }, (err) => {
      if (err || !fs.existsSync(wavPath) || fs.statSync(wavPath).size < 4500) {
        try { fs.unlinkSync(wavPath); } catch (_) {}
        return reject(err || new Error('Offline Windows SAPI voice does not support this script/language.'));
      }
      if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
        return reject(new Error('FFmpeg missing for WAV->MP3 conversion'));
      }
      execFile(ffmpegPath, ['-y', '-i', wavPath, '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', '96k', mp3Path], (ffErr) => {
        try { fs.unlinkSync(wavPath); } catch (_) {}
        if (ffErr || !fs.existsSync(mp3Path) || fs.statSync(mp3Path).size < 1200) {
          try { fs.unlinkSync(mp3Path); } catch (_) {}
          return reject(ffErr || new Error('Windows SAPI MP3 empty'));
        }
        resolve(mp3Path);
      });
    });
  });
}

async function synthesizeEdge(text, voice, rate, pitch, outFile) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, {
      rate: normalizeRate(rate),
      pitch: normalizePitch(pitch)
    });

    await new Promise((resolve, reject) => {
      const chunks = [];
      const timer = setTimeout(() => reject(new Error('Edge TTS timeout')), 15000);
      audioStream.on('data', (c) => chunks.push(c));
      audioStream.on('end', () => {
        clearTimeout(timer);
        const buf = Buffer.concat(chunks);
        if (buf.length < 1000) return reject(new Error('Empty Edge TTS stream'));
        fs.writeFileSync(outFile, buf);
        resolve();
      });
      audioStream.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  } finally {
    try { tts.close(); } catch (_) {}
  }
}

function applyVoicePolish(rawPath, outPath, af) {
  return new Promise((resolve) => {
    if (!af || !ffmpegPath || !fs.existsSync(ffmpegPath)) {
      fs.renameSync(rawPath, outPath);
      return resolve();
    }
      execFile(
        ffmpegPath,
        ['-y', '-i', rawPath, '-af', af, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '128k', outPath],
        { timeout: 30000 },
      (err) => {
        if (!err && fs.existsSync(outPath) && fs.statSync(outPath).size > 1500) {
          try { fs.unlinkSync(rawPath); } catch (_) {}
          return resolve();
        }
        try { fs.unlinkSync(outPath); } catch (_) {}
        fs.renameSync(rawPath, outPath);
        resolve();
      }
    );
  });
}

function analyzeVoiceSample(audioPath) {
  return new Promise((resolve) => {
    const fallback = {
      f0Hz: 140,
      baseVoice: 'hi-IN-MadhurNeural',
      pitchRatio: 1.0,
      bassDb: 2.0,
      trebleDb: -1.0,
      formant: 'preserved',
      tag: 'Matched Natural'
    };
    if (!audioPath || !fs.existsSync(audioPath) || !ffmpegPath || !fs.existsSync(ffmpegPath)) {
      return resolve(fallback);
    }
    execFile(
      ffmpegPath,
      ['-loglevel', 'error', '-t', '10', '-i', audioPath, '-af', 'lowpass=f=450', '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'],
      { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024, timeout: 15000 },
      (err, stdout) => {
        if (err || !stdout || stdout.length < 4000) return resolve(fallback);
        const samples = new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.byteLength / 4));
        const sr = 16000;
        const win = 520; // 32.5ms
        const hop = 240; // 15ms
        const minLag = Math.floor(sr / 450); // ~35
        const maxLag = Math.floor(sr / 72);  // ~222
        const pitches = [];
        let zcrSum = 0;
        let zcrFrames = 0;
        const corrs = new Float32Array(maxLag + 1);

        for (let off = 0; off + win + maxLag < samples.length; off += hop) {
          let rms = 0;
          let zc = 0;
          for (let i = 0; i < win; i++) {
            const v = samples[off + i];
            rms += v * v;
            if (i > 0 && ((samples[off + i - 1] >= 0) !== (v >= 0))) zc++;
          }
          rms = Math.sqrt(rms / win);
          if (rms < 0.012) continue;
          zcrSum += zc / win;
          zcrFrames++;

          let bestLag = 0;
          let bestCorr = 0;
          for (let lag = minLag; lag <= maxLag; lag++) {
            let num = 0;
            let d1 = 0;
            let d2 = 0;
            for (let i = 0; i < win; i++) {
              const a = samples[off + i];
              const b = samples[off + i + lag];
              num += a * b;
              d1 += a * a;
              d2 += b * b;
            }
            const corr = num / (Math.sqrt(d1 * d2) + 1e-9);
            corrs[lag] = corr;
            if (corr > bestCorr) {
              bestCorr = corr;
              bestLag = lag;
            }
          }
          if (bestCorr > 0.55 && bestLag > 0) {
            // Subharmonic guard: prefer 2x fundamental period if strongly correlated
            let trueLag = bestLag;
            const c2 = bestLag * 2;
            let subLag = 0;
            let subCorr = 0;
            for (let k = Math.max(minLag, c2 - 2); k <= Math.min(maxLag, c2 + 2); k++) {
              if (corrs[k] > subCorr) {
                subCorr = corrs[k];
                subLag = k;
              }
            }
            if (subCorr >= bestCorr * 0.80 && subLag > 0) trueLag = subLag;
            pitches.push(sr / trueLag);
          }
        }

        let f0Hz = 140;
        if (pitches.length >= 3) {
          pitches.sort((a, b) => a - b);
          const p35 = pitches[Math.floor(pitches.length * 0.35)];
          const med = pitches[Math.floor(pitches.length * 0.5)];
          f0Hz = p35 * 0.55 + med * 0.45;
        } else if (zcrFrames > 0) {
          const avgZcr = zcrSum / zcrFrames;
          f0Hz = avgZcr < 0.065 ? 115 : (avgZcr < 0.11 ? 185 : 245);
        }

        const avgZcr = zcrFrames > 0 ? (zcrSum / zcrFrames) : 0.08;
        const isMale = f0Hz < 168;
        const baseVoice = isMale ? 'hi-IN-MadhurNeural' : 'hi-IN-SwaraNeural';
        const baseHz = isMale ? 124 : 205;
        const rawRatio = f0Hz / baseHz;
        const pitchRatio = Number(Math.max(0.68, Math.min(1.48, 1 + (rawRatio - 1) * 0.72)).toFixed(3));
        const formant = (pitchRatio < 0.82 || pitchRatio > 1.22) ? 'shifted' : 'preserved';
        const bassDb = Number(Math.max(-1.0, Math.min(4.2, (isMale ? 3.0 : 1.5) + (0.075 - avgZcr) * 16)).toFixed(1));
        const trebleDb = Number(Math.max(-2.5, Math.min(2.2, (avgZcr - 0.075) * 18)).toFixed(1));
        let tag = `${Math.round(f0Hz)}Hz `;
        if (f0Hz < 98) tag += 'Deep / Monster';
        else if (f0Hz < 138) tag += 'Deep Male';
        else if (f0Hz < 168) tag += 'Male Narrator';
        else if (f0Hz < 230) tag += 'Female Voice';
        else tag += 'Bright / Kid';

        resolve({ f0Hz: Math.round(f0Hz), baseVoice, pitchRatio, bassDb, trebleDb, formant, tag });
      }
    );
  });
}

function buildClonedVoiceFilter(profile) {
  const pr = Math.max(0.58, Math.min(1.65, Number(profile?.pitchRatio || 1.0)));
  const fmt = profile?.formant === 'shifted' ? 'shifted' : 'preserved';
  const bassDb = Number(profile?.bassDb ?? 2.0);
  const presDb = Number(Math.max(1.2, Math.min(3.2, Number(profile?.trebleDb ?? 0) + 2.2)).toFixed(1));
  // Keep natural voice range crystal-clear via native neural SSML pitch; only invoke rubberband for dramatic cartoon shifts
  const useRubber = pr < 0.84 || pr > 1.18;
  const pitchPart = useRubber ? `rubberband=pitch=${pr.toFixed(3)}:formant=${fmt},` : '';
  return `highpass=f=72,${pitchPart}equalizer=f=175:width_type=h:width=140:g=${bassDb},equalizer=f=3200:width_type=h:width=1500:g=${presDb},acompressor=threshold=-20dB:ratio=2.1:attack=12:release=140,loudnorm=I=-16:TP=-1.5:LRA=9`;
}

async function synthesizeElevenLabsApi(text, voiceId, apiKey, outPath) {
  const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      'Accept': 'audio/mpeg'
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.78 }
    })
  });
  if (!resp.ok) {
    const errTxt = await resp.text().catch(() => '');
    throw new Error(`ElevenLabs HTTP ${resp.status}: ${errTxt.slice(0, 140)}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.length < 800) throw new Error('Empty ElevenLabs audio');
  fs.writeFileSync(outPath, buf);
}

function toPublicAudioUrl(mp3Path, fallbackUrl) {
  if (IS_VERCEL) {
    const b64 = fs.readFileSync(mp3Path).toString('base64');
    return `data:audio/mpeg;base64,${b64}`;
  }
  return fallbackUrl;
}

function splitTtsChunks(text, maxLen = 160) {
  const parts = String(text || '').split(/(?<=[।.!?,\n])\s+/);
  const chunks = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + ' ' + p).trim().length <= maxLen) {
      cur = (cur ? cur + ' ' : '') + p;
    } else {
      if (cur) chunks.push(cur);
      if (p.length <= maxLen) {
        cur = p;
      } else {
        const words = p.split(/\s+/);
        cur = '';
        for (const w of words) {
          if ((cur + ' ' + w).trim().length <= maxLen) cur = (cur ? cur + ' ' : '') + w;
          else { if (cur) chunks.push(cur); cur = w; }
        }
      }
    }
  }
  if (cur) chunks.push(cur);
  return chunks.length ? chunks : [String(text || '').slice(0, maxLen)];
}

const GTTS_FILTERS = {
  'f-narrator': 'highpass=f=80,equalizer=f=240:width_type=h:width=160:g=2.5,equalizer=f=4000:width_type=h:width=1600:g=-2.0,lowpass=f=7400,loudnorm=I=-16:TP=-1.5:LRA=9',
  'f-mother': 'highpass=f=85,rubberband=pitch=1.04:formant=preserved,equalizer=f=270:width_type=h:width=160:g=2.2,lowpass=f=7200,loudnorm=I=-16:TP=-1.5:LRA=9',
  'f-girl': 'highpass=f=90,rubberband=pitch=1.09:formant=preserved,equalizer=f=290:width_type=h:width=160:g=2.0,lowpass=f=7200,loudnorm=I=-16:TP=-1.5:LRA=9',
  'f-dadi': 'highpass=f=80,rubberband=pitch=0.90:tempo=0.93:formant=preserved,equalizer=f=220:width_type=h:width=150:g=2.4,lowpass=f=6400,loudnorm=I=-16:TP=-1.5:LRA=9',
  'm-suhail': 'highpass=f=65,rubberband=pitch=0.75:tempo=0.87:formant=shifted,equalizer=f=130:width_type=h:width=110:g=3.6,equalizer=f=240:width_type=h:width=140:g=1.8,equalizer=f=2900:width_type=h:width=1400:g=1.6,lowpass=f=7400,loudnorm=I=-16:TP=-1.5:LRA=8',
  'm-viraj': 'highpass=f=70,rubberband=pitch=0.77:formant=shifted,equalizer=f=175:width_type=h:width=150:g=3.0,equalizer=f=3800:width_type=h:width=1600:g=-2.0,lowpass=f=7200,loudnorm=I=-16:TP=-1.5:LRA=9',
  'm-raju': 'highpass=f=80,rubberband=pitch=0.82:formant=shifted,equalizer=f=210:width_type=h:width=150:g=2.5,lowpass=f=7000,loudnorm=I=-16:TP=-1.5:LRA=9',
  'm-dada': 'highpass=f=70,rubberband=pitch=0.75:tempo=0.93:formant=shifted,equalizer=f=160:width_type=h:width=130:g=2.8,lowpass=f=6400,loudnorm=I=-16:TP=-1.5:LRA=9',
  'm-seth': 'highpass=f=65,rubberband=pitch=0.70:tempo=0.95:formant=shifted,equalizer=f=135:width_type=h:width=110:g=3.2,lowpass=f=6600,loudnorm=I=-16:TP=-1.5:LRA=9',
  'c-gudiya': 'highpass=f=100,rubberband=pitch=1.18:formant=shifted,equalizer=f=340:width_type=h:width=180:g=2.0,lowpass=f=7200,loudnorm=I=-16:TP=-1.5:LRA=9',
  'c-boy': 'highpass=f=95,rubberband=pitch=1.06:formant=shifted,equalizer=f=290:width_type=h:width=160:g=2.2,lowpass=f=7000,loudnorm=I=-16:TP=-1.5:LRA=9',
  'g-charon': 'highpass=f=70,rubberband=pitch=0.77:tempo=0.92:formant=shifted,equalizer=f=150:width_type=h:width=120:g=3.0,lowpass=f=7400,loudnorm=I=-16:TP=-1.5:LRA=9',
  'g-orus': 'highpass=f=75,rubberband=pitch=0.80:formant=shifted,equalizer=f=180:width_type=h:width=140:g=2.4,lowpass=f=7400,loudnorm=I=-16:TP=-1.5:LRA=9',
  'g-fenrir': 'highpass=f=65,rubberband=pitch=0.72:formant=shifted,equalizer=f=140:width_type=h:width=120:g=3.2,lowpass=f=7200,loudnorm=I=-16:TP=-1.5:LRA=9',
  'g-aoede': 'highpass=f=80,equalizer=f=240:width_type=h:width=160:g=2.4,lowpass=f=7400,loudnorm=I=-16:TP=-1.5:LRA=9',
  'g-kore': 'highpass=f=85,rubberband=pitch=1.03:formant=preserved,equalizer=f=260:width_type=h:width=160:g=2.2,lowpass=f=7400,loudnorm=I=-16:TP=-1.5:LRA=9',
  'g-zephyr': 'highpass=f=85,rubberband=pitch=1.06:formant=preserved,equalizer=f=280:width_type=h:width=160:g=2.0,lowpass=f=7400,loudnorm=I=-16:TP=-1.5:LRA=9',
  'g-puck': 'highpass=f=85,rubberband=pitch=0.84:formant=shifted,equalizer=f=230:width_type=h:width=150:g=2.0,lowpass=f=7400,loudnorm=I=-16:TP=-1.5:LRA=9',
  'g-leda': 'highpass=f=95,rubberband=pitch=1.12:formant=preserved,equalizer=f=320:width_type=h:width=170:g=2.0,lowpass=f=7400,loudnorm=I=-16:TP=-1.5:LRA=9'
};

function splitStoryPhrases(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const pieces = [];
  let buf = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    buf += ch;
    const isSentenceEnd = /[।.!?]/.test(ch);
    const isEllipsis = ch === '.' && clean[i + 1] === '.';
    if (isEllipsis) continue;
    const isClauseBreak = /[,;:\u2014]/.test(ch);
    if (isSentenceEnd && buf.trim().length >= 3) {
      pieces.push({ text: buf.trim(), pauseAfterMs: 520 });
      buf = '';
    } else if (isClauseBreak && buf.trim().length >= 14) {
      pieces.push({ text: buf.trim(), pauseAfterMs: 280 });
      buf = '';
    }
  }
  if (buf.trim()) pieces.push({ text: buf.trim(), pauseAfterMs: 0 });
  if (pieces.length) pieces[pieces.length - 1].pauseAfterMs = 0;
  return pieces.filter((p) => /[\p{L}\p{N}]/u.test(p.text));
}

function concatSegmentsWithPauses(segments, rawOutPath) {
  return new Promise((resolve, reject) => {
    if (!segments.length) return reject(new Error('No audio segments'));
    if (segments.length === 1) {
      fs.renameSync(segments[0].filePath, rawOutPath);
      return resolve();
    }
    const args = ['-y'];
    const parts = [];
    let inpIdx = 0;
    segments.forEach((seg, idx) => {
      args.push('-i', seg.filePath);
      parts.push(`[${inpIdx}:a]aformat=sample_fmts=fltp:sample_rates=24000:channel_layouts=mono[s${idx}]`);
      inpIdx++;
      if (seg.pauseAfterMs > 0) {
        const sec = (seg.pauseAfterMs / 1000).toFixed(2);
        parts.push(`anullsrc=r=24000:cl=mono:d=${sec}[p${idx}]`);
      }
    });
    const seqTags = [];
    segments.forEach((seg, idx) => {
      seqTags.push(`[s${idx}]`);
      if (seg.pauseAfterMs > 0) seqTags.push(`[p${idx}]`);
    });
    const filter = `${parts.join(';')};${seqTags.join('')}concat=n=${seqTags.length}:v=0:a=1[outa]`;
    args.push('-filter_complex', filter, '-map', '[outa]', '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '96k', rawOutPath);
    execFile(ffmpegPath, args, { timeout: 35000 }, (err) => {
      segments.forEach((s) => { try { fs.unlinkSync(s.filePath); } catch (_) {} });
      if (err || !fs.existsSync(rawOutPath) || fs.statSync(rawOutPath).size < 1200) {
        return reject(err || new Error('Failed stitching pauses'));
      }
      resolve();
    });
  });
}

async function synthesizeGeminiTts(cleanText, voiceName, styleHint, apiKey, rawOutPath) {
  const promptText = styleHint ? `${styleHint} ${cleanText}` : cleanText;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName || 'Charon' }
          }
        }
      }
    })
  });
  if (!resp.ok) {
    const errTxt = await resp.text().catch(() => '');
    throw new Error(`Gemini TTS HTTP ${resp.status}: ${errTxt.slice(0, 140)}`);
  }
  const data = await resp.json();
  const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  const b64 = inline?.data;
  if (!b64) throw new Error('Empty Gemini TTS audio response');
  const pcmBuf = Buffer.from(b64, 'base64');
  if (pcmBuf.length < 800) throw new Error('Gemini TTS audio too short');

  const mime = String(inline?.mimeType || '').toLowerCase();
  if (mime.includes('mpeg') || mime.includes('mp3')) {
    fs.writeFileSync(rawOutPath, pcmBuf);
    return;
  }
  const pcmPath = rawOutPath + '.pcm';
  fs.writeFileSync(pcmPath, pcmBuf);
  const ffArgs = mime.includes('wav')
    ? ['-y', '-i', pcmPath, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '128k', rawOutPath]
    : ['-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', pcmPath, '-c:a', 'libmp3lame', '-b:a', '128k', rawOutPath];
  await new Promise((resolve, reject) => {
    execFile(ffmpegPath, ffArgs, { timeout: 25000 }, (err) => {
      try { fs.unlinkSync(pcmPath); } catch (_) {}
      if (err || !fs.existsSync(rawOutPath) || fs.statSync(rawOutPath).size < 1000) {
        return reject(err || new Error('Failed decoding Gemini PCM'));
      }
      resolve();
    });
  });
}

async function googleTtsFallback(cleanText, preset, rawPath, mp3Path) {
  const tl = /[\u0900-\u0AFF]/.test(cleanText) ? 'hi' : 'en';
  const chunks = splitTtsChunks(cleanText, 160);
  const bufs = [];
  for (const ch of chunks) {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${encodeURIComponent(ch)}`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Referer': 'https://translate.google.com/'
      }
    });
    if (!resp.ok) throw new Error(`Cloud TTS HTTP ${resp.status}`);
    const arr = Buffer.from(await resp.arrayBuffer());
    if (arr.length < 400) throw new Error('Empty Cloud TTS audio');
    bufs.push(arr);
  }
  fs.writeFileSync(rawPath, Buffer.concat(bufs));
  const gf = GTTS_FILTERS[preset?.id] || GTTS_FILTERS['f-narrator'];
  await applyVoicePolish(rawPath, mp3Path, gf);
}

async function synthesizeLine({ text, presetId, voice, rate, pitch, customVoice, elevenLabsKey, geminiKey }) {
  const cleanText = String(text || '').trim();
  if (!cleanText) throw new Error('Dialogue text is empty.');

  const apiKey = String(elevenLabsKey || process.env.ELEVENLABS_API_KEY || '').trim();
  if (customVoice?.elevenLabsVoiceId && apiKey) {
    const elKey = getCacheKey({
      text: cleanText,
      voice: `el:${customVoice.elevenLabsVoiceId}`,
      rate: '1',
      pitch: '0',
      af: 'el_v2'
    });
    const elPath = path.join(TTS_CACHE_DIR, `v9_${elKey}.mp3`);
    const elUrl = `/cache/tts/v9_${elKey}.mp3`;
    if (fs.existsSync(elPath) && fs.statSync(elPath).size > 1500) {
      return { audioUrl: toPublicAudioUrl(elPath, elUrl), cached: true, provider: 'elevenlabs', filePath: elPath };
    }
    await synthesizeElevenLabsApi(cleanText, customVoice.elevenLabsVoiceId, apiKey, elPath);
    return { audioUrl: toPublicAudioUrl(elPath, elUrl), cached: false, provider: 'elevenlabs', filePath: elPath };
  }

  const preset = findPreset(presetId);
  const vp = customVoice?.voiceProfile;
  const effectiveVoice = voice || vp?.baseVoice || preset.voice;
  const pr = vp ? Math.max(0.58, Math.min(1.65, Number(vp.pitchRatio || 1.0))) : 1.0;
  const nativePitchPct = (vp && pr >= 0.84 && pr <= 1.18)
    ? `${Math.round((pr - 1) * 100) >= 0 ? '+' : ''}${Math.round((pr - 1) * 100)}%`
    : '+0%';
  const vRate = rate || (vp ? (vp.f0Hz >= 130 && vp.f0Hz <= 170 ? '+2%' : '+0%') : preset.rate);
  const vPitch = pitch || (vp ? nativePitchPct : preset.pitch);
  const vAf = vp ? buildClonedVoiceFilter(vp) : (preset.af || '');
  const gApiKey = String(geminiKey || process.env.GEMINI_API_KEY || '').trim();
  const useGemini = Boolean(!vp && preset.geminiVoice && gApiKey);
  const useStoryPauses = Boolean(!vp && preset.storyPauses);

  const key = getCacheKey({
    text: cleanText,
    voice: effectiveVoice,
    rate: vRate,
    pitch: vPitch,
    af: vAf,
    extra: `${preset.id}|${useGemini ? 'gm:' + preset.geminiVoice : 'edge'}|${useStoryPauses ? 'pauses' : ''}`
  });
  const mp3Path = path.join(TTS_CACHE_DIR, `v10_${key}.mp3`);
  const publicUrl = `/cache/tts/v10_${key}.mp3`;

  if (fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 1500) {
    return { audioUrl: toPublicAudioUrl(mp3Path, publicUrl), cached: true, filePath: mp3Path };
  }

  const rawPath = path.join(TTS_CACHE_DIR, `raw_${key}_${Date.now()}.mp3`);
  if (useGemini) {
    try {
      await synthesizeGeminiTts(cleanText, preset.geminiVoice, preset.geminiStyle, gApiKey, rawPath);
      await applyVoicePolish(rawPath, mp3Path, vAf);
      return { audioUrl: toPublicAudioUrl(mp3Path, publicUrl), cached: false, provider: 'google-ai-gemini', filePath: mp3Path };
    } catch (_) {
      try { fs.unlinkSync(rawPath); } catch (_e) {}
      try { fs.unlinkSync(mp3Path); } catch (_e) {}
    }
  }

  const maxAttempts = IS_VERCEL ? 2 : 4;
  let lastErr = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const phrases = (useStoryPauses && ffmpegPath && fs.existsSync(ffmpegPath)) ? splitStoryPhrases(cleanText) : [];
      if (phrases.length >= 2) {
        const segFiles = [];
        try {
          for (let pi = 0; pi < phrases.length; pi++) {
            const pPath = path.join(TTS_CACHE_DIR, `seg_${key}_${pi}_${Date.now()}.mp3`);
            await synthesizeEdge(phrases[pi].text, effectiveVoice, vRate, vPitch, pPath);
            segFiles.push({ filePath: pPath, pauseAfterMs: phrases[pi].pauseAfterMs });
          }
          await concatSegmentsWithPauses(segFiles, rawPath);
        } catch (segErr) {
          segFiles.forEach((s) => { try { fs.unlinkSync(s.filePath); } catch (_) {} });
          throw segErr;
        }
      } else {
        await synthesizeEdge(cleanText, effectiveVoice, vRate, vPitch, rawPath);
      }
      await applyVoicePolish(rawPath, mp3Path, vAf);
      return { audioUrl: toPublicAudioUrl(mp3Path, publicUrl), cached: false, provider: vp ? 'matched-neural' : 'edge-neural', filePath: mp3Path };
    } catch (err) {
      lastErr = err;
      try { fs.unlinkSync(rawPath); } catch (_) {}
      try { fs.unlinkSync(mp3Path); } catch (_) {}
      await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
    }
  }

  try {
    await googleTtsFallback(cleanText, vp ? { id: vp.baseVoice.includes('Madhur') ? 'm-viraj' : 'f-narrator' } : preset, rawPath, mp3Path);
    if (vp) {
      const clonedTmp = rawPath + '_cl.mp3';
      fs.renameSync(mp3Path, clonedTmp);
      await applyVoicePolish(clonedTmp, mp3Path, vAf);
    }
    return { audioUrl: toPublicAudioUrl(mp3Path, publicUrl), cached: false, provider: 'google-tts', filePath: mp3Path };
  } catch (gErr) {
    try { fs.unlinkSync(rawPath); } catch (_) {}
    try { fs.unlinkSync(mp3Path); } catch (_) {}
    if (process.platform !== 'win32' || /[\u0900-\u0AFF]/.test(cleanText)) {
      throw new Error(`TTS failed (${lastErr?.message || 'edge blocked'}; fallback: ${gErr.message}). Please retry.`);
    }
  }

  await windowsSapiFallback(cleanText, mp3Path);
  return { audioUrl: toPublicAudioUrl(mp3Path, publicUrl), cached: false, provider: 'windows-sapi', filePath: mp3Path };
}

module.exports = {
  VOICE_PRESETS,
  findPreset,
  analyzeVoiceSample,
  synthesizeLine
};
