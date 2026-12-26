/**
 * @fileoverview Builds the self-contained, read-only renderer injection script
 * for mounting the active conversation UUID badge in the Antigravity titlebar.
 */

import { buildBrowserI18nSource } from './i18n.mjs';

export const BADGE_GLOBAL_KEY = '__agySessionUuidBadge';
export const BADGE_VERSION = '1.1.0';
export const UUID_ROUTE_RE =
  /^\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i;
export const UUID_EXACT_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Pure helper shared by tests and mirrored in the injected browser script.
 * Extracts the active conversation UUID strictly from route path or explicit query keys.
 * @param {string} href
 * @returns {string | null}
 */
export function extractConversationUuid(href) {
  try {
    const u = new URL(href);
    const m = u.pathname.match(UUID_ROUTE_RE);
    if (m) return m[1].toLowerCase();
    const param = u.searchParams.get('conversationId') || u.searchParams.get('cascadeId');
    if (param && UUID_EXACT_RE.test(param.trim())) return param.trim().toLowerCase();
    return null;
  } catch {
    return null;
  }
}

/**
 * Builds the idempotent browser script injected via CDP.
 * Re-injecting cleanly disposes any previous instance first.
 * @returns {string}
 */
export function buildInjectScript() {
  const i18nSource = buildBrowserI18nSource()
    .split('\n')
    .map((line) => '  ' + line)
    .join('\n');

  return `(() => {
  'use strict';
  const GLOBAL_KEY = ${JSON.stringify(BADGE_GLOBAL_KEY)};
  const VERSION = ${JSON.stringify(BADGE_VERSION)};
  const STYLE_ID = 'agy-session-uuid-badge-style';
  const BADGE_ATTR = 'data-agy-session-uuid-badge';
  const TOOLTIP_ATTR = 'data-agy-session-uuid-tooltip';
  const ROUTE_RE = /^\\/c\\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\\/|$)/i;
  const EXACT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

${i18nSource}

  if (window[GLOBAL_KEY] && typeof window[GLOBAL_KEY].dispose === 'function') {
    try { window[GLOBAL_KEY].dispose(); } catch {}
  }

  let disposed = false;
  let currentUuid = null;
  let currentLocale = detectHostLocale();
  let currentRtl = isHostRtl(currentLocale);
  let copiedTimer = null;
  let copied = false;
  let scheduleTimer = null;
  let hoverVisible = false;
  let badgeEl = null;
  let tooltipEl = null;
  let styleEl = null;
  let observer = null;
  let langObserver = null;

  const origPushState = history.pushState;
  const origReplaceState = history.replaceState;

  function extractUuid() {
    try {
      const m = location.pathname.match(ROUTE_RE);
      if (m) return m[1].toLowerCase();
      const sp = new URLSearchParams(location.search);
      const q = sp.get('conversationId') || sp.get('cascadeId');
      if (q && EXACT_RE.test(q.trim())) return q.trim().toLowerCase();
      return null;
    } catch {
      return null;
    }
  }

  function findMountPoint() {
    const seg =
      document.querySelector('[data-testid="breadcrumb-segment"][aria-label^="Conversation:"]') ||
      Array.from(document.querySelectorAll('nav ol li:last-child [data-testid="breadcrumb-segment"]')).pop();
    if (!seg) return null;
    const nav = seg.closest('nav');
    const navWrapper = nav?.parentElement;
    const outerRow = navWrapper?.parentElement;
    if (outerRow && getComputedStyle(outerRow).display.includes('flex')) {
      return { parent: outerRow, after: navWrapper };
    }
    const fallback = seg.closest('.agy-layout-vars');
    if (fallback && fallback !== nav && getComputedStyle(fallback).display.includes('flex')) {
      return { parent: fallback, after: fallback.firstElementChild };
    }
    return null;
  }

  function ensureStyle() {
    if (styleEl && styleEl.isConnected) return;
    styleEl = document.getElementById(STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = [
      '[' + BADGE_ATTR + '="true"]{',
      '  -webkit-app-region:no-drag;app-region:no-drag;',
      '  display:inline-flex;align-items:center;gap:4px;flex-shrink:0;',
      '  height:20px;padding:0 6px;margin-inline-start:2px;',
      '  border-radius:6px;',
      '  border:1px solid var(--border, rgba(128,128,128,0.28));',
      '  background:color-mix(in srgb, var(--foreground, #888) 5%, transparent);',
      '  color:var(--muted-foreground, var(--foreground, #888));',
      '  font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;',
      '  font-size:11px;font-weight:500;line-height:1;letter-spacing:0.01em;',
      '  white-space:nowrap;cursor:pointer;user-select:none;',
      '  transition:color .14s ease,background-color .14s ease,border-color .14s ease;',
      '}',
      '[' + BADGE_ATTR + '="true"]:hover,[' + BADGE_ATTR + '="true"]:focus-visible{',
      '  color:var(--foreground, inherit);',
      '  background:color-mix(in srgb, var(--foreground, #888) 10%, transparent);',
      '  border-color:color-mix(in srgb, var(--foreground, #888) 26%, transparent);',
      '  outline:none;',
      '}',
      '[' + BADGE_ATTR + '="true"][data-copied="true"]{',
      '  color:var(--success, #16a34a);',
      '  background:color-mix(in srgb, var(--success, #16a34a) 12%, transparent);',
      '  border-color:color-mix(in srgb, var(--success, #16a34a) 42%, transparent);',
      '}',
      '[' + BADGE_ATTR + '="true"] svg{width:11px;height:11px;flex-shrink:0;opacity:.85;}',
      '[' + BADGE_ATTR + '="true"] .agy-uuid-short{direction:ltr;unicode-bidi:isolate;}',
      '[' + TOOLTIP_ATTR + '="true"]{',
      '  position:fixed;top:0;left:0;z-index:2147483000;pointer-events:none;',
      '  display:inline-flex;align-items:center;gap:8px;',
      '  padding:5px 9px;border-radius:8px;',
      '  border:1px solid var(--card-border, var(--border, rgba(128,128,128,0.28)));',
      '  background:color-mix(in srgb, var(--background, #fff) 92%, var(--card, #fff));',
      '  color:var(--foreground, #111);',
      '  box-shadow:0 6px 20px rgba(0,0,0,0.16);',
      '  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);',
      '  font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;',
      '  font-size:11.5px;line-height:1.2;white-space:nowrap;',
      '  opacity:0;transform:translateY(-2px);',
      '  transition:opacity .12s ease,transform .12s ease;',
      '}',
      '[' + TOOLTIP_ATTR + '="true"][data-visible="true"]{opacity:1;transform:translateY(0);}',
      '[' + TOOLTIP_ATTR + '="true"] .agy-uuid-value{direction:ltr;unicode-bidi:isolate;}',
      '[' + TOOLTIP_ATTR + '="true"] .agy-uuid-hint{',
      '  font-family:system-ui,-apple-system,sans-serif;font-size:10.5px;',
      '  color:var(--muted-foreground, #666);',
      '}',
      '[' + TOOLTIP_ATTR + '="true"][data-copied="true"] .agy-uuid-hint{',
      '  color:var(--success, #16a34a);font-weight:600;',
      '}',
    ].join('\\n');
  }

  function renderIcon(isCopied) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNS, 'path');
    if (isCopied) {
      path.setAttribute('d', 'M3.5 8.5L6.5 11.5L12.5 4.5');
    } else {
      path.setAttribute('d', 'M5.5 5.5H3.5C2.95 5.5 2.5 5.95 2.5 6.5V12.5C2.5 13.05 2.95 13.5 3.5 13.5H9.5C10.05 13.5 10.5 13.05 10.5 12.5V10.5M6.5 2.5H12.5C13.05 2.5 13.5 2.95 13.5 3.5V9.5C13.5 10.05 13.05 10.5 12.5 10.5H6.5C5.95 10.5 5.5 10.05 5.5 9.5V3.5C5.5 2.95 5.95 2.5 6.5 2.5Z');
    }
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.45');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    return svg;
  }

  function updateBadgeContent() {
    if (!badgeEl || !currentUuid) return;
    currentLocale = detectHostLocale();
    currentRtl = isHostRtl(currentLocale);
    const msg = getLocaleMessages(currentLocale);
    const shortId = currentUuid.slice(0, 8);
    badgeEl.dataset.uuid = currentUuid;
    badgeEl.dataset.copied = copied ? 'true' : 'false';
    badgeEl.setAttribute(
      'aria-label',
      'UUID ' + currentUuid + ' — ' + (copied ? msg.copied : msg.clickToCopy),
    );
    badgeEl.textContent = '';
    const span = document.createElement('span');
    span.className = 'agy-uuid-short';
    span.dir = 'ltr';
    span.textContent = shortId;
    badgeEl.appendChild(span);
    badgeEl.appendChild(renderIcon(copied));
  }

  function ensureTooltip() {
    if (tooltipEl && tooltipEl.isConnected) return tooltipEl;
    tooltipEl = document.querySelector('[' + TOOLTIP_ATTR + '="true"]');
    if (!tooltipEl) {
      tooltipEl = document.createElement('div');
      tooltipEl.setAttribute(TOOLTIP_ATTR, 'true');
      tooltipEl.setAttribute('role', 'tooltip');
      (document.body || document.documentElement).appendChild(tooltipEl);
    }
    return tooltipEl;
  }

  function updateTooltip() {
    if (!currentUuid || !badgeEl || !badgeEl.isConnected || !hoverVisible) {
      if (tooltipEl) tooltipEl.dataset.visible = 'false';
      return;
    }
    currentLocale = detectHostLocale();
    currentRtl = isHostRtl(currentLocale);
    const msg = getLocaleMessages(currentLocale);
    const tip = ensureTooltip();
    tip.dir = currentRtl ? 'rtl' : 'ltr';
    tip.dataset.copied = copied ? 'true' : 'false';
    tip.textContent = '';
    const uuidSpan = document.createElement('span');
    uuidSpan.className = 'agy-uuid-value';
    uuidSpan.dir = 'ltr';
    uuidSpan.textContent = currentUuid;
    const hintSpan = document.createElement('span');
    hintSpan.className = 'agy-uuid-hint';
    hintSpan.textContent = copied ? msg.copied : msg.clickToCopy;
    tip.appendChild(uuidSpan);
    tip.appendChild(hintSpan);

    const rect = badgeEl.getBoundingClientRect();
    tip.dataset.visible = 'true';
    const tipRect = tip.getBoundingClientRect();
    const pad = 8;
    const preferredLeft = currentRtl ? rect.right - tipRect.width : rect.left;
    const left = Math.max(pad, Math.min(preferredLeft, window.innerWidth - tipRect.width - pad));
    const top = Math.min(rect.bottom + 6, window.innerHeight - tipRect.height - pad);
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }

  function hideTooltip() {
    hoverVisible = false;
    if (tooltipEl) tooltipEl.dataset.visible = 'false';
  }

  async function copyUuid(text) {
    if (!text) return false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function onClick(ev) {
    ev.stopPropagation();
    ev.preventDefault();
    if (!currentUuid) return;
    copyUuid(currentUuid).then((ok) => {
      if (!ok || disposed) return;
      copied = true;
      hoverVisible = true;
      updateBadgeContent();
      updateTooltip();
      if (copiedTimer) clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => {
        copiedTimer = null;
        if (disposed) return;
        copied = false;
        updateBadgeContent();
        updateTooltip();
      }, 1400);
    });
  }

  function onMouseEnter() {
    hoverVisible = true;
    updateTooltip();
  }

  function onMouseLeave() {
    hideTooltip();
  }

  function onFocus() {
    hoverVisible = true;
    updateTooltip();
  }

  function onBlur() {
    hideTooltip();
  }

  function onPointerDown(ev) {
    ev.stopPropagation();
  }

  function createBadge() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute(BADGE_ATTR, 'true');
    btn.addEventListener('click', onClick);
    btn.addEventListener('pointerdown', onPointerDown);
    btn.addEventListener('mouseenter', onMouseEnter);
    btn.addEventListener('mouseleave', onMouseLeave);
    btn.addEventListener('focus', onFocus);
    btn.addEventListener('blur', onBlur);
    return btn;
  }

  function detachBadge() {
    hideTooltip();
    if (badgeEl && badgeEl.parentElement) {
      badgeEl.remove();
    }
  }

  function sync() {
    if (disposed) return;
    const nextUuid = extractUuid();
    if (!nextUuid) {
      currentUuid = null;
      copied = false;
      detachBadge();
      return;
    }
    const mount = findMountPoint();
    if (!mount) {
      detachBadge();
      return;
    }
    ensureStyle();
    if (!badgeEl) badgeEl = createBadge();
    const uuidChanged = nextUuid !== currentUuid;
    currentUuid = nextUuid;
    if (uuidChanged) {
      copied = false;
      if (copiedTimer) {
        clearTimeout(copiedTimer);
        copiedTimer = null;
      }
    }
    const expectedNext = mount.after ? mount.after.nextSibling : mount.parent.firstChild;
    if (badgeEl.parentElement !== mount.parent || badgeEl !== expectedNext) {
      mount.parent.insertBefore(badgeEl, expectedNext);
    }
    updateBadgeContent();
    if (hoverVisible) updateTooltip();
  }

  function scheduleSync() {
    if (disposed || scheduleTimer) return;
    scheduleTimer = setTimeout(() => {
      scheduleTimer = null;
      sync();
    }, 80);
  }

  function wrappedPushState(...args) {
    const ret = origPushState.apply(this, args);
    scheduleSync();
    return ret;
  }

  function wrappedReplaceState(...args) {
    const ret = origReplaceState.apply(this, args);
    scheduleSync();
    return ret;
  }

  function onNavEvent() {
    scheduleSync();
  }

  function onViewportChange() {
    hideTooltip();
  }

  function onLocaleChange() {
    if (disposed) return;
    const nextLocale = detectHostLocale();
    const nextRtl = isHostRtl(nextLocale);
    if (nextLocale === currentLocale && nextRtl === currentRtl) return;
    currentLocale = nextLocale;
    currentRtl = nextRtl;
    updateBadgeContent();
    if (hoverVisible) updateTooltip();
  }

  function onMutations(mutations) {
    if (disposed) return;
    // Fast path: ignore high-frequency mutations inside our own nodes or when already synced.
    const urlUuid = extractUuid();
    if (urlUuid === currentUuid && badgeEl && badgeEl.isConnected && urlUuid) {
      return;
    }
    for (const m of mutations) {
      const target = m.target;
      if (target && target.nodeType === 1 && (target.hasAttribute?.(BADGE_ATTR) || target.hasAttribute?.(TOOLTIP_ATTR))) {
        continue;
      }
      scheduleSync();
      return;
    }
  }

  history.pushState = wrappedPushState;
  history.replaceState = wrappedReplaceState;
  window.addEventListener('popstate', onNavEvent);
  window.addEventListener('hashchange', onNavEvent);
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('scroll', onViewportChange, true);
  window.addEventListener('languagechange', onLocaleChange);

  if (document.documentElement) {
    langObserver = new MutationObserver(onLocaleChange);
    langObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang', 'dir'],
    });
  }

  observer = new MutationObserver(onMutations);
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      if (!disposed && document.body) {
        if (!langObserver && document.documentElement) {
          langObserver = new MutationObserver(onLocaleChange);
          langObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['lang', 'dir'],
          });
        }
        observer.observe(document.body, { childList: true, subtree: true });
        sync();
      }
    }, { once: true });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (scheduleTimer) { clearTimeout(scheduleTimer); scheduleTimer = null; }
    if (copiedTimer) { clearTimeout(copiedTimer); copiedTimer = null; }
    if (observer) { observer.disconnect(); observer = null; }
    if (langObserver) { langObserver.disconnect(); langObserver = null; }
    if (history.pushState === wrappedPushState) history.pushState = origPushState;
    if (history.replaceState === wrappedReplaceState) history.replaceState = origReplaceState;
    window.removeEventListener('popstate', onNavEvent);
    window.removeEventListener('hashchange', onNavEvent);
    window.removeEventListener('resize', onViewportChange);
    window.removeEventListener('scroll', onViewportChange, true);
    window.removeEventListener('languagechange', onLocaleChange);
    if (badgeEl) {
      badgeEl.removeEventListener('click', onClick);
      badgeEl.removeEventListener('pointerdown', onPointerDown);
      badgeEl.removeEventListener('mouseenter', onMouseEnter);
      badgeEl.removeEventListener('mouseleave', onMouseLeave);
      badgeEl.removeEventListener('focus', onFocus);
      badgeEl.removeEventListener('blur', onBlur);
      badgeEl.remove();
      badgeEl = null;
    }
    if (tooltipEl) { tooltipEl.remove(); tooltipEl = null; }
    if (styleEl) { styleEl.remove(); styleEl = null; }
    if (window[GLOBAL_KEY]?.version === VERSION) {
      delete window[GLOBAL_KEY];
    }
  }

  window[GLOBAL_KEY] = {
    version: VERSION,
    sync,
    dispose,
    getUuid: () => currentUuid,
    getLocale: () => currentLocale,
  };
  sync();
})();`;
}

export const DISPOSE_EXPR = `(() => {
  const api = window[${JSON.stringify(BADGE_GLOBAL_KEY)}];
  if (api && typeof api.dispose === 'function') { api.dispose(); return true; }
  return false;
})()`;
