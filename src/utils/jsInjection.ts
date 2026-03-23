/**
 * JavaScript injected into the WebView.
 *
 * Responsibilities:
 *  - Detect text selection → postMessage TEXT_SELECTED with coords + text
 *  - Detect selection cleared → postMessage TEXT_DESELECTED
 *  - Expose ao3r.collectParagraphs() → postMessage PARAGRAPH_REQUEST
 *  - Replace paragraph text with translated version
 *  - Highlight selection on translate
 *  - Report scroll position
 */

export function buildInjectedJS(): string {
  return `
(function() {
  'use strict';

  // ── Guard against double-injection ──────────────────────────────────────────
  // Also allow re-init if a previous run was interrupted (guard set but ao3r
  // never fully initialized — e.g. a script error mid-execution).
  if (window.__AO3R_INJECTED__ && window.ao3r && window.ao3r.checkAndReinit) return;
  window.__AO3R_INJECTED__ = true;

  // ── Helpers ─────────────────────────────────────────────────────────────────

  function postToRN(type, payload) {
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type, payload }));
    } catch (e) {
      // Not in RN context (e.g., Electron)
      console.log('[ao3r]', type, payload);
    }
  }

  // ── Text Selection Handling ──────────────────────────────────────────────────

  // ── Link Long-Press ──────────────────────────────────────────────────────────
  // Long-press on any <a> link sends LINK_LONG_PRESS so React Native can offer
  // "open in new tab". We suppress text-selection events for a short window
  // after firing so the selection popup doesn't appear on top.

  var ao3rLinkLongPressTimer = null;
  var ao3rLinkLongPressActive = false;

  document.addEventListener('touchstart', function(e) {
    var el = e.target;
    var link = null;
    while (el && el !== document.body) {
      if (el.tagName === 'A' && el.href) { link = el; break; }
      el = el.parentElement;
    }
    if (!link) return;
    var href = link.href;
    if (!href || href.charAt(0) === '#') return;
    ao3rLinkLongPressTimer = setTimeout(function() {
      ao3rLinkLongPressActive = true;
      postToRN('LINK_LONG_PRESS', { url: href });
      setTimeout(function() { ao3rLinkLongPressActive = false; }, 800);
    }, 550);
  }, { passive: true });

  document.addEventListener('touchend', function() {
    clearTimeout(ao3rLinkLongPressTimer);
    ao3rLinkLongPressTimer = null;
  }, { passive: true });

  document.addEventListener('touchmove', function() {
    clearTimeout(ao3rLinkLongPressTimer);
    ao3rLinkLongPressTimer = null;
  }, { passive: true });

  var selectionTimer = null;
  var lastSelectedText = '';

  function getSelectionRect() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    var range = sel.getRangeAt(0);
    var rect = range.getBoundingClientRect();
    return {
      top: rect.top + window.scrollY,
      left: rect.left + window.scrollX,
      bottom: rect.bottom + window.scrollY,
      right: rect.right + window.scrollX,
      width: rect.width,
      height: rect.height
    };
  }

  function handleSelectionChange() {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(function() {
      if (ao3rLinkLongPressActive) return;
      var sel = window.getSelection();
      var text = sel ? sel.toString().trim() : '';

      if (text.length > 2) {
        if (text === lastSelectedText) return;
        lastSelectedText = text;
        var rect = getSelectionRect();
        postToRN('TEXT_SELECTED', {
          text: text,
          x: rect ? rect.left + rect.width / 2 : 0,
          y: rect ? rect.top : 0,
          rect: rect || {}
        });
      } else if (lastSelectedText) {
        lastSelectedText = '';
        postToRN('TEXT_DESELECTED', {});
      }
    }, 300);
  }

  document.addEventListener('selectionchange', handleSelectionChange);

  // Also catch mouseup / touchend for immediate feedback
  document.addEventListener('mouseup', function() {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(function() {
      var sel = window.getSelection();
      var text = sel ? sel.toString().trim() : '';
      if (text.length > 2) {
        lastSelectedText = text;
        var rect = getSelectionRect();
        postToRN('TEXT_SELECTED', {
          text: text,
          x: rect ? rect.left + rect.width / 2 : 0,
          y: rect ? rect.top : 0,
          rect: rect || {}
        });
      }
    }, 150);
  });

  document.addEventListener('touchend', function() {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(function() {
      var sel = window.getSelection();
      var text = sel ? sel.toString().trim() : '';
      if (text.length > 2) {
        lastSelectedText = text;
        var rect = getSelectionRect();
        postToRN('TEXT_SELECTED', {
          text: text,
          x: rect ? rect.left + rect.width / 2 : 0,
          y: rect ? rect.top : 0,
          rect: rect || {}
        });
      }
    }, 400);
  });

  // ── Progress Bar ─────────────────────────────────────────────────────────────

  var progressBar = document.createElement('div');
  progressBar.id = 'ao3r-progress';
  progressBar.style.cssText = [
    'position:fixed',
    'top:0',
    'left:0',
    'height:3px',
    'width:0%',
    'z-index:99999',
    'background:var(--accent,#8b7cf8)',
    'transition:width 0.1s linear',
    'pointer-events:none',
    'border-radius:0 2px 2px 0',
  ].join(';');
  document.documentElement.appendChild(progressBar);

  // ── Scroll Position Reporting ────────────────────────────────────────────────

  var scrollTimer = null;
  window.addEventListener('scroll', function() {
    var totalHeight = document.documentElement.scrollHeight - window.innerHeight;
    var percentage = totalHeight > 0 ? (window.scrollY / totalHeight) * 100 : 0;
    progressBar.style.width = Math.min(percentage, 100).toFixed(1) + '%';

    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function() {
      postToRN('SCROLL_POSITION', {
        scrollY: window.scrollY,
        totalHeight: document.documentElement.scrollHeight,
        viewportHeight: window.innerHeight,
        percentage: Math.round(percentage * 10) / 10
      });
    }, 200);
  }, { passive: true });

  // ── Download Button ──────────────────────────────────────────────────────────

  function injectDownloadButton() {
    if (document.getElementById('ao3r-dl-btn')) return;
    var workskin = document.getElementById('workskin');
    if (!workskin) return;

    var wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;justify-content:flex-end;margin-bottom:10px;';

    var btn = document.createElement('button');
    btn.id = 'ao3r-dl-btn';
    btn.textContent = '↓ Сохранить главу';
    btn.style.cssText = [
      'background:transparent',
      'border:1px solid var(--ao3r-border,#2a2a45)',
      'color:var(--ao3r-muted,#6a6a88)',
      'border-radius:6px',
      'padding:5px 14px',
      'font-size:12px',
      'cursor:pointer',
      'font-family:inherit',
    ].join(';');

    btn.addEventListener('mouseover', function() {
      btn.style.borderColor = 'var(--ao3r-accent,#8b7cf8)';
      btn.style.color = 'var(--ao3r-accent,#8b7cf8)';
    });
    btn.addEventListener('mouseout', function() {
      btn.style.borderColor = 'var(--ao3r-border,#2a2a45)';
      btn.style.color = 'var(--ao3r-muted,#6a6a88)';
    });

    btn.addEventListener('click', function() {
      var titleEl = document.querySelector('h2.title.heading');
      var chapterTitleEl = document.querySelector('h3.title') || document.querySelector('.chapter .title');
      var authorEl = document.querySelector('.byline a');
      postToRN('DOWNLOAD_REQUEST', {
        title: titleEl ? titleEl.textContent.trim() : document.title,
        chapterTitle: chapterTitleEl ? chapterTitleEl.textContent.trim() : '',
        author: authorEl ? authorEl.textContent.trim() : '',
        url: window.location.href,
      });
    });

    wrap.appendChild(btn);
    workskin.parentNode.insertBefore(wrap, workskin);
  }

  // ── Page Load Signal ─────────────────────────────────────────────────────────

  // Dedup state: track last signaled URL+time to avoid double PAGE_LOADED
  // (page:change may fire alongside window.load on initial page load)
  var ao3rLastSignaledUrl = '';
  var ao3rLastSignaledTime = 0;

  function signalPageLoaded() {
    var titleEl = document.querySelector('h2.title.heading');
    var chapterTitleEl = document.querySelector('h3.title') || document.querySelector('.chapter .title');
    var authorEl = document.querySelector('[rel="author"]');
    var fanficTitle = titleEl ? titleEl.textContent.trim() : '';
    var chapterTitle = chapterTitleEl ? chapterTitleEl.textContent.trim() : '';
    // Exclude work title from chapter title if they are the same element
    if (chapterTitle === fanficTitle) chapterTitle = '';
    postToRN('PAGE_LOADED', {
      title: fanficTitle || document.title,
      url: window.location.href,
      chapterTitle: chapterTitle,
      author: authorEl ? authorEl.textContent.trim() : '',
      hasContent: !!document.querySelector('#workskin, .userstuff, .work')
    });
  }

  function ao3rOnInitialLoad() {
    // Mark this URL as signaled so ao3rReinitForTurbo skips dedup for it
    ao3rLastSignaledUrl = window.location.href;
    ao3rLastSignaledTime = Date.now();
    signalPageLoaded();
    injectDownloadButton();

    // MutationObserver: watch for Turbolinks body replacements as a backup to
    // the page:change / turbolinks:load events. Observing documentElement for
    // childList changes catches any new <body> being added, regardless of which
    // Turbolinks version (Classic / 5 / Turbo) is in use — or if none of those
    // events fire at all. Started here (after initial load) to avoid false
    // positives from the initial body construction during page parse.
    if (window.MutationObserver) {
      var ao3rBodyObserver = new MutationObserver(function(mutations) {
        for (var mi = 0; mi < mutations.length; mi++) {
          for (var ni = 0; ni < mutations[mi].addedNodes.length; ni++) {
            if (mutations[mi].addedNodes[ni].nodeName === 'BODY') {
              ao3rReinitForTurbo();
              return;
            }
          }
        }
      });
      ao3rBodyObserver.observe(document.documentElement, { childList: true });
    }
  }

  if (document.readyState === 'complete') {
    ao3rOnInitialLoad();
  } else {
    window.addEventListener('load', ao3rOnInitialLoad);
  }

  // ── Paragraph Collection ─────────────────────────────────────────────────────

  window.ao3r = window.ao3r || {};

  window.ao3r.extractWorkHtml = function() {
    var workskin = document.getElementById('workskin');
    if (!workskin) { postToRN('WORK_CONTENT', { error: 'not_found' }); return; }
    var titleEl = document.querySelector('h2.title.heading');
    var chapterTitleEl = document.querySelector('h3.title') || document.querySelector('.chapter .title');
    var authorEl = document.querySelector('.byline a');
    var fandomEls = document.querySelectorAll('.fandom.tags a');
    var fandoms = Array.from(fandomEls).map(function(el) { return el.textContent.trim(); }).join(', ');
    postToRN('WORK_CONTENT', {
      html: workskin.innerHTML,
      title: titleEl ? titleEl.textContent.trim() : '',
      chapterTitle: chapterTitleEl ? chapterTitleEl.textContent.trim() : '',
      author: authorEl ? authorEl.textContent.trim() : '',
      fandoms: fandoms,
      url: window.location.href,
    });
  };

  window.ao3r.collectParagraphs = function() {
    var selectors = [
      '#workskin .userstuff p',
      '.chapter .userstuff p',
      '.userstuff p',
      '#chapters .userstuff p',
      'article p',
      'main p'
    ];

    var paragraphs = [];
    var foundParagraphs = null;

    for (var i = 0; i < selectors.length; i++) {
      var els = document.querySelectorAll(selectors[i]);
      if (els.length > 0) {
        foundParagraphs = els;
        break;
      }
    }

    if (!foundParagraphs) {
      foundParagraphs = document.querySelectorAll('p');
    }

    foundParagraphs.forEach(function(p, idx) {
      var text = p.textContent ? p.textContent.trim() : '';
      if (text.length > 10) {
        var id = 'ao3r-p-' + idx;
        p.setAttribute('data-ao3r-id', id);
        paragraphs.push({ id: id, text: text });
      }
    });

    postToRN('PARAGRAPH_REQUEST', { paragraphs: paragraphs });
  };

  // ── Translation Replacement ──────────────────────────────────────────────────

  window.ao3r.replaceParagraph = function(id, translatedText) {
    var el = document.querySelector('[data-ao3r-id="' + id + '"]');
    if (!el) return;

    // Store original if not already stored
    if (!el.getAttribute('data-ao3r-original')) {
      el.setAttribute('data-ao3r-original', el.innerHTML);
    }

    el.innerHTML = '<span class="ao3r-translated-text">' +
      translatedText.replace(/</g, '&lt;').replace(/>/g, '&gt;') +
      '</span>';
    el.classList.add('ao3r-translated');
  };

  window.ao3r.restoreParagraph = function(id) {
    var el = document.querySelector('[data-ao3r-id="' + id + '"]');
    if (!el) return;
    var original = el.getAttribute('data-ao3r-original');
    if (original) {
      el.innerHTML = original;
      el.classList.remove('ao3r-translated');
    }
  };

  window.ao3r.restoreAllParagraphs = function() {
    var els = document.querySelectorAll('[data-ao3r-original]');
    els.forEach(function(el) {
      var original = el.getAttribute('data-ao3r-original');
      if (original) {
        el.innerHTML = original;
        el.classList.remove('ao3r-translated');
      }
    });
  };

  // ── Highlight Selected Text ──────────────────────────────────────────────────

  window.ao3r.highlightSelection = function() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    var range = sel.getRangeAt(0);
    var span = document.createElement('span');
    span.className = 'ao3r-highlight';
    try {
      range.surroundContents(span);
    } catch (e) {
      // Range spans multiple nodes — skip highlighting
    }
    sel.removeAllRanges();
  };

  window.ao3r.clearHighlights = function() {
    var highlights = document.querySelectorAll('.ao3r-highlight');
    highlights.forEach(function(span) {
      var parent = span.parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(span.textContent || ''), span);
        parent.normalize();
      }
    });
  };

  // ── Prevent context menu from stealing long-press ────────────────────────────
  // (only suppress default, let our selection handler fire)
  document.addEventListener('contextmenu', function(e) {
    e.preventDefault();
  });

  // ── Scroll to position ───────────────────────────────────────────────────────
  window.ao3r.scrollToPercent = function(percent) {
    var totalHeight = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: totalHeight * (percent / 100), behavior: 'smooth' });
  };

  // ── Turbolinks / Turbo support ───────────────────────────────────────────────
  // AO3 uses Turbolinks for client-side navigation (including the 18+ content
  // warning acceptance and chapter-to-chapter navigation). After a Turbolinks
  // transition the <body> is swapped but <window> and its properties survive.
  //
  // Turbolinks Classic (Rails) fires different events depending on navigation:
  //   page:load    — new page fetched from server (NOT from cache)
  //   page:restore — page restored from Turbolinks cache (previously visited)
  //   page:change  — fires for BOTH of the above (all navigations)
  // Turbolinks 5 fires: turbolinks:load
  // Turbo (Hotwire) fires: turbo:load
  //
  // We must use page:change (not page:load) to catch cache-restored pages,
  // otherwise revisited chapters appear broken (no history, no save, no translate).
  //
  // Deduplication state is declared earlier (before signalPageLoaded) to ensure
  // correct initialization order regardless of when ao3rOnInitialLoad is called.

  function ao3rGetProgressBar() {
    var bar = document.getElementById('ao3r-progress');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ao3r-progress';
      bar.style.cssText = [
        'position:fixed', 'top:0', 'left:0', 'height:3px', 'width:0%',
        'z-index:99999', 'background:var(--accent,#8b7cf8)',
        'transition:width 0.1s linear', 'pointer-events:none',
        'border-radius:0 2px 2px 0',
      ].join(';');
      document.documentElement.appendChild(bar);
    }
    return bar;
  }

  function ao3rReinitForTurbo() {
    var now = Date.now();
    var href = window.location.href;
    // Skip if the same URL was already signaled within 1 second (dedup)
    if (href === ao3rLastSignaledUrl && now - ao3rLastSignaledTime < 1000) return;
    ao3rLastSignaledUrl = href;
    ao3rLastSignaledTime = now;

    // Recreate progress bar in new body (old body was replaced by Turbolinks)
    // and update the closure variable so the scroll listener picks up the new element
    progressBar = ao3rGetProgressBar();
    progressBar.style.width = '0%';
    // Old download button was in the replaced <body> — inject afresh
    injectDownloadButton();
    signalPageLoaded();

    // If #workskin wasn't in the DOM yet (event fired before body was ready),
    // retry the download button injection once after 400 ms. By then Turbolinks
    // will have finished any remaining DOM setup.
    if (!document.getElementById('workskin')) {
      var retryHref = href;
      setTimeout(function() {
        if (window.location.href === retryHref) {
          injectDownloadButton();
        }
      }, 400);
    }
  }

  // Turbolinks 5
  document.addEventListener('turbolinks:load', ao3rReinitForTurbo);
  // Turbo (Hotwire)
  document.addEventListener('turbo:load', ao3rReinitForTurbo);
  // Turbolinks Classic: page:change fires for ALL navigations (new + cache restore)
  // page:load only fires for new pages, missing cache restores — use page:change instead
  document.addEventListener('page:change', ao3rReinitForTurbo);
  // Also catch page:restore explicitly (some Turbolinks Classic versions)
  document.addEventListener('page:restore', ao3rReinitForTurbo);

  // ── Expose reinit for React Native health-check injection ────────────────────
  // React Native injects window.ao3r.checkAndReinit() after onNavigationStateChange
  // and onLoadEnd as a fallback for navigations that don't fire Turbolinks events.
  // Built-in dedup prevents double-signaling if a Turbolinks event already ran.
  window.ao3r.checkAndReinit = ao3rReinitForTurbo;

})();
true;
  `.trim();
}

/**
 * Build JS to replace a single paragraph with its translation.
 */
export function buildReplaceParagraphJS(id: string, translatedText: string): string {
  const escaped = translatedText
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n');
  return `window.ao3r && window.ao3r.replaceParagraph('${id}', '${escaped}'); true;`;
}

/**
 * Build JS to restore all paragraphs to original.
 */
export function buildRestoreAllJS(): string {
  return `window.ao3r && window.ao3r.restoreAllParagraphs(); true;`;
}

/**
 * Build JS to collect all paragraphs and post them back.
 */
export function buildCollectParagraphsJS(): string {
  return `window.ao3r && window.ao3r.collectParagraphs(); true;`;
}

/**
 * Build JS to scroll to a given percentage of the page.
 * Pass instant=true to skip animation (e.g. after font size reflow).
 */
export function buildScrollToPercentJS(percent: number, instant = false): string {
  const behavior = instant ? 'instant' : 'smooth';
  return `(function(){var t=document.documentElement.scrollHeight-window.innerHeight;window.scrollTo({top:t*(${percent}/100),behavior:'${behavior}'});})();true;`;
}

export function buildExtractChaptersJS(): string {
  return `(function(){
  function post(type,payload){try{window.ReactNativeWebView.postMessage(JSON.stringify({type,payload}));}catch(e){}}
  var sel=document.getElementById('selected_id');
  var workMatch=window.location.pathname.match(/\\/works\\/(\\d+)/);
  var workId=workMatch?workMatch[1]:'';
  var titleEl=document.querySelector('h2.title.heading');
  var authorEl=document.querySelector('[rel="author"]');
  var fandomEls=document.querySelectorAll('.fandom.tags a');
  var fandoms=Array.from(fandomEls).map(function(el){return el.textContent.trim();}).join(', ');
  var title=titleEl?titleEl.textContent.trim():document.title;
  var author=authorEl?authorEl.textContent.trim():'';
  if(!sel||sel.options.length<=1){
    var chEl=document.querySelector('h3.title')||document.querySelector('.chapter .title');
    var chId=window.location.pathname.match(/chapters\\/(\\d+)/);
    post('CHAPTERS_LIST',{workId:workId,title:title,author:author,fandoms:fandoms,
      chapters:[{id:chId?chId[1]:workId,title:chEl?chEl.textContent.trim():'Глава 1',number:1,url:window.location.href}]});
    return;
  }
  var chapters=[];
  for(var i=0;i<sel.options.length;i++){
    var opt=sel.options[i];
    chapters.push({id:opt.value,title:opt.text.trim(),number:i+1,
      url:'https://archiveofourown.org/works/'+workId+'/chapters/'+opt.value});
  }
  post('CHAPTERS_LIST',{workId:workId,title:title,author:author,fandoms:fandoms,chapters:chapters});
})();true;`;
}
