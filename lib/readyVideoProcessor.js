const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const { resolvePublicOrUploadPath } = require('./videoExporter');

/**
 * Probes resolution, duration (seconds), and whether an audio stream exists.
 */
function probeVideoInfo(videoPath) {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
      return reject(new Error('FFmpeg binary not available.'));
    }
    execFile(ffmpegPath, ['-i', videoPath], { timeout: 20000, maxBuffer: 8 * 1024 * 1024 }, (_err, _so, stderr) => {
      const txt = String(stderr || '');
      const resMatch = /\b(\d{3,5})x(\d{3,5})\b/.exec(txt);
      const durMatch = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(txt);
      const hasAudio = /Stream #0:\d+[^\r\n]*Audio:/i.test(txt);
      if (!resMatch) {
        return reject(new Error('Could not read video dimensions. Make sure this is a valid MP4/MOV/WEBM file.'));
      }
      const width = Number(resMatch[1]);
      const height = Number(resMatch[2]);
      const durationSec = durMatch
        ? Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3])
        : 0;
      resolve({ width, height, durationSec, hasAudio });
    });
  });
}

function buildWatermarkOverlayScript() {
  return String.raw`param([string]$SpecPath)
$ErrorActionPreference = 'Stop'

$csCode = @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

public class ReadyWatermarkRenderer {
  static GraphicsPath RoundRectPath(float x, float y, float w, float h, float r) {
    GraphicsPath gp = new GraphicsPath();
    float d = Math.Min(r * 2.0f, Math.Min(w, h));
    if (d <= 0.5f) {
      gp.AddRectangle(new RectangleF(x, y, w, h));
      return gp;
    }
    gp.AddArc(x, y, d, d, 180, 90);
    gp.AddArc(x + w - d, y, d, d, 270, 90);
    gp.AddArc(x + w - d, y + h - d, d, d, 0, 90);
    gp.AddArc(x, y + h - d, d, d, 90, 90);
    gp.CloseFigure();
    return gp;
  }

  static Bitmap ToFastPArgb(Bitmap src) {
    Bitmap b = new Bitmap(src.Width, src.Height, PixelFormat.Format32bppPArgb);
    using (Graphics g = Graphics.FromImage(b)) {
      g.DrawImage(src, 0, 0, src.Width, src.Height);
    }
    return b;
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
    int outDim = Math.Max(128, Math.Min(640, (int)Math.Round(side)));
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

  public static void Render(string specPath) {
    JavaScriptSerializer jss = new JavaScriptSerializer();
    var spec = jss.Deserialize<Dictionary<string, object>>(File.ReadAllText(specPath, Encoding.UTF8));

    int W = Convert.ToInt32(spec["width"]);
    int H = Convert.ToInt32(spec["height"]);
    string wmText = Convert.ToString(spec["text"]);
    string wmLogoFile = Convert.ToString(spec["logoFile"]);
    string wmPos = Convert.ToString(spec["position"]);
    float wmX = (float)Convert.ToDouble(spec["x"]);
    float wmY = (float)Convert.ToDouble(spec["y"]);
    string wmStyle = Convert.ToString(spec["style"]);
    float wmOpacity = (float)Convert.ToDouble(spec["opacity"]);
    string wmSizeStr = Convert.ToString(spec["size"]);
    string outPng = Convert.ToString(spec["outPng"]);
    string outPosJson = Convert.ToString(spec["outPosJson"]);

    float wmSizeMult = wmSizeStr == "sm" ? 44.0f : (wmSizeStr == "md" ? 64.0f : (wmSizeStr == "xl" ? 126.0f : (wmSizeStr == "2xl" ? 168.0f : 92.0f)));
    float wmPxSize = wmSizeStr == "sm" ? 11.5f : (wmSizeStr == "md" ? 14.5f : (wmSizeStr == "xl" ? 22.0f : (wmSizeStr == "2xl" ? 27.0f : 18.0f)));

    Bitmap wmLogo = null;
    if (!string.IsNullOrEmpty(wmLogoFile) && File.Exists(wmLogoFile)) {
      using (Bitmap rawWm = new Bitmap(wmLogoFile)) {
        Bitmap pargb = ToFastPArgb(rawWm);
        if (wmStyle == "circle") {
          wmLogo = PrepareCircularLogoBitmap(pargb);
          pargb.Dispose();
        } else {
          wmLogo = pargb;
        }
      }
    }

    float sH = H / 720.0f;
    float pad = 16.0f * sH;
    bool isCircle = wmStyle == "circle";
    float logoH = (wmLogo != null) ? (wmSizeMult * sH) : 0;
    float logoW = (wmLogo != null)
      ? (isCircle ? logoH : (float)Math.Min(logoH * 2.6, logoH * ((double)wmLogo.Width / Math.Max(1, wmLogo.Height))))
      : 0;

    SizeF textSz = SizeF.Empty;
    using (Font wmFont = new Font("Segoe UI", wmPxSize * sH, FontStyle.Bold, GraphicsUnit.Pixel))
    using (Bitmap tmp = new Bitmap(16, 16))
    using (Graphics tg = Graphics.FromImage(tmp)) {
      if (!string.IsNullOrEmpty(wmText)) textSz = tg.MeasureString(wmText, wmFont);

      float padX = isCircle ? 0 : 20.0f * sH;
      float padY = isCircle ? 0 : 12.0f * sH;
      float boxW = (wmLogo != null ? logoW + (string.IsNullOrEmpty(wmText) ? 0 : 8 * sH) : 0) + (string.IsNullOrEmpty(wmText) ? 0 : textSz.Width) + padX;
      float boxH = Math.Max(logoH, textSz.Height) + padY;
      int iW = Math.Max(8, (int)Math.Ceiling(boxW));
      int iH = Math.Max(8, (int)Math.Ceiling(boxH));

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

      int ix = Math.Max(0, Math.Min(W - iW, (int)Math.Round(bx)));
      int iy = Math.Max(0, Math.Min(H - iH, (int)Math.Round(by)));

      using (Bitmap overlay = new Bitmap(iW, iH, PixelFormat.Format32bppArgb))
      using (Graphics g = Graphics.FromImage(overlay)) {
        g.Clear(Color.Transparent);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;

        int alphaBg = (int)Math.Round(175 * wmOpacity);
        int alphaFg = (int)Math.Round(255 * wmOpacity);

        if (wmStyle == "solid") {
          using (GraphicsPath bgp = RoundRectPath(0, 0, iW - 1, iH - 1, 10 * sH))
          using (SolidBrush bg = new SolidBrush(Color.FromArgb(245, 9, 15, 29)))
          using (Pen bd = new Pen(Color.FromArgb(145, 148, 163, 184), 1.4f)) {
            g.FillPath(bg, bgp);
            g.DrawPath(bd, bgp);
          }
        } else if (wmStyle == "pill") {
          using (GraphicsPath bgp = RoundRectPath(0, 0, iW - 1, iH - 1, iH / 2.0f))
          using (SolidBrush bg = new SolidBrush(Color.FromArgb(alphaBg, 15, 23, 42)))
          using (Pen bd = new Pen(Color.FromArgb(alphaBg, 148, 163, 184), 1.2f)) {
            g.FillPath(bg, bgp);
            g.DrawPath(bd, bgp);
          }
        } else if (wmStyle == "ribbon") {
          using (GraphicsPath bgp = RoundRectPath(0, 0, iW - 1, iH - 1, 8 * sH))
          using (SolidBrush bg = new SolidBrush(Color.FromArgb(alphaBg, 37, 99, 235))) {
            g.FillPath(bg, bgp);
          }
        }

        float curX = isCircle ? 0 : 10 * sH;
        if (wmLogo != null) {
          float ly = (iH - logoH) / 2.0f;
          using (ImageAttributes ia = new ImageAttributes()) {
            ColorMatrix cm = new ColorMatrix { Matrix33 = wmOpacity };
            ia.SetColorMatrix(cm, ColorMatrixFlag.Default, ColorAdjustType.Bitmap);
            g.DrawImage(wmLogo, new Rectangle((int)Math.Round(curX), (int)Math.Round(ly), (int)Math.Round(logoW), (int)Math.Round(logoH)), 0, 0, wmLogo.Width, wmLogo.Height, GraphicsUnit.Pixel, ia);
          }
          curX += logoW + 8 * sH;
        }

        if (!string.IsNullOrEmpty(wmText)) {
          StringFormat fmt = new StringFormat { LineAlignment = StringAlignment.Center, Alignment = StringAlignment.Near };
          if (wmStyle == "shadow" || isCircle) {
            using (SolidBrush sh = new SolidBrush(Color.FromArgb(alphaBg, 0, 0, 0))) {
              g.DrawString(wmText, wmFont, sh, new RectangleF(curX + 2, 2, textSz.Width + 10, iH), fmt);
            }
          }
          using (SolidBrush fg = new SolidBrush(Color.FromArgb(alphaFg, 255, 255, 255))) {
            g.DrawString(wmText, wmFont, fg, new RectangleF(curX, 0, textSz.Width + 10, iH), fmt);
          }
        }

        overlay.Save(outPng, ImageFormat.Png);
      }

      File.WriteAllText(outPosJson, "{\"bx\":" + ix + ",\"by\":" + iy + "}", new UTF8Encoding(false));
    }

    if (wmLogo != null) wmLogo.Dispose();
  }
}
'@

Add-Type -TypeDefinition $csCode -ReferencedAssemblies System.Drawing, System.Web.Extensions
[ReadyWatermarkRenderer]::Render($SpecPath)
`;
}

function parseClockSeconds(tStr) {
  const m = /(\d+):(\d+):([\d.]+)/.exec(String(tStr || ''));
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/**
 * Stamps a watermark/logo and/or optional background audio onto an existing ready video
 * while preserving original resolution, FPS, speed, transitions, and original dialogue audio.
 */
async function stampReadyVideo({
  videoPath,
  origVideoName = 'ready_video.mp4',
  bgAudioUrlOrPath = '',
  bgVolume = 0.4,
  watermark = {},
  jobDir,
  exportsDir,
  publicDir,
  uploadsDir,
  cacheDir,
  onProgress = () => {}
}) {
  fs.mkdirSync(jobDir, { recursive: true });
  onProgress(5, 'Reading ready video metadata...');

  const info = await probeVideoInfo(videoPath);
  const W = info.width;
  const H = info.height;
  const durationSec = info.durationSec > 0 ? info.durationSec : 1;

  // Resolve optional logo image
  let wmLogoFile = '';
  if (watermark?.logoUrl) {
    const resolved = fs.existsSync(watermark.logoUrl)
      ? watermark.logoUrl
      : resolvePublicOrUploadPath(watermark.logoUrl, publicDir, uploadsDir, cacheDir);
    if (resolved && fs.existsSync(resolved)) wmLogoFile = resolved;
  }
  const wmText = String(watermark?.text || '').trim();
  const hasWatermark = Boolean(wmLogoFile || wmText);

  // Resolve optional background audio file
  let bgAudioFile = '';
  if (bgAudioUrlOrPath) {
    const resolvedBg = fs.existsSync(bgAudioUrlOrPath)
      ? bgAudioUrlOrPath
      : resolvePublicOrUploadPath(bgAudioUrlOrPath, publicDir, uploadsDir, cacheDir);
    if (resolvedBg && fs.existsSync(resolvedBg)) bgAudioFile = resolvedBg;
  }

  if (!hasWatermark && !bgAudioFile) {
    throw new Error('Add a Logo / Watermark text or select a Background Audio file before exporting.');
  }

  let wmOverlayPng = '';
  let bx = 0;
  let by = 0;
  if (hasWatermark) {
    onProgress(12, 'Preparing crisp circular logo overlay...');
    wmOverlayPng = path.join(jobDir, 'wm_overlay.png');
    const posJsonPath = path.join(jobDir, 'wm_pos.json');
    const specPath = path.join(jobDir, 'wm_spec.json');
    const psScriptPath = path.join(jobDir, 'wm_render.ps1');

    fs.writeFileSync(specPath, JSON.stringify({
      width: W,
      height: H,
      text: wmText,
      logoFile: wmLogoFile,
      position: watermark?.position || 'top-right',
      x: Number.isFinite(Number(watermark?.x)) ? Number(watermark.x) : 0.91,
      y: Number.isFinite(Number(watermark?.y)) ? Number(watermark.y) : 0.90,
      style: watermark?.style || 'circle',
      opacity: Math.max(0.15, Math.min(1, Number(watermark?.opacity ?? 1.0))),
      size: watermark?.size || 'lg',
      outPng: wmOverlayPng,
      outPosJson: posJsonPath
    }), 'utf8');
    fs.writeFileSync(psScriptPath, buildWatermarkOverlayScript(), 'utf8');

    const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    await new Promise((resolve, reject) => {
      execFile(psExe, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psScriptPath, specPath], { timeout: 30000 }, (err, _so, stderr) => {
        if (err || !fs.existsSync(wmOverlayPng) || !fs.existsSync(posJsonPath)) {
          return reject(new Error(`Watermark render failed: ${String(stderr || err?.message || '')}`));
        }
        resolve();
      });
    });

    const pos = JSON.parse(fs.readFileSync(posJsonPath, 'utf8').replace(/^\uFEFF/, ''));
    bx = Number(pos.bx) || 0;
    by = Number(pos.by) || 0;
  }

  const baseName = path.basename(origVideoName || 'video', path.extname(origVideoName || '.mp4'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40) || 'ready_video';
  const outFileName = `${baseName}_logo_${Date.now()}.mp4`;
  const outMp4Path = path.join(exportsDir, outFileName);

  const args = ['-y', '-i', videoPath];
  let idxWm = -1;
  let idxBg = -1;
  if (hasWatermark) {
    idxWm = 1;
    args.push('-i', wmOverlayPng);
  }
  if (bgAudioFile) {
    idxBg = hasWatermark ? 2 : 1;
    args.push('-stream_loop', '-1', '-i', bgAudioFile);
  }

  const filterParts = [];
  if (hasWatermark) {
    filterParts.push(`[0:v][${idxWm}:v]overlay=x=${bx}:y=${by}:format=auto[vout]`);
  }
  if (bgAudioFile) {
    const vol = Math.max(0, Math.min(2.5, Number(bgVolume ?? 0.4))).toFixed(3);
    if (info.hasAudio) {
      filterParts.push(
        `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad=whole_dur=${durationSec.toFixed(3)},atrim=0:${durationSec.toFixed(3)}[origa];`
        + `[${idxBg}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${vol},atrim=0:${durationSec.toFixed(3)},asetpts=PTS-STARTPTS[bga];`
        + `[origa][bga]amix=inputs=2:duration=longest:dropout_transition=2:normalize=0[aout]`
      );
    } else {
      filterParts.push(
        `[${idxBg}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${vol},atrim=0:${durationSec.toFixed(3)},asetpts=PTS-STARTPTS[aout]`
      );
    }
  }

  if (filterParts.length) {
    args.push('-filter_complex', filterParts.join(';'));
  }

  if (hasWatermark) {
    args.push('-map', '[vout]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p');
  } else {
    args.push('-map', '0:v', '-c:v', 'copy');
  }

  if (bgAudioFile) {
    args.push('-map', '[aout]', '-t', durationSec.toFixed(3), '-c:a', 'aac', '-b:a', '192k');
  } else {
    args.push('-map', '0:a?', '-c:a', 'copy');
  }

  args.push('-movflags', '+faststart', outMp4Path);

  onProgress(18, 'Processing ready video (keeping original audio, speed & timing unchanged)...');

  await new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { windowsHide: true });
    let errBuf = '';
    child.stderr.on('data', (chunk) => {
      const s = chunk.toString('utf8');
      errBuf += s;
      if (errBuf.length > 8000) errBuf = errBuf.slice(-4000);
      const matches = s.match(/time=(\d+:\d+:\d+\.\d+)/g);
      if (matches && matches.length) {
        const curSec = parseClockSeconds(matches[matches.length - 1]);
        const pct = Math.min(98, Math.max(18, Math.round(18 + (curSec / Math.max(1, durationSec)) * 80)));
        onProgress(pct, `Applying logo${bgAudioFile ? ' & bg audio' : ''} (${pct}%)...`);
      }
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0 && fs.existsSync(outMp4Path) && fs.statSync(outMp4Path).size > 1000) {
        return resolve();
      }
      reject(new Error(`FFmpeg video stamp failed (exit ${code}): ${errBuf.slice(-320)}`));
    });
  });

  try { fs.rmSync(jobDir, { recursive: true, force: true }); } catch (_) {}
  onProgress(100, 'Ready video stamped!');
  return { filename: outFileName, downloadUrl: `/exports/${outFileName}`, durationSec, width: W, height: H };
}

module.exports = {
  probeVideoInfo,
  stampReadyVideo
};
