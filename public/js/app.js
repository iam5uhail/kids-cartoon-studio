(function () {
  const STORAGE_KEY = 'story_video_studio_clean_v1';
  const canvas = document.getElementById('previewCanvas');
  const renderer = new window.StoryPreviewRenderer(canvas);
  const audio = new window.AudioPlayerEngine();

  const ANIM_OPTIONS = [
    { id: 'ken-burns', label: '🎥 Ken Burns Diagonal Drift' },
    { id: 'pan-right', label: '➡ Cinematic Pan Left → Right' },
    { id: 'pan-left', label: '⬅ Cinematic Pan Right → Left' },
    { id: 'tilt-up', label: '⬆ Rising Sky Reveal (Up)' },
    { id: 'tilt-down', label: '⬇ Descending Ground Reveal' },
    { id: 'handheld-walk', label: '🚶 Walking Sway Motion' },
    { id: 'dramatic-tilt', label: '🎭 Dynamic Angle Sweep' },
    { id: 'heartbeat-pulse', label: '💓 Story Beat Pulse' },
    { id: 'float', label: '🎈 Gentle Cloud Float' },
    { id: 'zoom-in', label: '🔍 Smooth Zoom In' },
    { id: 'zoom-out', label: '🔭 Smooth Zoom Out' },
    { id: 'static', label: '⏸ Static (No Motion)' }
  ];

  const EFFECT_OPTIONS = [
    { id: 'none', label: '✨ Effect: Clean (None)' },
    { id: 'sunbeams', label: '☀ Sunbeams & Floating Dust' },
    { id: 'petals', label: '🌸 Falling Petals & Leaves' },
    { id: 'rain', label: '🌧 Rainy Monsoon Streaks' },
    { id: 'sparkles', label: '⭐ Magical Twinkling Stars' },
    { id: 'cinema-vignette', label: '🎬 Dramatic Movie Glow' }
  ];

  const TRANS_OPTIONS = [
    { id: 'crossfade', label: 'Smooth Crossfade' },
    { id: 'slide-left', label: 'Slide Wipe Left' },
    { id: 'zoom-blur', label: 'Zoom Dissolve' },
    { id: 'dip-black', label: 'Fade Through Black' },
    { id: 'cut', label: 'Direct Cut' }
  ];

  const BG_SOUND_OPTIONS = [
    { id: 'birds-nature', group: 'Nature', label: '🐦 Morning Birds & Forest Breeze' },
    { id: 'village-morning', group: 'Nature', label: '🌄 Village Morning (Rooster & Birds)' },
    { id: 'waterfall-river', group: 'Nature', label: '💧 Waterfall & Flowing River' },
    { id: 'rain-thunder', group: 'Nature', label: '🌧 Gentle Rain & Soft Thunder' },
    { id: 'night-crickets', group: 'Nature', label: '🦗 Night Crickets & Quiet Owl' },
    { id: 'jungle-animals', group: 'Nature', label: '🌴 Jungle Woods & Exotic Birds' },
    { id: 'children-playing', group: 'Crowd', label: '👧 Children Playing & Park Laughter' },
    { id: 'school-playground', group: 'Crowd', label: '🏫 School Yard & Kids Chatter' },
    { id: 'farm-animals', group: 'Crowd', label: '🐄 Village Farm & Cowbell Breeze' },
    { id: 'market-fair', group: 'Crowd', label: '🎪 Village Mela / Fair Crowd & Flute' },
    { id: 'happy-playful', group: 'Music', label: '🎵 Happy Village Tune' },
    { id: 'adventure', group: 'Music', label: '🏃 Upbeat Adventure' },
    { id: 'village-temple', group: 'Music', label: '🔔 Peaceful Village & Temple Bells' },
    { id: 'magic-fairy', group: 'Music', label: '✨ Magical Fairy Sparkles' },
    { id: 'dramatic-mystery', group: 'Music', label: '⚡ Suspense / Royal Court Drama' },
    { id: 'sad-emotional', group: 'Music', label: '🎻 Emotional / Sad Story Pad' },
    { id: 'calm-bedtime', group: 'Music', label: '🌙 Soft Bedtime Lullaby' },
    { id: 'none', group: 'Mute', label: '🔇 Mute Background for This Scene' }
  ];

  function isVideoUrl(u) {
    return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(String(u || ''));
  }

  function renderBgSoundOptionsHtml(selectedId) {
    const groups = ['Nature', 'Crowd', 'Music', 'Mute'];
    const parts = [`<option value="" ${!selectedId ? 'selected' : ''}>🎵 Bg Sound: Follow Story</option>`];
    groups.forEach((g) => {
      const items = BG_SOUND_OPTIONS.filter((o) => o.group === g);
      if (!items.length) return;
      parts.push(
        items
          .map((o) => `<option value="${esc(o.id)}" ${o.id === selectedId ? 'selected' : ''}>${esc(o.label)}</option>`)
          .join('')
      );
    });
    return parts.join('<hr />');
  }

  let voices = [];
  let serverlessMode = false;
  let project = null;

  const IDB_NAME = 'kids_cartoon_studio_blobs';
  const IDB_STORE = 'files';

  function openMediaDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPutBlob(key, blob) {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, key);
      tx.oncomplete = () => resolve(key);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbGetBlob(key) {
    if (!key) return null;
    const db = await openMediaDb();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  async function idbClearAll() {
    try {
      const db = await openMediaDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (_) {}
  }

  function probeBrowserVideoDuration(url) {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      const done = (dur) => { v.src = ''; resolve(dur); };
      v.onloadedmetadata = () => done(Number.isFinite(v.duration) && v.duration > 0 ? Number(v.duration.toFixed(2)) : 0);
      v.onerror = () => done(0);
      v.src = url;
    });
  }

  async function storeLocalMediaFile(file) {
    const isVid = String(file.type || '').startsWith('video/') || isVideoUrl(file.name);
    const blobKey = `blob_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await idbPutBlob(blobKey, file);
    const url = URL.createObjectURL(file);
    const mediaType = isVid ? 'video' : 'image';
    renderer.registerMediaType(url, mediaType);
    const clipDurationSec = isVid ? await probeBrowserVideoDuration(url) : 0;
    return { url, originalUrl: url, blobKey, mediaType, clipDurationSec };
  }

  function isValidVoiceAudio(ln) {
    if (!ln || !ln.audioUrl) return false;
    if (ln.isMic) return true;
    return ln.audioUrl.includes('v9_') || ln.audioUrl.startsWith('data:audio/');
  }
  let selectedSceneIdx = 0;
  let selectedLineIdx = 0;

  let isPlaying = false;
  let isSceneAnimating = false;
  let stopRequested = false;
  let animLast = performance.now();
  let sceneTime = 0;
  let scenePlayStartPerf = null;
  let activeSceneDuration = 6.0;
  let activeSceneTimeline = null;
  let prevUrl = null;
  let prevAnim = 'ken-burns';
  let prevImgProg = 1.0;
  let curImgProg = 0.0;
  let curSlotDur = 4.0;
  let fadeProgress = 1;
  let lastSceneIdxSeen = -1;

  let activeRec = null;
  let recKey = '';

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg, ms = 3200) {
    const el = document.getElementById('toast_box');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.display = 'none'; }, ms);
  }

  function setProgress(show, text = '', pct = 0) {
    const box = document.getElementById('progress_box');
    box.style.display = show ? 'block' : 'none';
    if (show) {
      document.getElementById('progress_text').textContent = text;
      document.getElementById('progress_pct').textContent = Math.round(pct) + '%';
      document.getElementById('progress_fill').style.width = Math.max(0, Math.min(100, pct)) + '%';
    }
  }

  let dragSceneIdx = null;
  let dragNewScene = false;

  const LEGACY_PRESETS = {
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

  function mapPresetId(rawId) {
    const pid = LEGACY_PRESETS[rawId] || rawId || voices[0]?.id || 'f-narrator';
    if (voices.length && !voices.some((v) => v.id === pid)) {
      return voices[0].id;
    }
    return pid;
  }

  function renderVoiceOptionsHtml(selectedId) {
    const groups = ['Female', 'Male', 'Child'];
    const parts = [];
    groups.forEach((key) => {
      const items = voices.filter((v) => (v.group || 'Other') === key);
      if (!items.length) return;
      parts.push(
        items
          .map((v) => `<option value="${esc(v.id)}" ${v.id === selectedId ? 'selected' : ''}>${esc(v.label)}</option>`)
          .join('')
      );
    });
    const ungrouped = voices.filter((v) => !groups.includes(v.group || 'Other'));
    if (ungrouped.length) {
      parts.push(
        ungrouped.map((v) => `<option value="${esc(v.id)}" ${v.id === selectedId ? 'selected' : ''}>${esc(v.label)}</option>`).join('')
      );
    }
    return parts.join('<hr />');
  }

  function normalizeScene(sc) {
    if (!sc) return emptyScene();
    const firstImg = Array.isArray(sc.images) && sc.images.length ? sc.images[0] : null;
    const imageUrl = sc.imageUrl || firstImg?.url || '';
    const originalUrl = sc.originalUrl || firstImg?.originalUrl || imageUrl;
    const aiCleaned = Boolean(sc.aiCleaned ?? firstImg?.aiCleaned);
    const firstLine = (Array.isArray(sc.lines) && sc.lines.length ? sc.lines[0] : null) || {};
    const isMic = Boolean(firstLine.isMic);
    const rawAud = firstLine.audioUrl || null;
    const validAud = (isMic || (rawAud && (rawAud.includes('v9_') || rawAud.startsWith('data:audio/')))) ? rawAud : null;
    const pid = mapPresetId(firstLine.presetId);
    const foundVoice = voices.find((v) => v.id === pid);
    return {
      id: sc.id || `sc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      imageUrl,
      originalUrl,
      blobKey: sc.blobKey || '',
      mediaType: sc.mediaType || (isVideoUrl(imageUrl) ? 'video' : 'image'),
      clipDur: Number(sc.clipDur) || 0,
      bgSound: sc.bgSound || '',
      aiCleaned,
      cleanMode: sc.cleanMode || '',
      collapsed: Boolean(sc.collapsed),
      animation: sc.animation || (isVideoUrl(imageUrl) ? 'static' : 'ken-burns'),
      effect: sc.effect || 'none',
      transition: sc.transition || 'crossfade',
      lines: [
        {
          presetId: pid,
          speakerLabel: firstLine.speakerLabel || '',
          badgeColor: foundVoice?.badge || firstLine.badgeColor || '#6366F1',
          text: firstLine.text || '',
          audioUrl: validAud,
          micBlobKey: firstLine.micBlobKey || '',
          dur: validAud ? (firstLine.dur || null) : null,
          isMic
        }
      ]
    };
  }

  function computeSceneTimeline(sc) {
    const ln = sc?.lines?.[0] || {};
    const words = String(ln.text || '').trim().split(/\s+/).filter(Boolean).length;
    const hasSpeech = words > 0 || Boolean(ln.audioUrl);
    const estDur = words > 0 ? Math.max(0.9, Math.min(12, words * 0.42)) : (Number(sc?.holdSec) > 0 ? Number(sc.holdSec) : (sc?.clipDur > 0 ? sc.clipDur : 2.5));
    const speechDur = hasSpeech ? (ln.dur || estDur) : 0;
    const pauseAfter = hasSpeech ? Math.min(0.50, Math.max(0.32, speechDur * 0.16)) : 0.25;
    const baseScene = hasSpeech ? (speechDur + pauseAfter) : (sc?.clipDur > 0 ? sc.clipDur : (estDur + pauseAfter));
    const totalSceneSec = sc?.clipDur > 0 ? Math.max(baseScene, sc.clipDur) : baseScene;
    return {
      totalSceneSec,
      lineTimes: [{ startRel: 0, voiceEndRel: speechDur, endRel: totalSceneSec }]
    };
  }

  function emptyScene(imageUrl = '', anim = 'ken-burns') {
    const defVoice = voices[0];
    const isVid = isVideoUrl(imageUrl);
    return {
      id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      imageUrl,
      originalUrl: imageUrl,
      mediaType: isVid ? 'video' : 'image',
      clipDur: 0,
      bgSound: '',
      aiCleaned: false,
      collapsed: false,
      animation: isVid ? 'static' : anim,
      effect: 'none',
      transition: 'crossfade',
      lines: [
        {
          presetId: defVoice?.id || 'f-narrator',
          speakerLabel: '',
          badgeColor: defVoice?.badge || '#6366F1',
          text: '',
          audioUrl: null
        }
      ]
    };
  }

  function emptyProject() {
    return {
      title: '',
      showTitleBanner: false,
      aspectRatio: '16:9',
      zoomMode: 'normal',
      musicMood: 'happy-playful',
      musicVolume: 0.18,
      customMusicUrl: null,
      showSubtitles: true,
      watermark: {
        text: '',
        logoUrl: '',
        position: 'top-right',
        style: 'pill',
        size: 'lg',
        opacity: 0.85
      },
      scenes: [emptyScene()]
    };
  }

  function saveProject() {
    if (!project) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(project)); } catch (_) {}
  }

  function syncTopInputsFromProject() {
    document.getElementById('story_title').value = project.title || '';
    document.getElementById('show_title_banner').checked = Boolean(project.showTitleBanner);
    document.getElementById('aspect_ratio').value = project.aspectRatio || '16:9';
    const zm = document.getElementById('zoom_mode');
    if (zm) zm.value = project.zoomMode === 'close' ? 'close' : 'normal';
    document.getElementById('music_mood').value = project.musicMood || 'happy-playful';
    const volPct = Math.round((project.musicVolume ?? 0.18) * 100);
    document.getElementById('music_vol').value = volPct;
    document.getElementById('music_vol_lbl').textContent = volPct + '%';
    document.getElementById('show_subtitles').checked = project.showSubtitles !== false;

    const wm = project.watermark || {};
    document.getElementById('wm_text').value = wm.text || '';
    document.getElementById('wm_position').value = wm.position || 'top-right';
    document.getElementById('wm_style').value = wm.style || 'pill';
    document.getElementById('wm_size').value = wm.size || 'lg';
    const opPct = Math.round((wm.opacity ?? 0.85) * 100);
    document.getElementById('wm_opacity').value = opPct;
    document.getElementById('wm_opacity_lbl').textContent = opPct + '%';

    const logoPrev = document.getElementById('wm_logo_preview');
    const clearBtn = document.getElementById('btn_clear_wm_logo');
    if (wm.logoUrl) {
      logoPrev.src = wm.logoUrl;
      logoPrev.style.display = 'inline-block';
      clearBtn.style.display = 'inline-block';
    } else {
      logoPrev.style.display = 'none';
      clearBtn.style.display = 'none';
    }
    renderer.setRatio(project.aspectRatio || '16:9');
    audio.setMusicVolume(project.musicVolume ?? 0.18);
  }

  function selectScene(sIdx) {
    const prevSc = project.scenes[lastSceneIdxSeen];
    selectedSceneIdx = Math.max(0, Math.min(project.scenes.length - 1, sIdx));
    const curSc = project.scenes[selectedSceneIdx];
    selectedLineIdx = 0;

    if (lastSceneIdxSeen !== -1 && lastSceneIdxSeen !== selectedSceneIdx) {
      const fromUrl = lastSubImgUrl || prevSc?.imageUrl || '';
      const toUrl = curSc?.imageUrl || '';
      if (fromUrl && toUrl && fromUrl !== toUrl && curSc?.transition !== 'cut') {
        prevUrl = fromUrl;
        prevAnim = prevSc?.animation || 'ken-burns';
        prevImgProg = curImgProg;
        fadeProgress = 0;
      } else {
        prevUrl = null;
        fadeProgress = 1;
      }
      sceneTime = 0;
      scenePlayStartPerf = isSceneAnimating ? performance.now() : null;
      lastSubImgUrl = toUrl;
      lastSceneIdxSeen = selectedSceneIdx;
    } else if (lastSceneIdxSeen === -1) {
      lastSceneIdxSeen = selectedSceneIdx;
    }

    document.querySelectorAll('.scene-card').forEach((c) => {
      c.classList.toggle('active', Number(c.dataset.sidx) === selectedSceneIdx);
    });
    document.querySelectorAll('.line-row').forEach((r) => {
      r.classList.toggle('speaking', Number(r.dataset.sidx) === selectedSceneIdx);
    });
  }

  let lastSubImgUrl = '';

  function renderLoop(now) {
    const dt = Math.min(0.05, (now - animLast) / 1000);
    animLast = now;
    if (isSceneAnimating && scenePlayStartPerf !== null) {
      sceneTime = Math.max(0, (now - scenePlayStartPerf) / 1000);
    } else {
      sceneTime += dt;
    }
    const transDur = Math.max(0.55, Math.min(0.88, curSlotDur * 0.42));
    if (fadeProgress < 1) fadeProgress = Math.min(1, fadeProgress + dt / transDur);

    if (project && project.scenes?.length) {
      const sc = project.scenes[selectedSceneIdx] || project.scenes[0];
      const ln = sc.lines?.[0] || {};
      const activeUrl = sc.imageUrl || '';

      const dur = isSceneAnimating ? activeSceneDuration : computeSceneTimeline(sc).totalSceneSec;
      curSlotDur = Math.max(0.6, dur);
      let prog = 0;
      if (isSceneAnimating) {
        prog = Math.min(1, sceneTime / curSlotDur);
      } else {
        const idleLoop = Math.max(1.8, Math.min(6.0, curSlotDur));
        prog = (sceneTime % idleLoop) / idleLoop;
      }

      if (lastSubImgUrl && activeUrl && lastSubImgUrl !== activeUrl && sc.transition !== 'cut') {
        prevUrl = lastSubImgUrl;
        prevAnim = sc.animation || 'ken-burns';
        prevImgProg = curImgProg;
        fadeProgress = 0;
      }
      curImgProg = prog;
      lastSubImgUrl = activeUrl;

      let subText = ln.text || '';
      if (isSceneAnimating && activeSceneTimeline?.lineTimes?.[0]) {
        const t0 = activeSceneTimeline.lineTimes[0];
        if (sceneTime > t0.voiceEndRel + 0.38) subText = '';
      }

      renderer.syncVideoPlayback(activeUrl, prevUrl, isSceneAnimating, curSlotDur, sc.clipDur || 0);
      renderer.renderFrame({
        imageUrl: activeUrl,
        anim: sc.animation || 'ken-burns',
        effect: sc.effect || 'none',
        transition: sc.transition || 'crossfade',
        zoomMode: project.zoomMode === 'close' ? 'close' : 'normal',
        progress: prog,
        prevImageUrl: prevUrl,
        prevAnim,
        prevProgress: prevImgProg,
        crossfade: fadeProgress,
        watermark: project.watermark,
        showTitle: Boolean(project.showTitleBanner),
        titleText: project.title || '',
        isFirstScene: selectedSceneIdx === 0,
        sceneTime,
        showSubtitles: project.showSubtitles !== false,
        subtitleText: subText,
        speakerLabel: ln.speakerLabel || '',
        badgeColor: ln.badgeColor || '#6366F1'
      });
    }
    requestAnimationFrame(renderLoop);
  }

  function updateToggleAllBtn() {
    const btn = document.getElementById('btn_toggle_all_scenes');
    if (!btn || !project?.scenes?.length) return;
    const allCollapsed = project.scenes.every((s) => s.collapsed);
    btn.textContent = allCollapsed ? '▾ Expand All' : '▸ Collapse All';
  }

  function renderSceneCards() {
    const list = document.getElementById('scene_list');
    document.getElementById('scene_count').textContent = project.scenes.length;
    list.innerHTML = '';

    project.scenes.forEach((sc, sIdx) => {
      const ln = sc.lines?.[0] || {};
      const isRec = recKey === `${sIdx}:0`;
      const isCollapsed = Boolean(sc.collapsed);
      const rawText = String(ln.text || '').trim();
      const snippet = rawText ? (rawText.length > 52 ? rawText.slice(0, 52) + '…' : rawText) : (sc.imageUrl ? 'No dialogue yet' : 'Empty scene');

      const card = document.createElement('div');
      card.className = 'scene-card' + (sIdx === selectedSceneIdx ? ' active' : '') + (isCollapsed ? ' collapsed' : '');
      card.dataset.sidx = sIdx;
      card.draggable = false;

      const isClip = sc.mediaType === 'video' || isVideoUrl(sc.imageUrl);
      const thumbHtml = sc.imageUrl
        ? (isClip
          ? `<video src="${esc(sc.imageUrl)}" class="scene-summary-thumb" muted playsinline preload="metadata"></video>`
          : `<img src="${esc(sc.imageUrl)}" class="scene-summary-thumb" alt="Thumb ${sIdx + 1}" />`)
        : '';

      card.innerHTML = `
        <div class="scene-head">
          <div class="scene-head-left">
            <span class="drag-handle" title="Drag to reorder scene">⋮⋮</span>
            <button type="button" class="mini-btn js-toggle-collapse" data-sidx="${sIdx}" title="${isCollapsed ? 'Expand scene' : 'Collapse scene'}" style="min-width:26px;">${isCollapsed ? '▸' : '▾'}</button>
            <span class="js-head-title" data-sidx="${sIdx}" style="font-weight:700;font-size:13.5px;color:#38bdf8;cursor:pointer;">Scene ${sIdx + 1}</span>
            ${thumbHtml}
            ${isClip ? `<span style="font-size:10.5px;background:#1e3a8a;color:#bfdbfe;padding:2px 6px;border-radius:6px;font-weight:700;">🎬 ${sc.clipDur ? sc.clipDur.toFixed(1) + 's ' : ''}CLIP</span>` : ''}
            <span class="scene-summary-text js-head-title" data-sidx="${sIdx}" style="cursor:pointer;">${esc(snippet)}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-primary js-preview-sc" data-sidx="${sIdx}" style="padding:5px 11px;font-size:12px;">▶ Preview Scene</button>
            <button type="button" class="mini-btn js-export-sc" data-sidx="${sIdx}" style="background:#065f46;color:#d1fae5;" title="Render and download only Scene ${sIdx + 1} to test video & voice">⬇ Test MP4</button>
            <button type="button" class="mini-btn js-move-sc" data-dir="-1" data-sidx="${sIdx}">↑</button>
            <button type="button" class="mini-btn js-move-sc" data-dir="1" data-sidx="${sIdx}">↓</button>
            <button type="button" class="mini-btn js-del-sc" data-sidx="${sIdx}" style="color:#fca5a5;">✕ Delete</button>
          </div>
        </div>

        <div class="scene-body">
          <div class="scene-media-col">
            <label class="img-drop-box" title="Click to upload an image or 3-8s video clip">
              ${sc.imageUrl
                ? (isClip
                  ? `<video src="${esc(sc.imageUrl)}" muted loop playsinline preload="metadata"></video>`
                  : `<img src="${esc(sc.imageUrl)}" alt="Scene ${sIdx + 1}" />`)
                : `<span>📤 <strong>Upload Image or 3–8s Clip</strong><br>(Scene ${sIdx + 1})</span>`}
              <input type="file" class="js-upload-img" data-sidx="${sIdx}" accept="image/*,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v" style="display:none;" />
            </label>
            ${sc.imageUrl ? `
              <div style="display:flex;gap:6px;">
                ${isClip
                  ? `<span style="flex:1;font-size:11px;color:#93c5fd;display:inline-flex;align-items:center;">🎬 Clip ${sc.clipDur ? `(${sc.clipDur.toFixed(1)}s)` : 'Ready'}</span>`
                  : (sc.originalUrl && sc.originalUrl !== sc.imageUrl
                    ? `<button type="button" class="mini-btn js-restore-img" data-sidx="${sIdx}" style="flex:1;">↩ Restore Original</button>`
                    : `<button type="button" class="mini-btn js-clean-img" data-sidx="${sIdx}" style="flex:1;">✂ Cut AI Mark</button>`)}
                <button type="button" class="mini-btn js-clear-img" data-sidx="${sIdx}" style="color:#fca5a5;">🗑 Remove</button>
              </div>
            ` : ''}
            <select class="js-anim" data-sidx="${sIdx}" style="padding:6px 8px;font-size:12px;">
              ${ANIM_OPTIONS.map((a) => `<option value="${a.id}" ${a.id === sc.animation ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}
            </select>
            <select class="js-effect" data-sidx="${sIdx}" style="padding:5px 8px;font-size:11.5px;">
              ${EFFECT_OPTIONS.map((ef) => `<option value="${ef.id}" ${ef.id === (sc.effect || 'none') ? 'selected' : ''}>${esc(ef.label)}</option>`).join('')}
            </select>
            <select class="js-trans" data-sidx="${sIdx}" style="padding:5px 8px;font-size:11.5px;">
              ${TRANS_OPTIONS.map((t) => `<option value="${t.id}" ${t.id === sc.transition ? 'selected' : ''}>Transition: ${esc(t.label)}</option>`).join('')}
            </select>
            <select class="js-scene-bg" data-sidx="${sIdx}" style="padding:5px 8px;font-size:11.5px;" title="Optional scene background sound override">
              ${renderBgSoundOptionsHtml(sc.bgSound || '')}
            </select>
          </div>

          <div class="scene-right-col">
            <div class="line-row ${sIdx === selectedSceneIdx ? 'speaking' : ''}" data-sidx="${sIdx}" data-lidx="0">
              <div class="line-top">
                <select class="js-voice" data-sidx="${sIdx}" style="width:auto;max-width:295px;padding:4px 8px;font-size:11.5px;">
                  ${renderVoiceOptionsHtml(ln.presetId)}
                </select>
                <input type="text" class="js-spk-label" data-sidx="${sIdx}" value="${esc(ln.speakerLabel || '')}" placeholder="Speaker label (optional)" style="width:145px;padding:4px 8px;font-size:11.5px;" />
                <button type="button" class="mini-btn js-test-line" data-sidx="${sIdx}" style="background:#1e3a8a;color:#fff;">▶ Voice</button>
                <button type="button" class="mini-btn js-rec-line" data-sidx="${sIdx}" style="background:${isRec ? '#b91c1c' : '#78350f'};color:#fde68a;">${isRec ? '⏹ Stop' : '🎤 Mic'}</button>
                ${ln.audioUrl ? '<span style="font-size:10.5px;color:#34d399;font-weight:700;">✓ Ready</span>' : ''}
              </div>
              <textarea class="js-dialogue" data-sidx="${sIdx}" rows="4" placeholder="Write dialogue spoken while Scene ${sIdx + 1} image is shown...">${esc(ln.text || '')}</textarea>
            </div>
          </div>
        </div>
      `;

      list.appendChild(card);
    });

    updateToggleAllBtn();
    wireSceneEvents();
  }

  function clearDropIndicators() {
    document.querySelectorAll('.scene-card').forEach((c) => c.classList.remove('drop-before', 'drop-after'));
  }

  function addSceneAt(insertIdx, scrollCard = true) {
    const sc = emptyScene();
    const pos = Math.max(0, Math.min(project.scenes.length, insertIdx));
    project.scenes.splice(pos, 0, sc);
    saveProject();
    renderSceneCards();
    selectScene(pos);
    if (scrollCard) {
      const cardEl = document.querySelector(`.scene-card[data-sidx="${pos}"]`);
      cardEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    return pos;
  }

  function wireSceneEvents() {
    document.querySelectorAll('.scene-card').forEach((card) => {
      const handle = card.querySelector('.drag-handle');
      let dragAllowed = false;

      if (handle) {
        handle.addEventListener('pointerdown', () => {
          dragAllowed = true;
          card.draggable = true;
        });
      }
      const resetDragFlag = () => {
        dragAllowed = false;
        card.draggable = false;
      };
      card.addEventListener('pointerup', resetDragFlag);

      card.addEventListener('click', (e) => {
        if (e.target.closest('button, select, input, textarea, label, .drag-handle')) return;
        selectScene(Number(card.dataset.sidx));
      });

      card.addEventListener('dragstart', (e) => {
        if (!dragAllowed) { e.preventDefault(); return; }
        dragSceneIdx = Number(card.dataset.sidx);
        dragNewScene = false;
        card.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(dragSceneIdx));
        }
      });

      card.addEventListener('dragend', () => {
        resetDragFlag();
        card.classList.remove('dragging');
        clearDropIndicators();
        dragSceneIdx = null;
        dragNewScene = false;
      });

      card.addEventListener('dragover', (e) => {
        if (dragSceneIdx === null && !dragNewScene) return;
        const targetIdx = Number(card.dataset.sidx);
        if (!dragNewScene && dragSceneIdx === targetIdx) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = dragNewScene ? 'copy' : 'move';
        const rect = card.getBoundingClientRect();
        const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
        clearDropIndicators();
        card.classList.add(pos === 'before' ? 'drop-before' : 'drop-after');
      });

      card.addEventListener('dragleave', (e) => {
        if (!card.contains(e.relatedTarget)) {
          card.classList.remove('drop-before', 'drop-after');
        }
      });

      card.addEventListener('drop', (e) => {
        if (dragSceneIdx === null && !dragNewScene) return;
        e.preventDefault();
        const targetIdx = Number(card.dataset.sidx);
        const rect = card.getBoundingClientRect();
        const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
        clearDropIndicators();

        if (dragNewScene) {
          const insertAt = pos === 'before' ? targetIdx : targetIdx + 1;
          dragNewScene = false;
          const finalIdx = addSceneAt(insertAt, true);
          toast(`Inserted Scene ${finalIdx + 1}!`);
          return;
        }

        const fromIdx = dragSceneIdx;
        dragSceneIdx = null;
        if (fromIdx === null || fromIdx === targetIdx) return;
        const [moved] = project.scenes.splice(fromIdx, 1);
        let insertAt = pos === 'before' ? targetIdx : targetIdx + 1;
        if (fromIdx < insertAt) insertAt--;
        insertAt = Math.max(0, Math.min(project.scenes.length, insertAt));
        project.scenes.splice(insertAt, 0, moved);
        saveProject();
        renderSceneCards();
        selectScene(insertAt);
        toast(`Moved scene to #${insertAt + 1}.`);
      });
    });

    const toggleScene = (sIdx) => {
      project.scenes[sIdx].collapsed = !project.scenes[sIdx].collapsed;
      saveProject();
      renderSceneCards();
      selectScene(sIdx);
    };

    document.querySelectorAll('.js-toggle-collapse').forEach((btn) => {
      btn.addEventListener('click', () => toggleScene(Number(btn.dataset.sidx)));
    });
    document.querySelectorAll('.js-head-title').forEach((el) => {
      el.addEventListener('click', () => toggleScene(Number(el.dataset.sidx)));
    });

    document.querySelectorAll('.js-upload-img').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const file = e.target.files?.[0];
        if (!file) return;
        const cleanFlag = document.getElementById('auto_clean_ai_mark')?.checked ? '?cleanAiCorner=1' : '';
        try {
          toast(`Loading media for Scene ${sIdx + 1}...`);
          let d;
          if (serverlessMode) {
            d = await storeLocalMediaFile(file);
          } else {
            const fd = new FormData();
            fd.append('file', file);
            const r = await fetch(`/api/upload-media${cleanFlag}`, { method: 'POST', body: fd });
            d = await r.json();
            if (!d.success) throw new Error(d.message);
          }
          const sc = project.scenes[sIdx];
          const isVid = d.mediaType === 'video' || isVideoUrl(d.url);
          sc.imageUrl = d.url;
          sc.originalUrl = d.originalUrl || d.url;
          sc.blobKey = d.blobKey || '';
          sc.mediaType = isVid ? 'video' : 'image';
          sc.clipDur = Number(d.clipDurationSec) || 0;
          sc.aiCleaned = (serverlessMode || isVid) ? false : Boolean(cleanFlag);
          sc.cleanMode = (serverlessMode || isVid) ? '' : (cleanFlag ? 'delogo' : '');
          if (isVid) sc.animation = 'static';
          renderer.registerMediaType(d.url, sc.mediaType);
          await renderer.preloadUrls([d.url]);
          saveProject();
          renderSceneCards();
          selectScene(sIdx);
          toast(isVid ? `Scene ${sIdx + 1} video clip (${sc.clipDur ? sc.clipDur.toFixed(1) + 's' : 'ready'}) loaded!` : `Scene ${sIdx + 1} image loaded!`);
        } catch (err) {
          toast('Upload error: ' + err.message, 5000);
        } finally {
          e.target.value = '';
        }
      });
    });

    document.querySelectorAll('.js-clear-img').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sIdx = Number(btn.dataset.sidx);
        const sc = project.scenes[sIdx];
        sc.imageUrl = '';
        sc.originalUrl = '';
        sc.blobKey = '';
        sc.mediaType = 'image';
        sc.clipDur = 0;
        sc.aiCleaned = false;
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-clean-img').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sIdx = Number(btn.dataset.sidx);
        const sc = project.scenes[sIdx];
        if (!sc.imageUrl) return;
        try {
          if (!sc.originalUrl) sc.originalUrl = sc.imageUrl;
          const r = await fetch('/api/clean-image', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageUrl: sc.originalUrl })
          });
          const d = await r.json();
          if (!d.success) throw new Error(d.message);
          sc.imageUrl = d.url;
          sc.aiCleaned = true;
          sc.cleanMode = 'delogo';
          await renderer.preloadUrls([d.url]);
          saveProject();
          renderSceneCards();
          selectScene(sIdx);
          toast('Removed bottom-right AI mark!');
        } catch (err) {
          toast('Clean failed: ' + err.message, 4000);
        }
      });
    });

    document.querySelectorAll('.js-restore-img').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sIdx = Number(btn.dataset.sidx);
        const sc = project.scenes[sIdx];
        if (!sc.originalUrl) return;
        sc.imageUrl = sc.originalUrl;
        sc.aiCleaned = true;
        await renderer.preloadUrls([sc.imageUrl]);
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
        toast('Restored original image!');
      });
    });

    document.querySelectorAll('.js-anim').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        project.scenes[sIdx].animation = e.target.value;
        saveProject();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-effect').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        project.scenes[sIdx].effect = e.target.value;
        saveProject();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-trans').forEach((el) => {
      el.addEventListener('change', (e) => {
        project.scenes[Number(e.target.dataset.sidx)].transition = e.target.value;
        saveProject();
      });
    });

    document.querySelectorAll('.js-scene-bg').forEach((el) => {
      el.addEventListener('change', (e) => {
        project.scenes[Number(e.target.dataset.sidx)].bgSound = e.target.value;
        saveProject();
      });
    });

    document.querySelectorAll('.js-preview-sc').forEach((btn) => {
      btn.addEventListener('click', () => playRange(Number(btn.dataset.sidx), Number(btn.dataset.sidx)));
    });

    document.querySelectorAll('.js-export-sc').forEach((btn) => {
      btn.addEventListener('click', () => exportSingleSceneMp4(Number(btn.dataset.sidx), btn));
    });

    document.querySelectorAll('.js-move-sc').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sIdx = Number(btn.dataset.sidx);
        const t = sIdx + Number(btn.dataset.dir);
        if (t < 0 || t >= project.scenes.length) return;
        [project.scenes[sIdx], project.scenes[t]] = [project.scenes[t], project.scenes[sIdx]];
        saveProject();
        renderSceneCards();
        selectScene(t);
      });
    });

    document.querySelectorAll('.js-del-sc').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (project.scenes.length <= 1) { toast('Keep at least 1 scene.'); return; }
        const sIdx = Number(btn.dataset.sidx);
        project.scenes.splice(sIdx, 1);
        saveProject();
        renderSceneCards();
        selectScene(Math.max(0, sIdx - 1));
      });
    });

    document.querySelectorAll('.js-voice').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const ln = project.scenes[sIdx].lines[0];
        ln.presetId = e.target.value;
        const found = voices.find((v) => v.id === ln.presetId);
        if (found) ln.badgeColor = found.badge || '#6366F1';
        ln.audioUrl = null;
        ln.dur = null;
        saveProject();
      });
    });

    document.querySelectorAll('.js-spk-label').forEach((el) => {
      el.addEventListener('input', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const ln = project.scenes[sIdx].lines[0];
        ln.speakerLabel = e.target.value;
        saveProject();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-dialogue').forEach((el) => {
      el.addEventListener('focus', (e) => {
        selectScene(Number(e.target.dataset.sidx));
      });
      el.addEventListener('input', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const ln = project.scenes[sIdx].lines[0];
        ln.text = e.target.value;
        if (!ln.isMic) { ln.audioUrl = null; ln.dur = null; }
        const sumEl = el.closest('.scene-card')?.querySelector('.scene-summary-text');
        if (sumEl) {
          const t = ln.text.trim();
          sumEl.textContent = t ? (t.length > 52 ? t.slice(0, 52) + '…' : t) : (project.scenes[sIdx].imageUrl ? 'No dialogue yet' : 'Empty scene');
        }
        saveProject();
      });
    });

    document.querySelectorAll('.js-test-line').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sIdx = Number(btn.dataset.sidx);
        const ln = project.scenes[sIdx].lines[0];
        if (!ln.text || !ln.text.trim()) { toast('Enter dialogue text first.'); return; }
        selectScene(sIdx);
        try {
          await audio.ensureContext();
          if (!isValidVoiceAudio(ln)) {
            toast('Generating voice...');
            const r = await fetch('/api/tts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ text: ln.text.trim(), presetId: ln.presetId })
            });
            const d = await r.json();
            if (!d.success) throw new Error(d.message);
            ln.audioUrl = d.audioUrl;
            saveProject();
            renderSceneCards();
          }
          let buf = null;
          try { buf = await audio.loadBuffer(ln.audioUrl); } catch (_) {}
          if (!buf || buf.duration < 0.2) {
            const r = await fetch('/api/tts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ text: ln.text.trim(), presetId: ln.presetId })
            });
            const d = await r.json();
            if (!d.success) throw new Error(d.message);
            ln.audioUrl = d.audioUrl;
            buf = await audio.loadBuffer(ln.audioUrl);
            saveProject();
          }
          ln.dur = buf?.duration || 2.5;
          const sc = project.scenes[sIdx];
          activeSceneTimeline = computeSceneTimeline(sc);
          activeSceneDuration = activeSceneTimeline.totalSceneSec;
          lastSubImgUrl = sc.imageUrl || '';
          prevUrl = null;
          fadeProgress = 1;
          renderer.resetClipAtStart(sc.imageUrl);
          sceneTime = 0;
          scenePlayStartPerf = performance.now();
          isSceneAnimating = true;
          await audio.playUrl(ln.audioUrl);
          isSceneAnimating = false;
          scenePlayStartPerf = null;
          activeSceneTimeline = null;
        } catch (err) {
          isSceneAnimating = false;
          toast('Voice error: ' + err.message, 4500);
        }
      });
    });

    document.querySelectorAll('.js-rec-line').forEach((btn) => {
      btn.addEventListener('click', () => toggleMic(Number(btn.dataset.sidx), 0));
    });
  }

  async function toggleMic(sIdx, lIdx) {
    const key = `${sIdx}:${lIdx}`;
    if (activeRec && recKey === key) { activeRec.stop(); return; }
    if (activeRec) { activeRec.stop(); await new Promise((r) => setTimeout(r, 150)); }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recKey = key;
      const chunks = [];
      const rec = new MediaRecorder(stream);
      activeRec = rec;
      rec.ondataavailable = (ev) => { if (ev.data?.size > 0) chunks.push(ev.data); };
      rec.onstop = async () => {
        isSceneAnimating = false;
        scenePlayStartPerf = null;
        stream.getTracks().forEach((t) => t.stop());
        activeRec = null;
        recKey = '';
        renderSceneCards();
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        if (blob.size > 200) {
          const ln = project.scenes[sIdx].lines[lIdx];
          const fd = new FormData();
          fd.append('audio', blob, 'mic.webm');
          const micStyle = ln.presetId === 'm-seth'
            ? 'deep'
            : (ln.presetId.startsWith('c-') ? 'child' : (ln.presetId.startsWith('f-') ? 'woman' : 'natural'));
          fd.append('style', micStyle);
          const r = await fetch('/api/convert-voice', { method: 'POST', body: fd });
          const d = await r.json();
          if (d.success) {
            ln.audioUrl = d.audioUrl;
            ln.isMic = true;
            saveProject();
            renderSceneCards();
            toast('Recorded voice attached!');
          } else if (serverlessMode) {
            const bk = `mic_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            await idbPutBlob(bk, blob);
            ln.micBlobKey = bk;
            ln.audioUrl = URL.createObjectURL(blob);
            ln.isMic = true;
            saveProject();
            renderSceneCards();
            toast('Recorded mic voice attached!');
          } else {
            toast('Voice convert error: ' + (d.message || 'failed'), 4500);
          }
        }
      };
      selectScene(sIdx, lIdx);
      sceneTime = 0;
      scenePlayStartPerf = performance.now();
      activeSceneDuration = 8.0;
      isSceneAnimating = true;
      rec.start();
      renderSceneCards();
      toast('Recording... Animation is running — speak now and click Stop when done.');
    } catch (err) {
      recKey = '';
      toast('Microphone error: ' + err.message, 4000);
    }
  }

  async function prepPlaybackAudio(scenesSubset) {
    const missing = [];
    scenesSubset.forEach((sc) => (sc.lines || []).forEach((ln) => {
      const needsSynth = !isValidVoiceAudio(ln);
      if (needsSynth && ln.text && ln.text.trim()) missing.push(ln);
    }));

    for (let i = 0; i < missing.length; i += 24) {
      if (stopRequested) return;
      const slice = missing.slice(i, i + 24);
      const r = await fetch('/api/tts-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: slice.map((ln) => ({ text: ln.text.trim(), presetId: ln.presetId })) })
      });
      const d = await r.json();
      if (!d.success) throw new Error(d.message || 'Voice synthesis failed');
      d.results.forEach((res, idx) => { slice[idx].audioUrl = res.audioUrl; });
    }

    for (const sc of scenesSubset) {
      if (isVideoUrl(sc.imageUrl) && !sc.clipDur) {
        const md = renderer.getMediaDuration(sc.imageUrl);
        if (md > 0) sc.clipDur = Number(md.toFixed(2));
      }
      for (const ln of (sc.lines || [])) {
        if (ln.audioUrl) {
          let buf = null;
          try { buf = await audio.loadBuffer(ln.audioUrl); } catch (_) {}
          if ((!buf || buf.duration < 0.2) && ln.text && ln.text.trim() && !ln.isMic) {
            try {
              const r = await fetch('/api/tts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: ln.text.trim(), presetId: ln.presetId })
              });
              const d = await r.json();
              if (d.success) {
                ln.audioUrl = d.audioUrl;
                buf = await audio.loadBuffer(ln.audioUrl);
              }
            } catch (_) {}
          }
          ln.dur = buf?.duration || 2.5;
        } else {
          ln.dur = 3.0;
        }
      }
    }
    saveProject();
    renderSceneCards();
  }

  function stopPlayback() {
    stopRequested = true;
    isPlaying = false;
    isSceneAnimating = false;
    scenePlayStartPerf = null;
    activeSceneTimeline = null;
    audio.stopVoice();
    audio.stopMusic();
  }

  async function playRange(startIdx, endIdx, opts = {}) {
    stopPlayback();
    await audio.ensureContext();
    stopRequested = false;
    isPlaying = true;
    isSceneAnimating = false;
    const subset = project.scenes.slice(startIdx, endIdx + 1);

    if (!opts.skipPrep) {
      setProgress(true, 'Generating voices & preloading images...', 10);
      try {
        const allUrls = [project.watermark?.logoUrl];
        subset.forEach((s) => allUrls.push(s.imageUrl));
        await Promise.all([prepPlaybackAudio(subset), renderer.preloadUrls(allUrls)]);
      } catch (err) {
        isPlaying = false;
        isSceneAnimating = false;
        setProgress(false);
        toast(err.message, 5000);
        return;
      }
    }

    if (stopRequested) { setProgress(false); return; }

    if (typeof opts.onBeforePlay === 'function') {
      await opts.onBeforePlay();
      if (stopRequested) { setProgress(false); return; }
    }

    const defaultMood = project.musicMood || 'happy-playful';
    audio.startMusic(subset[0]?.bgSound || defaultMood);

    for (let sIdx = startIdx; sIdx <= endIdx; sIdx++) {
      if (stopRequested) break;
      const sc = project.scenes[sIdx];
      const ln = sc.lines?.[0] || {};
      const tl = computeSceneTimeline(sc);
      activeSceneTimeline = tl;
      activeSceneDuration = tl.totalSceneSec;
      const targetMood = sc.bgSound || defaultMood;
      if (audio.currentMood !== targetMood) {
        audio.startMusic(targetMood);
      }
      if (sIdx === startIdx) {
        lastSubImgUrl = sc.imageUrl || '';
        prevUrl = null;
        fadeProgress = 1;
      }
      renderer.resetClipAtStart(sc.imageUrl);
      sceneTime = 0;
      scenePlayStartPerf = performance.now();
      isSceneAnimating = true;

      selectScene(sIdx);
      const pct = 20 + ((sIdx - startIdx) / Math.max(1, subset.length)) * 75;
      setProgress(true, `Playing Scene ${sIdx + 1}/${project.scenes.length}`, pct);

      let spokenDur = 0;
      if (ln.audioUrl && !stopRequested) {
        spokenDur = await audio.playUrl(ln.audioUrl);
        const pauseMs = Math.min(500, Math.max(320, spokenDur * 160));
        const extraClipMs = Math.max(0, (tl.totalSceneSec - spokenDur) * 1000);
        if (!stopRequested) {
          await new Promise((r) => setTimeout(r, Math.max(pauseMs, extraClipMs)));
        }
      } else {
        const waitMs = Math.max(800, tl.totalSceneSec * 1000);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }

    stopPlayback();
    setProgress(false);
  }

  function syncDomInputsToProject() {
    document.querySelectorAll('.js-voice').forEach((sel) => {
      const sIdx = Number(sel.dataset.sidx);
      const ln = project.scenes[sIdx]?.lines?.[0];
      if (ln && sel.value) ln.presetId = mapPresetId(sel.value);
    });
    document.querySelectorAll('.js-dialogue').forEach((ta) => {
      const sIdx = Number(ta.dataset.sidx);
      const ln = project.scenes[sIdx]?.lines?.[0];
      if (ln) ln.text = ta.value;
    });
    saveProject();
  }

  async function exportBrowserVideo({ startIdx, endIdx, label, exportBtns }) {
    try {
      stopPlayback();
      await audio.ensureContext();
      const subset = project.scenes.slice(startIdx, endIdx + 1);
      setProgress(true, `Preparing voices & media for ${label}...`, 8);
      const allUrls = [project.watermark?.logoUrl];
      subset.forEach((s) => allUrls.push(s.imageUrl));
      await Promise.all([prepPlaybackAudio(subset), renderer.preloadUrls(allUrls)]);

      // Reset Scene start state and pre-warm silent audio capture stream BEFORE MediaRecorder starts
      const firstSc = project.scenes[startIdx];
      if (firstSc) {
        lastSubImgUrl = firstSc.imageUrl || '';
        prevUrl = null;
        fadeProgress = 1;
        renderer.resetClipAtStart(firstSc.imageUrl);
        selectScene(startIdx);
      }

      const vStream = canvas.captureStream ? canvas.captureStream(24) : null;
      if (!vStream) throw new Error('Browser canvas recording is not supported in this browser.');
      const aStream = audio.getCaptureStream();
      const tracks = [...vStream.getVideoTracks(), ...(aStream ? aStream.getAudioTracks() : [])];
      const combined = new MediaStream(tracks);

      const mimeCandidates = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ];
      const mimeType = mimeCandidates.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';
      const recorder = new MediaRecorder(combined, mimeType ? { mimeType, videoBitsPerSecond: 4000000 } : undefined);
      const chunks = [];
      recorder.ondataavailable = (ev) => { if (ev.data?.size > 0) chunks.push(ev.data); };

      const donePromise = new Promise((resolve) => {
        recorder.onstop = () => resolve();
      });

      await playRange(startIdx, endIdx, {
        skipPrep: true,
        onBeforePlay: async () => {
          // Give the silent audio keepalive track a brief moment to emit initial frames before recording
          await new Promise((r) => setTimeout(r, 60));
          recorder.start(250);
        }
      });

      if (recorder.state !== 'inactive') {
        await new Promise((r) => setTimeout(r, 250));
        recorder.stop();
        await donePromise;
      }

      const outType = mimeType || 'video/webm';
      const ext = outType.includes('mp4') ? 'mp4' : 'webm';
      const safeTitle = (String(project.title || 'story_video').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'story_video');
      const filename = `${safeTitle}_${Date.now()}.${ext}`;
      const blob = new Blob(chunks, { type: outType });
      const dlUrl = URL.createObjectURL(blob);

      const box = document.getElementById('export_done');
      box.style.display = 'block';
      box.innerHTML = `
        <strong>🎉 ${esc(label)} Created Successfully!</strong><br>
        File: <code>${esc(filename)}</code><br>
        <a href="${dlUrl}" download="${esc(filename)}" style="display:inline-block;margin-top:8px;padding:8px 14px;background:#10b981;color:#052e16;border-radius:8px;text-decoration:none;font-weight:700;">
          ⬇ Download ${esc(filename)}
        </a>
      `;
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(`${label} Complete!`);
      setProgress(false);
    } catch (err) {
      stopPlayback();
      toast('Export failed: ' + err.message, 6000);
      setProgress(false);
    } finally {
      exportBtns.forEach((b) => { b.disabled = false; });
    }
  }

  async function exportScenesMp4({ scenesToExport, titleOverride, label, triggerBtn }) {
    if (!scenesToExport.length) return;
    const missingIdx = scenesToExport.findIndex((s) => !s.imageUrl);
    if (missingIdx !== -1) {
      toast('Please upload an image or video clip for every selected Scene before exporting!', 5000);
      return;
    }

    const exportBtns = [
      document.getElementById('btn_export_mp4'),
      document.getElementById('btn_export_scene_mp4'),
      triggerBtn
    ].filter(Boolean);
    exportBtns.forEach((b) => { b.disabled = true; });
    document.getElementById('export_done').style.display = 'none';

    if (serverlessMode) {
      const startIdx = scenesToExport.length === 1 ? selectedSceneIdx : 0;
      const endIdx = scenesToExport.length === 1 ? selectedSceneIdx : project.scenes.length - 1;
      await exportBrowserVideo({ startIdx, endIdx, label, exportBtns });
      return;
    }

    setProgress(true, `Sending ${label} to fast HD MP4 renderer...`, 4);

    const payloadProject = {
      ...project,
      title: titleOverride || project.title,
      scenes: scenesToExport
    };

    try {
      const resp = await fetch('/api/render-mp4', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: payloadProject })
      });
      const data = await resp.json();
      if (!data.success) throw new Error(data.message || 'Render start failed');

      while (true) {
        await new Promise((r) => setTimeout(r, 900));
        const stResp = await fetch(`/api/render-status/${data.jobId}`);
        const st = await stResp.json();
        if (!st.success) throw new Error(st.message || 'Lost render status');

        setProgress(true, st.message || 'Rendering...', st.pct || 10);

        if (st.status === 'done') {
          const box = document.getElementById('export_done');
          box.style.display = 'block';
          box.innerHTML = `
            <strong>🎉 ${esc(label)} Created Successfully!</strong><br>
            File: <code>${esc(st.filename)}</code><br>
            <a href="${st.downloadUrl}" download="${esc(st.filename)}" style="display:inline-block;margin-top:8px;padding:8px 14px;background:#10b981;color:#052e16;border-radius:8px;text-decoration:none;font-weight:700;">
              ⬇ Download ${esc(st.filename)}
            </a>
          `;
          const a = document.createElement('a');
          a.href = st.downloadUrl;
          a.download = st.filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          toast(`${label} Complete!`);
          break;
        }
        if (st.status === 'error') {
          throw new Error(st.error || st.message || 'MP4 export failed');
        }
      }
    } catch (err) {
      toast('Export failed: ' + err.message, 6000);
      setProgress(false);
    } finally {
      exportBtns.forEach((b) => { b.disabled = false; });
    }
  }

  async function exportSingleSceneMp4(sIdx, triggerBtn) {
    if (!project.scenes.length) return;
    syncDomInputsToProject();
    const sc = project.scenes[sIdx];
    if (!sc) return;
    selectScene(sIdx);
    const baseTitle = String(project.title || 'story_video').trim() || 'story_video';
    await exportScenesMp4({
      scenesToExport: [sc],
      titleOverride: `${baseTitle}_scene_${sIdx + 1}`,
      label: `Scene ${sIdx + 1} Test MP4`,
      triggerBtn
    });
  }

  async function exportFullMp4() {
    if (!project.scenes.length) return;
    syncDomInputsToProject();
    await exportScenesMp4({
      scenesToExport: project.scenes,
      titleOverride: project.title,
      label: 'Full HD MP4',
      triggerBtn: document.getElementById('btn_export_mp4')
    });
  }

  // Global bindings
  document.getElementById('story_title').addEventListener('input', (e) => { project.title = e.target.value; saveProject(); });
  document.getElementById('show_title_banner').addEventListener('change', (e) => { project.showTitleBanner = e.target.checked; saveProject(); });
  document.getElementById('aspect_ratio').addEventListener('change', (e) => { project.aspectRatio = e.target.value; renderer.setRatio(e.target.value); saveProject(); });
  document.getElementById('zoom_mode')?.addEventListener('change', (e) => { project.zoomMode = e.target.value; saveProject(); });
  document.getElementById('music_mood').addEventListener('change', (e) => {
    project.musicMood = e.target.value;
    saveProject();
    if (isPlaying) audio.startMusic(project.musicMood || 'none');
  });
  document.getElementById('music_vol').addEventListener('input', (e) => {
    const v = Number(e.target.value) / 100;
    project.musicVolume = v;
    document.getElementById('music_vol_lbl').textContent = e.target.value + '%';
    audio.setMusicVolume(v);
    saveProject();
  });
  document.getElementById('show_subtitles').addEventListener('change', (e) => { project.showSubtitles = e.target.checked; saveProject(); });

  document.getElementById('custom_music_file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (serverlessMode) {
        const bk = `music_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await idbPutBlob(bk, file);
        const url = URL.createObjectURL(file);
        project.customMusicUrl = url;
        project.customMusicBlobKey = bk;
        await audio.setCustomMusic(url);
        saveProject();
        toast('Custom background music loaded!');
        return;
      }
      const fd = new FormData();
      fd.append('music', file);
      const r = await fetch('/api/upload-music', { method: 'POST', body: fd });
      const d = await r.json();
      if (d.success) {
        project.customMusicUrl = d.url;
        await audio.setCustomMusic(d.url);
        saveProject();
        toast('Custom background music uploaded!');
      }
    } finally {
      e.target.value = '';
    }
  });

  // Watermark bindings
  document.getElementById('wm_text').addEventListener('input', (e) => { project.watermark.text = e.target.value; saveProject(); });
  document.getElementById('wm_position').addEventListener('change', (e) => { project.watermark.position = e.target.value; saveProject(); });
  document.getElementById('wm_style').addEventListener('change', (e) => { project.watermark.style = e.target.value; saveProject(); });
  document.getElementById('wm_size').addEventListener('change', (e) => { project.watermark.size = e.target.value; saveProject(); });
  document.getElementById('wm_opacity').addEventListener('input', (e) => {
    project.watermark.opacity = Number(e.target.value) / 100;
    document.getElementById('wm_opacity_lbl').textContent = e.target.value + '%';
    saveProject();
  });
  document.getElementById('wm_logo_file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (serverlessMode) {
        const bk = `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await idbPutBlob(bk, file);
        const url = URL.createObjectURL(file);
        project.watermark.logoUrl = url;
        project.watermark.logoBlobKey = bk;
        await renderer.preloadUrls([url]);
        syncTopInputsFromProject();
        saveProject();
        toast('Watermark logo loaded!');
        return;
      }
      const fd = new FormData();
      fd.append('file', file);
      const r = await fetch('/api/upload-media', { method: 'POST', body: fd });
      const d = await r.json();
      if (d.success) {
        project.watermark.logoUrl = d.url;
        await renderer.preloadUrls([d.url]);
        syncTopInputsFromProject();
        saveProject();
        toast('Watermark logo uploaded!');
      }
    } finally {
      e.target.value = '';
    }
  });
  document.getElementById('btn_clear_wm_logo').addEventListener('click', () => {
    project.watermark.logoUrl = '';
    project.watermark.logoBlobKey = '';
    syncTopInputsFromProject();
    saveProject();
  });

  // Scenes & Playback bindings
  function bindAddSceneBtn(btn) {
    if (!btn) return;
    btn.addEventListener('click', () => addSceneAt(project.scenes.length, true));
    btn.addEventListener('dragstart', (e) => {
      dragNewScene = true;
      dragSceneIdx = null;
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('text/plain', 'new-scene');
      }
    });
    btn.addEventListener('dragend', () => {
      dragNewScene = false;
      clearDropIndicators();
    });
  }
  bindAddSceneBtn(document.getElementById('btn_add_scene'));
  bindAddSceneBtn(document.getElementById('btn_add_scene_bottom'));

  document.getElementById('btn_batch_upload_bottom')?.addEventListener('click', () => {
    document.getElementById('batch_upload_imgs')?.click();
  });

  document.getElementById('btn_toggle_all_scenes')?.addEventListener('click', () => {
    if (!project?.scenes?.length) return;
    const allCollapsed = project.scenes.every((s) => s.collapsed);
    project.scenes.forEach((s) => { s.collapsed = !allCollapsed; });
    saveProject();
    renderSceneCards();
    selectScene(selectedSceneIdx);
  });

  document.getElementById('batch_upload_imgs').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const cleanFlag = document.getElementById('auto_clean_ai_mark')?.checked ? '?cleanAiCorner=1' : '';
    try {
      toast(`Loading ${files.length} file(s)...`);
      let uploadedFiles;
      if (serverlessMode) {
        uploadedFiles = [];
        for (const f of files) uploadedFiles.push(await storeLocalMediaFile(f));
      } else {
        const fd = new FormData();
        files.forEach((f) => fd.append('files', f));
        const r = await fetch(`/api/upload-media-batch${cleanFlag}`, { method: 'POST', body: fd });
        const d = await r.json();
        if (!d.success) throw new Error(d.message);
        uploadedFiles = d.files;
      }
      const onlyOneEmpty = project.scenes.length === 1 && !project.scenes[0].imageUrl && !project.scenes[0].lines[0]?.text;
      const varietyCycle = ['ken-burns', 'pan-right', 'tilt-up', 'handheld-walk', 'dramatic-tilt', 'pan-left', 'zoom-out', 'float'];
      const newScenes = uploadedFiles.map((f, idx) => {
        const isVid = f.mediaType === 'video' || isVideoUrl(f.url);
        const sc = emptyScene(f.url, isVid ? 'static' : varietyCycle[idx % varietyCycle.length]);
        sc.originalUrl = f.originalUrl || f.url;
        sc.blobKey = f.blobKey || '';
        sc.mediaType = isVid ? 'video' : 'image';
        sc.clipDur = Number(f.clipDurationSec) || 0;
        sc.aiCleaned = (serverlessMode || isVid) ? false : Boolean(cleanFlag);
        sc.cleanMode = (serverlessMode || isVid) ? '' : (cleanFlag ? 'delogo' : '');
        renderer.registerMediaType(f.url, sc.mediaType);
        return sc;
      });
      project.scenes = onlyOneEmpty ? newScenes : [...project.scenes, ...newScenes];
      await renderer.preloadUrls(newScenes.map((s) => s.imageUrl));
      saveProject();
      renderSceneCards();
      const firstNewIdx = project.scenes.length - newScenes.length;
      selectScene(firstNewIdx);
      document.querySelector(`.scene-card[data-sidx="${firstNewIdx}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      toast(`Added ${newScenes.length} scenes!`);
    } catch (err) {
      toast('Batch upload failed: ' + err.message, 5000);
    } finally {
      e.target.value = '';
    }
  });

  async function startFreshNewStory() {
    if (!window.confirm('Remove everything (all scenes, uploaded images, dialogues, audio, watermark, title, and exports) and create a brand new story?')) {
      return;
    }
    stopPlayback();
    setProgress(false);
    try {
      await fetch('/api/reset-all', { method: 'POST' });
    } catch (_) {}

    await idbClearAll();
    localStorage.removeItem(STORAGE_KEY);
    if (renderer?.imageCache) renderer.imageCache.clear();
    if (audio?.bufferCache) audio.bufferCache.clear();
    try { await audio.setCustomMusic(null); } catch (_) {}

    ['custom_music_file', 'wm_logo_file', 'batch_upload_imgs'].forEach((id) => {
      const inp = document.getElementById(id);
      if (inp) inp.value = '';
    });

    prevUrl = null;
    lastSubImgUrl = '';
    fadeProgress = 1;
    sceneTime = 0;
    lastSceneIdxSeen = -1;
    selectedSceneIdx = 0;
    selectedLineIdx = 0;

    project = emptyProject();
    syncTopInputsFromProject();
    renderSceneCards();
    selectScene(0);
    document.getElementById('export_done').style.display = 'none';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast('Everything removed! Ready to create a new story.');
  }

  document.getElementById('btn_reset_all')?.addEventListener('click', startFreshNewStory);
  document.getElementById('btn_reset_all_bottom')?.addEventListener('click', startFreshNewStory);

  document.getElementById('btn_play_scene').addEventListener('click', () => playRange(selectedSceneIdx, selectedSceneIdx));
  document.getElementById('btn_play_all').addEventListener('click', () => playRange(0, project.scenes.length - 1));
  document.getElementById('btn_stop').addEventListener('click', () => { stopPlayback(); setProgress(false); });
  document.getElementById('btn_export_scene_mp4')?.addEventListener('click', (e) => exportSingleSceneMp4(selectedSceneIdx, e.currentTarget));
  document.getElementById('btn_export_mp4').addEventListener('click', exportFullMp4);

  async function cleanUncleanedScenes() {
    if (!document.getElementById('auto_clean_ai_mark')?.checked) return;
    let changed = false;
    for (let i = 0; i < (project.scenes || []).length; i++) {
      const sc = project.scenes[i];
      const srcUrl = sc?.originalUrl || sc?.imageUrl || '';
      if (!srcUrl || !srcUrl.startsWith('/uploads/') || sc.mediaType === 'video' || isVideoUrl(srcUrl)) continue;
      if (sc.aiCleaned && sc.cleanMode === 'delogo') continue;
      try {
        const r = await fetch('/api/clean-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageUrl: srcUrl })
        });
        const d = await r.json();
        if (d.success && d.url) {
          if (!sc.originalUrl) sc.originalUrl = sc.imageUrl;
          sc.imageUrl = d.url;
          sc.aiCleaned = true;
          sc.cleanMode = 'delogo';
          changed = true;
        }
      } catch (_) {}
    }
    if (changed) {
      await renderer.preloadUrls(project.scenes.map((s) => s.imageUrl));
      saveProject();
      renderSceneCards();
      selectScene(selectedSceneIdx);
      toast('Cleaned AI corner watermark from existing scenes!');
    }
  }

  document.getElementById('auto_clean_ai_mark')?.addEventListener('change', (e) => {
    if (e.target.checked) cleanUncleanedScenes();
  });

  // Boot cleanly
  fetch('/api/voices')
    .then((r) => r.json())
    .then(async (d) => {
      voices = d.voices || [];
      serverlessMode = Boolean(d.serverlessMode);
      let restored = null;
      try { restored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (_) {}
      project = restored && restored.scenes?.length ? restored : emptyProject();
      if (!project.watermark) project.watermark = emptyProject().watermark;
      if (!project.zoomMode || project.zoomMode === 'wide') project.zoomMode = 'normal';
      delete project.characters;
      project.scenes = project.scenes.map((s) => normalizeScene(s));

      if (serverlessMode) {
        if (project.watermark?.logoBlobKey) {
          const b = await idbGetBlob(project.watermark.logoBlobKey);
          if (b) project.watermark.logoUrl = URL.createObjectURL(b);
          else project.watermark.logoUrl = '';
        }
        if (project.customMusicBlobKey) {
          const b = await idbGetBlob(project.customMusicBlobKey);
          if (b) project.customMusicUrl = URL.createObjectURL(b);
          else project.customMusicUrl = null;
        }
        for (const sc of project.scenes) {
          if (sc.blobKey) {
            const b = await idbGetBlob(sc.blobKey);
            if (b) {
              const u = URL.createObjectURL(b);
              sc.imageUrl = u;
              sc.originalUrl = u;
              renderer.registerMediaType(u, sc.mediaType || 'image');
            } else {
              sc.imageUrl = '';
              sc.originalUrl = '';
            }
          } else if (sc.imageUrl && String(sc.imageUrl).startsWith('blob:')) {
            sc.imageUrl = '';
            sc.originalUrl = '';
          }
          const ln = sc.lines?.[0];
          if (ln?.isMic && ln.micBlobKey) {
            const mb = await idbGetBlob(ln.micBlobKey);
            if (mb) ln.audioUrl = URL.createObjectURL(mb);
          }
        }
      }

      const bootUrls = [project.watermark.logoUrl, ...project.scenes.map((s) => s.imageUrl)];
      await renderer.preloadUrls(bootUrls);
      if (project.customMusicUrl) audio.setCustomMusic(project.customMusicUrl).catch(() => {});

      syncTopInputsFromProject();
      renderSceneCards();
      selectScene(0);
      if (!serverlessMode) cleanUncleanedScenes();
      requestAnimationFrame(renderLoop);
    });
})();
