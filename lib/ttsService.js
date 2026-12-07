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

  // Male (4)
  {
    id: 'm-viraj',
    group: 'Male',
    label: '👨 Male 1 — Viraj Style Narrator',
    voice: 'hi-IN-MadhurNeural',
    gender: 'male',
    pitch: '-3%',
    rate: '-4%',
    badge: '#2563EB',
    af: 'highpass=f=70,equalizer=f=175:width_type=h:width=150:g=3.0,equalizer=f=3800:width_type=h:width=1600:g=-2.0,lowpass=f=7200,acompressor=threshold=-20dB:ratio=2:attack=15:release=160,loudnorm=I=-16:TP=-1.5:LRA=9'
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

function getCacheKey({ text, voice, rate, pitch, af }) {
  return crypto.createHash('md5').update(`v9|${voice}|${rate}|${pitch}|${af || ''}|${text}`).digest('hex');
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
      ['-y', '-i', rawPath, '-af', af, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '96k', outPath],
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

function toPublicAudioUrl(mp3Path, fallbackUrl) {
  if (IS_VERCEL) {
    const b64 = fs.readFileSync(mp3Path).toString('base64');
    return `data:audio/mpeg;base64,${b64}`;
  }
  return fallbackUrl;
}

async function synthesizeLine({ text, presetId, voice, rate, pitch }) {
  const cleanText = String(text || '').trim();
  if (!cleanText) throw new Error('Dialogue text is empty.');

  const preset = findPreset(presetId);
  const effectiveVoice = voice || preset.voice;
  const vRate = rate || preset.rate;
  const vPitch = pitch || preset.pitch;
  const vAf = preset.af || '';

  const key = getCacheKey({ text: cleanText, voice: effectiveVoice, rate: vRate, pitch: vPitch, af: vAf });
  const mp3Path = path.join(TTS_CACHE_DIR, `v9_${key}.mp3`);
  const publicUrl = `/cache/tts/v9_${key}.mp3`;

  if (fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 1500) {
    return { audioUrl: toPublicAudioUrl(mp3Path, publicUrl), cached: true, filePath: mp3Path };
  }

  const rawPath = path.join(TTS_CACHE_DIR, `raw_${key}_${Date.now()}.mp3`);
  let lastErr = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await synthesizeEdge(cleanText, effectiveVoice, vRate, vPitch, rawPath);
      await applyVoicePolish(rawPath, mp3Path, vAf);
      return { audioUrl: toPublicAudioUrl(mp3Path, publicUrl), cached: false, provider: 'edge-neural', filePath: mp3Path };
    } catch (err) {
      lastErr = err;
      try { fs.unlinkSync(rawPath); } catch (_) {}
      try { fs.unlinkSync(mp3Path); } catch (_) {}
      await new Promise((r) => setTimeout(r, 450 * (attempt + 1) + attempt * 200));
    }
  }

  if (process.platform !== 'win32' || /[\u0900-\u0AFF]/.test(cleanText)) {
    throw new Error(`Edge TTS could not reach voice server (${lastErr?.message || 'stream closed'}). Please retry.`);
  }

  await windowsSapiFallback(cleanText, mp3Path);
  return { audioUrl: toPublicAudioUrl(mp3Path, publicUrl), cached: false, provider: 'windows-sapi', filePath: mp3Path };
}

module.exports = {
  VOICE_PRESETS,
  findPreset,
  synthesizeLine
};
