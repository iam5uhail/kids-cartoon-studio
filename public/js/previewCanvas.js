class StoryPreviewRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1280;
    this.height = 720;
    this.imageCache = new Map();
    this.mediaTypes = new Map();
    this.lastWmRect = null;
    this.wmHighlight = false;
  }

  setRatio(ratio) {
    if (ratio === '9:16') { this.width = 720; this.height = 1280; }
    else if (ratio === '1:1') { this.width = 1080; this.height = 1080; }
    else { this.width = 1280; this.height = 720; }
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  registerMediaType(url, mediaType) {
    if (url && mediaType) this.mediaTypes.set(url, mediaType);
  }

  isVideoUrl(url) {
    if (this.mediaTypes.get(url) === 'video') return true;
    return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(String(url || ''));
  }

  getImage(url) {
    if (!url) return null;
    if (!this.imageCache.has(url)) {
      if (this.isVideoUrl(url)) {
        const vid = document.createElement('video');
        vid.crossOrigin = 'anonymous';
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.src = url;
        this.imageCache.set(url, vid);
      } else {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = url;
        this.imageCache.set(url, img);
      }
    }
    return this.imageCache.get(url);
  }

  getMediaDuration(url) {
    const media = this.getImage(url);
    if (media && typeof HTMLVideoElement !== 'undefined' && media instanceof HTMLVideoElement) {
      return Number.isFinite(media.duration) && media.duration > 0 ? media.duration : 0;
    }
    return 0;
  }

  resetClipAtStart(url) {
    const media = this.getImage(url);
    if (media && typeof HTMLVideoElement !== 'undefined' && media instanceof HTMLVideoElement) {
      try {
        media.pause();
        media.currentTime = 0;
      } catch (_) {}
    }
  }

  preloadUrls(urls = []) {
    return Promise.all(
      urls.filter(Boolean).map((u) => new Promise((res) => {
        const media = this.getImage(u);
        if (!media) return res();
        if (this.isVideoUrl(u)) {
          if (media.readyState >= 2) return res();
          const done = () => {
            media.removeEventListener('loadeddata', done);
            media.removeEventListener('error', done);
            res();
          };
          media.addEventListener('loadeddata', done);
          media.addEventListener('error', done);
          setTimeout(done, 3000);
          return;
        }
        if (media.complete && media.naturalWidth > 0) return res();
        media.onload = res;
        media.onerror = res;
      }))
    );
  }

  syncVideoPlayback(activeUrl, prevUrl, isAnimating, targetSceneSec = 0, clipDurHint = 0, clipSpeed = 'auto', clipMode = 'boomerang', curSceneTime = 0) {
    for (const [url, media] of this.imageCache.entries()) {
      if (!(media instanceof HTMLVideoElement)) continue;
      if (url === activeUrl) {
        if (isAnimating) {
          const natDur = (Number.isFinite(media.duration) && media.duration > 0.2) ? media.duration : (Number(clipDurHint) || 0);
          let rate = 1.0;
          if (!clipSpeed || clipSpeed === 'auto') {
            rate = (clipMode === 'delay-play')
              ? 1.0
              : ((natDur > 0.2 && targetSceneSec > natDur) ? Math.max(0.68, Math.min(1.0, natDur / targetSceneSec)) : 1.0);
          } else {
            rate = Math.max(0.35, Math.min(2.0, Number(clipSpeed) || 1.0));
          }
          if (clipMode === 'delay-play' && natDur > 0.2) {
            const effClipDur = natDur / rate;
            const delaySec = Math.max(0, targetSceneSec - effClipDur);
            if (curSceneTime < delaySec) {
              if (!media.paused) media.pause();
              if (media.readyState >= 1 && media.currentTime > 0.05) {
                try { media.currentTime = 0; } catch (_) {}
              }
              continue;
            }
          }
          const shouldLoop = clipMode !== 'hold' && clipMode !== 'delay-play';
          media.loop = shouldLoop;
          if (Math.abs(media.playbackRate - rate) > 0.01) {
            media.playbackRate = rate;
          }
          if (shouldLoop ? media.paused : (!media.ended && media.paused)) {
            media.play().catch(() => {});
          }
        } else {
          if (!media.paused) media.pause();
          if (media.readyState >= 1 && media.currentTime > 0.05) {
            try { media.currentTime = 0; } catch (_) {}
          }
        }
      } else if (isAnimating && url === prevUrl) {
        if (!media.ended && media.paused) {
          media.play().catch(() => {});
        }
      } else {
        if (!media.paused) media.pause();
      }
    }
  }

  roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  computeCamera(anim, prog, W, H, zoomMode = 'normal', animSpeed = 1.0) {
    const t = Math.max(0, Math.min(1, prog));
    const ease = t * t * (3 - 2 * t);
    const zm = zoomMode === 'close' ? 1.06 : 1.0;
    const spd = Math.max(0.3, Math.min(2.2, Number(animSpeed) || 1.0));
    const panScale = Math.max(1.03, 1.0 + Math.min(0.11, 0.05 * spd));
    const panTravel = Math.min(0.09, 0.045 * spd);

    if (anim === 'static') return { scale: zm, panX: 0, panY: 0, rot: 0 };
    if (anim === 'zoom-in') return { scale: (1.0 + Math.min(0.18, 0.08 * spd) * ease) * zm, panX: 0, panY: -H * 0.008 * spd * ease, rot: 0 };
    if (anim === 'zoom-out') return { scale: (1.0 + Math.min(0.18, 0.09 * spd) * (1 - ease)) * zm, panX: 0, panY: 0, rot: 0 };
    if (anim === 'pan-right') return { scale: panScale * zm, panX: (0.5 - ease) * W * panTravel, panY: 0, rot: 0 };
    if (anim === 'pan-left') return { scale: panScale * zm, panX: (ease - 0.5) * W * panTravel, panY: 0, rot: 0 };
    if (anim === 'tilt-up') return { scale: panScale * zm, panX: 0, panY: (ease - 0.5) * H * panTravel, rot: 0 };
    if (anim === 'tilt-down') return { scale: panScale * zm, panX: 0, panY: (0.5 - ease) * H * panTravel, rot: 0 };
    if (anim === 'handheld-walk') {
      const f = Math.max(1, Math.round(spd * 4));
      return {
        scale: (1.03 + 0.03 * spd * ease) * zm,
        panX: Math.sin(t * Math.PI * f) * W * 0.014,
        panY: Math.abs(Math.sin(t * Math.PI * f * 2)) * -H * 0.011,
        rot: Math.sin(t * Math.PI * f) * 0.008
      };
    }
    if (anim === 'heartbeat-pulse') {
      const pulse = Math.pow(Math.max(0, Math.sin(t * Math.PI * Math.max(2, 6 * spd))), 2);
      return {
        scale: (1.01 + pulse * 0.045) * zm,
        panX: Math.sin(t * Math.PI * Math.max(1, 3 * spd)) * W * 0.009,
        panY: 0,
        rot: 0
      };
    }
    if (anim === 'dramatic-tilt') {
      return {
        scale: (1.04 + 0.03 * spd * ease) * zm,
        panX: (0.5 - ease) * W * 0.028 * spd,
        panY: -ease * H * 0.011 * spd,
        rot: (ease - 0.5) * 0.032 * Math.min(1.5, spd)
      };
    }
    if (anim === 'float') {
      const cyc = Math.max(1, Math.round(2 * spd));
      return {
        scale: (1.025 + 0.02 * Math.sin(t * Math.PI * cyc)) * zm,
        panX: Math.cos(t * Math.PI * cyc) * W * 0.012,
        panY: Math.sin(t * Math.PI * cyc) * H * 0.012,
        rot: Math.sin(t * Math.PI * cyc) * 0.005
      };
    }
    // ken-burns: starts subtle, eases smoothly to full 1.00 edge-to-edge frame
    return {
      scale: (1.0 + Math.min(0.14, 0.06 * spd) * (1 - ease)) * zm,
      panX: (0.5 - ease) * W * Math.min(0.06, 0.028 * spd),
      panY: (0.5 - ease) * H * Math.min(0.04, 0.016 * spd),
      rot: (ease - 0.5) * 0.010 * Math.min(1.5, spd)
    };
  }

  drawImageLayer(media, anim, prog, alpha = 1, offsetX = 0, extraScale = 1, zoomMode = 'normal', animSpeed = 1.0) {
    if (!media || alpha <= 0.004) return false;
    const isVid = typeof HTMLVideoElement !== 'undefined' && media instanceof HTMLVideoElement;
    const natW = isVid ? media.videoWidth : media.naturalWidth;
    const natH = isVid ? media.videoHeight : media.naturalHeight;
    if (isVid ? (media.readyState < 2 || !natW) : (!media.complete || !natW)) return false;
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const cam = this.computeCamera(anim, prog, W, H, zoomMode, animSpeed);
    const imgRatio = natW / natH;
    const cRatio = W / H;
    const totalScale = Math.max(1.0, cam.scale) * extraScale;

    let drawW, drawH;
    if (imgRatio > cRatio) {
      drawH = H * totalScale;
      drawW = drawH * imgRatio;
    } else {
      drawW = W * totalScale;
      drawH = drawW / imgRatio;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(W / 2 + cam.panX + offsetX, H / 2 + cam.panY);
    if (cam.rot) ctx.rotate(cam.rot);
    ctx.drawImage(media, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
    return true;
  }

  drawSceneEffect(effect, t, W, H) {
    if (!effect || effect === 'none') return;
    const ctx = this.ctx;
    ctx.save();
    const sH = H / 720;

    if (effect === 'sunbeams') {
      const glow = ctx.createRadialGradient(W * 0.18, H * 0.12, 10, W * 0.18, H * 0.12, Math.max(W, H) * 0.72);
      glow.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
      glow.addColorStop(0.5, 'rgba(253, 224, 71, 0.08)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 24; i++) {
        const px = ((i * 137.5 + t * (16 + (i % 5) * 6)) % (W + 60)) - 30;
        const py = H - (((i * 97 + t * (22 + (i % 4) * 8)) % (H + 40)) - 20);
        const alpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 2.2 + i));
        const r = (2.5 + (i % 3) * 1.4) * sH;
        ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (effect === 'petals') {
      const colors = ['#fbcfe8', '#fda4af', '#fde68a', '#bbf7d0'];
      for (let i = 0; i < 22; i++) {
        const speedY = 42 + (i % 5) * 14;
        const py = ((i * 63 + t * speedY) % (H + 50)) - 25;
        const px = ((i * 119 + Math.sin(t * 1.6 + i) * 48) % (W + 40) + W + 40) % (W + 40) - 20;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(t * 1.8 + i);
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7 * sH, 3.8 * sH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (effect === 'rain') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.52)';
      ctx.lineWidth = Math.max(1.2, 1.5 * sH);
      ctx.beginPath();
      for (let i = 0; i < 55; i++) {
        const rx = ((i * 73 + t * 180) % (W + 80)) - 40;
        const ry = ((i * 131 + t * 620) % (H + 80)) - 40;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 9 * sH, ry + 26 * sH);
      }
      ctx.stroke();
    } else if (effect === 'sparkles') {
      for (let i = 0; i < 24; i++) {
        const px = ((i * 193) % (W - 80)) + 40;
        const py = ((i * 107) % (H - 100)) + 40;
        const tw = Math.pow(Math.max(0, Math.sin(t * 3.2 + i * 0.9)), 3);
        if (tw < 0.08) continue;
        const sz = (4 + (i % 3) * 3.5) * tw * sH;
        ctx.strokeStyle = `rgba(254, 240, 138, ${Math.min(1, tw * 1.1).toFixed(2)})`;
        ctx.lineWidth = 2 * sH;
        ctx.beginPath();
        ctx.moveTo(px - sz, py); ctx.lineTo(px + sz, py);
        ctx.moveTo(px, py - sz); ctx.lineTo(px, py + sz);
        ctx.stroke();
      }
    } else if (effect === 'cinema-vignette') {
      const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.30, W / 2, H / 2, Math.max(W, H) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,6,23,0.58)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  getLogoTrimBounds(img) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    if (img._circleCrop) return img._circleCrop;
    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    const minSide = Math.min(natW, natH);
    const fallback = {
      sx: (natW - minSide) / 2,
      sy: (natH - minSide) / 2,
      sw: minSide,
      sh: minSide
    };
    try {
      const sz = 128;
      const c = document.createElement('canvas');
      c.width = sz;
      c.height = sz;
      const cctx = c.getContext('2d', { willReadFrequently: true });
      cctx.drawImage(img, 0, 0, sz, sz);
      const data = cctx.getImageData(0, 0, sz, sz).data;
      const pxAt = (x, y) => {
        const i = (y * sz + x) * 4;
        return [data[i], data[i + 1], data[i + 2], data[i + 3]];
      };
      const [bgR, bgG, bgB, bgA] = pxAt(2, 2);
      const isFg = (x, y) => {
        const [r, g, b, a] = pxAt(x, y);
        if (bgA < 30) return a > 30;
        if (a <= 30) return false;
        return Math.max(Math.abs(r - bgR), Math.abs(g - bgG), Math.abs(b - bgB)) > 32;
      };
      let minX = sz, maxX = -1, minY = sz, maxY = -1;
      for (let y = Math.floor(sz * 0.42); y <= Math.ceil(sz * 0.58); y += 2) {
        for (let x = 0; x < sz; x++) {
          if (isFg(x, y)) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
          }
        }
      }
      for (let x = Math.floor(sz * 0.42); x <= Math.ceil(sz * 0.58); x += 2) {
        for (let y = 0; y < sz; y++) {
          if (isFg(x, y)) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw >= sz * 0.30 && bh >= sz * 0.30) {
        const cx = ((minX + maxX + 1) / 2 / sz) * natW;
        const cy = ((minY + maxY + 1) / 2 / sz) * natH;
        const side = Math.min(minSide, Math.max((bw / sz) * natW, (bh / sz) * natH) * 0.992);
        const sx = Math.max(0, Math.min(natW - side, cx - side / 2));
        const sy = Math.max(0, Math.min(natH - side, cy - side / 2));
        img._circleCrop = { sx, sy, sw: side, sh: side };
        return img._circleCrop;
      }
    } catch (_) {}
    img._circleCrop = fallback;
    return fallback;
  }

  drawWatermark(wm) {
    const text = (wm?.text || '').trim();
    const logoImg = wm?.logoUrl ? this.getImage(wm.logoUrl) : null;
    const hasLogo = Boolean(logoImg && logoImg.complete && logoImg.naturalWidth);
    if (!text && !hasLogo) {
      this.lastWmRect = null;
      return;
    }

    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const sH = H / 720;
    const pad = 16 * sH;
    const opacity = Math.max(0.15, Math.min(1, Number(wm?.opacity ?? 0.85)));
    const isCircle = wm?.style === 'circle';
    const logoBaseMap = { sm: 44, md: 64, lg: 92, xl: 126, '2xl': 168 };
    const fontBaseMap = { sm: 14, md: 18, lg: 23, xl: 28, '2xl': 34 };
    const szKey = wm?.size || 'lg';
    const fontPx = Math.round((fontBaseMap[szKey] || 23) * sH);
    const logoH = hasLogo ? (logoBaseMap[szKey] || 92) * sH : 0;
    const logoW = hasLogo
      ? (isCircle ? logoH : Math.min(logoH * 2.6, logoH * (logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight))))
      : 0;

    ctx.save();
    ctx.font = `bold ${fontPx}px "Segoe UI", sans-serif`;
    const textW = text ? ctx.measureText(text).width : 0;
    const padX = isCircle ? 0 : 22 * sH;
    const padY = isCircle ? 0 : 12 * sH;
    const boxW = (hasLogo ? logoW + (text ? 8 * sH : 0) : 0) + textW + padX;
    const boxH = Math.max(logoH, fontPx * 1.45) + padY;

    let bx = W - boxW - pad;
    let by = pad;
    if (wm?.position === 'top-left') { bx = pad; by = pad; }
    else if (wm?.position === 'top-center') { bx = (W - boxW) / 2; by = pad; }
    else if (wm?.position === 'bottom-left') { bx = pad; by = H - boxH - pad; }
    else if (wm?.position === 'bottom-right') { bx = W - boxW - pad; by = H - boxH - pad; }
    else if (wm?.position === 'custom') {
      const cx = Number.isFinite(Number(wm?.x)) ? Number(wm.x) * W : (W - boxW / 2 - pad);
      const cy = Number.isFinite(Number(wm?.y)) ? Number(wm.y) * H : (H - boxH / 2 - pad);
      bx = Math.max(0, Math.min(W - boxW, cx - boxW / 2));
      by = Math.max(0, Math.min(H - boxH, cy - boxH / 2));
    }

    this.lastWmRect = { x: bx, y: by, w: boxW, h: boxH, canvasW: W, canvasH: H };

    ctx.globalAlpha = wm?.style === 'solid' ? Math.max(0.95, opacity) : opacity;
    if (wm?.style === 'solid') {
      ctx.fillStyle = '#090f1d';
      this.roundRect(ctx, bx, by, boxW, boxH, 10 * sH);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.4 * sH;
      ctx.stroke();
    } else if (wm?.style === 'pill') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      this.roundRect(ctx, bx, by, boxW, boxH, boxH / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = 1.2 * sH;
      ctx.stroke();
    } else if (wm?.style === 'ribbon') {
      ctx.fillStyle = 'rgba(37, 99, 235, 0.85)';
      this.roundRect(ctx, bx, by, boxW, boxH, 8 * sH);
      ctx.fill();
    }

    ctx.globalAlpha = opacity;
    let curX = bx + (isCircle ? 0 : 11 * sH);
    if (hasLogo) {
      const ly = by + (boxH - logoH) / 2;
      if (isCircle) {
        const crop = this.getLogoTrimBounds(logoImg);
        ctx.save();
        ctx.beginPath();
        ctx.arc(curX + logoW / 2, ly + logoH / 2, logoH / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        if (crop) {
          ctx.drawImage(logoImg, crop.sx, crop.sy, crop.sw, crop.sh, curX, ly, logoW, logoH);
        } else {
          ctx.drawImage(logoImg, curX, ly, logoW, logoH);
        }
        ctx.restore();
      } else {
        ctx.drawImage(logoImg, curX, ly, logoW, logoH);
      }
      curX += logoW + 8 * sH;
    }

    if (text) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      if (wm?.style === 'shadow' || isCircle) {
        ctx.fillStyle = 'rgba(0,0,0,0.85)';
        ctx.fillText(text, curX + 2 * sH, by + boxH / 2 + 2 * sH);
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, curX, by + boxH / 2);
    }

    if (this.wmHighlight) {
      ctx.globalAlpha = 0.95;
      ctx.setLineDash([7 * sH, 5 * sH]);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2 * sH;
      if (isCircle && hasLogo && !text) {
        ctx.beginPath();
        ctx.arc(bx + boxW / 2, by + boxH / 2, boxH / 2 + 4 * sH, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        this.roundRect(ctx, bx - 4 * sH, by - 4 * sH, boxW + 8 * sH, boxH + 8 * sH, 10 * sH);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  wrapLines(text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const out = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (this.ctx.measureText(test).width > maxW && cur) {
        out.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) out.push(cur);
    return out;
  }

  renderFrame(state) {
    const {
      imageUrl, anim = 'ken-burns', animSpeed = 1.0, effect = 'none', transition = 'crossfade', zoomMode = 'normal', progress = 0,
      prevImageUrl = null, prevAnim = 'ken-burns', prevAnimSpeed = 1.0, prevProgress = 1.0, crossfade = 1,
      watermark = null,
      showTitle = false, titleText = '', isFirstScene = false, sceneTime = 0,
      showSubtitles = true, showSubtitlesOnClips = false, isClip = false,
      subtitleText = '', speakerLabel = '', badgeColor = '#6366F1'
    } = state;

    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, W, H);

    const curImg = this.getImage(imageUrl);
    let drawn = false;

    if (prevImageUrl && prevImageUrl !== imageUrl && crossfade < 1) {
      const prevImg = this.getImage(prevImageUrl);
      const cf = Math.max(0, Math.min(1, crossfade));
      const tEase = cf * cf * (3 - 2 * cf);
      const pProg = Math.max(0, Math.min(1, prevProgress + (1 - prevProgress) * 0.18 * tEase));
      if (transition === 'slide-left') {
        const pOk = this.drawImageLayer(prevImg, prevAnim, pProg, 1, -W * tEase, 1, zoomMode, prevAnimSpeed);
        const cOk = this.drawImageLayer(curImg, anim, progress, 1, W * (1 - tEase), 1, zoomMode, animSpeed);
        drawn = pOk || cOk;
      } else if (transition === 'slide-right') {
        const pOk = this.drawImageLayer(prevImg, prevAnim, pProg, 1, W * tEase, 1, zoomMode, prevAnimSpeed);
        const cOk = this.drawImageLayer(curImg, anim, progress, 1, -W * (1 - tEase), 1, zoomMode, animSpeed);
        drawn = pOk || cOk;
      } else if (transition === 'page-flip') {
        const foldX = Math.max(0, Math.min(W, W * (1 - tEase)));
        const cOk = this.drawImageLayer(curImg, anim, progress, 1, 0, 1, zoomMode, animSpeed);
        let pOk = false;
        if (foldX > 2) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, foldX, H);
          ctx.clip();
          pOk = this.drawImageLayer(prevImg, prevAnim, pProg, 1, -W * tEase * 0.25, 1, zoomMode, prevAnimSpeed);
          const shW = Math.min(42, foldX);
          const grad = ctx.createLinearGradient(foldX - shW, 0, foldX, 0);
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(1, 'rgba(2,6,23,0.58)');
          ctx.fillStyle = grad;
          ctx.fillRect(foldX - shW, 0, shW, H);
          ctx.restore();
        }
        drawn = pOk || cOk;
      } else if (transition === 'zoom-blur') {
        const pOk = this.drawImageLayer(prevImg, prevAnim, pProg, 1 - tEase, 0, 1 + tEase * 0.08, zoomMode, prevAnimSpeed);
        const cOk = this.drawImageLayer(curImg, anim, progress, tEase, 0, 1.05 - tEase * 0.05, zoomMode, animSpeed);
        drawn = pOk || cOk;
      } else if (transition === 'dip-black') {
        if (cf < 0.5) drawn = this.drawImageLayer(prevImg, prevAnim, pProg, 1 - cf * 2, 0, 1, zoomMode, prevAnimSpeed);
        else drawn = this.drawImageLayer(curImg, anim, progress, (cf - 0.5) * 2, 0, 1, zoomMode, animSpeed);
      } else {
        const pOk = this.drawImageLayer(prevImg, prevAnim, pProg, 1, 0, 1, zoomMode, prevAnimSpeed);
        const cOk = this.drawImageLayer(curImg, anim, progress, tEase, 0, 1, zoomMode, animSpeed);
        drawn = pOk || cOk;
      }
    } else {
      drawn = this.drawImageLayer(curImg, anim, progress, 1, 0, 1, zoomMode, animSpeed);
    }

    if (!drawn) {
      ctx.save();
      ctx.fillStyle = '#64748b';
      ctx.font = `bold ${Math.round(W * 0.022)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('Upload an image or 3–8s video clip in Scene 1 below to preview', W / 2, H / 2);
      ctx.restore();
    }

    this.drawSceneEffect(effect, sceneTime, W, H);

    const allowTextOverlay = !isClip || showSubtitlesOnClips;

    if (showTitle && allowTextOverlay && titleText && isFirstScene && sceneTime < 3.2) {
      ctx.save();
      const bw = W * 0.72, bh = H * 0.095, bx = (W - bw) / 2, by = H * 0.08;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      this.roundRect(ctx, bx, by, bw, bh, 16);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.font = `bold ${Math.round(H * 0.036)}px "Nirmala UI", "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(titleText, W / 2, by + bh / 2);
      ctx.restore();
    }

    if (showSubtitles && allowTextOverlay && subtitleText && subtitleText.trim()) {
      ctx.save();
      const sH = H / 720;
      const fontSize = Math.round(22 * sH);
      ctx.font = `bold ${fontSize}px "Nirmala UI", "Segoe UI", sans-serif`;
      const sw = W * 0.88;
      const lines = this.wrapLines(subtitleText.trim(), sw - 40 * sH).slice(0, 3);
      const lineH = fontSize * 1.35;
      const sh = Math.max(76 * sH, lines.length * lineH + 28 * sH);
      const sx = (W - sw) / 2;
      const sy = H - sh - 20 * sH;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      this.roundRect(ctx, sx, sy, sw, sh, 16 * sH);
      ctx.fill();
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.7)';
      ctx.lineWidth = 2 * sH;
      ctx.stroke();

      if (speakerLabel && speakerLabel.trim()) {
        const tagW = 164 * sH;
        const tagH = 26 * sH;
        ctx.fillStyle = badgeColor || '#6366F1';
        this.roundRect(ctx, sx + 14 * sH, sy - 13 * sH, tagW, tagH, 13 * sH);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.round(12 * sH)}px "Trebuchet MS", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(speakerLabel.trim().toUpperCase(), sx + 14 * sH + tagW / 2, sy);
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${fontSize}px "Nirmala UI", "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const totalH = lines.length * lineH;
      const startY = sy + (sh - totalH) / 2 + lineH / 2 + (speakerLabel ? 4 * sH : 0);
      lines.forEach((ln, idx) => ctx.fillText(ln, W / 2, startY + idx * lineH));
      ctx.restore();
    }

    this.drawWatermark(watermark);
  }
}

window.StoryPreviewRenderer = StoryPreviewRenderer;
