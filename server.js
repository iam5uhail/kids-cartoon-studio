const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const multer = require('multer');
const ffmpegPath = require('ffmpeg-static');
const { VOICE_PRESETS, synthesizeLine } = require('./lib/ttsService');
const { renderProjectToMp4 } = require('./lib/videoExporter');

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

app.use(express.json({ limit: '15mb' }));
app.use(express.static(PUBLIC_DIR));
app.use('/cache', express.static(CACHE_DIR));
app.use('/exports', express.static(EXPORTS_DIR));
app.use('/uploads', express.static(UPLOADS_DIR));

app.get('/', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

const upload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: 300 * 1024 * 1024 }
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
      const x = Math.round(W * 0.916);
      const y = Math.round(H * 0.872);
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

app.get('/api/voices', (_req, res) => {
  res.json({ voices: VOICE_PRESETS, serverlessMode: IS_VERCEL });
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

app.post('/api/upload-music', upload.single('music'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No audio uploaded.' });
  const ext = path.extname(req.file.originalname || '.mp3') || '.mp3';
  const finalName = `music_${Date.now()}${ext}`;
  fs.renameSync(req.file.path, path.join(UPLOADS_DIR, finalName));
  res.json({ success: true, url: `/uploads/${finalName}`, originalName: req.file.originalname });
});

app.post('/api/tts', async (req, res) => {
  try {
    const result = await synthesizeLine(req.body || {});
    res.json({ success: true, audioUrl: result.audioUrl, cached: result.cached });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/tts-batch', async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!items.length) return res.status(400).json({ success: false, message: 'No dialogue items.' });
    const results = new Array(items.length);
    let cursor = 0;
    async function worker() {
      while (cursor < items.length) {
        const i = cursor++;
        const r = await synthesizeLine(items[i]);
        results[i] = { audioUrl: r.audioUrl, cached: r.cached };
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, items.length) }, () => worker()));
    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const MIC_FILTERS = {
  natural: 'highpass=f=85,lowpass=f=12000,acompressor=threshold=-18dB:ratio=3:attack=10:release=120,loudnorm',
  child: 'highpass=f=100,rubberband=pitch=1.28:formant=shifted,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  woman: 'highpass=f=95,rubberband=pitch=1.18:formant=preserved,acompressor=threshold=-18dB:ratio=3:attack=8:release=100,loudnorm',
  deep: 'highpass=f=65,rubberband=pitch=0.78:formant=shifted,equalizer=f=170:width_type=h:width=120:g=3,acompressor=threshold=-18dB:ratio=3.5:attack=8:release=100,loudnorm'
};

app.post('/api/convert-voice', upload.single('audio'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No audio provided.' });
  const style = String(req.body?.style || 'natural').toLowerCase();
  const filter = MIC_FILTERS[style] || MIC_FILTERS.natural;
  const outName = `mic_${style}_${Date.now()}.mp3`;
  const outPath = path.join(HUMAN_VOICES_DIR, outName);
  const inPath = req.file.path;

  execFile(
    ffmpegPath,
    ['-y', '-i', inPath, '-vn', '-af', filter, '-c:a', 'libmp3lame', '-b:a', '128k', outPath],
    { timeout: 60000 },
    (err) => {
      try { fs.unlinkSync(inPath); } catch (_) {}
      if (err) return res.status(500).json({ success: false, message: err.message });
      if (IS_VERCEL) {
        try {
          const b64 = fs.readFileSync(outPath).toString('base64');
          try { fs.unlinkSync(outPath); } catch (_) {}
          return res.json({ success: true, audioUrl: `data:audio/mpeg;base64,${b64}` });
        } catch (readErr) {
          return res.status(500).json({ success: false, message: readErr.message });
        }
      }
      res.json({ success: true, audioUrl: `/cache/voices/${outName}` });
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
