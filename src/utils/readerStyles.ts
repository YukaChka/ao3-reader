import {
  ThemeMode,
  FontSize,
  LineSpacing,
  FontFamily,
  FONT_SIZE_VALUES,
  LINE_SPACING_VALUES,
  FONT_FAMILY_CSS,
} from '../types';

export interface ReaderStyleOptions {
  theme: ThemeMode;
  fontSize: FontSize;
  lineSpacing: LineSpacing;
  fontFamily: FontFamily;
  showImages: boolean;
}

// ─── Theme CSS Variables ──────────────────────────────────────────────────────

const THEME_VARS: Record<ThemeMode, string> = {
  dark: `
    --bg-primary: #0f0f1a;
    --bg-secondary: #1a1a2e;
    --bg-elevated: #252540;
    --text-primary: #e8e8f0;
    --text-secondary: #b0b0c8;
    --text-muted: #6a6a88;
    --accent: #8b7cf8;
    --accent-light: #a899ff;
    --border: #2e2e4e;
    --link-color: #a899ff;
    --link-visited: #c4b5fd;
    --quote-border: #4a3a8a;
    --code-bg: #1e1e35;
    --highlight-bg: rgba(139,124,248,0.2);
    --selection-bg: rgba(139,124,248,0.35);
    --scrollbar-thumb: #3a3a5e;
    --scrollbar-track: #1a1a2e;
  `,
  light: `
    --bg-primary: #fafafa;
    --bg-secondary: #ffffff;
    --bg-elevated: #f5f0ed;
    --text-primary: #1a1a2e;
    --text-secondary: #4a4a6a;
    --text-muted: #8a8aaa;
    --accent: #E8784F;
    --accent-light: #F0A07A;
    --border: #e8e0da;
    --link-color: #E8784F;
    --link-visited: #c95e36;
    --quote-border: #f0b090;
    --code-bg: #fdf4f0;
    --highlight-bg: rgba(232,120,79,0.12);
    --selection-bg: rgba(232,120,79,0.25);
    --scrollbar-thumb: #d8c8c0;
    --scrollbar-track: #fdf4f0;
  `,
  sepia: `
    --bg-primary: #f4ede0;
    --bg-secondary: #fdf6ec;
    --bg-elevated: #ede4d3;
    --text-primary: #3b2f1e;
    --text-secondary: #6b5a45;
    --text-muted: #9c8870;
    --accent: #8b6914;
    --accent-light: #c09a30;
    --border: #d4c4a8;
    --link-color: #7a5010;
    --link-visited: #5c3a08;
    --quote-border: #c4a860;
    --code-bg: #ede0c8;
    --highlight-bg: rgba(139,105,20,0.15);
    --selection-bg: rgba(139,105,20,0.3);
    --scrollbar-thumb: #c4aa88;
    --scrollbar-track: #ede4d3;
  `,
};

// ─── Main CSS Generator ───────────────────────────────────────────────────────

export function generateReaderCSS(options: ReaderStyleOptions): string {
  const { theme, fontSize, lineSpacing, fontFamily, showImages } = options;
  const fontSizePx = FONT_SIZE_VALUES[fontSize];
  const lineHeightValue = LINE_SPACING_VALUES[lineSpacing];
  const fontFamilyCSS = FONT_FAMILY_CSS[fontFamily];
  const vars = THEME_VARS[theme];

  return `
/* AO3 Reader — Theme + Reading Styles */

/* ─── CSS Variables ─── */
:root { ${vars} }

/* ─── Selection ─── */
::selection {
  background: var(--selection-bg);
  color: var(--text-primary);
}

/* ════════════════════════════════════════
   SITE-WIDE: только цвета, верстка не трогается
   ════════════════════════════════════════ */

html, body {
  background-color: var(--bg-primary) !important;
  color: var(--text-primary) !important;
  padding-bottom: calc(80px + env(safe-area-inset-bottom, 0px)) !important;
}

/* Header — base */
#header { background-color: var(--bg-secondary) !important; box-shadow: none !important; border-color: var(--border) !important; }

/* Header navigation — ul.primary.navigation.actions and all nav descendants */
#header nav,
#header nav ul,
#header nav li,
#header nav a,
#header ul.primary.navigation.actions,
#header ul.primary.navigation.actions li,
#header ul.primary.navigation.actions a,
#header ul.navigation,
#header ul.navigation li,
#header ul.navigation a,
#header ul.actions,
#header ul.actions li,
#header ul.actions a {
  background-color: var(--bg-secondary) !important;
  background-image: none !important;
  color: var(--text-secondary) !important;
  border-color: var(--border) !important;
  box-shadow: none !important;
}
#header nav a:hover,
#header ul.primary.navigation.actions a:hover,
#header ul.navigation a:hover,
#header ul.actions a:hover {
  color: var(--accent) !important;
  background-color: var(--bg-elevated) !important;
}

/* Nav dropdown menus (Fandoms, Browse, Search, About) */
#header li.dropdown ul.menu,
#header li.dropdown ul.menu li {
  background-color: var(--bg-secondary) !important;
  background-image: none !important;
  border-color: var(--border) !important;
  box-shadow: 0 4px 16px rgba(0,0,0,0.3) !important;
}
#header li.dropdown ul.menu a {
  background-color: var(--bg-secondary) !important;
  background-image: none !important;
  color: var(--text-secondary) !important;
}
#header li.dropdown ul.menu a:hover {
  background-color: var(--bg-elevated) !important;
  color: var(--accent) !important;
}

/* Login dropdown */
#login, #login.dropdown, #small_login {
  background-color: var(--bg-secondary) !important;
  border-color: var(--border) !important;
  box-shadow: 0 4px 16px rgba(0,0,0,0.3) !important;
}
#small_login label, #small_login dt, #small_login dd,
#small_login p, #small_login .action {
  color: var(--text-secondary) !important;
  background-color: transparent !important;
}
#small_login input[type=text],
#small_login input[type=password] {
  background-color: var(--bg-primary) !important;
  color: var(--text-primary) !important;
  border: 1px solid var(--border) !important;
}
#small_login input[type=submit] {
  background-color: var(--link-color) !important;
  color: #fff !important;
  border: none !important;
}
#small_login ul.footnote.actions a {
  color: var(--link-color) !important;
}
#header .icon a, #header h1 a { color: var(--link-color) !important; }
#header .greeting, #header .greeting a { color: var(--text-secondary) !important; }
#header .search input[type=text], #header input[type=search] {
  background: var(--bg-primary) !important;
  color: var(--text-primary) !important;
  border: 1px solid var(--border) !important;
}
#header .search input[type=submit], #search input[type=submit] {
  background: var(--link-color) !important;
  color: #fff !important;
  border: none !important;
}

/* Footer navigation — ul.navigation.actions */
#footer { background-color: var(--bg-secondary) !important; border-color: var(--border) !important; color: var(--text-muted) !important; }
#footer ul.navigation.actions,
#footer ul.navigation.actions li,
#footer ul.navigation.actions a,
#footer .navigation.actions,
#footer .navigation.actions li,
#footer .navigation.actions a {
  background-color: var(--bg-secondary) !important;
  background-image: none !important;
  color: var(--text-muted) !important;
  border-color: var(--border) !important;
}
#footer a { color: var(--text-muted) !important; }


/* Page background */
#outer, #inner, #main, .wrapper, #content, #dashboard { background-color: var(--bg-primary) !important; }

/* Links — explicit per-theme colors for readability */
a, a:link, a:visited {
  color: var(--link-color) !important;
  text-decoration: none !important;
}
a:hover { opacity: 0.8 !important; }

/* Headings */
h1, h2, h3, h4, h5, h6 { color: var(--text-primary) !important; }

/* Sidebar, modules, panels */
#sidebar, .module, .listbox, .filters, .group { background-color: var(--bg-secondary) !important; border-color: var(--border) !important; color: var(--text-secondary) !important; }
.module h3, .module h4, .listbox h4 { color: var(--text-primary) !important; background-color: var(--bg-secondary) !important; }
.listbox li, .listbox a { color: var(--text-secondary) !important; background-color: transparent !important; }
.listbox .index li { border-color: var(--border) !important; }

/* Fieldsets */
fieldset { background-color: var(--bg-secondary) !important; border-color: var(--border) !important; color: var(--text-secondary) !important; }
fieldset legend { color: var(--text-primary) !important; background-color: var(--bg-secondary) !important; }

/* Forms */
input, select, textarea { background-color: var(--bg-secondary) !important; color: var(--text-primary) !important; border-color: var(--border) !important; }
.button, button, input[type=submit] {
  background-color: var(--bg-elevated) !important;
  color: var(--text-primary) !important;
  border: 1px solid var(--border) !important;
}
.button:hover, button:hover, input[type=submit]:hover {
  border-color: var(--accent) !important;
  color: var(--accent) !important;
}

/* Tables */
table, th, td { background-color: var(--bg-primary) !important; color: var(--text-primary) !important; border-color: var(--border) !important; }
th { background-color: var(--bg-secondary) !important; color: var(--text-secondary) !important; }

/* Work blurb cards (listing pages) */
.work.blurb { background-color: var(--bg-secondary) !important; border-color: var(--border) !important; color: var(--text-primary) !important; }
.work.blurb .heading a, .work.blurb h4 a { color: var(--link-color) !important; }
.work.blurb .tags .tag { background-color: var(--bg-elevated) !important; border-color: var(--border) !important; color: var(--text-secondary) !important; }

/* Work metadata */
.work.meta, .work.meta.group, #workmeta { background-color: var(--bg-secondary) !important; border-color: var(--border) !important; color: var(--text-secondary) !important; }
.work.meta dt, .work.meta.group dt { color: var(--text-muted) !important; }
.work.meta dd, .work.meta.group dd { color: var(--text-secondary) !important; }

/* Chapter navigation */
.chapter.navigation, .work.navigation { background-color: var(--bg-secondary) !important; border-color: var(--border) !important; }
.chapter.navigation a, .work.navigation a { color: var(--accent) !important; border-color: var(--border) !important; background-color: var(--bg-elevated) !important; }

/* Pagination — ol.pagination.actions.pagy */
ol.pagination.actions.pagy {
  background-color: transparent !important;
}
ol.pagination.actions.pagy li {
  background-color: transparent !important;
  background-image: none !important;
}
ol.pagination.actions.pagy li a {
  background-color: var(--bg-elevated) !important;
  background-image: none !important;
  color: var(--text-secondary) !important;
  border: 1px solid var(--border) !important;
}
ol.pagination.actions.pagy li a:hover {
  color: var(--accent) !important;
  border-color: var(--accent) !important;
}
ol.pagination.actions.pagy a.current,
ol.pagination.actions.pagy a[aria-current="page"] {
  background-color: var(--accent) !important;
  color: #fff !important;
  border-color: var(--accent) !important;
}
ol.pagination.actions.pagy span.disabled,
ol.pagination.actions.pagy span.gap {
  background-color: var(--bg-secondary) !important;
  background-image: none !important;
  color: var(--text-muted) !important;
  border: 1px solid var(--border) !important;
}

/* Author/end notes */
.notes.module, .end.notes { background-color: var(--bg-elevated) !important; border-color: var(--border) !important; }
.notes.module h3, .end.notes h3 { color: var(--accent) !important; }

/* Scrollbar */
::-webkit-scrollbar { width: 6px; }
::-webkit-scrollbar-track { background: var(--scrollbar-track); }
::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); border-radius: 3px; }

/* ════════════════════════════════════════
   WORKSKIN: шрифт, отступы, типографика
   ════════════════════════════════════════ */

#workskin,
#workskin .userstuff,
#workskin .chapter {
  font-family: ${fontFamilyCSS} !important;
  font-size: ${fontSizePx}px !important;
  line-height: ${lineHeightValue} !important;
  color: var(--text-primary) !important;
}

#workskin p,
#workskin .userstuff p,
#workskin .chapter p,
#workskin div,
#workskin li {
  font-family: ${fontFamilyCSS} !important;
  font-size: ${fontSizePx}px !important;
  line-height: ${lineHeightValue} !important;
  color: var(--text-primary) !important;
  margin-bottom: 1.3em !important;
}

#workskin h1, #workskin h2, #workskin h3,
#workskin h4, #workskin h5, #workskin h6 {
  font-family: ${fontFamilyCSS} !important;
  line-height: 1.3 !important;
  color: var(--text-primary) !important;
}

#workskin em, #workskin i { font-style: italic !important; color: var(--text-primary) !important; }
#workskin strong, #workskin b { font-weight: 700 !important; color: var(--text-primary) !important; }

#workskin blockquote {
  border-left: 3px solid var(--quote-border) !important;
  padding: 0.6em 1em !important;
  background: var(--bg-elevated) !important;
  color: var(--text-secondary) !important;
  font-style: italic !important;
}

#workskin hr {
  border: none !important;
  height: 1px !important;
  background: linear-gradient(to right, transparent, var(--border), transparent) !important;
  margin: 2em auto !important;
  max-width: 200px !important;
}

#workskin img {
  max-width: 100% !important;
  height: auto !important;
  display: ${showImages ? 'block' : 'none'} !important;
}

/* ─── Translated paragraph marker ─── */
.ao3r-translated {
  border-left: 2px solid var(--accent) !important;
  padding-left: 12px !important;
  margin-left: -14px !important;
}
.ao3r-translated-text { color: var(--text-primary) !important; font-style: normal !important; }
.ao3r-highlight { background: var(--highlight-bg) !important; border-radius: 2px !important; }
  `.trim();
}

// ─── Inject CSS Helper ────────────────────────────────────────────────────────

export function buildStyleInjectionJS(css: string, navBg?: string, navColor?: string): string {
  const escaped = css
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$');

  const bg = navBg ?? '#1a1a2e';
  const color = navColor ?? '#b0b0c8';

  return `
(function() {
  var existing = document.getElementById('ao3r-styles');
  if (existing) existing.remove();
  var style = document.createElement('style');
  style.id = 'ao3r-styles';
  style.textContent = \`${escaped}\`;
  document.head.appendChild(style);
  document.documentElement.setAttribute('data-ao3r', 'true');

  // Force navigation colors via inline styles (overrides AO3 JS/CSS)
  function applyNavColors() {
    var navBg = '${bg}';
    var navColor = '${color}';
    var els = document.querySelectorAll(
      '#header nav, #header nav ul, #header nav li, #header nav a,' +
      '#header ul.navigation, #header ul.navigation li, #header ul.navigation a,' +
      '#header ul.actions, #header ul.actions li, #header ul.actions a,' +
      '#header .navigation, #header .navigation ul, #header .navigation li, #header .navigation a'
    );
    els.forEach(function(el) {
      el.style.setProperty('background-color', navBg, 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('color', navColor, 'important');
    });
    var dropdowns = document.querySelectorAll(
      '#header li.dropdown ul.menu, #header li.dropdown ul.menu li, #header li.dropdown ul.menu a'
    );
    dropdowns.forEach(function(el) {
      el.style.setProperty('background-color', navBg, 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('color', navColor, 'important');
    });
    var loginDrop = document.querySelectorAll('#login, #small_login');
    loginDrop.forEach(function(el) {
      el.style.setProperty('background-color', navBg, 'important');
      el.style.setProperty('background-image', 'none', 'important');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyNavColors);
  } else {
    applyNavColors();
  }
})();
true;
  `.trim();
}
