/**
 * AO3 Reader — Electron Injected JS
 */

(function () {
  'use strict';

  if (document.getElementById('ao3r-toolbar')) return;

  // ── State ───────────────────────────────────────────────────────────────────

  const state = {
    theme: localStorage.getItem('ao3r-theme') || 'dark',
    fontSize: parseFloat(localStorage.getItem('ao3r-fontsize') || '18'),
    lineHeight: parseFloat(localStorage.getItem('ao3r-lineheight') || '1.85'),
    sourceLang: localStorage.getItem('ao3r-sourcelang') || 'auto',
    translating: false,
    pageTranslated: false,
    selectionPopup: null,
  };

  // ── Themes ──────────────────────────────────────────────────────────────────

  const THEMES = {
    dark: {
      '--ao3r-bg': '#0f0f1a', '--ao3r-bg2': '#1a1a2e', '--ao3r-bg3': '#252540',
      '--ao3r-text': '#e8e8f0', '--ao3r-text2': '#b0b0c8', '--ao3r-muted': '#6a6a88',
      '--ao3r-accent': '#8b7cf8', '--ao3r-border': '#2a2a45', '--ao3r-link': '#a899ff',
    },
    light: {
      '--ao3r-bg': '#faf9f6', '--ao3r-bg2': '#f0ede8', '--ao3r-bg3': '#e8e4dc',
      '--ao3r-text': '#1a1a2e', '--ao3r-text2': '#4a4a68', '--ao3r-muted': '#888',
      '--ao3r-accent': '#E8784F', '--ao3r-border': '#e8e0da', '--ao3r-link': '#E8784F',
    },
    sepia: {
      '--ao3r-bg': '#f5efe0', '--ao3r-bg2': '#ede3cc', '--ao3r-bg3': '#e0d5bc',
      '--ao3r-text': '#2c1f0e', '--ao3r-text2': '#5a4530', '--ao3r-muted': '#9a8060',
      '--ao3r-accent': '#8b5e3c', '--ao3r-border': '#c8b89a', '--ao3r-link': '#7a5010',
    },
  };

  // ── Apply theme ─────────────────────────────────────────────────────────────

  function applyTheme(theme) {
    const vars = THEMES[theme] || THEMES.dark;
    const root = document.documentElement;
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    localStorage.setItem('ao3r-theme', theme);
    state.theme = theme;
    if (window.electronAPI) window.electronAPI.toolbarAction('theme-bg:' + vars['--ao3r-bg']);

    const navBg = vars['--ao3r-bg2'];
    const navColor = vars['--ao3r-text2'];
    document.querySelectorAll(
      '#header nav, #header nav ul, #header nav li, #header nav a,' +
      '#header ul.primary.navigation.actions, #header ul.primary.navigation.actions li,' +
      '#header ul.primary.navigation.actions a,' +
      '#header ul.navigation, #header ul.navigation li, #header ul.navigation a,' +
      '#header ul.actions, #header ul.actions li, #header ul.actions a'
    ).forEach((el) => {
      el.style.setProperty('background-color', navBg, 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('color', navColor, 'important');
    });
    document.querySelectorAll(
      '#header li.dropdown ul.menu, #header li.dropdown ul.menu li, #header li.dropdown ul.menu a'
    ).forEach((el) => {
      el.style.setProperty('background-color', navBg, 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('color', navColor, 'important');
    });
    document.querySelectorAll('#login, #small_login').forEach((el) => {
      el.style.setProperty('background-color', navBg, 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('border-color', vars['--ao3r-border'], 'important');
    });
    document.querySelectorAll(
      '#small_login label, #small_login dt, #small_login dd, #small_login p, #small_login .action'
    ).forEach((el) => {
      el.style.setProperty('color', navColor, 'important');
      el.style.setProperty('background-color', 'transparent', 'important');
    });
    const footerMuted = vars['--ao3r-muted'];
    document.querySelectorAll(
      '#footer ul.navigation.actions, #footer ul.navigation.actions li, #footer ul.navigation.actions a'
    ).forEach((el) => {
      el.style.setProperty('background-color', navBg, 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('color', footerMuted, 'important');
    });

    // Update save button border if it exists
    const dlBtn = document.getElementById('ao3r-dl-btn');
    if (dlBtn) {
      dlBtn.style.borderColor = vars['--ao3r-border'];
      dlBtn.style.color = vars['--ao3r-muted'];
    }
  }

  function applyFontSize(size) {
    document.documentElement.style.setProperty('--ao3r-font-size', size + 'px');
    localStorage.setItem('ao3r-fontsize', size);
    state.fontSize = size;
  }

  function applyLineHeight(lh) {
    document.documentElement.style.setProperty('--ao3r-line-height', lh);
    localStorage.setItem('ao3r-lineheight', lh);
    state.lineHeight = lh;
  }

  // ── Reading History ─────────────────────────────────────────────────────────

  const CHAPTER_RE = /archiveofourown\.org\/works\/\d+\/chapters\/\d+/;
  const MAX_HISTORY = 100;

  function loadHistory() {
    try { return JSON.parse(localStorage.getItem('ao3r-history') || '[]'); } catch { return []; }
  }

  function saveHistory(h) {
    localStorage.setItem('ao3r-history', JSON.stringify(h));
  }

  function trackCurrentPage() {
    if (!CHAPTER_RE.test(window.location.href)) return;
    const workTitle = (document.querySelector('h2.title.heading')?.textContent || '').trim();
    const rawChapter = document.querySelector('h3.title') || document.querySelector('.chapter .title');
    const chapterTitle = (rawChapter?.textContent || '').trim();
    const author = (document.querySelector('[rel="author"]')?.textContent || '').trim();
    const url = window.location.href;
    const h = loadHistory().filter((e) => e.url !== url);
    h.unshift({ id: Date.now().toString(), url, workTitle, chapterTitle, author, visitedAt: Date.now() });
    saveHistory(h.slice(0, MAX_HISTORY));
  }

  function formatTime(ts) {
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'только что';
    if (mins < 60) return `${mins} мин назад`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} ч назад`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'вчера';
    if (days < 7) return `${days} дн назад`;
    return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  }

  // ── History Panel ───────────────────────────────────────────────────────────

  function renderHistoryList() {
    const listEl = document.getElementById('ao3r-history-list');
    if (!listEl) return;
    const history = loadHistory();

    if (history.length === 0) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:48px 24px;color:var(--ao3r-muted)">
          <div style="font-size:32px;margin-bottom:12px">📖</div>
          <div style="font-size:15px;font-weight:600;margin-bottom:6px">История пуста</div>
          <div style="font-size:12px;line-height:1.5">Прочитанные главы появятся здесь</div>
        </div>`;
      return;
    }

    listEl.innerHTML = history.map((entry) => `
      <div class="ao3r-h-item" data-url="${entry.url}" style="
        display:flex;align-items:flex-start;padding:11px 16px;
        border-bottom:1px solid var(--ao3r-border);cursor:pointer;gap:8px;
        transition:background 0.12s;
      ">
        <div style="flex:1;min-width:0">
          <div style="font-size:13px;font-weight:600;color:var(--ao3r-text);line-height:1.4;margin-bottom:2px;
            white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
            ${entry.workTitle || 'Без названия'}
          </div>
          ${entry.chapterTitle ? `<div style="font-size:11px;color:var(--ao3r-accent);margin-bottom:3px;
            white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${entry.chapterTitle}</div>` : ''}
          <div style="display:flex;justify-content:space-between;align-items:center">
            ${entry.author ? `<span style="font-size:11px;color:var(--ao3r-muted);
              white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1">${entry.author}</span>` : '<span></span>'}
            <span style="font-size:11px;color:var(--ao3r-muted);flex-shrink:0;margin-left:8px">${formatTime(entry.visitedAt)}</span>
          </div>
        </div>
        <button data-remove="${entry.id}" style="
          background:none;border:none;color:var(--ao3r-muted);cursor:pointer;
          padding:2px 4px;font-size:16px;line-height:1;flex-shrink:0;margin-top:1px;
          transition:color 0.12s
        " title="Удалить">×</button>
      </div>
    `).join('') + `
      <div style="padding:12px 16px">
        <button id="ao3r-history-clear" style="
          width:100%;background:transparent;border:1px solid var(--ao3r-border);
          color:var(--ao3r-muted);border-radius:8px;padding:8px;cursor:pointer;
          font-size:12px;transition:border-color 0.15s,color 0.15s
        ">🗑 Очистить историю</button>
      </div>
    `;

    listEl.querySelectorAll('.ao3r-h-item').forEach((item) => {
      item.addEventListener('click', () => {
        const url = item.dataset.url;
        if (url) { closeHistoryPanel(); location.href = url; }
      });
      item.addEventListener('mouseover', () => { item.style.backgroundColor = 'var(--ao3r-bg3)'; });
      item.addEventListener('mouseout', () => { item.style.backgroundColor = ''; });
    });

    listEl.querySelectorAll('[data-remove]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        saveHistory(loadHistory().filter((e) => e.id !== btn.dataset.remove));
        renderHistoryList();
      });
      btn.addEventListener('mouseover', () => { btn.style.color = '#ef4444'; });
      btn.addEventListener('mouseout', () => { btn.style.color = 'var(--ao3r-muted)'; });
    });

    const clearBtn = document.getElementById('ao3r-history-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (confirm('Очистить всю историю чтения?')) {
          saveHistory([]);
          renderHistoryList();
        }
      });
      clearBtn.addEventListener('mouseover', () => {
        clearBtn.style.borderColor = '#ef4444'; clearBtn.style.color = '#ef4444';
      });
      clearBtn.addEventListener('mouseout', () => {
        clearBtn.style.borderColor = 'var(--ao3r-border)'; clearBtn.style.color = 'var(--ao3r-muted)';
      });
    }
  }

  function openHistoryPanel() {
    renderHistoryList();
    const overlay = document.getElementById('ao3r-history-overlay');
    const panel = document.getElementById('ao3r-history-panel');
    if (overlay) { overlay.style.opacity = '1'; overlay.style.pointerEvents = 'auto'; }
    if (panel) panel.style.transform = 'translateX(0)';
  }

  function closeHistoryPanel() {
    const overlay = document.getElementById('ao3r-history-overlay');
    const panel = document.getElementById('ao3r-history-panel');
    if (overlay) { overlay.style.opacity = '0'; overlay.style.pointerEvents = 'none'; }
    if (panel) panel.style.transform = 'translateX(-360px)';
  }

  function createHistoryPanel() {
    const overlay = document.createElement('div');
    overlay.id = 'ao3r-history-overlay';
    overlay.style.cssText = `position:fixed;top:0;left:0;right:0;bottom:0;
      background:rgba(0,0,0,0.55);z-index:99998;opacity:0;pointer-events:none;transition:opacity 0.2s;`;
    overlay.addEventListener('click', closeHistoryPanel);
    document.body.appendChild(overlay);

    const panel = document.createElement('div');
    panel.id = 'ao3r-history-panel';
    panel.style.cssText = `position:fixed;top:0;left:0;bottom:0;width:360px;
      background:var(--ao3r-bg);z-index:99999;
      transform:translateX(-360px);transition:transform 0.25s cubic-bezier(0.25,0.46,0.45,0.94);
      display:flex;flex-direction:column;
      border-right:1px solid var(--ao3r-border);box-shadow:4px 0 24px rgba(0,0,0,0.4);`;

    const header = document.createElement('div');
    header.style.cssText = `display:flex;align-items:center;justify-content:space-between;
      padding:14px 16px;border-bottom:1px solid var(--ao3r-border);
      background:var(--ao3r-bg2);flex-shrink:0;`;
    header.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px">
        <span style="font-size:15px">🕒</span>
        <span style="font-size:16px;font-weight:700;color:var(--ao3r-text)">История чтения</span>
      </div>`;
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '×';
    closeBtn.style.cssText = `background:none;border:none;color:var(--ao3r-muted);cursor:pointer;
      font-size:22px;line-height:1;padding:2px 6px;transition:color 0.12s;`;
    closeBtn.addEventListener('click', closeHistoryPanel);
    closeBtn.addEventListener('mouseover', () => { closeBtn.style.color = 'var(--ao3r-text)'; });
    closeBtn.addEventListener('mouseout', () => { closeBtn.style.color = 'var(--ao3r-muted)'; });
    header.appendChild(closeBtn);

    const list = document.createElement('div');
    list.id = 'ao3r-history-list';
    list.style.cssText = 'flex:1;overflow-y:auto;overflow-x:hidden;';

    panel.appendChild(header);
    panel.appendChild(list);
    document.body.appendChild(panel);
  }

  // ── Download / Save Chapter ─────────────────────────────────────────────────

  function buildSaveHtml({ title, chapterTitle, author, bodyHtml, isTranslated }) {
    const vars = THEMES[state.theme] || THEMES.dark;
    const safeTitle = title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeChapter = (chapterTitle || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeAuthor = (author || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8">
<title>${safeTitle}${safeChapter ? ' — ' + safeChapter : ''}</title>
<style>
*{box-sizing:border-box}
body{background:${vars['--ao3r-bg']};color:${vars['--ao3r-text']};
  font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:1.85;
  max-width:760px;margin:0 auto;padding:32px 24px 80px;}
h1,h2,h3,h4,h5,h6{color:${vars['--ao3r-text']}}
a{color:${vars['--ao3r-link']};text-decoration:none}
p{margin-bottom:1.4em}
.work-header{border-bottom:1px solid ${vars['--ao3r-border']};margin-bottom:32px;padding-bottom:20px}
.work-title{font-size:22px;font-weight:700;margin:0 0 6px}
.chapter-title{font-size:16px;color:${vars['--ao3r-accent']};margin:0 0 4px;font-weight:500}
.work-author{font-size:13px;color:${vars['--ao3r-muted']};margin:0 0 8px}
.translated-badge{display:inline-block;font-size:11px;background:${vars['--ao3r-accent']};
  color:#fff;padding:2px 8px;border-radius:4px;margin-top:4px}
blockquote{border-left:3px solid ${vars['--ao3r-accent']};padding:0.6em 1em;
  background:${vars['--ao3r-bg2']};color:${vars['--ao3r-text2']};font-style:italic;margin:1em 0}
hr{border:none;height:1px;background:${vars['--ao3r-border']};margin:2em auto;max-width:200px}
</style></head><body>
<div class="work-header">
  <div class="work-title">${safeTitle}</div>
  ${safeChapter ? `<div class="chapter-title">${safeChapter}</div>` : ''}
  ${safeAuthor ? `<div class="work-author">by ${safeAuthor}</div>` : ''}
  ${isTranslated ? '<span class="translated-badge">Переведено на русский</span>' : ''}
</div>
${bodyHtml}
</body></html>`;
  }

  function showDownloadModal(title, chapterTitle, author) {
    if (document.getElementById('ao3r-dl-modal')) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'ao3r-dl-modal';
    backdrop.style.cssText = `position:fixed;top:0;left:0;right:0;bottom:0;
      background:rgba(0,0,0,0.6);z-index:999999;display:flex;align-items:flex-end;
      justify-content:center;`;

    const sheet = document.createElement('div');
    sheet.style.cssText = `background:var(--ao3r-bg2);border-radius:20px 20px 0 0;
      border:1px solid var(--ao3r-border);padding:24px;width:100%;max-width:540px;
      box-shadow:0 -8px 32px rgba(0,0,0,0.5);`;

    sheet.innerHTML = `
      <div style="font-size:16px;font-weight:700;color:var(--ao3r-text);margin-bottom:4px;
        white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${title}</div>
      ${chapterTitle ? `<div style="font-size:13px;color:var(--ao3r-accent);margin-bottom:16px">${chapterTitle}</div>` : '<div style="margin-bottom:16px"></div>'}
      <div id="ao3r-dl-opt1" style="display:flex;align-items:center;gap:14px;padding:14px;
        border-radius:12px;border:1px solid var(--ao3r-border);cursor:pointer;margin-bottom:10px;
        background:var(--ao3r-bg);transition:border-color 0.15s">
        <span style="font-size:22px">💾</span>
        <div>
          <div style="font-size:15px;font-weight:600;color:var(--ao3r-text)">Скачать</div>
          <div style="font-size:12px;color:var(--ao3r-muted);margin-top:2px">Оригинальный текст</div>
        </div>
      </div>
      <div id="ao3r-dl-opt2" style="display:flex;align-items:center;gap:14px;padding:14px;
        border-radius:12px;border:1px solid var(--ao3r-border);cursor:pointer;margin-bottom:16px;
        background:var(--ao3r-bg);transition:border-color 0.15s">
        <span style="font-size:22px">🌐</span>
        <div>
          <div style="font-size:15px;font-weight:600;color:var(--ao3r-text)">Скачать с переводом</div>
          <div style="font-size:12px;color:var(--ao3r-muted);margin-top:2px">Сначала переведёт, затем сохранит</div>
        </div>
      </div>
      <div id="ao3r-dl-cancel" style="text-align:center;font-size:15px;color:var(--ao3r-muted);
        cursor:pointer;padding:8px;transition:color 0.12s">Отмена</div>
    `;
    backdrop.appendChild(sheet);
    document.body.appendChild(backdrop);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    sheet.querySelector('#ao3r-dl-cancel').addEventListener('click', () => backdrop.remove());

    const opt1 = sheet.querySelector('#ao3r-dl-opt1');
    const opt2 = sheet.querySelector('#ao3r-dl-opt2');
    [opt1, opt2].forEach((el) => {
      el.addEventListener('mouseover', () => { el.style.borderColor = 'var(--ao3r-accent)'; });
      el.addEventListener('mouseout', () => { el.style.borderColor = 'var(--ao3r-border)'; });
    });

    async function doSave(withTranslation) {
      backdrop.remove();
      const workskin = document.getElementById('workskin');
      if (!workskin) { alert('Не удалось найти содержимое главы.'); return; }

      if (withTranslation && !state.pageTranslated) {
        await translatePage();
      }

      const bodyHtml = workskin.innerHTML;
      const safeTitle = (title || 'chapter').replace(/[<>:"/\\|?*]/g, '_').slice(0, 80);
      const html = buildSaveHtml({ title, chapterTitle, author, bodyHtml, isTranslated: withTranslation });

      if (window.electronAPI && window.electronAPI.saveFile) {
        const result = await window.electronAPI.saveFile(safeTitle + '.html', html);
        if (result && result.success) {
          showToast('✓ Глава сохранена');
        } else {
          alert('Не удалось сохранить файл.');
        }
      } else {
        // Fallback: download via blob
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = safeTitle + '.html';
        a.click();
      }
    }

    opt1.addEventListener('click', () => doSave(false));
    opt2.addEventListener('click', () => doSave(true));
  }

  function injectDownloadButton() {
    if (document.getElementById('ao3r-dl-btn')) return;
    const workskin = document.getElementById('workskin');
    if (!workskin) return;

    const titleEl = document.querySelector('h2.title.heading');
    const chapterTitleEl = document.querySelector('h3.title') || document.querySelector('.chapter .title');
    const authorEl = document.querySelector('[rel="author"]');
    const title = titleEl ? titleEl.textContent.trim() : document.title;
    const chapterTitle = chapterTitleEl ? chapterTitleEl.textContent.trim() : '';
    const author = authorEl ? authorEl.textContent.trim() : '';

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;justify-content:flex-end;margin-bottom:10px;';

    const btn = document.createElement('button');
    btn.id = 'ao3r-dl-btn';
    btn.textContent = '↓ Сохранить главу';
    btn.style.cssText = `background:transparent;border:1px solid var(--ao3r-border);
      color:var(--ao3r-muted);border-radius:6px;padding:5px 14px;font-size:12px;
      cursor:pointer;font-family:inherit;transition:border-color 0.15s,color 0.15s;`;
    btn.addEventListener('mouseover', () => {
      btn.style.borderColor = 'var(--ao3r-accent)'; btn.style.color = 'var(--ao3r-accent)';
    });
    btn.addEventListener('mouseout', () => {
      btn.style.borderColor = 'var(--ao3r-border)'; btn.style.color = 'var(--ao3r-muted)';
    });
    btn.addEventListener('click', () => showDownloadModal(title, chapterTitle, author));

    wrap.appendChild(btn);
    workskin.parentNode.insertBefore(wrap, workskin);
  }

  // ── Toast notification ──────────────────────────────────────────────────────

  function showToast(msg) {
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = `position:fixed;bottom:72px;left:50%;transform:translateX(-50%);
      background:var(--ao3r-bg2);color:var(--ao3r-text);border:1px solid var(--ao3r-border);
      padding:10px 20px;border-radius:8px;font-size:14px;z-index:999999;
      box-shadow:0 4px 16px rgba(0,0,0,0.4);pointer-events:none;
      animation:ao3r-fadein 0.2s ease;`;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  // ── Translation ─────────────────────────────────────────────────────────────

  async function translateText(text) {
    if (!text.trim()) return text;
    const chunks = [];
    for (let i = 0; i < text.length; i += 900) chunks.push(text.slice(i, i + 900));
    const parts = [];
    for (const chunk of chunks) {
      try {
        const resp = await fetch(
          `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${state.sourceLang}&tl=ru&dt=t&q=${encodeURIComponent(chunk)}`
        );
        const data = await resp.json();
        if (Array.isArray(data) && data[0]) {
          parts.push(data[0].map((c) => c[0] || '').join(''));
        } else {
          parts.push(chunk);
        }
      } catch {
        parts.push(chunk);
      }
    }
    return parts.join('');
  }

  async function translatePage() {
    if (state.translating) return;
    state.translating = true;
    state.pageTranslated = false;

    const progressBar = document.getElementById('ao3r-progress');
    const translateBtn = document.getElementById('ao3r-translate-btn');
    if (progressBar) progressBar.style.display = 'block';

    const paragraphs = Array.from(
      document.querySelectorAll('#workskin p, .chapter .userstuff p, .userstuff p')
    ).filter((p) => p.textContent.trim().length > 10 && !p.dataset.ao3rTranslated);

    const total = paragraphs.length;

    for (let i = 0; i < paragraphs.length; i++) {
      const p = paragraphs[i];
      const original = p.textContent;
      const translated = await translateText(original);
      if (translated && translated !== original) {
        p.dataset.ao3rOriginal = original;
        p.dataset.ao3rTranslated = '1';
        p.textContent = translated;
      }

      const pct = Math.round(((i + 1) / total) * 100);
      if (progressBar) progressBar.style.width = pct + '%';
      if (translateBtn) translateBtn.textContent = `⏳ ${pct}%`;

      await new Promise((r) => setTimeout(r, 40));
    }

    if (progressBar) { progressBar.style.width = '100%'; setTimeout(() => { progressBar.style.display = 'none'; progressBar.style.width = '0%'; }, 600); }
    if (translateBtn) translateBtn.textContent = '↩ Восстановить';
    state.translating = false;
    state.pageTranslated = true;
  }

  function restorePage() {
    document.querySelectorAll('[data-ao3r-translated]').forEach((p) => {
      if (p.dataset.ao3rOriginal) {
        p.textContent = p.dataset.ao3rOriginal;
        delete p.dataset.ao3rOriginal;
        delete p.dataset.ao3rTranslated;
      }
    });
    state.pageTranslated = false;
    const translateBtn = document.getElementById('ao3r-translate-btn');
    if (translateBtn) translateBtn.textContent = '🌐 Перевести';
  }

  // ── Selection popup ─────────────────────────────────────────────────────────

  function removeSelectionPopup() {
    if (state.selectionPopup) { state.selectionPopup.remove(); state.selectionPopup = null; }
  }

  document.addEventListener('mouseup', async (e) => {
    removeSelectionPopup();
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    if (!text || text.length < 3) return;

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    const popup = document.createElement('div');
    popup.id = 'ao3r-sel-popup';
    popup.style.cssText = `position:fixed;top:${rect.top - 44}px;left:${rect.left + rect.width / 2}px;
      transform:translateX(-50%);background:var(--ao3r-bg2);border:1px solid var(--ao3r-accent);
      border-radius:8px;padding:6px 14px;font-size:13px;color:var(--ao3r-accent);cursor:pointer;
      z-index:999999;box-shadow:0 4px 16px rgba(0,0,0,0.4);white-space:nowrap;user-select:none;`;
    popup.textContent = '🌐 Перевести';
    document.body.appendChild(popup);
    state.selectionPopup = popup;

    popup.addEventListener('click', async () => {
      popup.textContent = '⏳...';
      const result = await translateText(text);

      const box = document.createElement('div');
      box.style.cssText = `position:fixed;bottom:70px;left:50%;transform:translateX(-50%);
        width:min(560px,90vw);background:var(--ao3r-bg2);border:1px solid var(--ao3r-border);
        border-radius:14px;padding:20px;z-index:999999;box-shadow:0 8px 32px rgba(0,0,0,0.5);
        font-size:15px;color:var(--ao3r-text);line-height:1.6;`;
      box.innerHTML = `
        <div style="color:var(--ao3r-muted);font-size:11px;margin-bottom:8px;
          text-transform:uppercase;letter-spacing:1px">Перевод</div>
        <div style="color:var(--ao3r-text);margin-bottom:12px">${result}</div>
        <div style="color:var(--ao3r-muted);font-size:12px;border-top:1px solid var(--ao3r-border);
          padding-top:10px">${text.slice(0, 120)}${text.length > 120 ? '…' : ''}</div>
        <button style="position:absolute;top:12px;right:14px;background:none;border:none;
          color:var(--ao3r-muted);font-size:18px;cursor:pointer;line-height:1;padding:0">×</button>`;
      box.querySelector('button').addEventListener('click', () => box.remove());
      document.body.appendChild(box);
      removeSelectionPopup();
      setTimeout(() => box.remove(), 12000);
    });
  });

  document.addEventListener('mousedown', (e) => {
    if (state.selectionPopup && !state.selectionPopup.contains(e.target)) removeSelectionPopup();
  });

  // ── Toolbar ─────────────────────────────────────────────────────────────────

  const toolbar = document.createElement('div');
  toolbar.id = 'ao3r-toolbar';
  toolbar.style.cssText = `position:fixed;bottom:0;left:0;right:0;
    background:var(--ao3r-bg2);border-top:1px solid var(--ao3r-border);
    display:flex;align-items:center;justify-content:center;gap:4px;
    z-index:99997;padding:0 12px;height:54px;backdrop-filter:blur(12px);`;

  // Progress bar (inside toolbar, at top edge)
  const progressTrack = document.createElement('div');
  progressTrack.style.cssText = `position:absolute;top:0;left:0;right:0;height:2px;
    background:var(--ao3r-border);overflow:hidden;`;
  const progressBar = document.createElement('div');
  progressBar.id = 'ao3r-progress';
  progressBar.style.cssText = `height:2px;background:var(--ao3r-accent);width:0%;
    transition:width 0.3s;display:none;`;
  progressTrack.appendChild(progressBar);
  toolbar.appendChild(progressTrack);

  function makeBtn(label, title, onClick) {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.title = title;
    btn.style.cssText = `background:var(--ao3r-bg);color:var(--ao3r-text2);
      border:1px solid var(--ao3r-border);border-radius:8px;padding:5px 11px;font-size:13px;
      cursor:pointer;transition:border-color 0.15s,color 0.15s;white-space:nowrap;`;
    btn.addEventListener('mouseover', () => { btn.style.borderColor = 'var(--ao3r-accent)'; btn.style.color = 'var(--ao3r-accent)'; });
    btn.addEventListener('mouseout', () => { btn.style.borderColor = 'var(--ao3r-border)'; btn.style.color = 'var(--ao3r-text2)'; });
    btn.addEventListener('click', onClick);
    return btn;
  }

  const sep = () => {
    const d = document.createElement('div');
    d.style.cssText = 'width:1px;height:22px;background:var(--ao3r-border);margin:0 2px;flex-shrink:0;';
    return d;
  };

  // History button
  toolbar.appendChild(makeBtn('☰', 'История чтения', openHistoryPanel));
  toolbar.appendChild(sep());

  // Nav
  toolbar.appendChild(makeBtn('◀', 'Назад', () => history.back()));
  toolbar.appendChild(makeBtn('▶', 'Вперёд', () => history.forward()));
  toolbar.appendChild(makeBtn('⌂', 'Главная AO3', () => { location.href = '/'; }));
  toolbar.appendChild(sep());

  // Theme
  const THEME_LABELS = { dark: '🌙 Тёмная', light: '☀️ Светлая', sepia: '📜 Сепия' };
  const THEME_CYCLE = ['dark', 'light', 'sepia'];
  const themeBtn = makeBtn(THEME_LABELS[state.theme], 'Сменить тему', () => {
    const idx = THEME_CYCLE.indexOf(state.theme);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    applyTheme(next);
    themeBtn.textContent = THEME_LABELS[next];
  });
  toolbar.appendChild(themeBtn);
  toolbar.appendChild(sep());

  // Font size
  toolbar.appendChild(makeBtn('A−', 'Уменьшить шрифт', () => {
    if (state.fontSize > 14) { applyFontSize(state.fontSize - 1); fontLabel.textContent = state.fontSize + 'px'; }
  }));
  const fontLabel = document.createElement('span');
  fontLabel.style.cssText = 'font-size:11px;color:var(--ao3r-muted);min-width:30px;text-align:center;';
  fontLabel.textContent = state.fontSize + 'px';
  toolbar.appendChild(fontLabel);
  toolbar.appendChild(makeBtn('A+', 'Увеличить шрифт', () => {
    if (state.fontSize < 28) { applyFontSize(state.fontSize + 1); fontLabel.textContent = state.fontSize + 'px'; }
  }));
  toolbar.appendChild(sep());

  // Line height
  const LH_CYCLE = [1.5, 1.7, 1.85, 2.1, 2.4];
  const lhBtn = makeBtn(`↕ ${state.lineHeight}`, 'Межстрочный интервал', () => {
    const idx = LH_CYCLE.findIndex((v) => v >= state.lineHeight);
    const next = LH_CYCLE[(idx + 1) % LH_CYCLE.length];
    applyLineHeight(next);
    lhBtn.textContent = `↕ ${next}`;
  });
  toolbar.appendChild(lhBtn);
  toolbar.appendChild(sep());

  // Source language select
  const LANGS = [
    ['auto','🔍 Авто'],['en','English'],['zh','中文'],['ja','日本語'],
    ['ko','한국어'],['fr','Français'],['de','Deutsch'],['es','Español'],
    ['it','Italiano'],['pt','Português'],['uk','Українська'],['pl','Polski'],
    ['ar','العربية'],['ru','Русский'],
  ];
  const langSelect = document.createElement('select');
  langSelect.title = 'Язык оригинала';
  langSelect.style.cssText = `background:var(--ao3r-bg);color:var(--ao3r-text2);
    border:1px solid var(--ao3r-border);border-radius:8px;padding:4px 8px;font-size:12px;
    cursor:pointer;outline:none;height:30px;`;
  LANGS.forEach(([code, label]) => {
    const opt = document.createElement('option');
    opt.value = code; opt.textContent = label;
    if (code === state.sourceLang) opt.selected = true;
    langSelect.appendChild(opt);
  });
  langSelect.addEventListener('change', () => {
    state.sourceLang = langSelect.value;
    localStorage.setItem('ao3r-sourcelang', langSelect.value);
  });
  toolbar.appendChild(langSelect);
  toolbar.appendChild(sep());

  // Translate
  const translateBtn = makeBtn('🌐 Перевести', 'Перевести страницу на русский', async () => {
    if (state.translating) return;
    if (!state.pageTranslated) {
      await translatePage();
    } else {
      restorePage();
    }
  });
  translateBtn.id = 'ao3r-translate-btn';
  toolbar.appendChild(translateBtn);

  document.body.appendChild(toolbar);

  // ── Init ────────────────────────────────────────────────────────────────────

  applyTheme(state.theme);
  applyFontSize(state.fontSize);
  applyLineHeight(state.lineHeight);
  createHistoryPanel();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      trackCurrentPage();
      injectDownloadButton();
    });
  } else {
    trackCurrentPage();
    injectDownloadButton();
  }

})();
