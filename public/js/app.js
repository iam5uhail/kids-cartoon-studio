(function () {
  const STORAGE_KEY = 'story_video_studio_clean_v1';
  const VOICE_LIB_STORAGE_KEY = 'kids_cartoon_voice_library_v1';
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
    { id: 'page-flip', label: '📖 Page Flip / Book Turn' },
    { id: 'slide-left', label: 'Slide Wipe Left' },
    { id: 'slide-right', label: 'Slide Wipe Right' },
    { id: 'zoom-blur', label: 'Zoom Dissolve' },
    { id: 'dip-black', label: 'Fade Through Black' },
    { id: 'cut', label: 'Direct Cut' }
  ];

  const ANIM_SPEED_OPTIONS = [
    { id: '0.35', label: '🐢 0.35× Ultra Slow (10s+ Dreamy)' },
    { id: '0.5', label: '🌙 0.50× Slow Smooth Motion' },
    { id: '0.75', label: '😌 0.75× Gentle Slow' },
    { id: '1', label: '▶ 1.0× Normal Speed' },
    { id: '1.35', label: '🏃 1.35× Lively Motion' },
    { id: '1.75', label: '⚡ 1.75× Fast Sweep' }
  ];

  const VARIETY_ANIMS = ['zoom-in', 'pan-right', 'zoom-out', 'ken-burns', 'tilt-up', 'pan-left', 'float', 'tilt-down', 'dramatic-tilt', 'handheld-walk'];
  const VARIETY_TRANS = ['page-flip', 'crossfade', 'slide-left', 'zoom-blur', 'slide-right', 'dip-black'];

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
    const bgLib = voiceLibrary?.background || [];
    if (bgLib.length) {
      parts.push(
        bgLib
          .map((item) => {
            const val = `lib:${item.id}`;
            return `<option value="${esc(val)}" ${val === selectedId ? 'selected' : ''}>🎙️ Bg Collection: ${esc(item.name)}</option>`;
          })
          .join('')
      );
    }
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

  const DEFAULT_MIC_STYLES = [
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

  let voices = [];
  let micStyles = [...DEFAULT_MIC_STYLES];
  let serverlessMode = false;
  let project = null;
  let voiceLibrary = { background: [], character: [] };
  const rawMicBlobs = new Map();
  let libPreviewId = '';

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

  function computeLineVoiceSig(ln) {
    if (!ln) return '';
    if (ln.isMic) return 'mic';
    if (ln.isCustomVoice) {
      if (ln.playSampleDirectly) return `direct:${ln.sampleAudioUrl || ln.customVoiceId || ''}`;
      const p = ln.customVoice?.voiceProfile;
      return `clone:${ln.customVoiceId || ''}:${p?.baseVoice || ''}:${p?.pitchRatio || ''}:${ln.customVoice?.elevenLabsVoiceId || ''}:${project?.elevenLabsKey ? 'el' : 'fb'}`;
    }
    const gFlag = (ln.presetId === 'm-suhail' || String(ln.presetId || '').startsWith('g-'))
      ? (project?.geminiKey ? ':gm' : ':fb2')
      : '';
    return `preset:${ln.presetId || ''}${gFlag}`;
  }

  function isValidVoiceAudio(ln) {
    if (!ln || !ln.audioUrl) return false;
    if (ln.isMic) return true;
    if (ln.isCustomVoice) {
      if (ln.playSampleDirectly) return true;
      const txt = String(ln.text || '').trim();
      if (!txt) return true;
      if (!(ln.audioUrl.includes('v10_') || ln.audioUrl.startsWith('data:audio/'))) return false;
      return ln.audioVoiceSig === computeLineVoiceSig(ln);
    }
    if (!(ln.audioUrl.includes('v10_') || ln.audioUrl.includes('v9_') || ln.audioUrl.startsWith('data:audio/'))) return false;
    return !ln.audioVoiceSig || ln.audioVoiceSig === computeLineVoiceSig(ln);
  }

  async function requestLineTts(ln) {
    const resp = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: ln.text.trim(),
        presetId: ln.presetId,
        customVoice: ln.isCustomVoice && !ln.playSampleDirectly ? (ln.customVoice || null) : null,
        elevenLabsKey: project?.elevenLabsKey || '',
        geminiKey: project?.geminiKey || ''
      })
    });
    const d = await resp.json();
    if (!d.success) throw new Error(d.message || 'Voice synthesis failed');
    ln.audioVoiceSig = computeLineVoiceSig(ln);
    return d.audioUrl;
  }

  function inferMicStyleFromPreset(presetId) {
    const pid = String(presetId || '');
    if (pid === 'm-seth') return 'cartoon-seth';
    if (pid === 'c-gudiya') return 'cartoon-kid';
    if (pid === 'c-boy' || pid.startsWith('c-')) return 'cartoon-boy';
    if (pid === 'f-dadi') return 'cartoon-dadi';
    if (pid.startsWith('f-')) return 'cartoon-mother';
    return 'cartoon-man';
  }

  function renderMicStyleOptionsHtml(selectedStyle) {
    const cur = selectedStyle || 'auto';
    const opts = [`<option value="auto" ${cur === 'auto' ? 'selected' : ''}>🎭 Convert: Match Selected Character</option>`];
    (micStyles || DEFAULT_MIC_STYLES).forEach((s) => {
      opts.push(`<option value="${esc(s.id)}" ${s.id === cur ? 'selected' : ''}>${esc(s.label)}</option>`);
    });
    return opts.join('');
  }

  function saveVoiceLibrary() {
    try { localStorage.setItem(VOICE_LIB_STORAGE_KEY, JSON.stringify(voiceLibrary)); } catch (_) {}
  }

  function loadVoiceLibraryFromStorage() {
    try {
      const raw = JSON.parse(localStorage.getItem(VOICE_LIB_STORAGE_KEY) || 'null');
      voiceLibrary = {
        background: Array.isArray(raw?.background) ? raw.background : [],
        character: Array.isArray(raw?.character) ? raw.character : []
      };
    } catch (_) {
      voiceLibrary = { background: [], character: [] };
    }
  }

  function resolveSceneBgAudioUrl(sc) {
    if (!sc) return '';
    const bgVal = String(sc.bgSound || '');
    if (bgVal.startsWith('lib:')) {
      const id = bgVal.slice(4);
      const found = (voiceLibrary?.background || []).find((x) => x.id === id);
      if (found?.url) return found.url;
    }
    return sc.bgAudioUrl || '';
  }

  async function probeAudioDurationClient(url) {
    try {
      const buf = await audio.loadBuffer(url);
      return Number((buf?.duration || 0).toFixed(2));
    } catch (_) {
      return 0;
    }
  }

  async function uploadToVoiceLibrary(kind, fileList, optionalNameOverride = '') {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    const isChar = kind === 'character';
    toast(`Storing ${files.length} unmodified ${isChar ? 'character' : 'background'} audio file(s)...`);
    const added = [];

    if (serverlessMode) {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const bk = `${isChar ? 'charlib' : 'bglib'}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await idbPutBlob(bk, f);
        const url = URL.createObjectURL(f);
        const dur = await probeAudioDurationClient(url);
        let voiceProfile = null;
        if (isChar) {
          try {
            const afd = new FormData();
            afd.append('audio', f, f.name);
            const ar = await fetch('/api/analyze-voice', { method: 'POST', body: afd });
            const ad = await ar.json();
            if (ad.success && ad.voiceProfile) voiceProfile = { ...ad.voiceProfile, v: 2 };
          } catch (_) {}
        }
        const base = f.name.replace(/\.[^.]+$/, '') || (isChar ? 'Character Voice' : 'Background Audio');
        const customName = optionalNameOverride && files.length === 1
          ? optionalNameOverride
          : (optionalNameOverride ? `${optionalNameOverride} (${i + 1})` : base);
        added.push({
          id: bk,
          name: customName,
          originalName: f.name,
          url,
          blobKey: bk,
          durationSec: dur,
          voiceProfile,
          createdAt: Date.now()
        });
      }
    } else {
      const fd = new FormData();
      fd.append('kind', isChar ? 'character' : 'bg');
      files.forEach((f) => fd.append('files', f));
      const r = await fetch('/api/upload-raw-audio', { method: 'POST', body: fd });
      const d = await r.json();
      if (!d.success) throw new Error(d.message || 'Upload failed');
      for (let i = 0; i < (d.files || []).length; i++) {
        const item = d.files[i];
        const f = files[i];
        let bk = '';
        if (f) {
          bk = `${isChar ? 'charlib' : 'bglib'}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          await idbPutBlob(bk, f).catch(() => {});
        }
        const customName = optionalNameOverride && d.files.length === 1
          ? optionalNameOverride
          : (optionalNameOverride ? `${optionalNameOverride} (${i + 1})` : item.name);
        added.push({
          id: item.id,
          name: customName,
          originalName: item.originalName,
          url: item.url,
          blobKey: bk,
          durationSec: item.durationSec || 0,
          voiceProfile: item.voiceProfile ? { ...item.voiceProfile, v: 2 } : null,
          createdAt: Date.now()
        });
      }
    }

    const bucket = isChar ? voiceLibrary.character : voiceLibrary.background;
    bucket.push(...added);
    saveVoiceLibrary();
    renderVoiceLibrary();
    renderSceneCards();
    toast(`Saved ${added.length} ${isChar ? 'character' : 'background'} item(s)!`);
  }

  function applyLibraryItemToScene(kind, itemId, targetIdx = selectedSceneIdx) {
    const indices = targetIdx === 'all'
      ? project.scenes.map((_, i) => i)
      : [Number(targetIdx)];
    const list = kind === 'character' ? (voiceLibrary?.character || []) : (voiceLibrary?.background || []);
    const item = list.find((x) => x.id === itemId);
    if (!item || !project?.scenes?.length) return;

    indices.forEach((sIdx) => {
      const sc = project.scenes[sIdx];
      if (!sc) return;
      if (kind === 'background') {
        sc.bgSound = `lib:${item.id}`;
        sc.bgAudioUrl = item.url;
        sc.bgAudioBlobKey = item.blobKey || '';
        return;
      }
      const ln = sc.lines?.[0];
      if (!ln) return;
      ln.isCustomVoice = true;
      ln.isMic = false;
      ln.playSampleDirectly = false; // Speak EACH scene's own dialogue in this cloned/matched voice
      ln.customVoiceId = item.id;
      ln.customVoiceName = item.name;
      ln.customVoiceBlobKey = item.blobKey || '';
      ln.customVoice = {
        name: item.name,
        voiceProfile: item.voiceProfile || null,
        elevenLabsVoiceId: item.elevenLabsVoiceId || ''
      };
      ln.sampleAudioUrl = item.url;
      // Clear cached audio if scene has dialogue text so TTS synthesizes that scene's line in this voice
      ln.audioUrl = String(ln.text || '').trim() ? null : item.url;
      ln.audioVoiceSig = '';
      ln.dur = String(ln.text || '').trim() ? null : (item.durationSec || null);
      if (!ln.speakerLabel) ln.speakerLabel = item.name;
    });

    saveProject();
    renderSceneCards();
    selectScene(selectedSceneIdx);
    const scopeLabel = targetIdx === 'all' ? 'ALL scenes' : `Scene ${Number(targetIdx) + 1}`;
    toast(kind === 'background'
      ? `Background "${item.name}" applied to ${scopeLabel}!`
      : `Voice "${item.name}" applied to ${scopeLabel} — each scene speaks its dialogue in this voice!`);
  }

  function renderBuiltinVoiceList() {
    const el = document.getElementById('builtin_voice_list');
    if (!el) return;
    el.innerHTML = voices.map((v) => `
      <div class="el-lib-card">
        <div class="el-lib-top">
          <span class="el-lib-name" title="${esc(v.label)}">${esc(v.label)}</span>
          <span class="el-lib-tag">${esc(v.group || 'Voice')}</span>
        </div>
        <div class="el-lib-meta">
          <span>Neural Story Voice</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="mini-btn js-builtin-use" data-vid="${esc(v.id)}" style="background:#1e3a8a;color:#fff;">Use Scene ${selectedSceneIdx + 1}</button>
            <button type="button" class="mini-btn js-builtin-all" data-vid="${esc(v.id)}">All</button>
          </div>
        </div>
      </div>
    `).join('');

    document.querySelectorAll('.js-builtin-use').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = project?.scenes?.[selectedSceneIdx];
        const ln = sc?.lines?.[0];
        if (!ln) return;
        const vid = btn.dataset.vid;
        const found = voices.find((v) => v.id === vid);
        ln.presetId = vid;
        if (found) ln.badgeColor = found.badge || '#6366F1';
        ln.isCustomVoice = false;
        ln.isMic = false;
        ln.playSampleDirectly = false;
        ln.customVoiceId = '';
        ln.customVoiceName = '';
        ln.customVoice = null;
        ln.audioUrl = null;
        ln.dur = null;
        saveProject();
        renderSceneCards();
        selectScene(selectedSceneIdx);
        toast(`Applied ${found?.label || vid} to Scene ${selectedSceneIdx + 1}.`);
      });
    });

    document.querySelectorAll('.js-builtin-all').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = btn.dataset.vid;
        const found = voices.find((v) => v.id === vid);
        (project?.scenes || []).forEach((sc) => {
          const ln = sc.lines?.[0];
          if (!ln) return;
          ln.presetId = vid;
          if (found) ln.badgeColor = found.badge || '#6366F1';
          ln.isCustomVoice = false;
          ln.isMic = false;
          ln.playSampleDirectly = false;
          ln.customVoiceId = '';
          ln.customVoiceName = '';
          ln.customVoice = null;
          ln.audioUrl = null;
          ln.dur = null;
        });
        saveProject();
        renderSceneCards();
        selectScene(selectedSceneIdx);
        toast(`Applied ${found?.label || vid} to ALL scenes.`);
      });
    });
  }

  function renderVoiceLibrary() {
    const bgEl = document.getElementById('bg_lib_list');
    const charEl = document.getElementById('char_lib_list');
    renderBuiltinVoiceList();
    renderReadyBgSelectOptions();
    if (!bgEl || !charEl) return;

    const renderList = (el, items, kind) => {
      if (!items.length) {
        el.innerHTML = `<div class="el-lib-empty">${kind === 'background'
          ? 'No background audio yet. Upload birds, river, fire, crowd, or music clips above.'
          : 'No custom voices yet. Upload an ElevenLabs sample or record your voice above.'}</div>`;
        return;
      }
      el.innerHTML = items.map((item) => {
        const previewKey = `${kind}:${item.id}`;
        const isPrev = libPreviewId === previewKey;
        const durTxt = item.durationSec ? `${Number(item.durationSec).toFixed(1)}s` : 'Sample';
        const tag = kind === 'character'
          ? (item.elevenLabsVoiceId ? 'ElevenLabs API' : (item.voiceProfile?.tag || 'Auto Match'))
          : 'Unchanged Audio';
        const regVal = item.regOverride || 'auto';
        const regSelectHtml = kind === 'character' ? `
          <select class="el-select js-lib-reg" data-id="${esc(item.id)}" style="width:auto;padding:2px 6px;font-size:10.5px;" title="Voice tone override if needed">
            <option value="auto" ${regVal === 'auto' ? 'selected' : ''}>Tone: Auto</option>
            <option value="male" ${regVal === 'male' ? 'selected' : ''}>Tone: Male</option>
            <option value="deep" ${regVal === 'deep' ? 'selected' : ''}>Tone: Deep Male</option>
            <option value="female" ${regVal === 'female' ? 'selected' : ''}>Tone: Female</option>
            <option value="kid" ${regVal === 'kid' ? 'selected' : ''}>Tone: Child</option>
          </select>` : '';
        return `
          <div class="el-lib-card" data-kind="${kind}" data-id="${esc(item.id)}">
            <div class="el-lib-top">
              <span class="el-lib-name" title="${esc(item.name)}">${esc(item.name)}</span>
              <span class="el-lib-tag">${esc(tag)}</span>
            </div>
            <div class="el-lib-meta">
              <span>${durTxt}</span>
              ${regSelectHtml}
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <button type="button" class="mini-btn js-lib-play" data-kind="${kind}" data-id="${esc(item.id)}" style="background:${isPrev ? '#b91c1c' : '#1e3a8a'};color:#fff;">${isPrev ? '⏹' : '▶'}</button>
                <button type="button" class="mini-btn js-lib-apply" data-kind="${kind}" data-id="${esc(item.id)}" style="background:#065f46;color:#d1fae5;">Scene ${selectedSceneIdx + 1}</button>
                <button type="button" class="mini-btn js-lib-apply-all" data-kind="${kind}" data-id="${esc(item.id)}" title="Apply to every scene in story">All</button>
                <button type="button" class="mini-btn js-lib-del" data-kind="${kind}" data-id="${esc(item.id)}" style="color:#fca5a5;">✕</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
    };

    renderList(bgEl, voiceLibrary?.background || [], 'background');
    renderList(charEl, voiceLibrary?.character || [], 'character');

    document.querySelectorAll('.js-lib-reg').forEach((sel) => {
      sel.addEventListener('change', async (e) => {
        const id = e.target.dataset.id;
        const val = e.target.value;
        const item = (voiceLibrary.character || []).find((x) => x.id === id);
        if (!item) return;
        item.regOverride = val;
        if (val === 'male') {
          item.voiceProfile = { v: 2, f0Hz: 130, baseVoice: 'hi-IN-MadhurNeural', pitchRatio: 1.04, bassDb: 3.0, trebleDb: -0.5, formant: 'preserved', tag: 'Male Narrator' };
        } else if (val === 'deep') {
          item.voiceProfile = { v: 2, f0Hz: 95, baseVoice: 'hi-IN-MadhurNeural', pitchRatio: 0.82, bassDb: 4.0, trebleDb: -1.5, formant: 'shifted', tag: 'Deep Male' };
        } else if (val === 'female') {
          item.voiceProfile = { v: 2, f0Hz: 205, baseVoice: 'hi-IN-SwaraNeural', pitchRatio: 1.0, bassDb: 1.5, trebleDb: -0.5, formant: 'preserved', tag: 'Female Voice' };
        } else if (val === 'kid') {
          item.voiceProfile = { v: 2, f0Hz: 275, baseVoice: 'hi-IN-SwaraNeural', pitchRatio: 1.24, bassDb: 1.2, trebleDb: 1.0, formant: 'shifted', tag: 'Cartoon Kid' };
        } else if (item.url) {
          try {
            const ar = await fetch('/api/analyze-voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audioUrl: item.url }) });
            const ad = await ar.json();
            if (ad.success && ad.voiceProfile) item.voiceProfile = { ...ad.voiceProfile, v: 2 };
          } catch (_) {}
        }
        // Sync updated profile across all scenes using this voice and clear stale audioUrl
        (project?.scenes || []).forEach((sc) => {
          const ln = sc.lines?.[0];
          if (ln?.isCustomVoice && ln.customVoiceId === id) {
            ln.customVoice = { name: item.name, voiceProfile: item.voiceProfile, elevenLabsVoiceId: item.elevenLabsVoiceId || '' };
            if (!ln.playSampleDirectly) { ln.audioUrl = null; ln.audioVoiceSig = ''; ln.dur = null; }
          }
        });
        saveVoiceLibrary();
        saveProject();
        renderVoiceLibrary();
        renderSceneCards();
        toast(`Updated "${item.name}" tone (${item.voiceProfile?.tag || val}).`);
      });
    });

    document.querySelectorAll('.js-lib-play').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const kind = btn.dataset.kind;
        const id = btn.dataset.id;
        const pKey = `${kind}:${id}`;
        if (libPreviewId === pKey) {
          audio.stopVoice();
          libPreviewId = '';
          renderVoiceLibrary();
          return;
        }
        const list = kind === 'character' ? voiceLibrary.character : voiceLibrary.background;
        const item = list.find((x) => x.id === id);
        if (!item?.url) return;
        await audio.ensureContext();
        libPreviewId = pKey;
        renderVoiceLibrary();
        await audio.playUrl(item.url);
        if (libPreviewId === pKey) {
          libPreviewId = '';
          renderVoiceLibrary();
        }
      });
    });

    document.querySelectorAll('.js-lib-apply').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyLibraryItemToScene(btn.dataset.kind, btn.dataset.id, selectedSceneIdx);
      });
    });

    document.querySelectorAll('.js-lib-apply-all').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyLibraryItemToScene(btn.dataset.kind, btn.dataset.id, 'all');
      });
    });

    document.querySelectorAll('.js-lib-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.kind;
        const id = btn.dataset.id;
        const key = kind === 'character' ? 'character' : 'background';
        voiceLibrary[key] = (voiceLibrary[key] || []).filter((x) => x.id !== id);
        saveVoiceLibrary();
        renderVoiceLibrary();
        renderSceneCards();
      });
    });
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
  let prevAnimSpeed = 1.0;
  let prevImgProg = 1.0;
  let curImgProg = 0.0;
  let curSlotDur = 4.0;
  let fadeProgress = 1;
  let lastSceneIdxSeen = -1;

  let readyVideoFile = null;
  let readyVideoPreviewUrl = '';
  let readyVideoDur = 0;
  let readyBgFile = null;
  let readyBgPreviewUrl = '';
  let readyLogoRawFile = null;
  let readyTabActive = false;
  let readyVideoPlaying = false;

  function renderReadyBgSelectOptions() {
    const sel = document.getElementById('ready_bg_select');
    if (!sel) return;
    const prevVal = sel.value;
    const bgLib = voiceLibrary?.background || [];
    const opts = [
      '<option value="">🔇 None — Keep Original Audio 100% Untouched</option>'
    ];
    if (readyBgFile) {
      opts.push(`<option value="pc">📂 Uploaded Bg Audio: ${esc(readyBgFile.name)}</option>`);
    }
    bgLib.forEach((item) => {
      opts.push(`<option value="lib:${esc(item.id)}">🎙️ Saved Bg: ${esc(item.name)}</option>`);
    });
    sel.innerHTML = opts.join('');
    if (prevVal && [...sel.options].some((o) => o.value === prevVal)) {
      sel.value = prevVal;
    } else if (readyBgFile) {
      sel.value = 'pc';
    }
  }

  function showExportDoneCard(label, filename, downloadUrl) {
    const box = document.getElementById('export_done');
    if (!box) return;
    box.style.display = 'block';
    box.innerHTML = `
      <strong>🎉 ${esc(label)} Created Successfully!</strong><br>
      File: <code>${esc(filename)}</code><br>
      <a href="${downloadUrl}" download="${esc(filename)}" style="display:inline-block;margin-top:8px;padding:8px 14px;background:#10b981;color:#052e16;border-radius:8px;text-decoration:none;font-weight:700;">
        ⬇ Download ${esc(filename)}
      </a>
    `;
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  let activeRec = null;
  let recKey = '';
  let libActiveRec = null;

  function collectMediaUrlsFromScenes(scenes, logoUrl = '') {
    const urls = [];
    if (logoUrl) urls.push(logoUrl);
    (scenes || []).forEach((s) => {
      if (s?.imageUrl) urls.push(s.imageUrl);
      (s?.slides || []).forEach((sl) => {
        if (sl?.imageUrl && !urls.includes(sl.imageUrl)) urls.push(sl.imageUrl);
      });
    });
    return urls;
  }

  function applyMixedAnimationsToScene(sc, seedOffset = 0) {
    if (!sc || sc.mediaType === 'video' || isVideoUrl(sc.imageUrl)) return seedOffset;
    let idx = seedOffset;
    if (Array.isArray(sc.slides) && sc.slides.length) {
      const windows = getSceneSlideWindows(sc, computeSceneTimeline(sc).totalSceneSec);
      sc.slides.forEach((sl, j) => {
        const anim = VARIETY_ANIMS[idx % VARIETY_ANIMS.length];
        const trans = VARIETY_TRANS[(idx + 1) % VARIETY_TRANS.length];
        const wDur = windows[j]?.dur || 4;
        const spd = wDur >= 7 ? 0.5 : (wDur >= 5 ? 0.75 : 1.0);
        sl.animation = anim;
        sl.transition = trans;
        sl.animSpeed = spd;
        idx++;
      });
      syncScenePrimaryFromSlides(sc);
      return idx;
    }
    const scDur = computeSceneTimeline(sc).totalSceneSec;
    sc.animation = VARIETY_ANIMS[idx % VARIETY_ANIMS.length];
    sc.transition = VARIETY_TRANS[(idx + 1) % VARIETY_TRANS.length];
    sc.animSpeed = scDur >= 7 ? 0.5 : (scDur >= 5 ? 0.75 : 1.0);
    return idx + 1;
  }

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

  function renderVoiceOptionsHtml(selectedId, customVoiceId = '') {
    const groups = ['Male', 'Google AI', 'Female', 'Child'];
    const parts = [];
    const charLib = voiceLibrary?.character || [];
    if (charLib.length) {
      parts.push(
        charLib
          .map((c) => {
            const val = `charlib:${c.id}`;
            return `<option value="${esc(val)}" ${customVoiceId === c.id ? 'selected' : ''}>✨ Saved / Google AI: ${esc(c.name)}</option>`;
          })
          .join('')
      );
    }
    groups.forEach((key) => {
      const items = voices.filter((v) => (v.group || 'Other') === key);
      if (!items.length) return;
      parts.push(
        items
          .map((v) => `<option value="${esc(v.id)}" ${!customVoiceId && v.id === selectedId ? 'selected' : ''}>${esc(v.label)}</option>`)
          .join('')
      );
    });
    const ungrouped = voices.filter((v) => !groups.includes(v.group || 'Other'));
    if (ungrouped.length) {
      parts.push(
        ungrouped.map((v) => `<option value="${esc(v.id)}" ${!customVoiceId && v.id === selectedId ? 'selected' : ''}>${esc(v.label)}</option>`).join('')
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
    const isCustomVoice = Boolean(firstLine.isCustomVoice);
    const rawAud = firstLine.audioUrl || null;
    const playSampleDirectly = Boolean(firstLine.playSampleDirectly);
    const validAud = (isMic || (isCustomVoice && playSampleDirectly) || (rawAud && (rawAud.includes('v10_') || rawAud.includes('v9_') || rawAud.startsWith('data:audio/')))) ? rawAud : null;
    const pid = mapPresetId(firstLine.presetId);
    const foundVoice = voices.find((v) => v.id === pid);
    const mediaType = sc.mediaType || (isVideoUrl(imageUrl) ? 'video' : 'image');
    const isClip = mediaType === 'video' || isVideoUrl(imageUrl);
    const defAnim = sc.animation || (isClip ? 'static' : 'ken-burns');
    const defSpd = Math.max(0.3, Math.min(2.2, Number(sc.animSpeed) || 1.0));
    const defTrans = sc.transition || 'crossfade';
    const defHold = Number(sc.holdSec) > 0 ? Number(sc.holdSec) : 0;

    let slides = [];
    if (!isClip) {
      if (Array.isArray(sc.slides) && sc.slides.length) {
        slides = sc.slides
          .filter((sl) => sl && (sl.imageUrl || sl.url))
          .map((sl, i) => ({
            id: sl.id || `sl_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
            imageUrl: sl.imageUrl || sl.url || '',
            originalUrl: sl.originalUrl || sl.imageUrl || sl.url || '',
            blobKey: sl.blobKey || '',
            aiCleaned: Boolean(sl.aiCleaned),
            cleanMode: sl.cleanMode || '',
            animation: sl.animation || (i === 0 ? defAnim : VARIETY_ANIMS[i % VARIETY_ANIMS.length]),
            animSpeed: Math.max(0.3, Math.min(2.2, Number(sl.animSpeed) || defSpd)),
            transition: sl.transition || (i === 0 ? defTrans : VARIETY_TRANS[i % VARIETY_TRANS.length]),
            holdSec: Number(sl.holdSec) > 0 ? Number(sl.holdSec) : (defHold > 0 ? Number((defHold / Math.max(1, sc.slides.length)).toFixed(1)) : 3.5)
          }));
      } else if (imageUrl) {
        slides = [
          {
            id: `sl_${Date.now()}_0`,
            imageUrl,
            originalUrl,
            blobKey: sc.blobKey || '',
            aiCleaned,
            cleanMode: sc.cleanMode || '',
            animation: defAnim,
            animSpeed: defSpd,
            transition: defTrans,
            holdSec: defHold > 0 ? defHold : 4.0
          }
        ];
      }
    }

    const out = {
      id: sc.id || `sc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      imageUrl: slides[0]?.imageUrl || imageUrl,
      originalUrl: slides[0]?.originalUrl || originalUrl,
      blobKey: slides[0]?.blobKey || sc.blobKey || '',
      mediaType,
      clipDur: Number(sc.clipDur) || 0,
      holdSec: defHold,
      clipSpeed: sc.clipSpeed || 'auto',
      clipMode: sc.clipMode || 'boomerang',
      animSpeed: defSpd,
      slideTimingMode: sc.slideTimingMode === 'manual' ? 'manual' : 'auto',
      slides,
      bgSound: sc.bgSound || '',
      bgAudioUrl: sc.bgAudioUrl || '',
      bgAudioBlobKey: sc.bgAudioBlobKey || '',
      bgVolume: sc.bgVolume != null ? Math.max(0, Math.min(2.5, Number(sc.bgVolume))) : 1.2,
      aiCleaned,
      cleanMode: sc.cleanMode || '',
      collapsed: Boolean(sc.collapsed),
      animation: defAnim,
      effect: sc.effect || 'none',
      transition: defTrans,
      lines: [
        {
          presetId: pid,
          speakerLabel: firstLine.speakerLabel || '',
          badgeColor: foundVoice?.badge || firstLine.badgeColor || '#6366F1',
          text: firstLine.text || '',
          audioUrl: validAud,
          audioVoiceSig: firstLine.audioVoiceSig || '',
          micBlobKey: firstLine.micBlobKey || '',
          micStyle: firstLine.micStyle || 'auto',
          isCustomVoice,
          playSampleDirectly,
          customVoiceId: firstLine.customVoiceId || '',
          customVoiceName: firstLine.customVoiceName || '',
          customVoiceBlobKey: firstLine.customVoiceBlobKey || '',
          customVoice: firstLine.customVoice || null,
          sampleAudioUrl: firstLine.sampleAudioUrl || '',
          dur: validAud ? (firstLine.dur || null) : null,
          isMic
        }
      ]
    };
    return out;
  }

  function syncScenePrimaryFromSlides(sc) {
    if (!sc) return;
    if (!Array.isArray(sc.slides)) sc.slides = [];
    if (sc.mediaType === 'video' || isVideoUrl(sc.imageUrl)) return;
    if (sc.slides.length > 0) {
      const s0 = sc.slides[0];
      sc.imageUrl = s0.imageUrl || '';
      sc.originalUrl = s0.originalUrl || s0.imageUrl || '';
      sc.blobKey = s0.blobKey || '';
      sc.aiCleaned = Boolean(s0.aiCleaned);
      sc.cleanMode = s0.cleanMode || '';
      if (sc.slides.length === 1) {
        sc.animation = s0.animation || sc.animation || 'ken-burns';
        sc.animSpeed = Number(s0.animSpeed) || sc.animSpeed || 1.0;
        sc.transition = s0.transition || sc.transition || 'crossfade';
        if (Number(s0.holdSec) > 0 && Number(sc.holdSec) > 0) sc.holdSec = Number(s0.holdSec);
      }
    } else {
      sc.imageUrl = '';
      sc.originalUrl = '';
      sc.blobKey = '';
      sc.aiCleaned = false;
      sc.cleanMode = '';
    }
  }

  function getSceneSlideWindows(sc, totalSceneSec) {
    const isClip = sc?.mediaType === 'video' || isVideoUrl(sc?.imageUrl);
    const total = Math.max(0.6, Number(totalSceneSec) || 4.0);
    if (isClip || !Array.isArray(sc?.slides) || sc.slides.length <= 1) {
      const sl = sc?.slides?.[0] || null;
      return [{
        index: 0,
        slide: sl,
        imageUrl: sl?.imageUrl || sc?.imageUrl || '',
        animation: sl?.animation || sc?.animation || 'ken-burns',
        animSpeed: Math.max(0.3, Math.min(2.2, Number(sl?.animSpeed ?? sc?.animSpeed) || 1.0)),
        transition: sl?.transition || sc?.transition || 'crossfade',
        startRel: 0,
        endRel: total,
        dur: total
      }];
    }
    const isManual = sc.slideTimingMode === 'manual';
    const weights = sc.slides.map((sl) => (isManual ? Math.max(0.5, Number(sl.holdSec) || 3.0) : 1.0));
    const sumW = weights.reduce((a, b) => a + b, 0) || sc.slides.length;
    let cur = 0;
    return sc.slides.map((sl, i) => {
      const dur = (i === sc.slides.length - 1) ? Math.max(0.3, total - cur) : (total * (weights[i] / sumW));
      const startRel = cur;
      cur += dur;
      return {
        index: i,
        slide: sl,
        imageUrl: sl.imageUrl || sc.imageUrl || '',
        animation: sl.animation || sc.animation || 'ken-burns',
        animSpeed: Math.max(0.3, Math.min(2.2, Number(sl.animSpeed ?? sc.animSpeed) || 1.0)),
        transition: sl.transition || sc.transition || 'crossfade',
        startRel,
        endRel: cur,
        dur
      };
    });
  }

  function resolveActiveSlideAtTime(sc, tRel, totalSec, isAnim) {
    const windows = getSceneSlideWindows(sc, totalSec);
    if (!windows.length) {
      return {
        key: `${sc?.id || 'sc'}::0`,
        imageUrl: sc?.imageUrl || '',
        animation: sc?.animation || 'ken-burns',
        animSpeed: Math.max(0.3, Math.min(2.2, Number(sc?.animSpeed) || 1.0)),
        transition: sc?.transition || 'crossfade',
        prog: 0,
        slideDur: Math.max(0.6, totalSec)
      };
    }
    if (windows.length === 1) {
      const w = windows[0];
      const dur = Math.max(0.6, w.dur);
      const prog = isAnim
        ? Math.min(1, Math.max(0, tRel / dur))
        : ((tRel % Math.max(1.8, Math.min(8.5, dur))) / Math.max(1.8, Math.min(8.5, dur)));
      return {
        key: `${sc.id}::0`,
        imageUrl: w.imageUrl,
        animation: w.animation,
        animSpeed: w.animSpeed,
        transition: w.transition,
        prog,
        slideDur: dur
      };
    }
    const clampedT = isAnim ? Math.min(totalSec - 0.001, Math.max(0, tRel)) : (tRel % Math.max(0.8, totalSec));
    let active = windows[windows.length - 1];
    for (let i = 0; i < windows.length; i++) {
      if (clampedT < windows[i].endRel || i === windows.length - 1) {
        active = windows[i];
        break;
      }
    }
    const localT = Math.max(0, clampedT - active.startRel);
    return {
      key: `${sc.id}::${active.index}`,
      imageUrl: active.imageUrl,
      animation: active.animation,
      animSpeed: active.animSpeed,
      transition: active.transition,
      prog: Math.min(1, localT / Math.max(0.4, active.dur)),
      slideDur: active.dur
    };
  }

  function computeSceneTimeline(sc) {
    const ln = sc?.lines?.[0] || {};
    const isClip = sc?.mediaType === 'video' || isVideoUrl(sc?.imageUrl);
    const rawClipDur = Number(sc?.clipDur) || 0;
    const spd = (!sc?.clipSpeed || sc.clipSpeed === 'auto') ? 1.0 : Math.max(0.35, Math.min(2.0, Number(sc.clipSpeed) || 1.0));
    const effClipDur = (isClip && rawClipDur > 0) ? (rawClipDur / spd) : 0;
    const hasMultiSlides = !isClip && Array.isArray(sc?.slides) && sc.slides.length >= 2;
    const manualSlideSum = (hasMultiSlides && sc.slideTimingMode === 'manual')
      ? sc.slides.reduce((acc, sl) => acc + Math.max(0.5, Number(sl.holdSec) || 3.0), 0)
      : 0;
    const customHold = manualSlideSum > 0 ? manualSlideSum : (Number(sc?.holdSec) > 0 ? Number(sc.holdSec) : 0);
    const parallel = Boolean(project?.parallelNarration && project?.masterNarrationUrl);
    const words = String(ln.text || '').trim().split(/\s+/).filter(Boolean).length;
    const hasSpeech = !parallel && (words > 0 || Boolean(ln.audioUrl));
    const defaultImgDur = hasMultiSlides ? Math.max(4.0, sc.slides.length * 3.0) : 4.0;
    const estDur = words > 0 ? Math.max(0.9, Math.min(12, words * 0.42)) : (customHold > 0 ? customHold : (effClipDur > 0 ? effClipDur : defaultImgDur));
    const speechDur = hasSpeech ? (ln.dur || estDur) : 0;
    const pauseAfter = hasSpeech ? Math.min(0.50, Math.max(0.32, speechDur * 0.16)) : (parallel ? 0 : 0.25);
    const baseScene = hasSpeech
      ? Math.max(speechDur + pauseAfter, customHold)
      : Math.max(0.8, customHold > 0 ? customHold : (effClipDur > 0 ? effClipDur : defaultImgDur));
    const totalSceneSec = effClipDur > 0 ? Math.max(baseScene, effClipDur) : baseScene;
    return {
      totalSceneSec,
      effClipDur,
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
      holdSec: isVid ? 0 : 4.0,
      animSpeed: 1.0,
      slideTimingMode: 'auto',
      slides: (!isVid && imageUrl) ? [{
        id: `sl_${Date.now()}_0`,
        imageUrl,
        originalUrl: imageUrl,
        blobKey: '',
        aiCleaned: false,
        cleanMode: '',
        animation: anim,
        animSpeed: 1.0,
        transition: 'crossfade',
        holdSec: 4.0
      }] : [],
      bgSound: '',
      bgVolume: 1.2,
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
      musicVolume: 0.80,
      duckBgUnderSpeech: false,
      masterNarrationUrl: '',
      masterNarrationBlobKey: '',
      masterNarrationName: '',
      masterNarrationDur: 0,
      parallelNarration: false,
      narrationSlices: [],
      customMusicUrl: null,
      showSubtitles: true,
      showSubtitlesOnClips: false,
      elevenLabsKey: '',
      geminiKey: '',
      watermark: {
        text: '',
        logoUrl: '',
        position: 'top-right',
        x: 0.91,
        y: 0.90,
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
    const cvEl = document.getElementById('previewCanvas');
    if (cvEl) cvEl.style.aspectRatio = (project.aspectRatio || '16:9').replace(':', ' / ');
    const zm = document.getElementById('zoom_mode');
    if (zm) zm.value = project.zoomMode === 'close' ? 'close' : 'normal';
    document.getElementById('music_mood').value = project.musicMood || 'happy-playful';
    const volPct = Math.round(Math.max(0, Math.min(2.0, project.musicVolume ?? 0.80)) * 100);
    document.getElementById('music_vol').value = volPct;
    document.getElementById('music_vol_lbl').textContent = volPct + '%';
    const stVolEl = document.getElementById('music_vol_stage');
    const stVolLbl = document.getElementById('music_vol_stage_lbl');
    if (stVolEl) stVolEl.value = volPct;
    if (stVolLbl) stVolLbl.textContent = volPct + '%';
    const duckEl = document.getElementById('duck_bg_under_speech');
    if (duckEl) duckEl.checked = Boolean(project.duckBgUnderSpeech);
    document.getElementById('show_subtitles').checked = project.showSubtitles !== false;
    const clipSubEl = document.getElementById('show_subtitles_clips');
    if (clipSubEl) clipSubEl.checked = Boolean(project.showSubtitlesOnClips);
    const elKeyInp = document.getElementById('elevenlabs_api_key');
    if (elKeyInp) elKeyInp.value = project.elevenLabsKey || '';
    const gmKeyInp = document.getElementById('gemini_api_key');
    if (gmKeyInp) gmKeyInp.value = project.geminiKey || '';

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
    audio.setDuckUnderVoice(Boolean(project.duckBgUnderSpeech));
    audio.setMusicVolume(project.musicVolume ?? 0.80);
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
        prevAnim = lastSubAnim || prevSc?.animation || 'ken-burns';
        prevAnimSpeed = lastSubAnimSpeed || Number(prevSc?.animSpeed) || 1.0;
        prevImgProg = curImgProg;
        fadeProgress = 0;
      } else {
        prevUrl = null;
        fadeProgress = 1;
      }
      sceneTime = 0;
      scenePlayStartPerf = isSceneAnimating ? performance.now() : null;
      lastSubImgUrl = toUrl;
      lastSubImgKey = `${curSc?.id || 'sc'}::0`;
      lastSubAnim = curSc?.animation || 'ken-burns';
      lastSubAnimSpeed = Number(curSc?.animSpeed) || 1.0;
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
    document.querySelectorAll('.js-lib-apply').forEach((b) => {
      b.textContent = `Scene ${selectedSceneIdx + 1}`;
    });
    document.querySelectorAll('.js-builtin-use').forEach((b) => {
      b.textContent = `Use Scene ${selectedSceneIdx + 1}`;
    });
  }

  function updateStudioVisualizer({ isSpeaking = false, isRecording = false, sc = null, ln = null } = {}) {
    const card = document.getElementById('studio_visualizer');
    const av = document.getElementById('vis_avatar');
    const spk = document.getElementById('vis_speaker');
    const st = document.getElementById('vis_status');
    if (!card || !av || !spk || !st) return;

    const previewActive = Boolean(libPreviewId);
    card.classList.toggle('is-recording', Boolean(isRecording));
    card.classList.toggle('is-active', !isRecording && Boolean(isSpeaking || previewActive));

    if (isRecording) {
      av.textContent = '🔴';
      spk.textContent = 'Recording Cartoon Voice...';
      st.textContent = `Speak into microphone — click Stop when finished`;
      return;
    }

    const vObj = voices.find((v) => v.id === ln?.presetId);
    const activeName = (ln?.speakerLabel || '').trim()
      || (ln?.isCustomVoice ? ln.customVoiceName : '')
      || vObj?.label
      || `Scene ${selectedSceneIdx + 1}`;

    if (isSpeaking || previewActive) {
      av.textContent = ln?.isCustomVoice ? '🎭' : '🗣️';
      spk.textContent = previewActive ? 'Previewing Library Audio...' : activeName;
      st.textContent = previewActive
        ? 'Playing sample from library'
        : `Speaking Scene ${selectedSceneIdx + 1} Dialogue`;
      return;
    }

    av.textContent = ln?.isCustomVoice ? '🎭' : (ln?.isMic ? '🎤' : '🎙️');
    spk.textContent = activeName;
    if (ln?.isCustomVoice) {
      const tag = ln.customVoice?.voiceProfile?.tag || 'Matched Voice';
      st.textContent = ln.playSampleDirectly
        ? `Playing exact uploaded clip (${ln.customVoiceName})`
        : `Cloned Voice (${tag}) — speaks Scene ${selectedSceneIdx + 1} dialogue`;
    } else if (ln?.isMic) {
      st.textContent = `Recorded voice attached to Scene ${selectedSceneIdx + 1}`;
    } else {
      st.textContent = sc?.bgSound && sc.bgSound !== 'none'
        ? `Bg: ${sc.bgSound.startsWith('lib:') ? 'Custom Collection Audio' : sc.bgSound}`
        : `Ready to preview Scene ${selectedSceneIdx + 1}`;
    }
  }

  let lastSubImgUrl = '';
  let lastSubImgKey = '';
  let lastSubAnim = 'ken-burns';
  let lastSubAnimSpeed = 1.0;

  function renderLoop(now) {
    const dt = Math.min(0.05, (now - animLast) / 1000);
    animLast = now;
    if (isSceneAnimating && scenePlayStartPerf !== null) {
      sceneTime = Math.max(0, (now - scenePlayStartPerf) / 1000);
    } else {
      sceneTime += dt;
    }

    if (readyTabActive && readyVideoPreviewUrl && !isSceneAnimating && !isPlaying) {
      renderer.renderFrame({
        imageUrl: readyVideoPreviewUrl,
        anim: 'static',
        animSpeed: 1.0,
        effect: 'none',
        transition: 'cut',
        zoomMode: 'normal',
        progress: 0,
        crossfade: 1,
        watermark: project?.watermark,
        showTitle: false,
        showSubtitles: false,
        isClip: true
      });
      requestAnimationFrame(renderLoop);
      return;
    }

    if (project && project.scenes?.length) {
      const sc = project.scenes[selectedSceneIdx] || project.scenes[0];
      const ln = sc.lines?.[0] || {};
      const dur = isSceneAnimating ? activeSceneDuration : computeSceneTimeline(sc).totalSceneSec;
      curSlotDur = Math.max(0.6, dur);

      const activeSlide = resolveActiveSlideAtTime(sc, sceneTime, curSlotDur, isSceneAnimating);
      const transDur = Math.max(0.45, Math.min(0.88, (activeSlide.slideDur || curSlotDur) * 0.40));
      if (fadeProgress < 1) fadeProgress = Math.min(1, fadeProgress + dt / transDur);

      const activeUrl = activeSlide.imageUrl || sc.imageUrl || '';
      const activeAnim = activeSlide.animation || sc.animation || 'ken-burns';
      const activeAnimSpd = Number(activeSlide.animSpeed) || Number(sc.animSpeed) || 1.0;
      const activeTrans = activeSlide.transition || sc.transition || 'crossfade';
      const prog = activeSlide.prog;

      if (lastSubImgUrl && activeUrl && (lastSubImgKey !== activeSlide.key || lastSubImgUrl !== activeUrl) && activeTrans !== 'cut') {
        prevUrl = lastSubImgUrl;
        prevAnim = lastSubAnim || activeAnim;
        prevAnimSpeed = lastSubAnimSpeed || activeAnimSpd;
        prevImgProg = curImgProg;
        fadeProgress = 0;
      }
      curImgProg = prog;
      lastSubImgUrl = activeUrl;
      lastSubImgKey = activeSlide.key;
      lastSubAnim = activeAnim;
      lastSubAnimSpeed = activeAnimSpd;

      let subText = ln.text || '';
      let isSpeaking = false;
      if (isSceneAnimating && activeSceneTimeline?.lineTimes?.[0]) {
        const t0 = activeSceneTimeline.lineTimes[0];
        if (sceneTime > t0.voiceEndRel + 0.38) subText = '';
        isSpeaking = t0.voiceEndRel > 0 && sceneTime <= t0.voiceEndRel;
      }

      const isClipFrame = sc.mediaType === 'video' || isVideoUrl(activeUrl);
      updateStudioVisualizer({ isSpeaking, isRecording: Boolean(activeRec || libActiveRec), sc, ln });

      renderer.syncVideoPlayback(activeUrl, prevUrl, isSceneAnimating, curSlotDur, sc.clipDur || 0, sc.clipSpeed || 'auto', sc.clipMode || 'boomerang', sceneTime);
      renderer.renderFrame({
        imageUrl: activeUrl,
        anim: activeAnim,
        animSpeed: activeAnimSpd,
        effect: sc.effect || 'none',
        transition: activeTrans,
        zoomMode: project.zoomMode === 'close' ? 'close' : 'normal',
        progress: prog,
        prevImageUrl: prevUrl,
        prevAnim,
        prevAnimSpeed,
        prevProgress: prevImgProg,
        crossfade: fadeProgress,
        watermark: project.watermark,
        showTitle: Boolean(project.showTitleBanner),
        titleText: project.title || '',
        isFirstScene: selectedSceneIdx === 0,
        sceneTime,
        showSubtitles: project.showSubtitles !== false,
        showSubtitlesOnClips: Boolean(project.showSubtitlesOnClips),
        isClip: isClipFrame,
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
            <button type="button" class="el-btn el-btn-primary js-preview-sc" data-sidx="${sIdx}" style="padding:5px 10px;font-size:11.5px;">▶ Preview</button>
            <button type="button" class="mini-btn js-export-sc" data-sidx="${sIdx}" style="background:#065f46;color:#d1fae5;" title="Render and download only Scene ${sIdx + 1}">⬇ Test MP4</button>
            <button type="button" class="mini-btn js-move-sc" data-dir="-1" data-sidx="${sIdx}">↑</button>
            <button type="button" class="mini-btn js-move-sc" data-dir="1" data-sidx="${sIdx}">↓</button>
            <button type="button" class="mini-btn js-del-sc" data-sidx="${sIdx}" style="color:#fca5a5;">✕</button>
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
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${isClip
                  ? `<span style="flex:1;font-size:11px;color:#93c5fd;display:inline-flex;align-items:center;">🎬 Clip ${sc.clipDur ? `(${sc.clipDur.toFixed(1)}s)` : 'Ready'}</span>`
                  : (sc.originalUrl && sc.originalUrl !== sc.imageUrl
                    ? `<button type="button" class="mini-btn js-restore-img" data-sidx="${sIdx}" style="flex:1;">↩ Restore Original</button>`
                    : `<button type="button" class="mini-btn js-clean-img" data-sidx="${sIdx}" style="flex:1;">✂ Cut AI Mark</button>`)}
                <button type="button" class="mini-btn js-clear-img" data-sidx="${sIdx}" style="color:#fca5a5;">🗑 Remove</button>
              </div>
            ` : ''}
            ${!isClip ? `
              <label class="mini-btn" style="cursor:pointer;justify-content:center;background:rgba(30,58,138,0.45);border-color:rgba(96,165,250,0.35);color:#bfdbfe;padding:6px 8px;" title="Upload multiple images inside Scene ${sIdx + 1} — each image can have its own animation, speed, Page Flip / Fade transition &amp; timing">
                🖼 ${sc.slides?.length >= 2 ? `+ Add Images (${sc.slides.length} imgs)` : '+ Add Multiple Images to Scene'}
                <input type="file" class="js-add-slides" data-sidx="${sIdx}" multiple accept="image/*" style="display:none;" />
              </label>
            ` : ''}
            ${isClip ? `
              <select class="js-clip-speed" data-sidx="${sIdx}" style="padding:5px 8px;font-size:11.5px;" title="Video clip playback speed (slow or fast)">
                <option value="auto" ${(sc.clipSpeed || 'auto') === 'auto' ? 'selected' : ''}>⚡ Speed: Auto Fit</option>
                <option value="0.35" ${String(sc.clipSpeed) === '0.35' ? 'selected' : ''}>🐢 Speed: 0.35× Super Slow</option>
                <option value="0.5" ${String(sc.clipSpeed) === '0.5' ? 'selected' : ''}>🌙 Speed: 0.50× Half Speed (2× Longer)</option>
                <option value="0.65" ${String(sc.clipSpeed) === '0.65' ? 'selected' : ''}>🐢 Speed: 0.65× Smooth Slow</option>
                <option value="0.85" ${String(sc.clipSpeed) === '0.85' ? 'selected' : ''}>🐢 Speed: 0.85× Gentle Slow</option>
                <option value="1" ${String(sc.clipSpeed) === '1' ? 'selected' : ''}>▶ Speed: 1.0× Normal</option>
                <option value="1.25" ${String(sc.clipSpeed) === '1.25' ? 'selected' : ''}>⏩ Speed: 1.25× Slightly Fast</option>
                <option value="1.5" ${String(sc.clipSpeed) === '1.5' ? 'selected' : ''}>⏩ Speed: 1.5× Fast</option>
                <option value="2" ${String(sc.clipSpeed) === '2' ? 'selected' : ''}>⚡ Speed: 2.0× Double Speed</option>
              </select>
              <select class="js-clip-mode" data-sidx="${sIdx}" style="padding:5px 8px;font-size:11.5px;" title="Behavior if dialogue/scene is longer than clip">
                <option value="delay-play" ${sc.clipMode === 'delay-play' ? 'selected' : ''}>⏳ Hold 1st Frame → Play Clip Once at End</option>
                <option value="hold" ${sc.clipMode === 'hold' ? 'selected' : ''}>▶ Play Once First → Hold Last Frame</option>
                <option value="boomerang" ${(sc.clipMode || 'boomerang') === 'boomerang' ? 'selected' : ''}>🔁 Boomerang (Forward ⇄ Back)</option>
                <option value="loop" ${sc.clipMode === 'loop' ? 'selected' : ''}>🔄 Repeat Loop</option>
              </select>
              <button type="button" class="mini-btn js-split-still" data-sidx="${sIdx}" style="background:#1e3a8a;color:#dbeafe;padding:5px 8px;justify-content:center;" title="Create a still image scene from Frame 1 for Narrator BEFORE this clip runs">📸 Add Narrator Still Before Clip</button>
            ` : ''}
            <div style="display:flex;align-items:center;gap:6px;padding:4px 7px;border-radius:7px;background:rgba(15,23,42,0.78);border:1px solid rgba(148,163,184,0.22);" title="${isClip ? 'Optional minimum duration override (sec). Leave blank to follow clip speed or voice.' : (sc.slides?.length >= 2 && sc.slideTimingMode === 'manual' ? 'Total scene duration follows sum of Manual Image Sec below (or voice if longer)' : 'How many seconds this scene shows (e.g. 10 for slow 10s showcase)')}">
              <span style="font-size:11px;color:#cbd5e1;font-weight:600;white-space:nowrap;">⏱ ${isClip ? 'Min Sec' : 'Img Sec'}:</span>
              <input type="number" class="js-hold-sec" data-sidx="${sIdx}" min="0" max="120" step="0.5" value="${Number(sc.holdSec) > 0 ? Number(sc.holdSec) : ''}" placeholder="${isClip ? 'Auto' : '4.0'}" ${(!isClip && sc.slides?.length >= 2 && sc.slideTimingMode === 'manual') ? 'disabled title="Calculated from Manual Sec per image below"' : ''} style="width:62px;padding:3px 6px;font-size:11.5px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;" />
              <span class="js-scene-total-sec" data-sidx="${sIdx}" style="font-size:10.5px;color:#38bdf8;font-weight:700;margin-left:auto;white-space:nowrap;">${computeSceneTimeline(sc).totalSceneSec.toFixed(1)}s</span>
            </div>
            <select class="js-anim" data-sidx="${sIdx}" style="padding:6px 8px;font-size:12px;">
              ${ANIM_OPTIONS.map((a) => `<option value="${a.id}" ${a.id === sc.animation ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}
            </select>
            ${!isClip ? `
              <select class="js-anim-speed" data-sidx="${sIdx}" style="padding:5px 8px;font-size:11.5px;" title="How slow or fast the camera zooms/pans across the image">
                ${ANIM_SPEED_OPTIONS.map((sp) => `<option value="${sp.id}" ${Math.abs(Number(sc.animSpeed || 1) - Number(sp.id)) < 0.08 ? 'selected' : ''}>${esc(sp.label)}</option>`).join('')}
              </select>
            ` : ''}
            <select class="js-effect" data-sidx="${sIdx}" style="padding:5px 8px;font-size:11.5px;">
              ${EFFECT_OPTIONS.map((ef) => `<option value="${ef.id}" ${ef.id === (sc.effect || 'none') ? 'selected' : ''}>${esc(ef.label)}</option>`).join('')}
            </select>
            <select class="js-trans" data-sidx="${sIdx}" style="padding:5px 8px;font-size:11.5px;">
              ${TRANS_OPTIONS.map((t) => `<option value="${t.id}" ${t.id === sc.transition ? 'selected' : ''}>Transition: ${esc(t.label)}</option>`).join('')}
            </select>
            <select class="js-scene-bg" data-sidx="${sIdx}" style="padding:5px 8px;font-size:11.5px;" title="Scene background sound or uploaded Background Voice Collection clip">
              ${renderBgSoundOptionsHtml(sc.bgSound || '')}
            </select>
            <div style="display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:6px;background:rgba(15,23,42,0.75);border:1px solid rgba(56,189,248,0.22);">
              <span style="font-size:10.5px;color:#7dd3fc;font-weight:700;white-space:nowrap;">🔊 Bg</span>
              <input type="range" class="js-scene-bg-vol" data-sidx="${sIdx}" min="0" max="250" value="${Math.round(Math.max(0, Math.min(2.5, Number(sc.bgVolume ?? 1.2))) * 100)}" style="flex:1;min-width:60px;accent-color:#38bdf8;" title="Adjust Scene ${sIdx + 1} background volume (0–250%)" />
              <strong class="js-scene-bg-vol-lbl" data-sidx="${sIdx}" style="font-size:10.5px;color:#e0f2fe;min-width:34px;text-align:right;">${Math.round(Math.max(0, Math.min(2.5, Number(sc.bgVolume ?? 1.2))) * 100)}%</strong>
            </div>
          </div>

          <div class="scene-right-col">
            <div class="line-row ${sIdx === selectedSceneIdx ? 'speaking' : ''}" data-sidx="${sIdx}" data-lidx="0">
              <div class="line-top">
                <div class="speaker-field-wrap">
                  <span class="speaker-field-lbl">Speaking as:</span>
                  <input type="text" class="js-spk-label" data-sidx="${sIdx}" value="${esc(ln.speakerLabel || '')}" placeholder="Narrator / Viraj / Gudiya..." style="width:165px;padding:5px 8px;font-size:12px;" />
                </div>
                <select class="js-voice" data-sidx="${sIdx}" style="width:auto;max-width:295px;padding:5px 8px;font-size:12px;">
                  ${renderVoiceOptionsHtml(ln.presetId, ln.isCustomVoice ? ln.customVoiceId : '')}
                </select>
                <button type="button" class="mini-btn js-test-line" data-sidx="${sIdx}" style="background:#1e3a8a;color:#fff;padding:5px 10px;">▶ Voice</button>
                ${isValidVoiceAudio(ln) ? '<span style="font-size:10.5px;color:#34d399;font-weight:700;">✓ Ready</span>' : ''}
              </div>
              <div class="mic-bar">
                <select class="js-mic-style" data-sidx="${sIdx}" style="width:auto;max-width:215px;padding:4px 8px;font-size:11px;" title="Choose cartoon character style when recording">
                  ${renderMicStyleOptionsHtml(ln.micStyle || 'auto')}
                </select>
                <button type="button" class="mini-btn js-rec-line" data-sidx="${sIdx}" style="background:${isRec ? '#b91c1c' : '#78350f'};color:#fde68a;">${isRec ? '⏹ Stop Rec' : '🎤 Record Cartoon'}</button>
                ${rawMicBlobs.has(sc.id) ? `<button type="button" class="mini-btn js-reconvert-mic" data-sidx="${sIdx}" title="Re-convert last mic take into selected cartoon character">🔄 Re-convert</button>` : ''}
                ${(ln.isMic && ln.audioUrl) ? `<button type="button" class="mini-btn js-save-char-lib" data-sidx="${sIdx}" style="background:#065f46;color:#d1fae5;" title="Save voice profile to Voices tab so ALL scenes speak in this voice">💾 Save Voice Profile</button>` : ''}
                ${ln.isCustomVoice ? `
                  <button type="button" class="mini-btn js-toggle-sample-mode" data-sidx="${sIdx}" style="background:${ln.playSampleDirectly ? '#78350f' : '#1e3a8a'};color:#e0e7ff;" title="Toggle between speaking this scene dialogue in cloned voice vs playing raw uploaded clip">
                    ${ln.playSampleDirectly ? '🎧 Mode: Direct Clip' : '🗣️ Mode: Cloned Dialogue'}
                  </button>
                ` : ''}
                ${((ln.isMic || ln.isCustomVoice) && (ln.audioUrl || ln.customVoiceName)) ? `
                  <span class="voice-source-badge" style="background:${ln.isCustomVoice ? '#1e3a8a' : '#7c2d12'};color:#fde68a;">
                    ${ln.isCustomVoice ? `🎭 ${esc(ln.customVoiceName || 'Custom Voice')}` : `🎤 Mic (${esc(ln.micStyle && ln.micStyle !== 'auto' ? ln.micStyle : inferMicStyleFromPreset(ln.presetId))})`}
                  </span>
                  <button type="button" class="mini-btn js-clear-line-audio" data-sidx="${sIdx}" style="color:#fca5a5;" title="Detach custom voice / recording and revert to AI preset">✕</button>
                ` : ''}
              </div>
              <textarea class="js-dialogue" data-sidx="${sIdx}" rows="4" placeholder="Write dialogue / subtitles spoken while Scene ${sIdx + 1} is shown...">${esc(ln.text || '')}</textarea>
            </div>
            ${(!isClip && Array.isArray(sc.slides) && sc.slides.length >= 2) ? (() => {
              const wins = getSceneSlideWindows(sc, computeSceneTimeline(sc).totalSceneSec);
              const isManual = sc.slideTimingMode === 'manual';
              return `
                <div style="margin-top:8px;padding:8px 10px;border-radius:9px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.24);display:flex;flex-direction:column;gap:6px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                    <span style="font-size:11.5px;font-weight:700;color:#7dd3fc;">🎞 Multi-Image Sequence (${sc.slides.length} images in Scene ${sIdx + 1})</span>
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                      <select class="js-slide-timing-mode" data-sidx="${sIdx}" style="width:auto;padding:3px 8px;font-size:11px;background:#0b1220;color:#f8fafc;border:1px solid #334155;border-radius:6px;" title="Auto splits scene time evenly across images; Manual lets you set exact seconds per image">
                        <option value="auto" ${!isManual ? 'selected' : ''}>🔄 Auto Split (${(computeSceneTimeline(sc).totalSceneSec / sc.slides.length).toFixed(1)}s each)</option>
                        <option value="manual" ${isManual ? 'selected' : ''}>⏱ Manual Sec per Image</option>
                      </select>
                      <button type="button" class="mini-btn js-mix-scene-slides" data-sidx="${sIdx}" style="background:#312e81;color:#e0e7ff;padding:3px 8px;font-size:11px;" title="Give each image a different Zoom/Pan/Page Flip/Fade style">✨ Mix Slides</button>
                    </div>
                  </div>
                  ${sc.slides.map((sl, slIdx) => {
                    const winDur = wins[slIdx]?.dur || 3.0;
                    return `
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:5px 7px;border-radius:7px;background:#0b1220;border:1px solid rgba(148,163,184,0.16);">
                        <img src="${esc(sl.imageUrl)}" alt="Img ${slIdx + 1}" style="width:48px;height:30px;object-fit:cover;border-radius:5px;border:1px solid #334155;flex-shrink:0;" />
                        <span style="font-size:11px;font-weight:700;color:#93c5fd;min-width:34px;">#${slIdx + 1}</span>
                        <select class="js-slide-anim" data-sidx="${sIdx}" data-slidx="${slIdx}" style="width:auto;max-width:175px;padding:3px 6px;font-size:11px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;">
                          ${ANIM_OPTIONS.filter((a) => a.id !== 'static' || sl.animation === 'static').map((a) => `<option value="${a.id}" ${a.id === (sl.animation || 'ken-burns') ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}
                        </select>
                        <select class="js-slide-spd" data-sidx="${sIdx}" data-slidx="${slIdx}" style="width:auto;max-width:120px;padding:3px 6px;font-size:11px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;">
                          ${ANIM_SPEED_OPTIONS.map((sp) => `<option value="${sp.id}" ${Math.abs(Number(sl.animSpeed || 1) - Number(sp.id)) < 0.08 ? 'selected' : ''}>${esc(sp.label.split(' ')[0] + ' ' + sp.label.split(' ')[1])}</option>`).join('')}
                        </select>
                        <select class="js-slide-trans" data-sidx="${sIdx}" data-slidx="${slIdx}" style="width:auto;max-width:140px;padding:3px 6px;font-size:11px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;">
                          ${TRANS_OPTIONS.map((t) => `<option value="${t.id}" ${t.id === (sl.transition || 'crossfade') ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}
                        </select>
                        ${isManual ? `
                          <input type="number" class="js-slide-sec" data-sidx="${sIdx}" data-slidx="${slIdx}" min="0.5" max="60" step="0.5" value="${Number(sl.holdSec) > 0 ? Number(sl.holdSec) : 3.0}" style="width:56px;padding:3px 5px;font-size:11px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;" title="Exact seconds for Image #${slIdx + 1}" />
                        ` : `
                          <span class="js-slide-auto-lbl" data-sidx="${sIdx}" data-slidx="${slIdx}" style="font-size:11px;color:#38bdf8;font-weight:600;padding:0 4px;">${winDur.toFixed(1)}s</span>
                        `}
                        <div style="margin-left:auto;display:flex;gap:3px;">
                          <button type="button" class="mini-btn js-slide-move" data-sidx="${sIdx}" data-slidx="${slIdx}" data-dir="-1" style="padding:2px 6px;">↑</button>
                          <button type="button" class="mini-btn js-slide-move" data-sidx="${sIdx}" data-slidx="${slIdx}" data-dir="1" style="padding:2px 6px;">↓</button>
                          <button type="button" class="mini-btn js-slide-del" data-sidx="${sIdx}" data-slidx="${slIdx}" style="padding:2px 6px;color:#fca5a5;">✕</button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `;
            })() : ''}
          </div>
        </div>
      `;

      list.appendChild(card);
    });

    updateToggleAllBtn();
    wireSceneEvents();
    if (typeof renderNarrationPanel === 'function') renderNarrationPanel();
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
          if (isVid) {
            sc.animation = 'static';
            sc.slides = [];
          } else {
            sc.slides = [{
              id: `sl_${Date.now()}_0`,
              imageUrl: d.url,
              originalUrl: d.originalUrl || d.url,
              blobKey: d.blobKey || '',
              aiCleaned: sc.aiCleaned,
              cleanMode: sc.cleanMode,
              animation: sc.animation || 'ken-burns',
              animSpeed: Number(sc.animSpeed) || 1.0,
              transition: sc.transition || 'crossfade',
              holdSec: Number(sc.holdSec) > 0 ? Number(sc.holdSec) : 4.0
            }];
          }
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
        sc.slides = [];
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
          if (Array.isArray(sc.slides) && sc.slides[0]) {
            sc.slides[0].imageUrl = d.url;
            sc.slides[0].aiCleaned = true;
            sc.slides[0].cleanMode = 'delogo';
          }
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
        if (Array.isArray(sc.slides) && sc.slides[0]) {
          sc.slides[0].imageUrl = sc.originalUrl;
          sc.slides[0].aiCleaned = true;
        }
        await renderer.preloadUrls([sc.imageUrl]);
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
        toast('Restored original image!');
      });
    });

    document.querySelectorAll('.js-clip-speed').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        project.scenes[sIdx].clipSpeed = e.target.value;
        saveProject();
        const badge = document.querySelector(`.js-scene-total-sec[data-sidx="${sIdx}"]`);
        if (badge) badge.textContent = computeSceneTimeline(project.scenes[sIdx]).totalSceneSec.toFixed(1) + 's';
        if (typeof renderNarrationPanel === 'function') renderNarrationPanel();
      });
    });

    document.querySelectorAll('.js-add-slides').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const files = Array.from(e.target.files || []).filter((f) => String(f.type || '').startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name || ''));
        if (!files.length) return;
        const cleanFlag = document.getElementById('auto_clean_ai_mark')?.checked ? '?cleanAiCorner=1' : '';
        try {
          toast(`Adding ${files.length} image(s) to Scene ${sIdx + 1}...`);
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
          const sc = project.scenes[sIdx];
          if (!Array.isArray(sc.slides)) sc.slides = [];
          if (!sc.slides.length && sc.imageUrl && sc.mediaType !== 'video') {
            sc.slides.push({
              id: `sl_${Date.now()}_0`,
              imageUrl: sc.imageUrl,
              originalUrl: sc.originalUrl || sc.imageUrl,
              blobKey: sc.blobKey || '',
              aiCleaned: Boolean(sc.aiCleaned),
              cleanMode: sc.cleanMode || '',
              animation: sc.animation || 'zoom-in',
              animSpeed: Number(sc.animSpeed) || 0.75,
              transition: sc.transition || 'crossfade',
              holdSec: Number(sc.holdSec) > 0 ? Number(sc.holdSec) : 3.5
            });
          }
          const baseIdx = sc.slides.length;
          const addedUrls = [];
          uploadedFiles.forEach((f, idx) => {
            const k = baseIdx + idx;
            const slideUrl = f.url;
            addedUrls.push(slideUrl);
            renderer.registerMediaType(slideUrl, 'image');
            sc.slides.push({
              id: `sl_${Date.now()}_${k}_${Math.random().toString(36).slice(2, 5)}`,
              imageUrl: slideUrl,
              originalUrl: f.originalUrl || slideUrl,
              blobKey: f.blobKey || '',
              aiCleaned: serverlessMode ? false : Boolean(cleanFlag),
              cleanMode: serverlessMode ? '' : (cleanFlag ? 'delogo' : ''),
              animation: VARIETY_ANIMS[k % VARIETY_ANIMS.length],
              animSpeed: k % 2 === 0 ? 0.65 : 0.9,
              transition: VARIETY_TRANS[(k + 1) % VARIETY_TRANS.length],
              holdSec: 3.5
            });
          });
          syncScenePrimaryFromSlides(sc);
          await renderer.preloadUrls(addedUrls);
          saveProject();
          renderSceneCards();
          selectScene(sIdx);
          toast(`Added ${addedUrls.length} image(s) with varied animations & transitions to Scene ${sIdx + 1}!`);
        } catch (err) {
          toast('Multi-image upload failed: ' + err.message, 5000);
        } finally {
          e.target.value = '';
        }
      });
    });

    document.querySelectorAll('.js-slide-timing-mode').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        project.scenes[sIdx].slideTimingMode = e.target.value === 'manual' ? 'manual' : 'auto';
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-mix-scene-slides').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sIdx = Number(btn.dataset.sidx);
        applyMixedAnimationsToScene(project.scenes[sIdx], sIdx * 3);
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
        toast(`Applied varied Zoom / Pan / Page Flip / Fade mix to Scene ${sIdx + 1}!`);
      });
    });

    document.querySelectorAll('.js-slide-anim').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const slIdx = Number(e.target.dataset.slidx);
        const sl = project.scenes[sIdx]?.slides?.[slIdx];
        if (!sl) return;
        sl.animation = e.target.value;
        syncScenePrimaryFromSlides(project.scenes[sIdx]);
        saveProject();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-slide-spd').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const slIdx = Number(e.target.dataset.slidx);
        const sl = project.scenes[sIdx]?.slides?.[slIdx];
        if (!sl) return;
        sl.animSpeed = Number(e.target.value) || 1.0;
        syncScenePrimaryFromSlides(project.scenes[sIdx]);
        saveProject();
      });
    });

    document.querySelectorAll('.js-slide-trans').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const slIdx = Number(e.target.dataset.slidx);
        const sl = project.scenes[sIdx]?.slides?.[slIdx];
        if (!sl) return;
        sl.transition = e.target.value;
        syncScenePrimaryFromSlides(project.scenes[sIdx]);
        saveProject();
      });
    });

    document.querySelectorAll('.js-slide-sec').forEach((el) => {
      el.addEventListener('input', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const slIdx = Number(e.target.dataset.slidx);
        const sc = project.scenes[sIdx];
        const sl = sc?.slides?.[slIdx];
        if (!sl) return;
        sl.holdSec = Math.max(0.5, Math.min(60, Number(e.target.value) || 0.5));
        const badge = document.querySelector(`.js-scene-total-sec[data-sidx="${sIdx}"]`);
        if (badge) badge.textContent = computeSceneTimeline(sc).totalSceneSec.toFixed(1) + 's';
        saveProject();
        if (typeof renderNarrationPanel === 'function') renderNarrationPanel();
      });
    });

    document.querySelectorAll('.js-slide-move').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sIdx = Number(btn.dataset.sidx);
        const slIdx = Number(btn.dataset.slidx);
        const target = slIdx + Number(btn.dataset.dir);
        const sc = project.scenes[sIdx];
        if (!sc?.slides || target < 0 || target >= sc.slides.length) return;
        [sc.slides[slIdx], sc.slides[target]] = [sc.slides[target], sc.slides[slIdx]];
        syncScenePrimaryFromSlides(sc);
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-slide-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sIdx = Number(btn.dataset.sidx);
        const slIdx = Number(btn.dataset.slidx);
        const sc = project.scenes[sIdx];
        if (!sc?.slides || sc.slides.length <= 1) {
          toast('At least 1 image stays in the scene — use Remove on the left to clear all.');
          return;
        }
        sc.slides.splice(slIdx, 1);
        syncScenePrimaryFromSlides(sc);
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-hold-sec').forEach((el) => {
      el.addEventListener('input', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const sc = project.scenes[sIdx];
        const val = Number(e.target.value);
        sc.holdSec = val > 0 ? Math.min(120, val) : 0;
        const badge = document.querySelector(`.js-scene-total-sec[data-sidx="${sIdx}"]`);
        const total = computeSceneTimeline(sc).totalSceneSec;
        if (badge) badge.textContent = total.toFixed(1) + 's';
        document.querySelectorAll(`.js-slide-auto-lbl[data-sidx="${sIdx}"]`).forEach((lbl) => {
          const wins = getSceneSlideWindows(sc, total);
          const w = wins[Number(lbl.dataset.slidx)];
          if (w) lbl.textContent = w.dur.toFixed(1) + 's';
        });
        saveProject();
        if (typeof renderNarrationPanel === 'function') renderNarrationPanel();
      });
    });

    document.querySelectorAll('.js-clip-mode').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        project.scenes[sIdx].clipMode = e.target.value;
        saveProject();
      });
    });

    document.querySelectorAll('.js-split-still').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sIdx = Number(btn.dataset.sidx);
        const clipSc = project.scenes[sIdx];
        if (!clipSc?.imageUrl) return;
        toast('Extracting Frame 1 still scene for Narrator...');
        try {
          let imgUrl = '';
          let blobKey = '';
          if (!serverlessMode && String(clipSc.imageUrl).startsWith('/uploads/')) {
            const r = await fetch('/api/extract-first-frame', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ videoUrl: clipSc.imageUrl })
            });
            const d = await r.json();
            if (!d.success) throw new Error(d.message || 'Frame extract failed');
            imgUrl = d.url;
          } else {
            const vid = renderer.getImage(clipSc.imageUrl);
            if (!vid || !vid.videoWidth) throw new Error('Video still loading — click Preview once first.');
            const c = document.createElement('canvas');
            c.width = vid.videoWidth;
            c.height = vid.videoHeight;
            c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height);
            const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
            const stored = await storeLocalMediaFile(new File([blob], `still_${Date.now()}.jpg`, { type: 'image/jpeg' }));
            imgUrl = stored.url;
            blobKey = stored.blobKey;
          }

          const stillSc = emptyScene(imgUrl, 'ken-burns');
          stillSc.originalUrl = imgUrl;
          stillSc.blobKey = blobKey;
          stillSc.bgSound = clipSc.bgSound || '';
          stillSc.bgAudioUrl = clipSc.bgAudioUrl || '';
          stillSc.bgAudioBlobKey = clipSc.bgAudioBlobKey || '';
          stillSc.lines[0].speakerLabel = 'Narrator';
          clipSc.clipMode = 'hold';
          clipSc.clipSpeed = '1';

          project.scenes.splice(sIdx, 0, stillSc);
          await renderer.preloadUrls([imgUrl]);
          saveProject();
          renderSceneCards();
          selectScene(sIdx);
          toast(`Added Still Image Scene ${sIdx + 1} for Narrator! Clip runs once in Scene ${sIdx + 2}.`);
        } catch (err) {
          toast('Could not extract still frame: ' + err.message, 4500);
        }
      });
    });

    document.querySelectorAll('.js-anim').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const sc = project.scenes[sIdx];
        sc.animation = e.target.value;
        if (Array.isArray(sc.slides) && sc.slides.length === 1) sc.slides[0].animation = e.target.value;
        saveProject();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-anim-speed').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const sc = project.scenes[sIdx];
        const spd = Number(e.target.value) || 1.0;
        sc.animSpeed = spd;
        if (Array.isArray(sc.slides)) sc.slides.forEach((sl) => { sl.animSpeed = spd; });
        saveProject();
        if (Array.isArray(sc.slides) && sc.slides.length >= 2) renderSceneCards();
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
        const sIdx = Number(e.target.dataset.sidx);
        const sc = project.scenes[sIdx];
        sc.transition = e.target.value;
        if (Array.isArray(sc.slides) && sc.slides.length === 1) sc.slides[0].transition = e.target.value;
        saveProject();
      });
    });

    document.querySelectorAll('.js-scene-bg').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const sc = project.scenes[sIdx];
        const val = e.target.value;
        sc.bgSound = val;
        if (String(val).startsWith('lib:')) {
          const item = (voiceLibrary?.background || []).find((x) => x.id === val.slice(4));
          sc.bgAudioUrl = item?.url || '';
          sc.bgAudioBlobKey = item?.blobKey || '';
        } else {
          sc.bgAudioUrl = '';
          sc.bgAudioBlobKey = '';
        }
        saveProject();
      });
    });

    document.querySelectorAll('.js-scene-bg-vol').forEach((el) => {
      el.addEventListener('input', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const sc = project.scenes[sIdx];
        if (!sc) return;
        const pct = Number(e.target.value);
        sc.bgVolume = Math.max(0, Math.min(2.5, pct / 100));
        const lbl = document.querySelector(`.js-scene-bg-vol-lbl[data-sidx="${sIdx}"]`);
        if (lbl) lbl.textContent = pct + '%';
        if (sIdx === selectedSceneIdx) audio.setSceneBgVolume(sc.bgVolume);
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
        const sc = project.scenes[sIdx];
        const ln = sc.lines[0];
        const val = e.target.value;
        if (String(val).startsWith('charlib:')) {
          const id = val.slice(8);
          const item = (voiceLibrary?.character || []).find((c) => c.id === id);
          if (item) {
            ln.isCustomVoice = true;
            ln.isMic = false;
            ln.playSampleDirectly = false;
            ln.customVoiceId = item.id;
            ln.customVoiceName = item.name;
            ln.customVoiceBlobKey = item.blobKey || '';
            ln.customVoice = {
              name: item.name,
              voiceProfile: item.voiceProfile ? { ...item.voiceProfile, v: 2 } : null,
              elevenLabsVoiceId: item.elevenLabsVoiceId || ''
            };
            ln.sampleAudioUrl = item.url;
            ln.audioUrl = String(ln.text || '').trim() ? null : item.url;
            ln.dur = String(ln.text || '').trim() ? null : (item.durationSec || null);
            if (!ln.speakerLabel) ln.speakerLabel = item.name;
          }
        } else {
          ln.presetId = val;
          const found = voices.find((v) => v.id === ln.presetId);
          if (found) ln.badgeColor = found.badge || '#6366F1';
          ln.isCustomVoice = false;
          ln.isMic = false;
          ln.playSampleDirectly = false;
          ln.customVoiceId = '';
          ln.customVoiceName = '';
          ln.customVoiceBlobKey = '';
          ln.customVoice = null;
          ln.sampleAudioUrl = '';
          ln.audioUrl = null;
          ln.dur = null;
        }
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
      });
    });

    document.querySelectorAll('.js-toggle-sample-mode').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sIdx = Number(btn.dataset.sidx);
        const ln = project.scenes[sIdx]?.lines?.[0];
        if (!ln || !ln.isCustomVoice) return;
        ln.playSampleDirectly = !ln.playSampleDirectly;
        if (ln.playSampleDirectly) {
          ln.audioUrl = ln.sampleAudioUrl || ln.audioUrl;
          ln.dur = null;
        } else {
          ln.audioUrl = null;
          ln.dur = null;
        }
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
        toast(ln.playSampleDirectly
          ? 'Mode: Playing uploaded sample clip directly'
          : `Mode: Speaking Scene ${sIdx + 1} dialogue in "${ln.customVoiceName}"!`);
      });
    });

    document.querySelectorAll('.js-mic-style').forEach((el) => {
      el.addEventListener('change', (e) => {
        const sIdx = Number(e.target.dataset.sidx);
        const ln = project.scenes[sIdx].lines[0];
        ln.micStyle = e.target.value;
        saveProject();
      });
    });

    document.querySelectorAll('.js-reconvert-mic').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sIdx = Number(btn.dataset.sidx);
        const sc = project.scenes[sIdx];
        const rawBlob = rawMicBlobs.get(sc.id);
        if (!rawBlob) { toast('Record your voice first.'); return; }
        await convertAndAttachMicBlob(sIdx, 0, rawBlob);
      });
    });

    document.querySelectorAll('.js-save-char-lib').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sIdx = Number(btn.dataset.sidx);
        const ln = project.scenes[sIdx]?.lines?.[0];
        if (!ln?.audioUrl) return;
        const styleVal = ln.micStyle && ln.micStyle !== 'auto' ? ln.micStyle : inferMicStyleFromPreset(ln.presetId);
        const styleMeta = (micStyles || DEFAULT_MIC_STYLES).find((s) => s.id === styleVal);
        const defName = (ln.speakerLabel || '').trim() || (styleMeta ? styleMeta.label.replace(/^[^\w]+/, '').trim() : `Cartoon Voice ${sIdx + 1}`);
        const newId = `charlib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        let dur = ln.dur || 0;
        if (!dur) dur = await probeAudioDurationClient(ln.audioUrl);
        voiceLibrary.character.push({
          id: newId,
          name: defName,
          originalName: defName + '.mp3',
          url: ln.audioUrl,
          blobKey: ln.micBlobKey || '',
          voiceProfile: ln.micVoiceProfile || null,
          durationSec: dur,
          createdAt: Date.now()
        });
        saveVoiceLibrary();
        renderVoiceLibrary();
        renderSceneCards();
        toast(`Saved "${defName}" to Saved Character Voices!`);
      });
    });

    document.querySelectorAll('.js-clear-line-audio').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sIdx = Number(btn.dataset.sidx);
        const ln = project.scenes[sIdx]?.lines?.[0];
        if (!ln) return;
        ln.isMic = false;
        ln.isCustomVoice = false;
        ln.playSampleDirectly = false;
        ln.customVoiceId = '';
        ln.customVoiceName = '';
        ln.customVoiceBlobKey = '';
        ln.customVoice = null;
        ln.sampleAudioUrl = '';
        ln.audioUrl = null;
        ln.dur = null;
        saveProject();
        renderSceneCards();
        selectScene(sIdx);
        toast('Reverted scene back to AI preset.');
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
        // Preserve direct mic or direct-clip overrides, but invalidate cloned/TTS synthesis when text edits
        if (!ln.isMic && !(ln.isCustomVoice && ln.playSampleDirectly)) {
          ln.audioUrl = null;
          ln.dur = null;
        }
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
        const hasDirectAudio = Boolean((ln.isMic || (ln.isCustomVoice && ln.playSampleDirectly)) && ln.audioUrl);
        if (!hasDirectAudio && (!ln.text || !ln.text.trim())) { toast('Enter dialogue text or attach/record a voice first.'); return; }
        selectScene(sIdx);
        try {
          await audio.ensureContext();
          if (!isValidVoiceAudio(ln)) {
            toast(ln.isCustomVoice ? `Speaking in cloned voice (${ln.customVoiceName})...` : 'Generating voice...');
            ln.audioUrl = await requestLineTts(ln);
            saveProject();
            renderSceneCards();
          }
          let buf = null;
          try { buf = await audio.loadBuffer(ln.audioUrl); } catch (_) {}
          if ((!buf || buf.duration < 0.2) && !ln.isMic && !(ln.isCustomVoice && ln.playSampleDirectly) && ln.text && ln.text.trim()) {
            ln.audioUrl = await requestLineTts(ln);
            buf = await audio.loadBuffer(ln.audioUrl);
            saveProject();
          }
          ln.dur = buf?.duration || 2.5;
          const sc = project.scenes[sIdx];
          activeSceneTimeline = computeSceneTimeline(sc);
          activeSceneDuration = activeSceneTimeline.totalSceneSec;
          lastSubImgUrl = sc.imageUrl || '';
          lastSubImgKey = `${sc.id}::0`;
          lastSubAnim = sc.slides?.[0]?.animation || sc.animation || 'ken-burns';
          lastSubAnimSpeed = Number(sc.slides?.[0]?.animSpeed ?? sc.animSpeed) || 1.0;
          prevUrl = null;
          fadeProgress = 1;
          renderer.resetClipAtStart(sc.imageUrl);
          sceneTime = 0;
          scenePlayStartPerf = performance.now();
          isSceneAnimating = true;
          const testBgUrl = resolveSceneBgAudioUrl(sc);
          const testBgMood = testBgUrl ? 'custom-lib' : (sc.bgSound || project.musicMood || 'none');
          const testBgVol = Math.max(0, Math.min(2.5, Number(sc.bgVolume ?? 1.2)));
          audio.startMusic(testBgMood, testBgUrl, testBgVol);
          try {
            await audio.playUrl(ln.audioUrl);
          } finally {
            if (!isPlaying) audio.stopMusic();
          }
          isSceneAnimating = false;
          scenePlayStartPerf = null;
          activeSceneTimeline = null;
        } catch (err) {
          if (!isPlaying) audio.stopMusic();
          isSceneAnimating = false;
          toast('Voice error: ' + err.message, 4500);
        }
      });
    });

    document.querySelectorAll('.js-rec-line').forEach((btn) => {
      btn.addEventListener('click', () => toggleMic(Number(btn.dataset.sidx), 0));
    });
  }

  async function convertAndAttachMicBlob(sIdx, lIdx, blob) {
    const sc = project?.scenes?.[sIdx];
    const ln = sc?.lines?.[lIdx];
    if (!sc || !ln || !blob || blob.size <= 200) return;

    rawMicBlobs.set(sc.id, blob);
    const chosenStyle = (!ln.micStyle || ln.micStyle === 'auto')
      ? inferMicStyleFromPreset(ln.presetId)
      : ln.micStyle;

    toast(`Converting voice (${chosenStyle})...`);
    let d = { success: false };
    try {
      const fd = new FormData();
      fd.append('audio', blob, 'mic.webm');
      fd.append('style', chosenStyle);
      const r = await fetch('/api/convert-voice', { method: 'POST', body: fd });
      d = await r.json();
    } catch (err) {
      d = { success: false, message: err.message };
    }

    if (d.success && d.audioUrl) {
      ln.audioUrl = d.audioUrl;
      ln.isMic = true;
      ln.isCustomVoice = false;
      ln.customVoiceId = '';
      ln.customVoiceName = '';
      ln.micVoiceProfile = d.voiceProfile || null;
      ln.dur = await probeAudioDurationClient(ln.audioUrl) || ln.dur || null;
      saveProject();
      renderSceneCards();
      selectScene(sIdx);
      toast(`Cartoon voice attached (${chosenStyle})!`);
      return;
    }

    if (serverlessMode) {
      const bk = `mic_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await idbPutBlob(bk, blob);
      ln.micBlobKey = bk;
      ln.audioUrl = URL.createObjectURL(blob);
      ln.isMic = true;
      ln.isCustomVoice = false;
      ln.dur = await probeAudioDurationClient(ln.audioUrl) || null;
      saveProject();
      renderSceneCards();
      selectScene(sIdx);
      toast('Recorded mic voice attached!');
    } else {
      toast('Voice convert error: ' + (d.message || 'failed'), 4500);
    }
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
          await convertAndAttachMicBlob(sIdx, lIdx, blob);
        }
      };
      selectScene(sIdx, lIdx);
      sceneTime = 0;
      scenePlayStartPerf = performance.now();
      activeSceneDuration = 8.0;
      isSceneAnimating = true;
      rec.start();
      renderSceneCards();
      toast('Recording... Character animation is running — speak now and click Stop when done.');
    } catch (err) {
      recKey = '';
      toast('Microphone error: ' + err.message, 4000);
    }
  }

  async function prepPlaybackAudio(scenesSubset) {
    if (project?.parallelNarration && project?.masterNarrationUrl) return;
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
        body: JSON.stringify({
          elevenLabsKey: project?.elevenLabsKey || '',
          geminiKey: project?.geminiKey || '',
          items: slice.map((ln) => ({
            text: ln.text.trim(),
            presetId: ln.presetId,
            customVoice: ln.isCustomVoice && !ln.playSampleDirectly ? (ln.customVoice || null) : null
          }))
        })
      });
      const d = await r.json();
      if (!d.success) throw new Error(d.message || 'Voice synthesis failed');
      d.results.forEach((res, idx) => {
        slice[idx].audioUrl = res.audioUrl;
        slice[idx].audioVoiceSig = computeLineVoiceSig(slice[idx]);
      });
    }

    for (const sc of scenesSubset) {
      if (isVideoUrl(sc.imageUrl) && !sc.clipDur) {
        const md = renderer.getMediaDuration(sc.imageUrl);
        if (md > 0) sc.clipDur = Number(md.toFixed(2));
      }
      const bgUrl = resolveSceneBgAudioUrl(sc);
      if (bgUrl) {
        sc.bgAudioUrl = bgUrl;
        try { await audio.loadBuffer(bgUrl); } catch (_) {}
      }
      for (const ln of (sc.lines || [])) {
        if (ln.audioUrl) {
          let buf = null;
          try { buf = await audio.loadBuffer(ln.audioUrl); } catch (_) {}
          if ((!buf || buf.duration < 0.2) && ln.text && ln.text.trim() && !ln.isMic && !(ln.isCustomVoice && ln.playSampleDirectly)) {
            try {
              ln.audioUrl = await requestLineTts(ln);
              buf = await audio.loadBuffer(ln.audioUrl);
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

  function stopReadyVideoPreview() {
    readyVideoPlaying = false;
    if (readyVideoPreviewUrl) {
      const vidEl = renderer.getImage(readyVideoPreviewUrl);
      if (vidEl && !vidEl.paused) {
        try { vidEl.pause(); } catch (_) {}
      }
      if (vidEl) vidEl.muted = true;
    }
    const pBtn = document.getElementById('btn_ready_preview_play');
    if (pBtn) {
      pBtn.textContent = '▶ Play Preview (Original Voice + Looped Bg)';
      pBtn.classList.remove('el-btn-danger');
      pBtn.classList.add('el-btn-primary');
    }
  }

  function stopPlayback() {
    stopRequested = true;
    isPlaying = false;
    isSceneAnimating = false;
    scenePlayStartPerf = null;
    activeSceneTimeline = null;
    stopReadyVideoPreview();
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
        const allUrls = collectMediaUrlsFromScenes(subset, project.watermark?.logoUrl);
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

    const isParallel = Boolean(project?.parallelNarration && project?.masterNarrationUrl);
    let masterDur = 0;
    let parallelPlayStartPerf = null;
    if (isParallel) {
      let startOffset = 0;
      for (let k = 0; k < startIdx; k++) {
        startOffset += computeSceneTimeline(project.scenes[k]).totalSceneSec;
      }
      parallelPlayStartPerf = performance.now();
      masterDur = await audio.startMasterVoice(project.masterNarrationUrl, startOffset);
    }

    const defaultMood = project.musicMood || 'happy-playful';
    const firstBgUrl = resolveSceneBgAudioUrl(subset[0]);
    const firstBgVol = Math.max(0, Math.min(2.5, Number(subset[0]?.bgVolume ?? 1.2)));
    audio.startMusic(subset[0]?.bgSound || defaultMood, firstBgUrl, firstBgVol);

    for (let sIdx = startIdx; sIdx <= endIdx; sIdx++) {
      if (stopRequested) break;
      const sc = project.scenes[sIdx];
      const ln = sc.lines?.[0] || {};
      const tl = computeSceneTimeline(sc);
      activeSceneTimeline = tl;
      activeSceneDuration = tl.totalSceneSec;
      const sceneBgUrl = resolveSceneBgAudioUrl(sc);
      const targetMood = sceneBgUrl ? 'custom-lib' : (sc.bgSound || defaultMood);
      const sceneBgVol = Math.max(0, Math.min(2.5, Number(sc.bgVolume ?? 1.2)));
      const desiredBgKey = sceneBgUrl ? `url:${sceneBgUrl}` : `mood:${targetMood}`;
      if (audio.currentBgKey !== desiredBgKey) {
        audio.startMusic(targetMood, sceneBgUrl, sceneBgVol);
      } else {
        audio.setSceneBgVolume(sceneBgVol);
      }
      if (sIdx === startIdx) {
        lastSubImgUrl = sc.imageUrl || '';
        lastSubImgKey = `${sc.id}::0`;
        lastSubAnim = sc.slides?.[0]?.animation || sc.animation || 'ken-burns';
        lastSubAnimSpeed = Number(sc.slides?.[0]?.animSpeed ?? sc.animSpeed) || 1.0;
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
      if (!isParallel && ln.audioUrl && !stopRequested) {
        spokenDur = await audio.playUrl(ln.audioUrl);
        const pauseMs = Math.min(500, Math.max(320, spokenDur * 160));
        const extraClipMs = Math.max(0, (tl.totalSceneSec - spokenDur) * 1000);
        if (!stopRequested) {
          await new Promise((r) => setTimeout(r, Math.max(pauseMs, extraClipMs)));
        }
      } else {
        const waitMs = Math.max(500, tl.totalSceneSec * 1000);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }

    if (isParallel && !stopRequested && startIdx === 0 && endIdx === project.scenes.length - 1 && masterDur > 0 && parallelPlayStartPerf !== null) {
      const elapsedSec = (performance.now() - parallelPlayStartPerf) / 1000;
      const remMs = (masterDur - elapsedSec) * 1000;
      if (remMs > 120) {
        await new Promise((r) => setTimeout(r, remMs));
      }
    }

    stopPlayback();
    setProgress(false);
  }

  function syncDomInputsToProject() {
    document.querySelectorAll('.js-voice').forEach((sel) => {
      const sIdx = Number(sel.dataset.sidx);
      const ln = project.scenes[sIdx]?.lines?.[0];
      if (ln && sel.value && !String(sel.value).startsWith('charlib:')) {
        ln.presetId = mapPresetId(sel.value);
      }
    });
    document.querySelectorAll('.js-scene-bg').forEach((sel) => {
      const sIdx = Number(sel.dataset.sidx);
      const sc = project.scenes[sIdx];
      if (sc) {
        sc.bgSound = sel.value;
        sc.bgAudioUrl = resolveSceneBgAudioUrl(sc);
      }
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
      renderer.wmHighlight = false;
      await audio.ensureContext();
      const subset = project.scenes.slice(startIdx, endIdx + 1);
      setProgress(true, `Preparing voices & media for ${label}...`, 8);
      const allUrls = collectMediaUrlsFromScenes(subset, project.watermark?.logoUrl);
      await Promise.all([prepPlaybackAudio(subset), renderer.preloadUrls(allUrls)]);

      // Reset Scene start state and pre-warm silent audio capture stream BEFORE MediaRecorder starts
      const firstSc = project.scenes[startIdx];
      if (firstSc) {
        lastSubImgUrl = firstSc.imageUrl || '';
        lastSubImgKey = `${firstSc.id}::0`;
        lastSubAnim = firstSc.slides?.[0]?.animation || firstSc.animation || 'ken-burns';
        lastSubAnimSpeed = Number(firstSc.slides?.[0]?.animSpeed ?? firstSc.animSpeed) || 1.0;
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
          showExportDoneCard(label, st.filename, st.downloadUrl);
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
  document.getElementById('aspect_ratio').addEventListener('change', (e) => {
    project.aspectRatio = e.target.value;
    renderer.setRatio(e.target.value);
    const cvEl = document.getElementById('previewCanvas');
    if (cvEl) cvEl.style.aspectRatio = e.target.value.replace(':', ' / ');
    saveProject();
  });
  document.getElementById('zoom_mode')?.addEventListener('change', (e) => { project.zoomMode = e.target.value; saveProject(); });
  document.getElementById('music_mood').addEventListener('change', (e) => {
    project.musicMood = e.target.value;
    saveProject();
    if (isPlaying) {
      const curSc = project.scenes[selectedSceneIdx];
      const bgUrl = resolveSceneBgAudioUrl(curSc);
      audio.startMusic(bgUrl ? 'custom-lib' : (curSc?.bgSound || project.musicMood || 'none'), bgUrl, curSc?.bgVolume ?? 1.2);
    }
  });
  function applyMasterBgVolumePct(pctRaw) {
    const pct = Math.max(0, Math.min(200, Number(pctRaw)));
    const v = pct / 100;
    project.musicVolume = v;
    const s1 = document.getElementById('music_vol');
    const l1 = document.getElementById('music_vol_lbl');
    const s2 = document.getElementById('music_vol_stage');
    const l2 = document.getElementById('music_vol_stage_lbl');
    if (s1) s1.value = pct;
    if (l1) l1.textContent = pct + '%';
    if (s2) s2.value = pct;
    if (l2) l2.textContent = pct + '%';
    audio.setMusicVolume(v);
    saveProject();
  }
  document.getElementById('music_vol').addEventListener('input', (e) => applyMasterBgVolumePct(e.target.value));
  document.getElementById('music_vol_stage')?.addEventListener('input', (e) => applyMasterBgVolumePct(e.target.value));
  document.getElementById('duck_bg_under_speech')?.addEventListener('change', (e) => {
    project.duckBgUnderSpeech = Boolean(e.target.checked);
    audio.setDuckUnderVoice(project.duckBgUnderSpeech);
    saveProject();
  });
  document.getElementById('show_subtitles').addEventListener('change', (e) => { project.showSubtitles = e.target.checked; saveProject(); });
  document.getElementById('show_subtitles_clips')?.addEventListener('change', (e) => { project.showSubtitlesOnClips = e.target.checked; saveProject(); });
  document.getElementById('elevenlabs_api_key')?.addEventListener('input', (e) => { project.elevenLabsKey = e.target.value.trim(); saveProject(); });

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

  // Watermark bindings + Interactive Drag-and-Drop on Preview Canvas
  document.getElementById('wm_text').addEventListener('input', (e) => { project.watermark.text = e.target.value; saveProject(); });
  document.getElementById('wm_position').addEventListener('change', (e) => { project.watermark.position = e.target.value; saveProject(); });
  document.getElementById('wm_style').addEventListener('change', (e) => { project.watermark.style = e.target.value; saveProject(); });
  document.getElementById('wm_size').addEventListener('change', (e) => { project.watermark.size = e.target.value; saveProject(); });
  document.getElementById('wm_opacity').addEventListener('input', (e) => {
    project.watermark.opacity = Number(e.target.value) / 100;
    document.getElementById('wm_opacity_lbl').textContent = e.target.value + '%';
    saveProject();
  });
  document.getElementById('btn_wm_cover_br')?.addEventListener('click', () => {
    if (!project.watermark) project.watermark = emptyProject().watermark;
    const hasLogo = Boolean(project.watermark.logoUrl);
    if (!hasLogo && !String(project.watermark.text || '').trim()) {
      project.watermark.text = String(project.title || 'My Studio').slice(0, 22);
    }
    project.watermark.position = 'custom';
    project.watermark.x = 0.92;
    project.watermark.y = 0.895;
    project.watermark.style = hasLogo ? 'circle' : 'solid';
    project.watermark.opacity = 1.0;
    if (!project.watermark.size || project.watermark.size === 'sm') project.watermark.size = 'lg';
    syncTopInputsFromProject();
    saveProject();
    toast(hasLogo
      ? 'Placed clean Circular Logo over Bottom-Right Gemini corner! Drag directly on preview video to fine-tune.'
      : 'Placed Solid Cover over Bottom-Right corner! Drag directly on preview video to fine-tune.');
  });

  (function setupWatermarkCanvasDrag() {
    let dragging = false;
    let grabOffsetX = 0;
    let grabOffsetY = 0;

    function toCanvasCoords(ev) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const clientX = ev.touches ? ev.touches[0]?.clientX : ev.clientX;
      const clientY = ev.touches ? ev.touches[0]?.clientY : ev.clientY;
      if (clientX == null || clientY == null) return null;
      return {
        x: ((clientX - rect.left) / rect.width) * canvas.width,
        y: ((clientY - rect.top) / rect.height) * canvas.height
      };
    }

    function hitWatermark(pt) {
      const r = renderer.lastWmRect;
      if (!pt || !r) return false;
      const pad = 12;
      return pt.x >= r.x - pad && pt.x <= r.x + r.w + pad && pt.y >= r.y - pad && pt.y <= r.y + r.h + pad;
    }

    canvas.addEventListener('pointerdown', (ev) => {
      const pt = toCanvasCoords(ev);
      if (!hitWatermark(pt)) return;
      ev.preventDefault();
      dragging = true;
      const r = renderer.lastWmRect;
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      grabOffsetX = pt.x - cx;
      grabOffsetY = pt.y - cy;
      renderer.wmHighlight = true;
      canvas.style.cursor = 'grabbing';
      try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
      if (!project.watermark) project.watermark = emptyProject().watermark;
      project.watermark.position = 'custom';
      const posSel = document.getElementById('wm_position');
      if (posSel) posSel.value = 'custom';
    });

    canvas.addEventListener('pointermove', (ev) => {
      const pt = toCanvasCoords(ev);
      if (!pt) return;
      if (!dragging) {
        const hit = hitWatermark(pt);
        canvas.style.cursor = hit ? 'grab' : 'default';
        renderer.wmHighlight = hit;
        return;
      }
      ev.preventDefault();
      const r = renderer.lastWmRect;
      const W = canvas.width || 1280;
      const H = canvas.height || 720;
      const halfW = (r?.w || 120) / 2;
      const halfH = (r?.h || 60) / 2;
      const nx = Math.max(halfW, Math.min(W - halfW, pt.x - grabOffsetX)) / W;
      const ny = Math.max(halfH, Math.min(H - halfH, pt.y - grabOffsetY)) / H;
      project.watermark.position = 'custom';
      project.watermark.x = Number(nx.toFixed(4));
      project.watermark.y = Number(ny.toFixed(4));
    });

    const endDrag = (ev) => {
      if (!dragging) return;
      dragging = false;
      renderer.wmHighlight = false;
      canvas.style.cursor = 'grab';
      try { canvas.releasePointerCapture(ev.pointerId); } catch (_) {}
      saveProject();
      toast('Saved custom logo position on screen!');
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', () => {
      if (!dragging) {
        canvas.style.cursor = 'default';
        renderer.wmHighlight = false;
      }
    });
  })();
  async function applyUploadedLogoUrl(url, blobKey = '') {
    if (!project.watermark) project.watermark = emptyProject().watermark;
    project.watermark.logoUrl = url;
    project.watermark.logoBlobKey = blobKey;
    if (!String(project.watermark.text || '').trim()) {
      project.watermark.style = 'circle';
    }
    await renderer.preloadUrls([url]);
    syncTopInputsFromProject();
    saveProject();
    toast('Circular watermark logo ready! Drag it anywhere on the preview video.');
  }

  document.getElementById('wm_logo_file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readyLogoRawFile = file;
    try {
      if (serverlessMode) {
        const bk = `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await idbPutBlob(bk, file);
        const url = URL.createObjectURL(file);
        await applyUploadedLogoUrl(url, bk);
        return;
      }
      const fd = new FormData();
      fd.append('file', file);
      const r = await fetch('/api/upload-media', { method: 'POST', body: fd });
      const d = await r.json();
      if (d.success) {
        await applyUploadedLogoUrl(d.url, '');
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
      const newScenes = uploadedFiles.map((f, idx) => {
        const isVid = f.mediaType === 'video' || isVideoUrl(f.url);
        const anim = isVid ? 'static' : VARIETY_ANIMS[idx % VARIETY_ANIMS.length];
        const trans = VARIETY_TRANS[(idx + 1) % VARIETY_TRANS.length];
        const spd = isVid ? 1.0 : (idx % 2 === 0 ? 0.75 : 1.0);
        const sc = emptyScene(f.url, anim);
        sc.originalUrl = f.originalUrl || f.url;
        sc.blobKey = f.blobKey || '';
        sc.mediaType = isVid ? 'video' : 'image';
        sc.clipDur = Number(f.clipDurationSec) || 0;
        sc.animSpeed = spd;
        sc.transition = trans;
        sc.aiCleaned = (serverlessMode || isVid) ? false : Boolean(cleanFlag);
        sc.cleanMode = (serverlessMode || isVid) ? '' : (cleanFlag ? 'delogo' : '');
        if (!isVid && sc.slides?.[0]) {
          sc.slides[0].originalUrl = sc.originalUrl;
          sc.slides[0].blobKey = sc.blobKey;
          sc.slides[0].animSpeed = spd;
          sc.slides[0].transition = trans;
          sc.slides[0].aiCleaned = sc.aiCleaned;
          sc.slides[0].cleanMode = sc.cleanMode;
        }
        renderer.registerMediaType(f.url, sc.mediaType);
        return sc;
      });
      project.scenes = onlyOneEmpty ? newScenes : [...project.scenes, ...newScenes];
      await renderer.preloadUrls(collectMediaUrlsFromScenes(newScenes));
      saveProject();
      renderSceneCards();
      const firstNewIdx = project.scenes.length - newScenes.length;
      selectScene(firstNewIdx);
      document.querySelector(`.scene-card[data-sidx="${firstNewIdx}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      toast(`Added ${newScenes.length} scenes with varied animations & transitions!`);
    } catch (err) {
      toast('Batch upload failed: ' + err.message, 5000);
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('btn_auto_variety_anims')?.addEventListener('click', () => {
    if (!project?.scenes?.length) return;
    let seed = 0;
    project.scenes.forEach((sc) => {
      seed = applyMixedAnimationsToScene(sc, seed);
    });
    saveProject();
    renderSceneCards();
    selectScene(selectedSceneIdx);
    toast('Mixed Zoom In/Out, Pan, Tilt, Page Flip & Fade across all scenes & images!');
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
    localStorage.removeItem(VOICE_LIB_STORAGE_KEY);
    voiceLibrary = { background: [], character: [] };
    rawMicBlobs.clear();
    libPreviewId = '';
    if (renderer?.imageCache) renderer.imageCache.clear();
    if (audio?.bufferCache) audio.bufferCache.clear();
    try { await audio.setCustomMusic(null); } catch (_) {}

    ['custom_music_file', 'wm_logo_file', 'batch_upload_imgs', 'upload_bg_lib', 'upload_char_lib'].forEach((id) => {
      const inp = document.getElementById(id);
      if (inp) inp.value = '';
    });

    prevUrl = null;
    prevAnimSpeed = 1.0;
    lastSubImgUrl = '';
    lastSubImgKey = '';
    lastSubAnimSpeed = 1.0;
    fadeProgress = 1;
    sceneTime = 0;
    lastSceneIdxSeen = -1;
    selectedSceneIdx = 0;
    selectedLineIdx = 0;

    project = emptyProject();
    syncTopInputsFromProject();
    renderVoiceLibrary();
    renderSceneCards();
    selectScene(0);
    document.getElementById('export_done').style.display = 'none';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast('Everything removed! Ready to create a new story.');
  }

  document.getElementById('btn_reset_all')?.addEventListener('click', startFreshNewStory);
  document.getElementById('btn_reset_all_bottom')?.addEventListener('click', startFreshNewStory);

  // Sidebar Tabs + Narration Studio + Ready Video Logo/Bg Stamper
  const tabVoicesBtn = document.getElementById('tab_voices');
  const tabNarBtn = document.getElementById('tab_narration');
  const tabBgBtn = document.getElementById('tab_backgrounds');
  const tabReadyBtn = document.getElementById('tab_ready_video');
  const panelVoices = document.getElementById('panel_voices');
  const panelNar = document.getElementById('panel_narration');
  const panelBg = document.getElementById('panel_backgrounds');
  const panelReady = document.getElementById('panel_ready_video');
  const switchSidebarTab = (tab) => {
    const isV = tab === 'voices';
    const isN = tab === 'narration';
    const isB = tab === 'backgrounds';
    const isR = tab === 'ready';
    if (!isR && readyVideoPlaying) {
      stopReadyVideoPreview();
      audio.stopMusic();
    }
    readyTabActive = isR;
    tabVoicesBtn?.classList.toggle('active', isV);
    tabNarBtn?.classList.toggle('active', isN);
    tabBgBtn?.classList.toggle('active', isB);
    tabReadyBtn?.classList.toggle('active', isR);
    panelVoices?.classList.toggle('active', isV);
    panelNar?.classList.toggle('active', isN);
    panelBg?.classList.toggle('active', isB);
    panelReady?.classList.toggle('active', isR);
  };
  tabVoicesBtn?.addEventListener('click', () => switchSidebarTab('voices'));
  tabNarBtn?.addEventListener('click', () => switchSidebarTab('narration'));
  tabBgBtn?.addEventListener('click', () => switchSidebarTab('backgrounds'));
  tabReadyBtn?.addEventListener('click', () => switchSidebarTab('ready'));

  function resolveReadyPreviewBgUrl() {
    const bgChoice = document.getElementById('ready_bg_select')?.value || '';
    if (bgChoice === 'pc' && readyBgPreviewUrl) return readyBgPreviewUrl;
    if (String(bgChoice).startsWith('lib:')) {
      const item = (voiceLibrary?.background || []).find((x) => x.id === bgChoice.slice(4));
      if (item?.url) return item.url;
    }
    return '';
  }

  async function toggleReadyVideoPreview() {
    if (!readyVideoPreviewUrl) {
      toast('Select your ready video first.');
      return;
    }
    const vidEl = renderer.getImage(readyVideoPreviewUrl);
    if (!vidEl) return;
    if (readyVideoPlaying) {
      stopReadyVideoPreview();
      audio.stopMusic();
      return;
    }
    stopPlayback();
    await audio.ensureContext();
    readyTabActive = true;
    readyVideoPlaying = true;
    vidEl.muted = false;
    vidEl.volume = 1.0;
    vidEl.loop = false;
    const pBtn = document.getElementById('btn_ready_preview_play');
    if (pBtn) {
      pBtn.textContent = '⏹ Pause Preview';
      pBtn.classList.remove('el-btn-primary');
      pBtn.classList.add('el-btn-danger');
    }
    const bgUrl = resolveReadyPreviewBgUrl();
    const bgVol = Math.max(0, Math.min(2.5, (Number(document.getElementById('ready_bg_vol')?.value ?? 40) / 100)));
    if (bgUrl) audio.startMusic('custom-lib', bgUrl, bgVol);
    try {
      await vidEl.play();
    } catch (err) {
      stopReadyVideoPreview();
      audio.stopMusic();
      toast('Could not play video preview: ' + err.message);
    }
  }

  document.getElementById('btn_ready_preview_play')?.addEventListener('click', toggleReadyVideoPreview);

  document.getElementById('ready_video_file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopReadyVideoPreview();
    audio.stopMusic();
    readyVideoFile = file;
    if (readyVideoPreviewUrl) {
      try { URL.revokeObjectURL(readyVideoPreviewUrl); } catch (_) {}
    }
    readyVideoPreviewUrl = URL.createObjectURL(file);
    renderer.registerMediaType(readyVideoPreviewUrl, 'video');
    const vidEl = renderer.getImage(readyVideoPreviewUrl);
    const infoEl = document.getElementById('ready_video_info');
    const seekWrap = document.getElementById('ready_seek_wrap');
    const seekSlider = document.getElementById('ready_preview_seek');
    const seekLbl = document.getElementById('ready_seek_lbl');
    if (vidEl) {
      vidEl.addEventListener('loadedmetadata', () => {
        readyVideoDur = Number(vidEl.duration) || 0;
        const mins = Math.floor(readyVideoDur / 60);
        const secs = Math.floor(readyVideoDur % 60);
        const resTxt = vidEl.videoWidth ? `${vidEl.videoWidth}×${vidEl.videoHeight}` : 'HD';
        if (infoEl) {
          infoEl.style.display = 'block';
          infoEl.textContent = `📹 ${file.name} (${mins}:${String(secs).padStart(2, '0')} · ${resTxt})`;
        }
        if (seekWrap) seekWrap.style.display = 'flex';
        const initT = Math.min(2.0, readyVideoDur * 0.05);
        vidEl.currentTime = initT;
        if (seekSlider) seekSlider.value = readyVideoDur > 0 ? Math.round((initT / readyVideoDur) * 1000) : 0;
        if (seekLbl) seekLbl.textContent = `${Math.floor(initT / 60)}:${String(Math.floor(initT % 60)).padStart(2, '0')}`;
      }, { once: true });
      vidEl.addEventListener('timeupdate', () => {
        if (!readyVideoDur) return;
        const ct = vidEl.currentTime || 0;
        if (seekSlider) seekSlider.value = Math.min(1000, Math.round((ct / readyVideoDur) * 1000));
        if (seekLbl) seekLbl.textContent = `${Math.floor(ct / 60)}:${String(Math.floor(ct % 60)).padStart(2, '0')}`;
      });
      vidEl.addEventListener('ended', () => {
        stopReadyVideoPreview();
        audio.stopMusic();
      });
    }
    switchSidebarTab('ready');
    toast('Ready video loaded! Click ▶ Play Preview to hear original voice + looped bg audio.');
  });

  document.getElementById('ready_preview_seek')?.addEventListener('input', (e) => {
    if (!readyVideoPreviewUrl || !readyVideoDur) return;
    const ratio = Number(e.target.value) / 1000;
    const t = Math.max(0, Math.min(readyVideoDur - 0.05, ratio * readyVideoDur));
    const vidEl = renderer.getImage(readyVideoPreviewUrl);
    if (vidEl) vidEl.currentTime = t;
    const lbl = document.getElementById('ready_seek_lbl');
    if (lbl) lbl.textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  });

  document.getElementById('ready_bg_file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readyBgFile = file;
    if (readyBgPreviewUrl) {
      try { URL.revokeObjectURL(readyBgPreviewUrl); } catch (_) {}
    }
    readyBgPreviewUrl = URL.createObjectURL(file);
    const info = document.getElementById('ready_bg_file_info');
    if (info) {
      info.style.display = 'block';
      info.textContent = `🎵 Selected Bg: ${file.name} (loops across full video)`;
    }
    renderReadyBgSelectOptions();
    const sel = document.getElementById('ready_bg_select');
    if (sel) sel.value = 'pc';
    if (readyVideoPlaying) {
      const bgVol = Math.max(0, Math.min(2.5, (Number(document.getElementById('ready_bg_vol')?.value ?? 40) / 100)));
      audio.startMusic('custom-lib', readyBgPreviewUrl, bgVol);
    }
    toast(`Background audio "${file.name}" attached (will loop over entire video)!`);
  });

  document.getElementById('ready_bg_select')?.addEventListener('change', () => {
    if (!readyVideoPlaying) return;
    const bgUrl = resolveReadyPreviewBgUrl();
    if (bgUrl) {
      const bgVol = Math.max(0, Math.min(2.5, (Number(document.getElementById('ready_bg_vol')?.value ?? 40) / 100)));
      audio.startMusic('custom-lib', bgUrl, bgVol);
    } else {
      audio.stopMusic();
    }
  });

  document.getElementById('ready_bg_vol')?.addEventListener('input', (e) => {
    const lbl = document.getElementById('ready_bg_vol_lbl');
    if (lbl) lbl.textContent = e.target.value + '%';
    if (readyVideoPlaying) {
      audio.setSceneBgVolume(Math.max(0, Math.min(2.5, Number(e.target.value) / 100)));
    }
  });

  document.getElementById('btn_export_ready_video')?.addEventListener('click', async () => {
    if (serverlessMode) {
      toast('Large 11-min video processing requires local Studio (http://localhost:3400).', 6000);
      return;
    }
    if (!readyVideoFile) {
      toast('Select your ready MP4/MOV video first.', 4000);
      return;
    }
    const wm = project?.watermark || {};
    const hasWm = Boolean(wm.logoUrl || readyLogoRawFile || String(wm.text || '').trim());
    const bgChoice = document.getElementById('ready_bg_select')?.value || '';
    const usePcBg = bgChoice === 'pc' && Boolean(readyBgFile);
    let libBgUrl = '';
    if (String(bgChoice).startsWith('lib:')) {
      const item = (voiceLibrary?.background || []).find((x) => x.id === bgChoice.slice(4));
      if (item?.url && !String(item.url).startsWith('blob:')) libBgUrl = item.url;
    }
    if (!hasWm && !usePcBg && !libBgUrl) {
      toast('Upload your Logo (above) or pick a Background Audio first.', 4500);
      return;
    }

    stopReadyVideoPreview();
    audio.stopMusic();
    const btn = document.getElementById('btn_export_ready_video');
    if (btn) btn.disabled = true;
    document.getElementById('export_done').style.display = 'none';
    setProgress(true, 'Uploading ready video...', 2);

    try {
      const fd = new FormData();
      fd.append('video', readyVideoFile, readyVideoFile.name);
      if (usePcBg) fd.append('bgAudio', readyBgFile, readyBgFile.name);
      else if (libBgUrl) fd.append('bgAudioUrl', libBgUrl);
      fd.append('bgVolume', String((Number(document.getElementById('ready_bg_vol')?.value ?? 40) / 100)));
      fd.append('watermark', JSON.stringify(wm));
      if (readyLogoRawFile && String(wm.logoUrl || '').startsWith('blob:')) {
        fd.append('logo', readyLogoRawFile, readyLogoRawFile.name || 'logo.png');
      }

      const startResp = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/stamp-ready-video');
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            const p = Math.min(25, Math.max(2, Math.round((ev.loaded / ev.total) * 25)));
            setProgress(true, `Sending ready video (${Math.round((ev.loaded / ev.total) * 100)}%)...`, p);
          }
        };
        xhr.onload = () => {
          try {
            const d = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 400 || !d.success) reject(new Error(d.message || 'Upload failed'));
            else resolve(d);
          } catch (err) {
            reject(err);
          }
        };
        xhr.onerror = () => reject(new Error('Network upload error'));
        xhr.send(fd);
      });

      while (true) {
        await new Promise((r) => setTimeout(r, 900));
        const stResp = await fetch(`/api/render-status/${startResp.jobId}`);
        const st = await stResp.json();
        if (!st.success) throw new Error(st.message || 'Lost stamp job status');
        setProgress(true, st.message || 'Stamping video...', Math.max(25, st.pct || 25));
        if (st.status === 'done') {
          showExportDoneCard('Ready Video (Logo Added)', st.filename, st.downloadUrl);
          toast('Done! All original audio, speed & animations stayed intact.');
          break;
        }
        if (st.status === 'error') {
          throw new Error(st.error || st.message || 'Stamp failed');
        }
      }
    } catch (err) {
      toast('Ready video stamp failed: ' + err.message, 6000);
      setProgress(false);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  function ensureNarrationSlicesCount() {
    if (!project) return [];
    const n = project.scenes.length;
    const total = Number(project.masterNarrationDur) || 0;
    if (!Array.isArray(project.narrationSlices)) project.narrationSlices = [];
    if (total <= 0) {
      project.narrationSlices = project.scenes.map((_, i) => ({ startSec: 0, endSec: 0 }));
      return project.narrationSlices;
    }
    if (project.narrationSlices.length !== n) {
      const out = [];
      for (let i = 0; i < n; i++) {
        out.push({
          startSec: Number(((total * i) / n).toFixed(2)),
          endSec: Number(((total * (i + 1)) / n).toFixed(2))
        });
      }
      project.narrationSlices = out;
    }
    return project.narrationSlices;
  }

  function renderNarrationPanel() {
    if (!project) return;
    const player = document.getElementById('master_narration_player');
    const clearBtn = document.getElementById('btn_clear_master_narration');
    const statsEl = document.getElementById('master_narration_stats');
    const parChk = document.getElementById('parallel_narration_chk');
    const listEl = document.getElementById('narration_slices_list');

    if (parChk) parChk.checked = Boolean(project.parallelNarration);

    const hasMaster = Boolean(project.masterNarrationUrl);
    if (player) {
      player.style.display = hasMaster ? 'block' : 'none';
      if (hasMaster && player.src !== project.masterNarrationUrl) {
        player.src = project.masterNarrationUrl;
      } else if (!hasMaster) {
        player.removeAttribute('src');
      }
    }
    if (clearBtn) clearBtn.style.display = hasMaster ? 'inline-flex' : 'none';

    const visualTotal = project.scenes.reduce((acc, s) => acc + computeSceneTimeline(s).totalSceneSec, 0);
    const narDur = Number(project.masterNarrationDur) || 0;
    if (statsEl) {
      statsEl.style.display = (hasMaster || project.scenes.length) ? 'block' : 'none';
      statsEl.textContent = hasMaster
        ? `🎙️ Audio: ${narDur.toFixed(1)}s  |  🎬 Scenes Total: ${visualTotal.toFixed(1)}s (${project.scenes.length} scenes)`
        : `Upload full narration MP3/WAV (${project.scenes.length} scenes, ${visualTotal.toFixed(1)}s total)`;
    }

    if (!listEl) return;
    listEl.innerHTML = '';
    if (!hasMaster) {
      listEl.innerHTML = '<div class="el-lib-empty">Upload your full narration audio above to preview &amp; split scene-by-scene slices.</div>';
      return;
    }

    const slices = ensureNarrationSlicesCount();
    project.scenes.forEach((sc, idx) => {
      const sl = slices[idx] || { startSec: 0, endSec: narDur };
      const isClip = sc.mediaType === 'video' || isVideoUrl(sc.imageUrl);
      const tl = computeSceneTimeline(sc);
      const item = document.createElement('div');
      item.className = 'el-lib-card';
      item.innerHTML = `
        <div class="el-lib-top">
          <span class="el-lib-name">Scene ${idx + 1} · ${isClip ? '🎬 CLIP' : '🖼️ IMG'} (${tl.totalSceneSec.toFixed(1)}s)</span>
          <button type="button" class="mini-btn js-nar-play" data-sidx="${idx}" style="background:#1e3a8a;color:#fff;">▶ Slice</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;align-items:center;">
          <label style="font-size:10.5px;color:#94a3b8;display:flex;align-items:center;gap:4px;">Start
            <input type="number" step="0.1" min="0" max="${narDur}" class="js-nar-start" data-sidx="${idx}" value="${Number(sl.startSec).toFixed(2)}" style="padding:3px 6px;font-size:11px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;" />
          </label>
          <label style="font-size:10.5px;color:#94a3b8;display:flex;align-items:center;gap:4px;">End
            <input type="number" step="0.1" min="0" max="${narDur}" class="js-nar-end" data-sidx="${idx}" value="${Number(sl.endSec).toFixed(2)}" style="padding:3px 6px;font-size:11px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;" />
          </label>
        </div>
      `;
      listEl.appendChild(item);
    });

    listEl.querySelectorAll('.js-nar-start').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const i = Number(e.target.dataset.sidx);
        const slicesArr = ensureNarrationSlicesCount();
        slicesArr[i].startSec = Math.max(0, Math.min(narDur, Number(e.target.value) || 0));
        if (slicesArr[i].endSec <= slicesArr[i].startSec) slicesArr[i].endSec = Math.min(narDur, Number((slicesArr[i].startSec + 0.3).toFixed(2)));
        saveProject();
        renderNarrationPanel();
      });
    });

    listEl.querySelectorAll('.js-nar-end').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const i = Number(e.target.dataset.sidx);
        const slicesArr = ensureNarrationSlicesCount();
        slicesArr[i].endSec = Math.max(0.1, Math.min(narDur, Number(e.target.value) || narDur));
        if (slicesArr[i].endSec <= slicesArr[i].startSec) slicesArr[i].startSec = Math.max(0, Number((slicesArr[i].endSec - 0.3).toFixed(2)));
        saveProject();
        renderNarrationPanel();
      });
    });

    listEl.querySelectorAll('.js-nar-play').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const i = Number(btn.dataset.sidx);
        const sl = project.narrationSlices?.[i];
        if (!sl || !project.masterNarrationUrl) return;
        selectScene(i);
        await audio.playSlice(project.masterNarrationUrl, sl.startSec, sl.endSec);
      });
    });
  }

  async function autoDetectNarrationPauses() {
    if (!project.masterNarrationUrl) { toast('Upload full narration audio first.'); return; }
    toast('Detecting natural pauses for scenes...');
    const count = Math.max(1, project.scenes.length);
    try {
      if (!serverlessMode && !String(project.masterNarrationUrl).startsWith('blob:')) {
        const r = await fetch('/api/split-narration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'detect', audioUrl: project.masterNarrationUrl, count })
        });
        const d = await r.json();
        if (!d.success) throw new Error(d.message || 'Detection failed');
        project.masterNarrationDur = d.totalDurationSec || project.masterNarrationDur;
        project.narrationSlices = d.suggestedSegments || [];
      } else {
        const res = await audio.detectSilencesClient(project.masterNarrationUrl, count);
        project.masterNarrationDur = res.totalDurationSec || project.masterNarrationDur;
        project.narrationSlices = res.segments || [];
      }
      saveProject();
      renderNarrationPanel();
      toast(`Proposed ${project.narrationSlices.length} pause-aligned scene slices!`);
    } catch (err) {
      toast('Pause detect error: ' + err.message, 4500);
    }
  }

  document.getElementById('upload_master_narration')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    toast('Uploading full narration...');
    try {
      if (serverlessMode) {
        const bk = `nar_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await idbPutBlob(bk, file);
        const url = URL.createObjectURL(file);
        project.masterNarrationUrl = url;
        project.masterNarrationBlobKey = bk;
        project.masterNarrationName = file.name;
        project.masterNarrationDur = await probeAudioDurationClient(url);
      } else {
        const fd = new FormData();
        fd.append('audio', file);
        fd.append('kind', 'narration');
        const r = await fetch('/api/upload-raw-audio', { method: 'POST', body: fd });
        const d = await r.json();
        if (!d.success || !d.files?.[0]) throw new Error(d.message || 'Upload failed');
        const f = d.files[0];
        project.masterNarrationUrl = f.url;
        project.masterNarrationName = f.name || file.name;
        project.masterNarrationDur = f.durationSec || await probeAudioDurationClient(f.url);
      }
      project.narrationSlices = [];
      saveProject();
      await autoDetectNarrationPauses();
      switchSidebarTab('narration');
    } catch (err) {
      toast('Narration upload error: ' + err.message, 4500);
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('btn_clear_master_narration')?.addEventListener('click', () => {
    project.masterNarrationUrl = '';
    project.masterNarrationBlobKey = '';
    project.masterNarrationName = '';
    project.masterNarrationDur = 0;
    project.parallelNarration = false;
    project.narrationSlices = [];
    saveProject();
    renderNarrationPanel();
    renderSceneCards();
  });

  document.getElementById('parallel_narration_chk')?.addEventListener('change', (e) => {
    project.parallelNarration = Boolean(e.target.checked);
    saveProject();
    renderSceneCards();
    toast(project.parallelNarration
      ? 'Parallel Continuous Narration ON: full voice runs continuously while images & clips animate smoothly!'
      : 'Parallel Narration OFF: scenes play their individual voice/slices.');
  });

  document.getElementById('btn_split_pauses')?.addEventListener('click', autoDetectNarrationPauses);

  document.getElementById('btn_split_even')?.addEventListener('click', () => {
    const dur = Number(project.masterNarrationDur) || 0;
    if (!dur) { toast('Upload narration audio first.'); return; }
    const n = project.scenes.length;
    project.narrationSlices = project.scenes.map((_, i) => ({
      startSec: Number(((dur * i) / n).toFixed(2)),
      endSec: Number(((dur * (i + 1)) / n).toFixed(2))
    }));
    saveProject();
    renderNarrationPanel();
    toast('Split narration evenly across all scenes!');
  });

  document.getElementById('btn_split_scene_durs')?.addEventListener('click', () => {
    const dur = Number(project.masterNarrationDur) || 0;
    if (!dur) { toast('Upload narration audio first.'); return; }
    let cursor = 0;
    const rawDurs = project.scenes.map((sc) => computeSceneTimeline(sc).totalSceneSec);
    const sumDurs = rawDurs.reduce((a, b) => a + b, 0) || 1;
    const scale = dur / sumDurs;
    project.narrationSlices = project.scenes.map((_, i) => {
      const startSec = Number(cursor.toFixed(2));
      cursor = i === project.scenes.length - 1 ? dur : Math.min(dur, cursor + rawDurs[i] * scale);
      return { startSec, endSec: Number(Math.max(startSec + 0.1, cursor).toFixed(2)) };
    });
    saveProject();
    renderNarrationPanel();
    toast('Matched narration slices to your scene durations!');
  });

  document.getElementById('btn_fit_scenes_to_narration')?.addEventListener('click', () => {
    const narDur = Number(project.masterNarrationDur) || 0;
    if (!narDur) { toast('Upload narration audio first.'); return; }
    let fixedClipsDur = 0;
    const imgIndices = [];
    project.scenes.forEach((sc, i) => {
      const isClip = sc.mediaType === 'video' || isVideoUrl(sc.imageUrl);
      if (isClip) {
        const spd = (!sc.clipSpeed || sc.clipSpeed === 'auto') ? 1.0 : Math.max(0.35, Math.min(2.0, Number(sc.clipSpeed) || 1.0));
        fixedClipsDur += (Number(sc.clipDur) > 0 ? Number(sc.clipDur) / spd : 3.0);
      } else {
        imgIndices.push(i);
      }
    });
    if (!imgIndices.length) {
      toast('All scenes are video clips — adjust clip speed multipliers directly on each clip!');
      return;
    }
    const remAudio = Math.max(imgIndices.length * 1.0, narDur - fixedClipsDur);
    const perImg = Number((remAudio / imgIndices.length).toFixed(1));
    imgIndices.forEach((idx) => {
      project.scenes[idx].holdSec = Math.max(1.0, perImg);
    });
    saveProject();
    renderSceneCards();
    toast(`Set ${imgIndices.length} image scene(s) to ${perImg}s each to match narration (${narDur.toFixed(1)}s)!`);
  });

  document.getElementById('btn_apply_narration_splits')?.addEventListener('click', async () => {
    if (!project.masterNarrationUrl) { toast('Upload full narration audio first.'); return; }
    const slices = ensureNarrationSlicesCount();
    toast('Cutting clean narration audio slices per scene...');
    try {
      let cutResults = [];
      if (!serverlessMode && !String(project.masterNarrationUrl).startsWith('blob:')) {
        const r = await fetch('/api/split-narration', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'split',
            audioUrl: project.masterNarrationUrl,
            count: project.scenes.length,
            segments: slices
          })
        });
        const d = await r.json();
        if (!d.success || !Array.isArray(d.slices)) throw new Error(d.message || 'Split failed');
        cutResults = d.slices;
      } else {
        for (let i = 0; i < slices.length; i++) {
          const sl = slices[i];
          const wavBlob = await audio.sliceBufferToWavBlob(project.masterNarrationUrl, sl.startSec, sl.endSec);
          const bk = `narslice_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`;
          await idbPutBlob(bk, wavBlob);
          const url = URL.createObjectURL(wavBlob);
          cutResults.push({
            index: i,
            startSec: sl.startSec,
            endSec: sl.endSec,
            durationSec: Number((sl.endSec - sl.startSec).toFixed(2)),
            url,
            blobKey: bk
          });
        }
      }

      cutResults.forEach((res, idx) => {
        const sc = project.scenes[idx];
        if (!sc) return;
        const ln = sc.lines[0];
        ln.isMic = false;
        ln.isCustomVoice = true;
        ln.playSampleDirectly = true;
        ln.customVoiceId = `nar_slice_${idx + 1}`;
        ln.customVoiceName = `Narration ${res.startSec}s–${res.endSec}s`;
        ln.customVoiceBlobKey = res.blobKey || '';
        ln.sampleAudioUrl = res.url;
        ln.audioUrl = res.url;
        ln.dur = res.durationSec || Number((res.endSec - res.startSec).toFixed(2));
        if (!ln.speakerLabel) ln.speakerLabel = 'Narrator';
      });
      project.parallelNarration = false;
      saveProject();
      renderSceneCards();
      toast(`Attached ${cutResults.length} exact narration slices to your scenes!`);
    } catch (err) {
      toast('Split error: ' + err.message, 4500);
    }
  });

  const settingsModal = document.getElementById('settings_modal');
  document.getElementById('btn_eleven_key_modal')?.addEventListener('click', () => {
    if (settingsModal) settingsModal.style.display = 'flex';
  });
  document.getElementById('btn_close_settings')?.addEventListener('click', () => {
    if (settingsModal) settingsModal.style.display = 'none';
  });
  settingsModal?.addEventListener('click', (e) => {
    if (e.target === settingsModal) settingsModal.style.display = 'none';
  });

  document.getElementById('btn_save_gemini_key')?.addEventListener('click', () => {
    const key = String(document.getElementById('gemini_api_key')?.value || '').trim();
    project.geminiKey = key;
    (project.scenes || []).forEach((sc) => {
      const ln = sc.lines?.[0];
      if (ln && !ln.isMic && !ln.isCustomVoice && (ln.presetId === 'm-suhail' || String(ln.presetId || '').startsWith('g-'))) {
        ln.audioUrl = null;
        ln.dur = null;
      }
    });
    saveProject();
    if (settingsModal) settingsModal.style.display = 'none';
    toast(key ? 'Google AI Studio key saved! Google AI & Suhail voices ready.' : 'Cleared Google AI Studio key (using built-in neural fallback).');
  });

  document.getElementById('btn_import_elevenlabs')?.addEventListener('click', async () => {
    const key = String(document.getElementById('elevenlabs_api_key')?.value || project?.elevenLabsKey || '').trim();
    if (!key) { toast('Paste your ElevenLabs API key first.'); return; }
    project.elevenLabsKey = key;
    saveProject();
    toast('Importing your ElevenLabs voices...');
    try {
      const r = await fetch('/api/elevenlabs/voices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key })
      });
      const d = await r.json();
      if (!d.success) throw new Error(d.message || 'Import failed');
      let addedCount = 0;
      (d.voices || []).forEach((v) => {
        if ((voiceLibrary.character || []).some((x) => x.elevenLabsVoiceId === v.elevenLabsVoiceId)) return;
        voiceLibrary.character.push({
          id: v.id,
          name: `${v.name} (ElevenLabs)`,
          originalName: `${v.name}.mp3`,
          url: v.previewUrl || '',
          elevenLabsVoiceId: v.elevenLabsVoiceId,
          durationSec: 0,
          createdAt: Date.now()
        });
        addedCount++;
      });
      saveVoiceLibrary();
      renderVoiceLibrary();
      renderSceneCards();
      if (settingsModal) settingsModal.style.display = 'none';
      toast(`Imported ${addedCount} ElevenLabs voice(s)! Apply to any scene to speak original ElevenLabs voice.`);
    } catch (err) {
      toast('ElevenLabs import failed: ' + err.message, 5000);
    }
  });

  // Left Sidebar: Record & Convert Reusable Cartoon Voice Sample
  document.getElementById('btn_lib_record')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn_lib_record');
    if (libActiveRec) {
      libActiveRec.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const rec = new MediaRecorder(stream);
      libActiveRec = rec;
      if (btn) {
        btn.textContent = '⏹ Stop Sample';
        btn.classList.replace('el-btn-amber', 'el-btn-danger');
      }
      rec.ondataavailable = (ev) => { if (ev.data?.size > 0) chunks.push(ev.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        libActiveRec = null;
        if (btn) {
          btn.textContent = '🎤 Record Voice';
          btn.classList.replace('el-btn-danger', 'el-btn-amber');
        }
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        if (blob.size <= 200) return;

        const styleSel = document.getElementById('lib_rec_style')?.value || 'cartoon-kid';
        const lblInput = document.getElementById('char_lib_label');
        const styleObj = (micStyles || DEFAULT_MIC_STYLES).find((s) => s.id === styleSel);
        const voiceName = String(lblInput?.value || '').trim()
          || (styleObj ? styleObj.label.replace(/^[^\w]+/, '').trim() : 'My Cartoon Voice');
        toast(`Converting voice sample (${styleSel})...`);

        let convertedUrl = '';
        let voiceProfile = null;
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'sample.webm');
          fd.append('style', styleSel);
          const r = await fetch('/api/convert-voice', { method: 'POST', body: fd });
          const d = await r.json();
          if (d.success && d.audioUrl) {
            convertedUrl = d.audioUrl;
            voiceProfile = d.voiceProfile || null;
          }
        } catch (_) {}

        let bk = '';
        if (!convertedUrl) {
          bk = `charlib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          await idbPutBlob(bk, blob);
          convertedUrl = URL.createObjectURL(blob);
        }
        const dur = await probeAudioDurationClient(convertedUrl);
        voiceLibrary.character.push({
          id: `charlib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: voiceName,
          originalName: voiceName + '.mp3',
          url: convertedUrl,
          blobKey: bk,
          voiceProfile,
          durationSec: dur,
          createdAt: Date.now()
        });
        if (lblInput) lblInput.value = '';
        saveVoiceLibrary();
        renderVoiceLibrary();
        renderSceneCards();
        toast(`Saved "${voiceName}" — click "Scene N" or "All" to speak dialogues in this voice!`);
      };
      rec.start();
      toast('Recording voice sample... Speak naturally for 3-5 seconds and click Stop.');
    } catch (err) {
      libActiveRec = null;
      toast('Microphone error: ' + err.message, 4000);
    }
  });

  document.getElementById('btn_play_scene').addEventListener('click', () => {
    if (readyTabActive && readyVideoPreviewUrl) {
      toggleReadyVideoPreview();
      return;
    }
    playRange(selectedSceneIdx, selectedSceneIdx);
  });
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

  document.getElementById('upload_bg_lib')?.addEventListener('change', async (e) => {
    try {
      await uploadToVoiceLibrary('background', e.target.files);
    } catch (err) {
      toast('Background upload failed: ' + err.message, 5000);
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('upload_char_lib')?.addEventListener('change', async (e) => {
    try {
      const lblInput = document.getElementById('char_lib_label');
      const labelOverride = String(lblInput?.value || '').trim();
      await uploadToVoiceLibrary('character', e.target.files, labelOverride);
      if (lblInput) lblInput.value = '';
    } catch (err) {
      toast('Character voice upload failed: ' + err.message, 5000);
    } finally {
      e.target.value = '';
    }
  });

  // Boot cleanly
  fetch('/api/voices')
    .then((r) => r.json())
    .then(async (d) => {
      voices = d.voices || [];
      micStyles = Array.isArray(d.micStyles) && d.micStyles.length ? d.micStyles : [...DEFAULT_MIC_STYLES];
      const libStyleSel = document.getElementById('lib_rec_style');
      if (libStyleSel) {
        libStyleSel.innerHTML = micStyles.map((s) => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join('');
      }
      serverlessMode = Boolean(d.serverlessMode);
      const readyNoteEl = document.getElementById('ready_serverless_note');
      if (readyNoteEl) readyNoteEl.style.display = serverlessMode ? 'block' : 'none';
      loadVoiceLibraryFromStorage();
      let restored = null;
      try { restored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (_) {}
      project = restored && restored.scenes?.length ? restored : emptyProject();
      if (!project.watermark) project.watermark = emptyProject().watermark;
      if (!project.zoomMode || project.zoomMode === 'wide') project.zoomMode = 'normal';
      if (project.musicVolume == null || (!project.bgVolV3 && project.musicVolume <= 0.65)) {
        project.musicVolume = 0.80;
      }
      if (!project.bgVolV3) {
        project.duckBgUnderSpeech = false;
      }
      project.bgVolV2 = true;
      project.bgVolV3 = true;
      delete project.characters;
      project.scenes = project.scenes.map((s) => normalizeScene(s));

      // Rehydrate blobs from IndexedDB for serverless/static reloads
      for (const bucket of [voiceLibrary.background, voiceLibrary.character]) {
        for (const item of bucket) {
          if (item.blobKey && (serverlessMode || !item.url || String(item.url).startsWith('blob:'))) {
            const b = await idbGetBlob(item.blobKey);
            if (b) item.url = URL.createObjectURL(b);
          }
        }
      }
      // Re-analyze any character sample that lacks a v3 voiceProfile (unless user set manual override)
      for (const item of (voiceLibrary.character || [])) {
        if ((!item.voiceProfile || item.voiceProfile.v !== 3) && (!item.regOverride || item.regOverride === 'auto') && !item.elevenLabsVoiceId && item.url) {
          try {
            let ad = null;
            if (!serverlessMode && !String(item.url).startsWith('blob:')) {
              const ar = await fetch('/api/analyze-voice', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ audioUrl: item.url })
              });
              ad = await ar.json();
            } else {
              const blobResp = await fetch(item.url);
              if (blobResp.ok) {
                const ab = await blobResp.blob();
                const afd = new FormData();
                afd.append('audio', ab, item.originalName || 'sample.mp3');
                const ar = await fetch('/api/analyze-voice', { method: 'POST', body: afd });
                ad = await ar.json();
              }
            }
            if (ad?.success && ad.voiceProfile) {
              item.voiceProfile = { ...ad.voiceProfile, v: 3 };
              saveVoiceLibrary();
            }
          } catch (_) {}
        }
      }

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
        if (project.masterNarrationBlobKey) {
          const nb = await idbGetBlob(project.masterNarrationBlobKey);
          if (nb) project.masterNarrationUrl = URL.createObjectURL(nb);
          else project.masterNarrationUrl = '';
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
          if (Array.isArray(sc.slides)) {
            for (const sl of sc.slides) {
              if (sl.blobKey) {
                const sb = await idbGetBlob(sl.blobKey);
                if (sb) {
                  const su = URL.createObjectURL(sb);
                  sl.imageUrl = su;
                  sl.originalUrl = su;
                  renderer.registerMediaType(su, 'image');
                }
              }
            }
            syncScenePrimaryFromSlides(sc);
          }
          if (sc.bgAudioBlobKey) {
            const bgb = await idbGetBlob(sc.bgAudioBlobKey);
            if (bgb) sc.bgAudioUrl = URL.createObjectURL(bgb);
          }
          const ln = sc.lines?.[0];
          if (ln?.isMic && ln.micBlobKey) {
            const mb = await idbGetBlob(ln.micBlobKey);
            if (mb) ln.audioUrl = URL.createObjectURL(mb);
          } else if (ln?.isCustomVoice && ln.customVoiceBlobKey) {
            const cb = await idbGetBlob(ln.customVoiceBlobKey);
            if (cb) ln.sampleAudioUrl = URL.createObjectURL(cb);
          }
        }
      }

      // Sync library references & profiles across restored scenes
      for (const sc of project.scenes) {
        if (String(sc.bgSound || '').startsWith('lib:')) {
          const bgItem = voiceLibrary.background.find((x) => x.id === sc.bgSound.slice(4));
          if (bgItem?.url) sc.bgAudioUrl = bgItem.url;
        }
        const ln = sc.lines?.[0];
        if (ln?.isCustomVoice && ln.customVoiceId) {
          const charItem = voiceLibrary.character.find((x) => x.id === ln.customVoiceId);
          if (charItem) {
            ln.sampleAudioUrl = charItem.url;
            ln.customVoice = {
              name: charItem.name,
              voiceProfile: charItem.voiceProfile || null,
              elevenLabsVoiceId: charItem.elevenLabsVoiceId || ''
            };
            if (ln.playSampleDirectly && charItem.url) ln.audioUrl = charItem.url;
            else if (!isValidVoiceAudio(ln)) { ln.audioUrl = null; ln.dur = null; }
          }
        }
      }

      const bootUrls = collectMediaUrlsFromScenes(project.scenes, project.watermark.logoUrl);
      await renderer.preloadUrls(bootUrls);
      if (project.customMusicUrl) audio.setCustomMusic(project.customMusicUrl).catch(() => {});

      syncTopInputsFromProject();
      renderVoiceLibrary();
      renderSceneCards();
      selectScene(0);
      if (!serverlessMode) cleanUncleanedScenes();
      requestAnimationFrame(renderLoop);
    });
})();
