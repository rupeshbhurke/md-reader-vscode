/* ═══════════════════════════════════════════════════════════════════════════
   MD Reader — reader.js
   Webview-side script. Receives messages from the extension host and drives:
   - Content rendering
   - Theme / config application via CSS variables
   - TOC floating overlay (build, open/close, scroll highlight)
   - Reading progress bar
   - Copy-to-clipboard for code blocks
   - Scroll sync (two-way: editor ↔ reader)
   ═══════════════════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  const vscode = acquireVsCodeApi();

  // ── Element refs ────────────────────────────────────────────────────────────
  const progressBar   = document.getElementById('progress-bar');
  const tocOverlay    = document.getElementById('toc-overlay');
  const tocBackdrop   = document.getElementById('toc-backdrop');
  const tocList       = document.getElementById('toc-list');
  const tocClose      = document.getElementById('toc-close');
  const readerContent = document.getElementById('reader-content');
  const readerMain    = document.getElementById('reader-main');

  const findInput  = document.getElementById('find-input');
  const findCount  = document.getElementById('find-count');
  const findNext   = document.getElementById('find-next');
  const findPrev   = document.getElementById('find-prev');
  const findCase   = document.getElementById('find-case');
  const findClose  = document.getElementById('find-close');

  const shortcutsOverlay  = document.getElementById('shortcuts-overlay');
  const shortcutsBackdrop = document.getElementById('shortcuts-backdrop');

  const lightbox      = document.getElementById('image-lightbox');
  const lightboxImg    = document.getElementById('lightbox-img');
  const lightboxClose  = document.getElementById('lightbox-close');

  const readingMeta = document.getElementById('reading-meta');

  // ── State ───────────────────────────────────────────────────────────────────
  let tocOpen = false;
  let currentConfig = {};
  let themeTokens = [];          // [{key,label,group,vars}] - sent by the host with each 'update'
  let layouts = {};              // layouts: {id: {label, vars:{--css-var: value}}} - sent with each 'update'
  let starters = {};             // starter themes shipped in themes/ {id: {label,base,colors}} - same
  let currentFileName = '';
  let currentWordCount = 0;
  let headingElements = [];

  // ── Scroll sync state ────────────────────────────────────────────────────────
  let scrollSyncEnabled  = false;
  let isReceivingScroll  = false;   // true while we're programmatically scrolling
  let receiveScrollTimer = null;    // clears the flag after animation settles
  let sendScrollTimer    = null;    // debounce outbound scroll messages

  // ── Find-in-document state ──────────────────────────────────────────────────
  const highlightsSupported = typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight !== 'undefined';
  const matchHighlight  = highlightsSupported ? new Highlight() : null;
  const activeHighlight = highlightsSupported ? new Highlight() : null;
  if (highlightsSupported) {
    CSS.highlights.set('md-find-match', matchHighlight);
    CSS.highlights.set('md-find-active', activeHighlight);
  }
  let findMatches       = [];   // Range[]
  let findIndex         = -1;
  let findCaseSensitive = false;
  let findDebounceTimer = null;
  const FIND_MAX_MATCHES = 5000;

  // ── Mermaid state ────────────────────────────────────────────────────────────
  // mermaid.min.js (~3.5MB) is loaded lazily — only once, only when a
  // document actually contains a ```mermaid block.
  let mermaidReadyPromise = null;

  // ── Width map ───────────────────────────────────────────────────────────────
  const WIDTH_MAP = {
    narrow: '640px',
    medium: '760px',
    wide:   '960px',
    wider:  '1100px',
    ultra:  '1400px',
    full:   '100%',
  };

  // ── Message handler (from extension host) ───────────────────────────────────
  window.addEventListener('message', (event) => {
    const msg = event.data;
    switch (msg.type) {
      case 'update':
        if (msg.starters) { starters = msg.starters; }
        if (msg.layouts) { layouts = msg.layouts; }
        if (msg.themeTokens) { themeTokens = msg.themeTokens; buildThemeEditorRows(); }
        currentConfig = msg.config || {};
        currentFileName = msg.fileName || '';
        currentWordCount = msg.wordCount || 0;
        applyConfig(currentConfig);
        renderContent(msg.html, msg.toc);
        updateReadingMeta();
        if (msg.hasMermaid) { renderMermaidDiagrams(); }
        break;
      case 'config':
        currentConfig = msg.config || {};
        applyConfig(currentConfig);
        updateReadingMeta();
        break;
      case 'toggleTOC':
        toggleTOC();
        break;
      case 'toggleSettings':
        toggleSettings();
        break;
      case 'find':
        openFindBar();
        break;
      case 'toggleShortcuts':
        toggleShortcutsHelp();
        break;
      case 'print':
        // Triggered by the mdReader.exportPdf command. Any open overlay
        // would otherwise show up on the printed page/PDF too.
        closeFindBar();
        closeShortcutsHelp();
        closeLightbox();
        document.body.classList.remove('settings-open');
        if (tocOpen) { closeTOC(); }
        window.print();
        break;
      case 'scrollTo':
        // Extension host is driving the scroll — suppress echo-back
        isReceivingScroll = true;
        clearTimeout(receiveScrollTimer);
        {
          const docHeight = Math.max(1,
            document.body.scrollHeight - window.innerHeight ||
            readerMain.scrollHeight - readerMain.clientHeight
          );
          const targetY = msg.percentage * docHeight;
          window.scrollTo({ top: targetY, behavior: 'smooth' });
          // Keep flag set long enough for the smooth scroll to finish
          receiveScrollTimer = setTimeout(() => { isReceivingScroll = false; }, 400);
        }
        break;
    }
  });

  // ── Apply config as CSS variables ───────────────────────────────────────────
  function applyConfig(cfg) {
    const root = document.documentElement;

    // Scroll sync flag
    scrollSyncEnabled = !!cfg.scrollSync;

    // Theme (built-in, or a custom theme = base theme + colour overrides)
    rebuildThemeOptions(cfg);
    applyTheme(cfg);
    rebuildLayoutOptions();
    applyLayout(cfg);

    // Typography
    if (cfg.fontFamily) {
      root.style.setProperty('--reader-font', cfg.fontFamily);
    }
    if (cfg.fontSize) {
      root.style.setProperty('--reader-font-size', cfg.fontSize + 'px');
    }
    if (cfg.lineHeight) {
      root.style.setProperty('--reader-line-height', String(cfg.lineHeight));
    }

    // Reading width
    const widthKey = cfg.readingWidth || 'medium';
    root.style.setProperty('--reader-max-width', WIDTH_MAP[widthKey] || '760px');
    // In full mode, collapse side padding so content truly spans the window
    if (readerMain) {
      readerMain.style.paddingLeft  = widthKey === 'full' ? '16px' : '32px';
      readerMain.style.paddingRight = widthKey === 'full' ? '16px' : '32px';
    }

    // Blue light filter (Eye Care)
    if (typeof cfg.blueLightFilter === 'number' && cfg.blueLightFilter > 0) {
      document.body.style.setProperty('--eye-care-opacity', (cfg.blueLightFilter / 100).toString());
      document.body.classList.add('blue-light-filter');
    } else {
      document.body.style.removeProperty('--eye-care-opacity');
      document.body.classList.remove('blue-light-filter');
    }

    syncSettingsUI(cfg);
  }

  // ── Themes (built-in + user-created) ────────────────────────────────────────
  // A custom theme is `base` (a built-in data-theme) plus inline CSS variable
  // overrides on <html> for just the tokens the user changed.

  let appliedThemeVars = [];
  // Editor working state. `dirty` = unsaved edits being live-previewed; while
  // dirty, config broadcasts (e.g. dragging the font slider) must not wipe them.
  // `from` = starter id this theme tweaks: `colors` then holds only the changes.
  const editor = { id: null, label: '', base: 'light', colors: {}, from: null, dirty: false };

  // A tweaked starter's effective colours: the starter's, with the changes on top.
  function effectiveColors(from, colors) {
    const parent = from && starters[from];
    return parent ? Object.assign({}, parent.colors, colors) : colors;
  }

  // The definition behind a `custom:<id>` (user's, from settings) or
  // `starter:<id>` (a theme file bundled with the extension) theme value; null for built-ins.
  function customThemeFor(cfg) {
    const t = (cfg && cfg.theme) || '';
    let kind, id, theme;
    if (t.indexOf('custom:') === 0) {
      kind = 'custom'; id = t.slice(7);
      theme = cfg.customThemes && cfg.customThemes[id];
    } else if (t.indexOf('starter:') === 0) {
      kind = 'starter'; id = t.slice(8);   // 'starter:'.length
      theme = starters[id];
    } else {
      return null;
    }
    if (!theme) { return null; }
    // `own` is what is stored; `theme` is what renders (a tweaked starter merged over its starter).
    const parent = theme.from && starters[theme.from];
    const resolved = parent ? Object.assign({}, theme, { base: parent.base, colors: effectiveColors(theme.from, theme.colors) }) : theme;
    return { id: id, theme: resolved, own: theme, kind: kind };
  }

  function setThemeVars(colors) {
    const root = document.documentElement;
    appliedThemeVars.forEach(function (v) { root.style.removeProperty(v); });
    appliedThemeVars = [];
    themeTokens.forEach(function (t) {
      const val = colors[t.key];
      if (!val) { return; }
      t.vars.forEach(function (v) { root.style.setProperty(v, val); appliedThemeVars.push(v); });
    });
  }

  function applyTheme(cfg) {
    const root = document.documentElement;
    const custom = customThemeFor(cfg);
    if (editor.dirty) {
      root.setAttribute('data-theme', editor.base);
      setThemeVars(effectiveColors(editor.from, editor.colors));
    } else {
      root.setAttribute('data-theme', custom ? custom.theme.base : (cfg.theme || 'auto'));
      setThemeVars(custom ? custom.theme.colors || {} : {});
      loadEditorFrom(cfg, custom);
    }
    applyCodeTheme(cfg);
    updateEditorButtons();
  }

  // Syntax palette (mdReader.codeTheme). A light palette on a dark code block
  // (or the reverse) is unreadable, so on a polarity mismatch against the
  // effective code-block colour fall back to the matching GitHub palette.
  // A theme that sets its own syntax colours overrides the palette regardless.
  const CODE_THEMES = ['github-dark', 'github-light', 'monokai', 'atom-one-dark', 'vs2015'];

  function hexLuminance(hex) {
    const h = hex.slice(1);
    const c = [0, 2, 4].map(function (i) {
      const v = parseInt(h.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  function applyCodeTheme(cfg) {
    const root = document.documentElement;
    let name = CODE_THEMES.indexOf(cfg.codeTheme) >= 0 ? cfg.codeTheme : 'github-dark';
    root.setAttribute('data-code-theme', name);
    const preBg = readVar('--pre-bg');
    if (!preBg) { return; }
    const lum = hexLuminance(toHex(preBg));
    if (name === 'github-light' && lum < 0.35) { name = 'github-dark'; }
    else if (name !== 'github-light' && lum > 0.6) { name = 'github-light'; }
    root.setAttribute('data-code-theme', name);
  }

  // Layout = heading/paragraph typography, independent of the colour theme.
  // The selected layout's CSS variables are set inline on <html>; switching
  // layouts first removes the previous layout's variables so nothing lingers.
  let appliedLayoutVars = [];

  function applyLayout(cfg) {
    const root = document.documentElement;
    appliedLayoutVars.forEach(function (v) { root.style.removeProperty(v); });
    appliedLayoutVars = [];
    const layout = layouts[cfg.layout] || layouts.standard;
    if (!layout) { return; }
    Object.keys(layout.vars).forEach(function (v) {
      root.style.setProperty(v, layout.vars[v]);
      appliedLayoutVars.push(v);
    });
  }

  function rebuildLayoutOptions() {
    const sel = document.getElementById('set-layout');
    if (!sel) { return; }
    const ids = Object.keys(layouts).sort(function (a, b) {
      if (a === 'standard') { return -1; }
      if (b === 'standard') { return 1; }
      return layouts[a].label.localeCompare(layouts[b].label);
    });
    const signature = ids.join(',');
    if (sel.dataset.sig === signature) { return; }
    sel.dataset.sig = signature;
    while (sel.firstChild) { sel.removeChild(sel.firstChild); }
    ids.forEach(function (id) {
      const o = document.createElement('option');
      o.value = id;
      o.textContent = layouts[id].label;
      sel.appendChild(o);
    });
  }

  function rebuildThemeOptions(cfg) {
    const sel = document.getElementById('set-theme');
    if (!sel) { return; }
    const ids = Object.keys(cfg.customThemes || {});
    const starterIds = Object.keys(starters);
    const signature = ids.map(function (id) { return id + ':' + cfg.customThemes[id].label; }).join('|')
      + '#' + starterIds.map(function (id) { return id + ':' + (starters[id].category || ''); }).join(',');
    if (sel.dataset.sig === signature) { return; }
    sel.dataset.sig = signature;
    Array.prototype.slice.call(sel.querySelectorAll('optgroup')).forEach(function (g) { g.remove(); });
    const addGroup = function (title, prefix, defs, keys) {
      if (!keys.length) { return; }
      const group = document.createElement('optgroup');
      group.label = title;
      keys.forEach(function (id) {
        const o = document.createElement('option');
        o.value = prefix + id;
        o.textContent = defs[id].label;   // textContent: custom labels are user data
        group.appendChild(o);
      });
      sel.appendChild(group);
    };
    addGroup('My themes', 'custom:', cfg.customThemes || {}, ids);
    // Starter themes are grouped by their `category` (Light / Dark / Accessible ...) when
    // they have more than one; a single category (or none) stays one "Starter themes" group.
    const byCategory = {};
    starterIds.forEach(function (id) {
      const cat = starters[id].category || 'Other';
      (byCategory[cat] = byCategory[cat] || []).push(id);
    });
    const preferred = ['Light', 'Dark', 'Accessible'];
    const cats = Object.keys(byCategory).sort(function (a, b) {
      const ia = preferred.indexOf(a), ib = preferred.indexOf(b);
      if (ia !== -1 || ib !== -1) { return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib); }
      return a.localeCompare(b);
    });
    if (cats.length <= 1) {
      addGroup('Starter themes', 'starter:', starters, starterIds);
    } else {
      cats.forEach(function (cat) { addGroup('Starter \u2014 ' + cat, 'starter:', starters, byCategory[cat]); });
    }
  }

  function readVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // <input type=color> only takes #rrggbb; normalise whatever the CSS holds.
  let hexCtx = null;
  function toHex(value) {
    if (/^#[0-9a-f]{6}$/i.test(value)) { return value.toLowerCase(); }
    if (/^#[0-9a-f]{3,4}$/i.test(value)) {
      return '#' + value.slice(1, 4).split('').map(function (c) { return c + c; }).join('').toLowerCase();
    }
    if (/^#[0-9a-f]{8}$/i.test(value)) { return value.slice(0, 7).toLowerCase(); }
    hexCtx = hexCtx || document.createElement('canvas').getContext('2d');
    hexCtx.fillStyle = '#000';
    hexCtx.fillStyle = value;
    const out = hexCtx.fillStyle;
    if (/^#[0-9a-f]{6}$/i.test(out)) { return out.toLowerCase(); }
    const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(out);
    return m ? '#' + [m[1], m[2], m[3]].map(function (n) { return ('0' + Number(n).toString(16)).slice(-2); }).join('') : '#000000';
  }

  function buildThemeEditorRows() {
    const host = document.getElementById('te-colors');
    if (!host || host.dataset.built) { return; }
    host.dataset.built = '1';
    let lastGroup = '';
    themeTokens.forEach(function (t) {
      if (t.group !== lastGroup) {
        lastGroup = t.group;
        const h = document.createElement('div');
        h.className = 'te-group';
        h.textContent = t.group;
        host.appendChild(h);
      }
      const row = document.createElement('div');
      row.className = 'te-row';
      row.dataset.key = t.key;
      const label = document.createElement('span');
      label.textContent = t.label;
      const input = document.createElement('input');
      input.type = 'color';
      input.setAttribute('aria-label', t.label);
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'te-reset';
      reset.textContent = '↺';
      reset.title = 'Use the base theme colour';
      row.appendChild(label); row.appendChild(input); row.appendChild(reset);
      host.appendChild(row);

      input.addEventListener('input', function () {
        editor.colors[t.key] = input.value;
        editor.dirty = true;
        applyTheme(currentConfig);
        refreshEditorRows();
      });
      reset.addEventListener('click', function () {
        delete editor.colors[t.key];
        editor.dirty = true;
        applyTheme(currentConfig);
        refreshEditorRows();
      });
    });
    setupEditorControls();
    if (currentConfig.theme) { applyTheme(currentConfig); }
  }

  // Show the colour each row currently renders as; ↺ only where overridden.
  function refreshEditorRows() {
    const host = document.getElementById('te-colors');
    if (!host) { return; }
    themeTokens.forEach(function (t) {
      const row = host.querySelector('.te-row[data-key="' + t.key + '"]');
      if (!row) { return; }
      const overridden = !!editor.colors[t.key];
      row.querySelector('input').value = toHex(editor.colors[t.key] || readVar(t.vars[0]) || '#000000');
      row.classList.toggle('te-overridden', overridden);
    });
  }

  // Load the editor from the persisted theme (not dirty).
  function loadEditorFrom(cfg, custom) {
    // A starter theme is read-only: the editor starts as an unsaved *tweak* of it
    // (no id, so Save creates a new theme and Delete/Export stay disabled). It
    // stores only the colours you change and keeps following the starter.
    const isUser = !!custom && custom.kind === 'custom';
    editor.id = isUser ? custom.id : null;
    editor.from = custom ? (isUser ? (custom.own.from && starters[custom.own.from] ? custom.own.from : null) : custom.id) : null;
    editor.label = custom ? (isUser ? custom.theme.label : (custom.theme.label + ' (tweaked)').slice(0, 40)) : '';
    editor.colors = custom ? Object.assign({}, isUser ? custom.own.colors : {}) : {};
    const t = (cfg.theme || 'auto');
    editor.base = custom ? custom.theme.base
      : (t === 'auto' ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t);
    const name = document.getElementById('te-name');
    const base = document.getElementById('te-base');
    if (name) { name.value = editor.label; }
    if (base) { base.value = editor.base; base.disabled = !!editor.from; }
    refreshEditorRows();
  }

  function updateEditorButtons() {
    const set = function (id, disabled) { const b = document.getElementById(id); if (b) { b.disabled = disabled; } };
    set('te-delete', !editor.id);
    set('te-export', !editor.id);
    set('te-revert', !editor.dirty);
  }

  function setupEditorControls() {
    const name = document.getElementById('te-name');
    const base = document.getElementById('te-base');
    const byId = function (id) { return document.getElementById(id); };
    if (!name || name.dataset.wired) { return; }
    name.dataset.wired = '1';

    name.addEventListener('input', function () { editor.label = name.value; });
    base.addEventListener('change', function () {
      editor.base = base.value;
      editor.dirty = true;
      applyTheme(currentConfig);
      refreshEditorRows();
    });
    const save = function (asNew) {
      if (!name.value.trim()) { name.focus(); return; }
      vscode.postMessage({
        type: 'saveTheme',
        id: asNew ? undefined : (editor.id || undefined),
        label: name.value,
        base: base.value,
        from: editor.from || undefined,
        colors: editor.colors
      });
      // The host saves + selects the theme, then broadcasts config; clearing
      // `dirty` lets that broadcast reload the editor from what was saved.
      editor.dirty = false;
    };
    byId('te-save').addEventListener('click', function () { save(false); });
    byId('te-save-new').addEventListener('click', function () { save(true); });
    byId('te-revert').addEventListener('click', function () {
      editor.dirty = false;
      applyTheme(currentConfig);
    });
    byId('te-delete').addEventListener('click', function () {
      if (editor.id) { vscode.postMessage({ type: 'deleteTheme', id: editor.id }); }
    });
    byId('te-export').addEventListener('click', function () {
      if (editor.id) { vscode.postMessage({ type: 'themeCommand', id: 'exportTheme', themeId: editor.id }); }
    });
    byId('te-export-all').addEventListener('click', function () {
      vscode.postMessage({ type: 'themeCommand', id: 'exportThemes' });
    });
    byId('te-import').addEventListener('click', function () {
      vscode.postMessage({ type: 'themeCommand', id: 'importThemes' });
    });
    byId('te-add-starters').addEventListener('click', function () {
      vscode.postMessage({ type: 'themeCommand', id: 'addStarterThemes' });
    });
  }

  // ── Settings UI ─────────────────────────────────────────────────────────────
  
  const settingsDrawer = document.getElementById('settings-drawer');
  const settingsBackdrop = document.getElementById('settings-backdrop');
  
  function toggleSettings() {
    document.body.classList.toggle('settings-open');
  }

  function setupSettingsUI() {
    if (!settingsDrawer) return;

    // Close button & backdrop
    document.getElementById('settings-close')?.addEventListener('click', toggleSettings);
    settingsBackdrop?.addEventListener('click', toggleSettings);

    // Controls
    const ctrls = {
      theme: document.getElementById('set-theme'),
      layout: document.getElementById('set-layout'),
      fontFamily: document.getElementById('set-font'),
      fontSize: document.getElementById('set-size'),
      lineHeight: document.getElementById('set-lineheight'),
      readingWidth: document.getElementById('set-width'),
      blueLightFilter: document.getElementById('set-eyecare'),
      scrollSync: document.getElementById('set-scrollsync')
    };

    // Value displays
    const displays = {
      fontSize: document.getElementById('val-size'),
      lineHeight: document.getElementById('val-lineheight'),
      blueLightFilter: document.getElementById('val-eyecare')
    };

    function bind(key, ctrl, type = 'change', isCheckbox = false) {
      if (!ctrl) return;
      ctrl.addEventListener(type, (e) => {
        // Range sliders must always yield a number, on both the 'input' and 'change'
        // events: a string would be saved to settings as-is, then fail the
        // typeof checks in applyConfig and make the change revert on release.
        const val = isCheckbox ? e.target.checked : (ctrl.type === 'range' ? parseFloat(e.target.value) : e.target.value);
        
        // Immediate local feedback
        if (key === 'fontSize') {
          displays.fontSize.textContent = val + 'px';
          document.documentElement.style.setProperty('--reader-font-size', val + 'px');
        } else if (key === 'lineHeight') {
          displays.lineHeight.textContent = val.toFixed(2);
          document.documentElement.style.setProperty('--reader-line-height', val);
        } else if (key === 'blueLightFilter') {
          displays.blueLightFilter.textContent = val + '%';
          if (val > 0) {
            document.body.style.setProperty('--eye-care-opacity', val / 100);
            document.body.classList.add('blue-light-filter');
          } else {
            document.body.style.removeProperty('--eye-care-opacity');
            document.body.classList.remove('blue-light-filter');
          }
        } else if (key === 'layout') {
          currentConfig.layout = val;
          applyLayout(currentConfig);
        } else if (key === 'theme') {
          // Picking another theme discards unsaved editor changes.
          editor.dirty = false;
          currentConfig.theme = val;
          applyTheme(currentConfig);
        } else if (key === 'fontFamily') {
          document.documentElement.style.setProperty('--reader-font', val);
        } else if (key === 'readingWidth') {
          document.documentElement.style.setProperty('--reader-max-width', WIDTH_MAP[val] || '760px');
          if (readerMain) {
            readerMain.style.paddingLeft = val === 'full' ? '16px' : '32px';
            readerMain.style.paddingRight = val === 'full' ? '16px' : '32px';
          }
        } else if (key === 'scrollSync') {
          scrollSyncEnabled = val;
        }

        // Only send to extension host on change (not on every pixel of input slider drag)
        if (type === 'change') {
          vscode.postMessage({ type: 'updateSetting', key, value: val });
        }
      });
      
      // For range sliders, also bind input for real-time visual feedback before mouse up
      if (type === 'change' && ctrl.type === 'range') {
        bind(key, ctrl, 'input', false);
      }
    }

    bind('theme', ctrls.theme);
    bind('layout', ctrls.layout);
    bind('fontFamily', ctrls.fontFamily);
    bind('fontSize', ctrls.fontSize);
    bind('lineHeight', ctrls.lineHeight);
    bind('readingWidth', ctrls.readingWidth);
    bind('blueLightFilter', ctrls.blueLightFilter);
    bind('scrollSync', ctrls.scrollSync, 'change', true);
  }

  function syncSettingsUI(cfg) {
    if (!settingsDrawer) return;
    
    const trySet = (id, val, displayId, displayFmt) => {
      const el = document.getElementById(id);
      if (el) {
        if (el.type === 'checkbox') el.checked = !!val;
        else el.value = val;
      }
      if (displayId && val !== undefined) {
        const dEl = document.getElementById(displayId);
        if (dEl) dEl.textContent = displayFmt(val);
      }
    };

    trySet('set-theme', cfg.theme || 'auto');
    trySet('set-layout', cfg.layout || 'standard');
    trySet('set-font', cfg.fontFamily);
    trySet('set-size', cfg.fontSize, 'val-size', v => v + 'px');
    trySet('set-lineheight', cfg.lineHeight, 'val-lineheight', v => v.toFixed(2));
    trySet('set-width', cfg.readingWidth || 'medium');
    trySet('set-eyecare', cfg.blueLightFilter || 0, 'val-eyecare', v => v + '%');
    trySet('set-scrollsync', cfg.scrollSync);
  }

  setupSettingsUI();


  // ── Render content ──────────────────────────────────────────────────────────
  function renderContent(html, toc) {
    // Capture scroll position as a percentage before the DOM is replaced —
    // innerHTML swaps reset scroll to 0, which would otherwise jerk the
    // reader back to the top on every save/refresh-triggered re-render.
    const prevRange = Math.max(1,
      (readerMain.scrollHeight || document.body.scrollHeight) -
      (readerMain.clientHeight || window.innerHeight)
    );
    const prevScrollPct = (readerMain.scrollTop || window.scrollY || 0) / prevRange;

    readerContent.classList.remove('loaded');
    readerContent.innerHTML = html;

    // Attach copy buttons
    attachCopyButtons();

    // Build TOC
    buildTOC(toc);

    // Cache heading elements for scroll highlight
    headingElements = Array.from(
      readerContent.querySelectorAll('h1[id], h2[id], h3[id]')
    );

    // Trigger fade-in
    requestAnimationFrame(() => {
      readerContent.classList.add('loaded');
    });

    // Restore scroll position (suppressing scroll-sync echo, same as an
    // extension-driven 'scrollTo' — this isn't the reader panel scrolling
    // in response to reading, so it shouldn't move the editor).
    isReceivingScroll = true;
    clearTimeout(receiveScrollTimer);
    requestAnimationFrame(() => {
      const newRange = Math.max(1,
        (readerMain.scrollHeight || document.body.scrollHeight) -
        (readerMain.clientHeight || window.innerHeight)
      );
      const targetTop = prevScrollPct * newRange;
      readerMain.scrollTop = targetTop;
      window.scrollTo(0, targetTop);
      receiveScrollTimer = setTimeout(() => { isReceivingScroll = false; }, 150);
    });

    // Reset progress bar
    updateProgressBar();
  }

  // ── Mermaid diagrams ─────────────────────────────────────────────────────────
  function ensureMermaidLoaded() {
    if (window.mermaid) { return Promise.resolve(); }
    if (mermaidReadyPromise) { return mermaidReadyPromise; }

    mermaidReadyPromise = new Promise((resolve, reject) => {
      const vendor = window.__mdReaderVendor;
      if (!vendor || !vendor.mermaidJsUri) {
        reject(new Error('mermaid vendor URI missing'));
        return;
      }
      const script = document.createElement('script');
      script.nonce = vendor.nonce;
      script.src = vendor.mermaidJsUri;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('failed to load mermaid.min.js'));
      document.head.appendChild(script);
    });

    return mermaidReadyPromise;
  }

  function mermaidThemeFor(cfg) {
    const custom = customThemeFor(cfg);
    const theme = custom ? custom.theme.base : ((cfg && cfg.theme) || 'auto');
    if (theme === 'dark') { return 'dark'; }
    if (theme === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'default';
  }

  function renderMermaidDiagrams() {
    ensureMermaidLoaded()
      .then(() => {
        window.mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: mermaidThemeFor(currentConfig),
        });
        // suppressErrors: a malformed diagram leaves its element in an error
        // state instead of throwing and aborting every other diagram on the
        // page — the escaped source is still visible underneath either way.
        return window.mermaid.run({ querySelector: '.mermaid', suppressErrors: true });
      })
      .catch((err) => {
        // Load/parse failure — the raw (escaped) diagram source is already
        // in the DOM as plain text, so the document still reads fine.
        console.error('MD Reader: mermaid render failed', err);
      });
  }

  // ── Copy buttons ────────────────────────────────────────────────────────────
  function attachCopyButtons() {
    readerContent.querySelectorAll('.copy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pre = btn.closest('.code-block').querySelector('pre code');
        if (!pre) { return; }

        navigator.clipboard.writeText(pre.innerText).then(() => {
          btn.textContent = '✓ Copied!';
          btn.classList.add('copied');
          setTimeout(() => {
            btn.innerHTML = `
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2"/>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
              </svg>
              Copy`;
            btn.classList.remove('copied');
          }, 2000);
        });
      });
    });
  }

  // ── Content interactions ────────────────────────────────────────────────────
  // One delegated listener on the stable #reader-content container, so it
  // keeps working across renderContent()'s innerHTML swaps without needing
  // to be re-attached on every render (unlike attachCopyButtons, which binds
  // to elements that get replaced).
  readerContent.addEventListener('click', (e) => {
    const anchorBtn = e.target.closest('.heading-anchor');
    if (anchorBtn) {
      e.preventDefault();
      const id = anchorBtn.dataset.copyAnchor;
      const link = currentFileName ? `${currentFileName}#${id}` : `#${id}`;
      navigator.clipboard.writeText(link).then(() => {
        anchorBtn.classList.add('copied');
        setTimeout(() => anchorBtn.classList.remove('copied'), 1200);
      });
      return;
    }

    const taskCheckbox = e.target.closest('input[type="checkbox"][data-task-index]');
    if (taskCheckbox) {
      const index = parseInt(taskCheckbox.dataset.taskIndex, 10);
      vscode.postMessage({ type: 'toggleTask', index, checked: taskCheckbox.checked });
      return;
    }

    const img = e.target.closest('.md-figure img');
    if (img) {
      openLightbox(img.src, img.alt);
      return;
    }

    const link = e.target.closest('a[href]');
    if (!link) { return; }
    const href = link.getAttribute('href');
    if (!href) { return; }

    if (href.startsWith('#')) {
      // Same-document anchor — resolve locally, no round trip needed.
      e.preventDefault();
      const target = document.getElementById(href.slice(1));
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    // Everything else (external URL, relative file) — the extension host
    // decides how to open it (openExternal / another reader panel /
    // vscode.open). See panelManager.ts openLink().
    e.preventDefault();
    vscode.postMessage({ type: 'openLink', href });
  });

  // ── Image lightbox ───────────────────────────────────────────────────────────
  let lightboxScale = 1;

  function openLightbox(src, alt) {
    if (!lightbox || !lightboxImg) { return; }
    lightboxImg.src = src;
    lightboxImg.alt = alt || '';
    lightboxScale = 1;
    lightboxImg.style.transform = 'scale(1)';
    document.body.classList.add('lightbox-open');
  }

  function closeLightbox() {
    if (!lightbox || !lightboxImg) { return; }
    document.body.classList.remove('lightbox-open');
    lightboxImg.removeAttribute('src');
  }

  lightboxClose?.addEventListener('click', closeLightbox);
  lightbox?.addEventListener('click', (e) => {
    if (e.target === lightbox) { closeLightbox(); }
  });
  lightbox?.addEventListener('wheel', (e) => {
    e.preventDefault();
    lightboxScale = Math.min(4, Math.max(1, lightboxScale + (e.deltaY < 0 ? 0.2 : -0.2)));
    lightboxImg.style.transform = `scale(${lightboxScale})`;
  }, { passive: false });

  // ── TOC ─────────────────────────────────────────────────────────────────────
  function buildTOC(toc) {
    if (!toc || toc.length === 0) {
      tocList.innerHTML = '<li style="padding:1rem;color:var(--text-muted);font-size:0.85em;">No headings found.</li>';
      return;
    }

    tocList.innerHTML = toc
      .map((entry) => `
        <li data-level="${entry.level}">
          <a href="#${entry.id}" data-id="${entry.id}">${escapeHtml(entry.text)}</a>
        </li>`)
      .join('');

    // Smooth-scroll on click
    tocList.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const target = document.getElementById(link.dataset.id);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          // Close TOC on small panels after navigation
          if (window.innerWidth < 640) { closeTOC(); }
        }
      });
    });
  }

  function toggleTOC() {
    tocOpen ? closeTOC() : openTOC();
  }

  function openTOC() {
    tocOpen = true;
    tocOverlay.classList.add('open');
    tocBackdrop.classList.add('visible');
  }

  function closeTOC() {
    tocOpen = false;
    tocOverlay.classList.remove('open');
    tocBackdrop.classList.remove('visible');
  }

  tocClose.addEventListener('click', closeTOC);
  tocBackdrop.addEventListener('click', closeTOC);

  // ── Find in document ─────────────────────────────────────────────────────────
  // Uses the CSS Custom Highlight API (no DOM mutation — code blocks, copy
  // buttons etc. are untouched). If unavailable, the find bar still opens but
  // matching silently no-ops (count stays 0/0) rather than throwing.
  function openFindBar() {
    document.body.classList.add('find-open');
    findInput.focus();
    findInput.select();
    if (findInput.value) { runFind(findInput.value); }
  }

  function closeFindBar() {
    document.body.classList.remove('find-open');
    clearFindHighlights();
    findMatches = [];
    findIndex = -1;
    updateFindCount();
  }

  function clearFindHighlights() {
    if (matchHighlight) { matchHighlight.clear(); }
    if (activeHighlight) { activeHighlight.clear(); }
  }

  function runFind(query) {
    clearFindHighlights();
    findMatches = [];
    findIndex = -1;

    if (!query || !highlightsSupported) {
      updateFindCount();
      return;
    }

    const needle = findCaseSensitive ? query : query.toLowerCase();
    const walker = document.createTreeWalker(readerContent, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent || parent.closest('script, style, .copy-btn, .code-header')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    let node;
    while ((node = walker.nextNode()) && findMatches.length < FIND_MAX_MATCHES) {
      const haystack = findCaseSensitive ? node.textContent : node.textContent.toLowerCase();
      let from = 0;
      let idx;
      while ((idx = haystack.indexOf(needle, from)) !== -1 && findMatches.length < FIND_MAX_MATCHES) {
        const range = new Range();
        range.setStart(node, idx);
        range.setEnd(node, idx + query.length);
        findMatches.push(range);
        matchHighlight.add(range);
        from = idx + query.length;
      }
    }

    updateFindCount();
    if (findMatches.length > 0) { goToMatch(0); }
  }

  function goToMatch(index) {
    if (findMatches.length === 0) { return; }
    if (activeHighlight) { activeHighlight.clear(); }

    findIndex = ((index % findMatches.length) + findMatches.length) % findMatches.length;
    const range = findMatches[findIndex];
    if (activeHighlight) { activeHighlight.add(range); }

    // Scrolling here can trigger the same scroll-sync echo as any other
    // programmatic scroll — suppress it the same way 'scrollTo' does.
    isReceivingScroll = true;
    clearTimeout(receiveScrollTimer);
    const container = range.startContainer;
    const el = container.nodeType === Node.TEXT_NODE ? container.parentElement : container;
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    receiveScrollTimer = setTimeout(() => { isReceivingScroll = false; }, 400);

    updateFindCount();
  }

  function updateFindCount() {
    findCount.textContent = findMatches.length > 0
      ? `${findIndex + 1}/${findMatches.length}`
      : '0/0';
  }

  findInput.addEventListener('input', () => {
    clearTimeout(findDebounceTimer);
    findDebounceTimer = setTimeout(() => runFind(findInput.value), 120);
  });

  findInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.shiftKey ? goToMatch(findIndex - 1) : goToMatch(findIndex + 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeFindBar();
    }
  });

  findNext.addEventListener('click', () => goToMatch(findIndex + 1));
  findPrev.addEventListener('click', () => goToMatch(findIndex - 1));
  findClose.addEventListener('click', closeFindBar);
  findCase.addEventListener('click', () => {
    findCaseSensitive = !findCaseSensitive;
    findCase.classList.toggle('active', findCaseSensitive);
    if (findInput.value) { runFind(findInput.value); }
  });

  // ── Keyboard shortcuts help overlay ─────────────────────────────────────────
  function toggleShortcutsHelp() {
    document.body.classList.toggle('shortcuts-open');
  }
  function closeShortcutsHelp() {
    document.body.classList.remove('shortcuts-open');
  }
  document.getElementById('shortcuts-close')?.addEventListener('click', closeShortcutsHelp);
  shortcutsBackdrop?.addEventListener('click', closeShortcutsHelp);

  // ── Scroll: progress bar + TOC highlight + sync ─────────────────────────────
  let ticking = false;

  // ── Large tables: floating horizontal scrollbar + sticky header ─────────────
  // A tall, wide table's own scrollbar sits at its bottom edge, off-screen.
  // While that happens, a proxy scrollbar is pinned to the viewport bottom and
  // kept in sync. Header cells are translated down (a plain `position: sticky`
  // can't work: the overflow-x wrapper is the sticky containing block).
  const tableBar = document.createElement('div');
  tableBar.id = 'table-scrollbar';
  tableBar.setAttribute('aria-hidden', 'true');
  const tableBarSpacer = document.createElement('div');
  tableBar.appendChild(tableBarSpacer);
  document.body.appendChild(tableBar);

  let barTarget = null;      // .table-wrap the proxy currently drives
  let printing = false;

  function resetStickyHeaders() {
    readerContent.querySelectorAll('.table-wrap th').forEach((th) => { th.style.transform = ''; });
  }

  function updateTables() {
    if (printing) { return; }
    const vh = window.innerHeight;
    let bar = null;
    readerContent.querySelectorAll('.table-wrap').forEach((wrap) => {
      const r = wrap.getBoundingClientRect();
      const table = wrap.firstElementChild;
      const head = table && table.tHead;
      if (head) {
        const inView = r.top < 0 && r.bottom > 0;
        const max = r.height - head.offsetHeight - 2;
        const dy = inView ? Math.min(Math.max(0, -r.top), Math.max(0, max)) : 0;
        const t = dy > 0 ? 'translateY(' + dy + 'px)' : '';
        head.querySelectorAll('th').forEach((th) => { if (th.style.transform !== t) { th.style.transform = t; } });
      }
      if (!bar && wrap.scrollWidth > wrap.clientWidth + 1 &&
          r.top < vh - 40 && r.bottom > vh) {
        bar = wrap;
      }
    });
    if (!bar) {
      barTarget = null;
      tableBar.classList.remove('visible');
      return;
    }
    const r = bar.getBoundingClientRect();
    tableBar.style.left = r.left + 'px';
    tableBar.style.width = r.width + 'px';
    tableBarSpacer.style.width = bar.scrollWidth + 'px';
    if (barTarget !== bar) {
      barTarget = bar;
      tableBar.scrollLeft = bar.scrollLeft;
    }
    tableBar.classList.add('visible');
  }

  // Comparing values (not flags) stops the two-way sync from echoing.
  tableBar.addEventListener('scroll', () => {
    if (barTarget && Math.abs(barTarget.scrollLeft - tableBar.scrollLeft) > 1) {
      barTarget.scrollLeft = tableBar.scrollLeft;
    }
  });
  readerContent.addEventListener('scroll', (e) => {
    if (e.target === barTarget && Math.abs(tableBar.scrollLeft - e.target.scrollLeft) > 1) {
      tableBar.scrollLeft = e.target.scrollLeft;
    }
  }, true);
  window.addEventListener('resize', updateTables);
  window.addEventListener('beforeprint', () => { printing = true; tableBar.classList.remove('visible'); resetStickyHeaders(); });
  window.addEventListener('afterprint', () => { printing = false; updateTables(); });
  if (window.ResizeObserver) { new ResizeObserver(updateTables).observe(readerContent); }

  function onScroll() {
    if (!ticking) {
      window.requestAnimationFrame(() => {
        updateTables();
        updateProgressBar();
        highlightActiveTOCEntry();
        maybeSendScrollSync();
        ticking = false;
      });
      ticking = true;
    }
  }

  readerMain.addEventListener('scroll', onScroll);
  window.addEventListener('scroll', onScroll);

  /** Send current scroll position to extension host (debounced, loop-guarded) */
  function maybeSendScrollSync() {
    if (!scrollSyncEnabled || isReceivingScroll) { return; }
    clearTimeout(sendScrollTimer);
    sendScrollTimer = setTimeout(() => {
      const scrollTop = window.scrollY || readerMain.scrollTop || 0;
      const docHeight = Math.max(1,
        document.body.scrollHeight - window.innerHeight ||
        readerMain.scrollHeight - readerMain.clientHeight
      );
      const percentage = Math.min(1, scrollTop / docHeight);
      vscode.postMessage({ type: 'scroll', percentage });
    }, 60); // 60ms debounce — smooth but responsive
  }

  function updateProgressBar() {
    const scrollTop = readerMain.scrollTop || window.scrollY;
    const docHeight = (readerMain.scrollHeight || document.body.scrollHeight) - (readerMain.clientHeight || window.innerHeight);
    const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
    progressBar.style.width = pct + '%';
  }

  // ── Reading time / word count ───────────────────────────────────────────────
  function updateReadingMeta() {
    if (!readingMeta) { return; }

    if (!currentConfig.showReadingTime || !currentWordCount) {
      readingMeta.classList.remove('visible');
      return;
    }

    const wpm = currentConfig.readingSpeed || 230;
    const minutes = Math.max(1, Math.round(currentWordCount / wpm));
    readingMeta.textContent = `${minutes} min read · ${currentWordCount.toLocaleString()} words`;
    readingMeta.classList.add('visible');
  }

  function highlightActiveTOCEntry() {
    if (headingElements.length === 0) { return; }

    const scrollTop = readerMain.scrollTop || window.scrollY;
    let activeId = headingElements[0]?.id;

    for (const heading of headingElements) {
      const rect = heading.getBoundingClientRect();
      if (rect.top <= 80) {
        activeId = heading.id;
      }
    }

    tocList.querySelectorAll('a').forEach((link) => {
      link.classList.toggle('active', link.dataset.id === activeId);
    });
  }

  // ── Keyboard shortcuts ───────────────────────────────────────────────────────
  // Ctrl/Cmd+F is deliberately NOT handled here — it's registered as a VS Code
  // command (mdReader.find) with its own keybinding, because the webview's
  // guest page can't reliably claim a modifier chord ahead of the host's own
  // keybinding dispatch. See panelManager.ts / extension.ts.
  function scrollByAmount(delta) {
    window.scrollBy({ top: delta, behavior: 'smooth' });
    readerMain.scrollBy({ top: delta, behavior: 'smooth' });
  }

  function scrollToEdge(top) {
    window.scrollTo({ top, behavior: 'smooth' });
    readerMain.scrollTo({ top, behavior: 'smooth' });
  }

  function jumpHeading(direction) {
    if (headingElements.length === 0) { return; }
    let target = null;
    if (direction > 0) {
      target = headingElements.find(h => h.getBoundingClientRect().top > 90);
    } else {
      for (let i = headingElements.length - 1; i >= 0; i--) {
        if (headingElements[i].getBoundingClientRect().top < -10) { target = headingElements[i]; break; }
      }
    }
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function nudgeFontSize(delta) {
    const current = currentConfig.fontSize || 17;
    const size = delta === 0 ? 17 : Math.min(72, Math.max(10, current + delta));
    currentConfig.fontSize = size;

    document.documentElement.style.setProperty('--reader-font-size', size + 'px');

    const sizeInput = document.getElementById('set-size');
    if (sizeInput) { sizeInput.value = size; }
    const sizeDisplay = document.getElementById('val-size');
    if (sizeDisplay) { sizeDisplay.textContent = size + 'px'; }

    vscode.postMessage({ type: 'updateSetting', key: 'fontSize', value: size });
  }

  document.addEventListener('keydown', (e) => {
    // Escape closes whichever overlay is open, innermost first.
    if (e.key === 'Escape') {
      if (document.body.classList.contains('lightbox-open')) { closeLightbox(); return; }
      if (document.body.classList.contains('find-open')) { closeFindBar(); return; }
      if (document.body.classList.contains('shortcuts-open')) { closeShortcutsHelp(); return; }
      if (document.body.classList.contains('settings-open')) { toggleSettings(); return; }
      if (tocOpen) { closeTOC(); return; }
      return;
    }

    // Font-size zoom works everywhere, including while a field has focus.
    if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
      e.preventDefault(); nudgeFontSize(1); return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === '-') {
      e.preventDefault(); nudgeFontSize(-1); return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === '0') {
      e.preventDefault(); nudgeFontSize(0); return;
    }

    // Everything below is single-key, reading-mode navigation — don't hijack
    // typing in the find box or a settings control.
    const inField = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
    if (inField || e.ctrlKey || e.metaKey || e.altKey) { return; }

    switch (e.key) {
      case 'j': e.preventDefault(); scrollByAmount(80); break;
      case 'k': e.preventDefault(); scrollByAmount(-80); break;
      case ' ':
        e.preventDefault();
        scrollByAmount(e.shiftKey ? -window.innerHeight * 0.85 : window.innerHeight * 0.85);
        break;
      case 'g': e.preventDefault(); scrollToEdge(0); break;
      case 'G': e.preventDefault(); scrollToEdge(document.body.scrollHeight); break;
      case 'n': e.preventDefault(); jumpHeading(1); break;
      case 'p': e.preventDefault(); jumpHeading(-1); break;
      case 't': e.preventDefault(); toggleTOC(); break;
      case 's': e.preventDefault(); toggleSettings(); break;
      case '?': e.preventDefault(); toggleShortcutsHelp(); break;
    }
  });

  // ── Helpers ──────────────────────────────────────────────────────────────────
  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

})();
