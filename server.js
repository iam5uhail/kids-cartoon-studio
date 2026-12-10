const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const multer = require('multer');
const ffmpegPath = require('ffmpeg-static');
const { VOICE_PRESETS, analyzeVoiceSample, synthesizeLine } = require('./lib/ttsService');
const { renderProjectToMp4 } = require('./lib/videoExporter');
const { stampReadyVideo } = require('./lib/readyVideoProcessor');

const app = express();
const PORT = process.env.PORT || 3400;
const IS_VERCEL = Boolean(process.env.VERCEL || process.env.NOW_REGION);

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_ROOT = IS_VERCEL ? path.join(os.tmpdir(), 'kids-cartoon-studio') : __dirname;
const CACHE_DIR = path.join(DATA_ROOT, 'cache');
const EXPORTS_DIR = path.join(DATA_ROOT, 'exports');
const UPLOADS_DIR = path.join(DATA_ROOT, 'uploads');
const HUMAN_VOICES_DIR = path.join(CACHE_DIR, 'voices');
const TTS_CACHE_DIR = path.join(CACHE_DIR, 'tts');
const JOBS_DIR = path.join(CACHE_DIR, 'jobs');

[CACHE_DIR, EXPORTS_DIR, UPLOADS_DIR, HUMAN_VOICES_DIR, TTS_CACHE_DIR, JOBS_DIR].forEach((d) => {
  try { fs.mkdirSync(d, { recursive: true }); } catch (_) {}
});

app.use(express.json({ limit: '50mb' }));
app.use(express.static(PUBLIC_DIR));
app.use('/cache', express.static(CACHE_DIR));
app.use('/exports', express.static(EXPORTS_DIR));
app.use('/uploads', express.static(UPLOADS_DIR));

app.get('/', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

const upload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: 2000 * 1024 * 1024 }
});

const renderJobs = new Map();

function cleanAiCornerDelogo(srcPath, outPath, cb) {
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) return cb(new Error('FFmpeg missing'));
  execFile(ffmpegPath, ['-i', srcPath], { timeout: 10000 }, (_probeErr, _stdout, stderr) => {
    const m = /\b(\d{3,5})x(\d{3,5})\b/.exec(String(stderr || ''));
    let vf = 'crop=trunc(iw*0.95/2)*2:trunc(ih*0.95/2)*2:0:0';
    if (m) {
      const W = Number(m[1]);
      const H = Number(m[2]);
      const x = Math.round(W * 0.902);
      const y = Math.round(H * 0.865);
      const w = Math.max(12, W - x - 4);
      const h = Math.max(12, H - y - 4);
      vf = `delogo=x=${x}:y=${y}:w=${w}:h=${h}:show=0`;
    }
    execFile(
      ffmpegPath,
      ['-y', '-i', srcPath, '-vf', vf, '-frames:v', '1', '-update', '1', '-q:v', '2', outPath],
      { timeout: 25000 },
      cb
    );
  });
}

function probeMediaDurationSec(filePath) {
  return new Promise((resolve) => {
    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) return resolve(0);
    execFile(ffmpegPath, ['-i', filePath], { timeout: 12000 }, (_err, _stdout, stderr) => {
      const m = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(String(stderr || ''));
      if (!m) return resolve(0);
      const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      resolve(Number.isFinite(sec) && sec > 0 ? Number(sec.toFixed(2)) : 0);
    });
  });
}

function normalizeUploadedImage(filePath, origName, { cleanAiCorner = false } = {}) {
  return new Promise((resolve) => {
    const ext = (path.extname(origName || '') || '.png').toLowerCase();
    const isVideo = ['.mp4', '.webm', '.mov', '.m4v'].includes(ext);
    if (isVideo) {
      const finalName = `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${ext}`;
      const finalPath = path.join(UPLOADS_DIR, finalName);
      fs.renameSync(filePath, finalPath);
      probeMediaDurationSec(finalPath).then((clipDurationSec) => {
        resolve({
          mediaType: 'video',
          url: `/uploads/${finalName}`,
          originalUrl: `/uploads/${finalName}`,
          originalName: origName,
          clipDurationSec
        });
      });
      return;
    }

    const outExt = ['.jpg', '.jpeg', '.png', '.bmp'].includes(ext) ? ext : '.png';
    const origSavedName = `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${outExt}`;
    const origSavedPath = path.join(UPLOADS_DIR, origSavedName);

    const finishWithOriginal = (rawUrl) => {
      if (!cleanAiCorner || !ffmpegPath || !fs.existsSync(ffmpegPath)) {
        return resolve({ mediaType: 'image', url: rawUrl, originalUrl: rawUrl, originalName: origName });
      }
      const cleanName = `clean_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${outExt === '.png' ? '.png' : '.jpg'}`;
      const cleanPath = path.join(UPLOADS_DIR, cleanName);
      cleanAiCornerDelogo(origSavedPath, cleanPath, (err) => {
        if (!err && fs.existsSync(cleanPath)) {
          return resolve({ mediaType: 'image', url: `/uploads/${cleanName}`, originalUrl: rawUrl, originalName: origName });
        }
        resolve({ mediaType: 'image', url: rawUrl, originalUrl: rawUrl, originalName: origName });
      });
    };

    if (!['.jpg', '.jpeg', '.png', '.bmp'].includes(ext) && ffmpegPath && fs.existsSync(ffmpegPath)) {
      execFile(ffmpegPath, ['-y', '-i', filePath, '-frames:v', '1', '-update', '1', origSavedPath], { timeout: 20000 }, (err) => {
        if (!err && fs.existsSync(origSavedPath)) {
          try { fs.unlinkSync(filePath); } catch (_) {}
          return finishWithOriginal(`/uploads/${origSavedName}`);
        }
        const fbName = `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${ext}`;
        fs.renameSync(filePath, path.join(UPLOADS_DIR, fbName));
        resolve({ mediaType: 'image', url: `/uploads/${fbName}`, originalUrl: `/uploads/${fbName}`, originalName: origName });
      });
      return;
    }

    fs.renameSync(filePath, origSavedPath);
    finishWithOriginal(`/uploads/${origSavedName}`);
  });
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    ffmpegReady: Boolean(ffmpegPath && fs.existsSync(ffmpegPath)),
    voicesCount: VOICE_PRESETS.length,
    serverlessMode: IS_VERCEL
  });
});

const MIC_STYLES = [
  { id: 'cartoon-kid', label: '👧 Cartoon Kid (Gudiya / Cute)' },
  { id: 'cartoon-boy', label: '🧒 Cartoon Boy (Raju / Lively)' },
  { id: 'cartoon-girl', label: '🎀 Tiny Cartoon Girl' },
  { id: 'cartoon-chipmunk', label: '🐿️ Cute Chipmunk / Funny' },
  { id: 'cartoon-mother', label: '👩 Cartoon Mother / Woman' },
  { id: 'cartoon-dadi', label: '👵 Cartoon Dadi (Grandmother)' },
  { id: 'cartoon-man', label: '🧑 Clean Cartoon Man' },
  { id: 'cartoon-dada', label: '👴 Cartoon Dada (Wise Elder)' },
  { id: 'cartoon-seth', label: '🧙 Deep Villain / Giant Seth' },
  { id: 'original', label: '🎙️ Keep Original Natural Voice' }
];

app.get('/api/voices', (_req, res) => {
  res.json({ voices: VOICE_PRESETS, micStyles: MIC_STYLES, serverlessMode: IS_VERCEL });
});

app.post('/api/upload-media', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });
    const cleanAiCorner = req.query.cleanAiCorner === '1' || req.body?.cleanAiCorner === '1';
    const item = await normalizeUploadedImage(req.file.path, req.file.originalname, { cleanAiCorner });
    res.json({ success: true, ...item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/upload-media-batch', upload.array('files', 40), async (req, res) => {
  try {
    const list = Array.isArray(req.files) ? req.files : [];
    if (!list.length) return res.status(400).json({ success: false, message: 'No files uploaded.' });
    const cleanAiCorner = req.query.cleanAiCorner === '1' || req.body?.cleanAiCorner === '1';
    const files = [];
    for (const f of list) {
      files.push(await normalizeUploadedImage(f.path, f.originalname, { cleanAiCorner }));
    }
    res.json({ success: true, files });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/clean-image', (req, res) => {
  const imageUrl = String(req.body?.imageUrl || '');
  if (!imageUrl.startsWith('/uploads/')) {
    return res.status(400).json({ success: false, message: 'Upload the image first.' });
  }
  const srcPath = path.join(UPLOADS_DIR, imageUrl.replace('/uploads/', ''));
  if (!fs.existsSync(srcPath)) {
    return res.status(404).json({ success: false, message: 'Source image file not found.' });
  }
  const ext = path.extname(srcPath).toLowerCase() === '.jpg' ? '.jpg' : '.png';
  const outName = `clean_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${ext}`;
  const outPath = path.join(UPLOADS_DIR, outName);
  cleanAiCornerDelogo(srcPath, outPath, (err) => {
    if (err || !fs.existsSync(outPath)) {
      return res.status(500).json({ success: false, message: 'Failed to clean AI corner mark.' });
    }
    res.json({ success: true, url: `/uploads/${outName}` });
  });
});

app.post('/api/extract-first-frame', (req, res) => {
  const videoUrl = String(req.body?.videoUrl || '').split('?')[0];
  if (!videoUrl.startsWith('/uploads/')) {
    return res.status(400).json({ success: false, message: 'Video clip URL required.' });
  }
  const srcPath = path.join(UPLOADS_DIR, videoUrl.replace('/uploads/', ''));
  if (!fs.existsSync(srcPath)) {
    return res.status(404).json({ success: false, message: 'Video clip file not found.' });
  }
  const outName = `still_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.jpg`;
  const outPath = path.join(UPLOADS_DIR, outName);
  execFile(
    ffmpegPath,
    ['-y', '-i', srcPath, '-frames:v', '1', '-update', '1', '-q:v', '2', outPath],
    { timeout: 15000 },
    (err) => {
      if (err || !fs.existsSync(outPath)) {
        return res.status(500).json({ success: false, message: 'Failed to extract first frame from clip.' });
      }
      res.json({ success: true, url: `/uploads/${outName}` });
    }
  );
});

app.post('/api/upload-music', upload.single('music'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No audio uploaded.' });
  const ext = path.extname(req.file.originalname || '.mp3') || '.mp3';
  const finalName = `music_${Date.now()}${ext}`;
  fs.renameSync(req.file.path, path.join(UPLOADS_DIR, finalName));
  res.json({ success: true, url: `/uploads/${finalName}`, originalName: req.file.originalname });
});

app.post('/api/tts', async (req, res) => {
  try {
    const headerKey = String(req.headers['x-elevenlabs-key'] || '').trim();
    const gemHeaderKey = String(req.headers['x-gemini-key'] || '').trim();
    const result = await synthesizeLine({
      ...(req.body || {}),
      elevenLabsKey: req.body?.elevenLabsKey || headerKey,
      geminiKey: req.body?.geminiKey || gemHeaderKey
    });
    res.json({ success: true, audioUrl: result.audioUrl, cached: result.cached, provider: result.provider });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/tts-batch', async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!items.length) return res.status(400).json({ success: false, message: 'No dialogue items.' });
    const batchKey = String(req.body?.elevenLabsKey || req.headers['x-elevenlabs-key'] || '').trim();
    const batchGemKey = String(req.body?.geminiKey || req.headers['x-gemini-key'] || '').trim();
    const results = new Array(items.length);
    let cursor = 0;
    async function worker() {
      while (cursor < items.length) {
        const i = cursor++;
        const r = await synthesizeLine({
          ...(items[i] || {}),
          elevenLabsKey: items[i]?.elevenLabsKey || batchKey,
          geminiKey: items[i]?.geminiKey || batchGemKey
        });
        results[i] = { audioUrl: r.audioUrl, cached: r.cached, provider: r.provider };
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, items.length) }, () => worker()));
    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/analyze-voice', upload.single('audio'), async (req, res) => {
  let inPath = req.file?.path || '';
  const cleanup = Boolean(req.file);
  if (!inPath && req.body?.audioUrl) {
    const u = String(req.body.audioUrl).split('?')[0];
    if (u.startsWith('/uploads/')) inPath = path.join(UPLOADS_DIR, u.replace('/uploads/', ''));
    else if (u.startsWith('/cache/voices/')) inPath = path.join(HUMAN_VOICES_DIR, u.replace('/cache/voices/', ''));
  }
  if (!inPath || !fs.existsSync(inPath)) {
    return res.status(400).json({ success: false, message: 'No audio provided.' });
  }
  try {
    const voiceProfile = await analyzeVoiceSample(inPath);
    const durationSec = await probeMediaDurationSec(inPath);
    res.json({ success: true, voiceProfile, durationSec });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (cleanup) {
      try { fs.unlinkSync(inPath); } catch (_) {}
    }
  }
});

app.post('/api/elevenlabs/voices', async (req, res) => {
  const apiKey = String(req.body?.apiKey || req.headers['x-elevenlabs-key'] || '').trim();
  if (!apiKey) return res.status(400).json({ success: false, message: 'ElevenLabs API key required.' });
  try {
    const resp = await fetch('https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': apiKey }
    });
    const d = await resp.json().catch(() => ({}));
    if (!resp.ok || !Array.isArray(d.voices)) {
      throw new Error(d.detail?.message || d.message || `ElevenLabs HTTP ${resp.status}`);
    }
    const list = d.voices.map((v) => ({
      id: `el_${v.voice_id}`,
      elevenLabsVoiceId: v.voice_id,
      name: v.name || 'ElevenLabs Voice',
      previewUrl: v.preview_url || '',
      category: v.category || ''
    }));
    res.json({ success: true, voices: list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/elevenlabs/clone', upload.single('audio'), async (req, res) => {
  const apiKey = String(req.body?.apiKey || req.headers['x-elevenlabs-key'] || '').trim();
  const name = String(req.body?.name || 'Custom Character Voice').trim();
  if (!apiKey) return res.status(400).json({ success: false, message: 'ElevenLabs API key required.' });

  let srcPath = req.file?.path || '';
  let cleanup = Boolean(req.file);
  if (!srcPath && req.body?.audioUrl && String(req.body.audioUrl).startsWith('/uploads/')) {
    srcPath = path.join(UPLOADS_DIR, String(req.body.audioUrl).replace('/uploads/', ''));
    cleanup = false;
  }
  if (!srcPath || !fs.existsSync(srcPath)) {
    return res.status(400).json({ success: false, message: 'Source audio file not found for ElevenLabs clone.' });
  }
  try {
    const fd = new FormData();
    fd.append('name', name);
    fd.append('files', new Blob([fs.readFileSync(srcPath)], { type: 'audio/mpeg' }), path.basename(srcPath));
    const resp = await fetch('https://api.elevenlabs.io/v1/voices/add', {
      method: 'POST',
      headers: { 'xi-api-key': apiKey },
      body: fd
    });
    const d = await resp.json().catch(() => ({}));
    if (!resp.ok || !d.voice_id) {
      throw new Error(d.detail?.message || d.message || `ElevenLabs HTTP ${resp.status}`);
    }
    res.json({ success: true, voiceId: d.voice_id });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (cleanup) {
      try { fs.unlinkSync(srcPath); } catch (_) {}
    }
  }
});

const MIC_FILTERS = {
  original: null,
  natural: 'highpass=f=85,lowpass=f=12000,acompressor=threshold=-18dB:ratio=3:attack=10:release=120,loudnorm',
  child: 'highpass=f=100,rubberband=pitch=1.28:formant=shifted,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  woman: 'highpass=f=95,rubberband=pitch=1.18:formant=preserved,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  deep: 'highpass=f=65,rubberband=pitch=0.78:formant=shifted,equalizer=f=170:width_type=h:width=120:g=3,acompressor=threshold=-18dB:ratio=3.5:attack=8:release=100,loudnorm',
  'cartoon-kid': 'highpass=f=100,rubberband=pitch=1.30:formant=shifted,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  'cartoon-boy': 'highpass=f=95,rubberband=pitch=1.20:formant=shifted,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  'cartoon-girl': 'highpass=f=110,rubberband=pitch=1.36:formant=shifted,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  'cartoon-chipmunk': 'highpass=f=145,rubberband=pitch=1.52:formant=shifted,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  'cartoon-mother': 'highpass=f=95,rubberband=pitch=1.18:formant=preserved,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  'cartoon-dadi': 'highpass=f=90,rubberband=pitch=1.08:formant=preserved,equalizer=f=2400:width_type=h:width=900:g=-2,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  'cartoon-man': 'highpass=f=85,lowpass=f=12000,acompressor=threshold=-18dB:ratio=3:attack=10:release=120,loudnorm',
  'cartoon-dada': 'highpass=f=70,rubberband=pitch=0.86:formant=preserved,equalizer=f=180:width_type=h:width=140:g=3,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  'cartoon-seth': 'highpass=f=65,rubberband=pitch=0.76:formant=shifted,equalizer=f=160:width_type=h:width=120:g=4,acompressor=threshold=-18dB:ratio=3.5:attack=8:release=100,loudnorm'
};

app.post('/api/upload-raw-audio', upload.fields([{ name: 'audio', maxCount: 1 }, { name: 'files', maxCount: 40 }]), async (req, res) => {
  try {
    const incoming = [
      ...(Array.isArray(req.files?.audio) ? req.files.audio : []),
      ...(Array.isArray(req.files?.files) ? req.files.files : [])
    ];
    if (!incoming.length) return res.status(400).json({ success: false, message: 'No audio files uploaded.' });
    const kind = String(req.body?.kind || 'bg').toLowerCase() === 'character' ? 'charlib' : 'bglib';
    const files = [];
    for (const f of incoming) {
      const ext = (path.extname(f.originalname || '') || '.mp3').toLowerCase();
      const safeExt = /\.(mp3|wav|m4a|ogg|webm|aac|flac)$/.test(ext) ? ext : '.mp3';
      const finalName = `${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}${safeExt}`;
      const destPath = path.join(UPLOADS_DIR, finalName);
      // Store exact uploaded audio bytes unmodified (no filtering/pitch/EQ alterations)
      fs.renameSync(f.path, destPath);
      const durationSec = await probeMediaDurationSec(destPath);
      const voiceProfile = kind === 'charlib' ? await analyzeVoiceSample(destPath) : null;
      const cleanName = path.basename(f.originalname || finalName, path.extname(f.originalname || '')) || finalName;
      files.push({
        id: `${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        originalName: f.originalname || finalName,
        url: `/uploads/${finalName}`,
        durationSec,
        voiceProfile,
        size: f.size
      });
    }
    res.json({ success: true, files });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

function detectSilenceMidpoints(audioPath, totalDur, noiseDb = '-32dB', minSilenceSec = 0.35) {
  return new Promise((resolve) => {
    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) return resolve([]);
    execFile(
      ffmpegPath,
      ['-loglevel', 'info', '-i', audioPath, '-af', `silencedetect=noise=${noiseDb}:d=${minSilenceSec}`, '-f', 'null', '-'],
      { timeout: 30000, maxBuffer: 8 * 1024 * 1024 },
      (_err, _stdout, stderr) => {
        const txt = String(stderr || '');
        const lines = txt.split(/\r?\n/);
        const midpoints = [];
        let pendingStart = null;
        for (const l of lines) {
          const ms = /silence_start:\s*([\d.]+)/.exec(l);
          if (ms) {
            pendingStart = Number(ms[1]);
            continue;
          }
          const me = /silence_end:\s*([\d.]+)/.exec(l);
          if (me) {
            const endT = Number(me[1]);
            const startT = pendingStart !== null ? pendingStart : Math.max(0, endT - minSilenceSec);
            const mid = Number(((startT + endT) / 2).toFixed(2));
            if (mid > 0.45 && mid < totalDur - 0.45) midpoints.push(mid);
            pendingStart = null;
          }
        }
        resolve(midpoints);
      }
    );
  });
}

function buildSegmentsFromMidpoints(totalDur, count, midpoints = []) {
  const n = Math.max(1, Math.min(50, Number(count) || 1));
  if (n === 1 || totalDur <= 0.6) {
    return [{ startSec: 0, endSec: Number(totalDur.toFixed(2)) }];
  }
  const cuts = [0];
  let lastCut = 0;
  for (let i = 1; i < n; i++) {
    const ideal = (totalDur * i) / n;
    const minAllow = lastCut + 0.45;
    const maxAllow = totalDur - (n - i) * 0.45;
    const candidates = midpoints.filter((m) => m >= minAllow && m <= maxAllow);
    let chosen = ideal;
    if (candidates.length) {
      chosen = candidates.reduce((best, cur) => (Math.abs(cur - ideal) < Math.abs(best - ideal) ? cur : best), candidates[0]);
      // Only snap to pause if reasonably near the balanced position (within 40% of a slice)
      const sliceSpan = totalDur / n;
      if (Math.abs(chosen - ideal) > sliceSpan * 0.85) {
        chosen = Math.min(maxAllow, Math.max(minAllow, ideal));
      }
    } else {
      chosen = Math.min(maxAllow, Math.max(minAllow, ideal));
    }
    chosen = Number(chosen.toFixed(2));
    cuts.push(chosen);
    lastCut = chosen;
  }
  cuts.push(Number(totalDur.toFixed(2)));
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    out.push({ startSec: cuts[i], endSec: Math.max(Number((cuts[i] + 0.1).toFixed(2)), cuts[i + 1]) });
  }
  return out;
}

app.post('/api/split-narration', upload.single('audio'), async (req, res) => {
  let srcPath = req.file?.path || '';
  const cleanup = Boolean(req.file);
  try {
    if (!srcPath && req.body?.audioUrl) {
      const cleanUrl = String(req.body.audioUrl).split('?')[0];
      if (cleanUrl.startsWith('/uploads/')) srcPath = path.join(UPLOADS_DIR, cleanUrl.replace('/uploads/', ''));
      else if (cleanUrl.startsWith('/cache/')) srcPath = path.join(CACHE_DIR, cleanUrl.replace('/cache/', ''));
    }
    if (!srcPath || !fs.existsSync(srcPath)) {
      return res.status(400).json({ success: false, message: 'Upload or select a full narration audio file first.' });
    }

    const totalDurationSec = await probeMediaDurationSec(srcPath);
    if (!totalDurationSec || totalDurationSec <= 0.1) {
      return res.status(400).json({ success: false, message: 'Could not read audio duration.' });
    }

    const mode = String(req.body?.mode || 'detect').toLowerCase();
    const count = Math.max(1, Math.min(50, Number(req.body?.count) || 1));

    if (mode === 'detect') {
      const midpoints = await detectSilenceMidpoints(srcPath, totalDurationSec);
      const suggestedSegments = buildSegmentsFromMidpoints(totalDurationSec, count, midpoints);
      return res.json({ success: true, totalDurationSec, midpoints, suggestedSegments });
    }

    let rawSegs = req.body?.segments;
    if (typeof rawSegs === 'string') {
      try { rawSegs = JSON.parse(rawSegs); } catch (_) { rawSegs = []; }
    }
    if (!Array.isArray(rawSegs) || !rawSegs.length) {
      const midpoints = await detectSilenceMidpoints(srcPath, totalDurationSec);
      rawSegs = buildSegmentsFromMidpoints(totalDurationSec, count, midpoints);
    }

    const slices = [];
    for (let i = 0; i < rawSegs.length; i++) {
      const s = Math.max(0, Math.min(totalDurationSec - 0.1, Number(rawSegs[i]?.startSec ?? 0)));
      const e = Math.max(s + 0.1, Math.min(totalDurationSec, Number(rawSegs[i]?.endSec ?? totalDurationSec)));
      const outName = `narslice_${Date.now()}_${i + 1}_${Math.random().toString(36).slice(2, 5)}.mp3`;
      const outPath = path.join(UPLOADS_DIR, outName);

      await new Promise((resolve, reject) => {
        execFile(
          ffmpegPath,
          ['-y', '-loglevel', 'error', '-ss', s.toFixed(3), '-to', e.toFixed(3), '-i', srcPath, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', outPath],
          { timeout: 45000 },
          (err, _so, stderr) => {
            if (err || !fs.existsSync(outPath)) return reject(new Error(String(stderr || err?.message || 'Slice failed')));
            resolve();
          }
        );
      });

      const dur = await probeMediaDurationSec(outPath);
      let url = `/uploads/${outName}`;
      if (IS_VERCEL) {
        const b64 = fs.readFileSync(outPath).toString('base64');
        try { fs.unlinkSync(outPath); } catch (_) {}
        url = `data:audio/mpeg;base64,${b64}`;
      }
      slices.push({
        index: i,
        startSec: Number(s.toFixed(2)),
        endSec: Number(e.toFixed(2)),
        durationSec: dur || Number((e - s).toFixed(2)),
        url
      });
    }

    res.json({ success: true, totalDurationSec, slices });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (cleanup && srcPath) {
      try { fs.unlinkSync(srcPath); } catch (_) {}
    }
  }
});

app.post('/api/convert-voice', upload.single('audio'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No audio provided.' });
  const rawStyle = String(req.body?.style || 'cartoon-man').toLowerCase();
  const hasStyle = Object.prototype.hasOwnProperty.call(MIC_FILTERS, rawStyle);
  const style = hasStyle ? rawStyle : 'cartoon-man';
  const filter = MIC_FILTERS[style];
  const outName = `mic_${style.replace(/[^a-z0-9_-]/g, '')}_${Date.now()}.mp3`;
  const outPath = path.join(HUMAN_VOICES_DIR, outName);
  const inPath = req.file.path;

  const ffArgs = filter
    ? ['-y', '-i', inPath, '-vn', '-af', filter, '-c:a', 'libmp3lame', '-b:a', '128k', outPath]
    : ['-y', '-i', inPath, '-vn', '-c:a', 'libmp3lame', '-b:a', '128k', outPath];

  execFile(
    ffmpegPath,
    ffArgs,
    { timeout: 60000 },
    async (err) => {
      try { fs.unlinkSync(inPath); } catch (_) {}
      if (err) return res.status(500).json({ success: false, message: err.message });
      const voiceProfile = await analyzeVoiceSample(outPath);
      if (IS_VERCEL) {
        try {
          const b64 = fs.readFileSync(outPath).toString('base64');
          try { fs.unlinkSync(outPath); } catch (_) {}
          return res.json({ success: true, audioUrl: `data:audio/mpeg;base64,${b64}`, voiceProfile });
        } catch (readErr) {
          return res.status(500).json({ success: false, message: readErr.message });
        }
      }
      res.json({ success: true, audioUrl: `/cache/voices/${outName}`, voiceProfile });
    }
  );
});

app.post('/api/render-mp4', (req, res) => {
  if (IS_VERCEL) {
    return res.status(400).json({ success: false, message: 'Server-side Windows MP4 render is unavailable on Vercel serverless. Use browser export.' });
  }
  const project = req.body?.project;
  if (!project || !Array.isArray(project.scenes) || !project.scenes.length) {
    return res.status(400).json({ success: false, message: 'Add at least one scene with an image first.' });
  }
  const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const jobState = { id: jobId, status: 'running', pct: 2, message: 'Starting MP4 build...', filename: '', downloadUrl: '', error: '' };
  renderJobs.set(jobId, jobState);

  const jobDir = path.join(JOBS_DIR, jobId);
  renderProjectToMp4({
    project,
    jobDir,
    exportsDir: EXPORTS_DIR,
    publicDir: PUBLIC_DIR,
    uploadsDir: UPLOADS_DIR,
    cacheDir: CACHE_DIR,
    onProgress: (pct, message) => {
      jobState.pct = pct;
      jobState.message = message;
    }
  })
    .then((result) => {
      jobState.status = 'done';
      jobState.pct = 100;
      jobState.message = 'MP4 ready!';
      jobState.filename = result.filename;
      jobState.downloadUrl = result.downloadUrl;
    })
    .catch((err) => {
      try { fs.rmSync(jobDir, { recursive: true, force: true }); } catch (_) {}
      jobState.status = 'error';
      jobState.error = err.message;
      jobState.message = 'Error: ' + err.message;
    });

  res.json({ success: true, jobId });
});

app.post(
  '/api/stamp-ready-video',
  upload.fields([{ name: 'video', maxCount: 1 }, { name: 'bgAudio', maxCount: 1 }, { name: 'logo', maxCount: 1 }]),
  (req, res) => {
    const vidFile = req.files?.video?.[0];
    if (!vidFile) {
      return res.status(400).json({ success: false, message: 'Please upload your ready video MP4/MOV file.' });
    }
    if (IS_VERCEL) {
      try { fs.unlinkSync(vidFile.path); } catch (_) {}
      return res.status(400).json({ success: false, message: 'Large ready-video processing requires running locally on http://localhost:3400.' });
    }

    const bgFile = req.files?.bgAudio?.[0] || null;
    const logoFile = req.files?.logo?.[0] || null;
    let wm = {};
    try { wm = JSON.parse(req.body?.watermark || '{}'); } catch (_) { wm = {}; }
    if (logoFile) wm.logoUrl = logoFile.path;

    const bgAudioUrlOrPath = bgFile ? bgFile.path : String(req.body?.bgAudioUrl || '').trim();
    const bgVolume = Math.max(0, Math.min(2.5, Number(req.body?.bgVolume ?? 0.4)));

    const jobId = `ready_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const jobDir = path.join(JOBS_DIR, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    const localVidPath = path.join(jobDir, `in_vid${path.extname(vidFile.originalname || '.mp4') || '.mp4'}`);
    fs.renameSync(vidFile.path, localVidPath);

    let localBgPath = '';
    if (bgFile) {
      localBgPath = path.join(jobDir, `in_bg${path.extname(bgFile.originalname || '.mp3') || '.mp3'}`);
      fs.renameSync(bgFile.path, localBgPath);
    }
    if (logoFile) {
      const localLogoPath = path.join(jobDir, `in_logo${path.extname(logoFile.originalname || '.png') || '.png'}`);
      fs.renameSync(logoFile.path, localLogoPath);
      wm.logoUrl = localLogoPath;
    }

    const jobState = { id: jobId, status: 'running', pct: 3, message: 'Queued ready video overlay...', filename: '', downloadUrl: '', error: '' };
    renderJobs.set(jobId, jobState);

    stampReadyVideo({
      videoPath: localVidPath,
      origVideoName: vidFile.originalname || 'ready_video.mp4',
      bgAudioUrlOrPath: localBgPath || bgAudioUrlOrPath,
      bgVolume,
      watermark: wm,
      jobDir,
      exportsDir: EXPORTS_DIR,
      publicDir: PUBLIC_DIR,
      uploadsDir: UPLOADS_DIR,
      cacheDir: CACHE_DIR,
      onProgress: (pct, message) => {
        jobState.pct = pct;
        jobState.message = message;
      }
    })
      .then((result) => {
        jobState.status = 'done';
        jobState.pct = 100;
        jobState.message = 'Ready video MP4 complete!';
        jobState.filename = result.filename;
        jobState.downloadUrl = result.downloadUrl;
      })
      .catch((err) => {
        try { fs.rmSync(jobDir, { recursive: true, force: true }); } catch (_) {}
        jobState.status = 'error';
        jobState.error = err.message;
        jobState.message = 'Error: ' + err.message;
      });

    res.json({ success: true, jobId });
  }
);

app.get('/api/render-status/:jobId', (req, res) => {
  const job = renderJobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ success: false, message: 'Render job not found.' });
  res.json({ success: true, ...job });
});

app.post('/api/reset-all', (_req, res) => {
  try {
    renderJobs.clear();
    [UPLOADS_DIR, HUMAN_VOICES_DIR, TTS_CACHE_DIR, JOBS_DIR, EXPORTS_DIR].forEach((dir) => {
      if (fs.existsSync(dir)) {
        for (const entry of fs.readdirSync(dir)) {
          try { fs.rmSync(path.join(dir, entry), { recursive: true, force: true }); } catch (_) {}
        }
      }
      fs.mkdirSync(dir, { recursive: true });
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

if (!IS_VERCEL && require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n  Simple Story Video Studio running at http://localhost:${PORT}\n`);
  });
}

module.exports = app;
