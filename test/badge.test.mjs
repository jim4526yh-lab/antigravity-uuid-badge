/**
 * @fileoverview Unit and DOM-simulation tests for Session UUID Badge
 * (Node built-in test runner, zero third-party dependencies).
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  getDevToolsPortCandidates,
  isHubPageTarget,
  LOOPBACK_WS_RE,
} from '../sidecars/badge/cdp-client.mjs';
import {
  ANTIGRAVITY_SUPPORTED_LOCALES,
  getMessages,
  isRtlDirection,
  RAW_MESSAGES,
  resolveHostLocale,
  resolveLocaleTag,
} from '../sidecars/badge/i18n.mjs';
import {
  BADGE_GLOBAL_KEY,
  BADGE_VERSION,
  buildInjectScript,
  DISPOSE_EXPR,
  extractConversationUuid,
} from '../sidecars/badge/injector.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('plugin.json and sidecar.json are valid and stay within allowed fields', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugin.json'), 'utf8'));
  const allowed = new Set([
    'name', 'description', 'logo', 'suggestedPrompts', 'displayName',
    'version', 'author', 'homepage', 'repository', 'disabled',
  ]);
  for (const key of Object.keys(manifest)) {
    assert.ok(allowed.has(key), `Unexpected top-level field in plugin.json: ${key}`);
  }
  assert.equal(manifest.name, 'antigravity-uuid-badge');
  assert.equal(manifest.version, BADGE_VERSION);
  assert.ok(fs.existsSync(path.join(ROOT, manifest.logo)));

  const sidecar = JSON.parse(fs.readFileSync(path.join(ROOT, 'sidecars/badge/sidecar.json'), 'utf8'));
  assert.equal(sidecar.command, 'node');
  assert.deepEqual(sidecar.args, ['main.mjs']);
  assert.equal(sidecar.has_web_ui, false);
});

test('extractConversationUuid handles route path, query fallback, and ignores project UUID', () => {
  const cid = '7a747cc6-30ac-4851-85d0-d1500453eb7b';
  const pid = '2cf10396-fa87-4805-88e4-e2d8af9452bf';
  assert.equal(
    extractConversationUuid(`http://127.0.0.1:56028/c/${cid}?project=${pid}`),
    cid,
  );
  assert.equal(
    extractConversationUuid(`http://127.0.0.1:56028/c/${cid.toUpperCase()}/`),
    cid,
  );
  assert.equal(
    extractConversationUuid(`http://127.0.0.1:56028/?conversationId=${cid}`),
    cid,
  );
  assert.equal(
    extractConversationUuid(`http://127.0.0.1:56028/?project=${pid}`),
    null,
  );
  assert.equal(extractConversationUuid('http://127.0.0.1:56028/settings'), null);
  assert.equal(extractConversationUuid('not-a-url'), null);
});

test('isHubPageTarget allows only loopback hub pages and rejects external/data/iframe targets', () => {
  assert.equal(isHubPageTarget({
    type: 'page',
    url: 'http://127.0.0.1:56028/c/7a747cc6-30ac-4851-85d0-d1500453eb7b',
    webSocketDebuggerUrl: 'ws://127.0.0.1:56001/devtools/page/1',
  }), true);
  assert.equal(isHubPageTarget({
    type: 'page',
    url: 'https://accounts.google.com/o/oauth2/auth',
    webSocketDebuggerUrl: 'ws://127.0.0.1:56001/devtools/page/2',
  }), false);
  assert.equal(isHubPageTarget({
    type: 'page',
    url: 'data:text/html,<html></html>',
    webSocketDebuggerUrl: 'ws://127.0.0.1:56001/devtools/page/3',
  }), false);
  assert.equal(isHubPageTarget({
    type: 'iframe',
    url: 'http://127.0.0.1:56028/embed',
    webSocketDebuggerUrl: 'ws://127.0.0.1:56001/devtools/page/4',
  }), false);
  assert.equal(isHubPageTarget({
    type: 'page',
    url: 'http://127.0.0.1:56028/',
    webSocketDebuggerUrl: 'ws://evil.example.com:9222/devtools/page/5',
  }), false);
  assert.equal(LOOPBACK_WS_RE.test('ws://127.0.0.1:1234/devtools/page/1'), true);
});

test('getDevToolsPortCandidates returns expected platform paths', () => {
  const mac = getDevToolsPortCandidates('darwin', '/Users/alice', {});
  assert.equal(mac[0], '/Users/alice/Library/Application Support/Antigravity/DevToolsActivePort');
  assert.equal(mac[1], '/Users/alice/Library/Application Support/Antigravity Desktop/DevToolsActivePort');

  const win = getDevToolsPortCandidates('win32', 'C:\\Users\\alice', {
    APPDATA: 'C:\\Users\\alice\\AppData\\Roaming',
    LOCALAPPDATA: 'C:\\Users\\alice\\AppData\\Local',
  });
  assert.deepEqual(win, [
    'C:\\Users\\alice\\AppData\\Roaming\\Antigravity\\DevToolsActivePort',
    'C:\\Users\\alice\\AppData\\Local\\Antigravity\\DevToolsActivePort',
  ]);

  const winFallback = getDevToolsPortCandidates('win32', 'C:\\Users\\alice', {});
  assert.deepEqual(winFallback, [
    'C:\\Users\\alice\\AppData\\Roaming\\Antigravity\\DevToolsActivePort',
    'C:\\Users\\alice\\AppData\\Local\\Antigravity\\DevToolsActivePort',
  ]);

  const winDedup = getDevToolsPortCandidates('win32', 'C:\\Users\\alice', {
    APPDATA: 'C:\\Custom',
    LOCALAPPDATA: 'C:\\Custom',
  });
  assert.deepEqual(winDedup, ['C:\\Custom\\Antigravity\\DevToolsActivePort']);

  const winOverride = getDevToolsPortCandidates('win32', 'C:\\Users\\alice', {
    ANTIGRAVITY_USER_DATA_DIR: 'D:\\AgyData',
    APPDATA: 'C:\\Users\\alice\\AppData\\Roaming',
  });
  assert.equal(winOverride[0], 'D:\\AgyData\\DevToolsActivePort');

  const linux = getDevToolsPortCandidates('linux', '/home/alice', { XDG_CONFIG_HOME: '/home/alice/.cfg' });
  assert.equal(linux[0], '/home/alice/.cfg/Antigravity/DevToolsActivePort');
});

test('sidecar main.mjs stays alive waiting for DevToolsActivePort instead of exiting immediately', async () => {
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-uuid-badge-test-'));
  const child = spawn(process.execPath, [path.join(ROOT, 'sidecars/badge/main.mjs')], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      HOME: emptyDir,
      USERPROFILE: emptyDir,
      APPDATA: path.join(emptyDir, 'AppData', 'Roaming'),
      LOCALAPPDATA: path.join(emptyDir, 'AppData', 'Local'),
      XDG_CONFIG_HOME: path.join(emptyDir, '.config'),
      ANTIGRAVITY_USER_DATA_DIR: '',
    },
  });
  let exitedEarly = false;
  let exitCode = null;
  let stdout = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.once('exit', (code) => {
    exitedEarly = true;
    exitCode = code;
  });
  try {
    await new Promise((r) => setTimeout(r, 350));
    assert.equal(exitedEarly, false, `Sidecar exited early with code ${exitCode}; stdout=${stdout}`);
    assert.ok(stdout.includes('DevToolsActivePort not found'), `Unexpected stdout: ${stdout}`);
  } finally {
    child.kill();
    await new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) resolve();
      else child.once('exit', () => resolve());
    });
    fs.rmSync(emptyDir, { recursive: true, force: true });
  }
});

test('i18n covers all 30 official Antigravity locales with non-empty translations', () => {
  assert.equal(ANTIGRAVITY_SUPPORTED_LOCALES.length, 30);
  for (const locale of ANTIGRAVITY_SUPPORTED_LOCALES) {
    assert.ok(Object.prototype.hasOwnProperty.call(RAW_MESSAGES, locale), `Missing locale: ${locale}`);
    assert.equal(resolveLocaleTag(locale), locale);
    const msg = getMessages(locale);
    assert.equal(msg.locale, locale);
    assert.ok(msg.clickToCopy.trim().length > 0, `Empty clickToCopy for ${locale}`);
    assert.ok(msg.copied.trim().length > 0, `Empty copied for ${locale}`);
    assert.notEqual(msg.clickToCopy, msg.copied, `Identical hints for ${locale}`);
  }
});

test('resolveLocaleTag handles BCP-47 scripts, regions, legacy codes, and pseudo-locale', () => {
  assert.equal(resolveLocaleTag('zh_CN'), 'zh-CN');
  assert.equal(resolveLocaleTag('zh-Hans-JP'), 'zh-CN');
  assert.equal(resolveLocaleTag('zh-SG'), 'zh-CN');
  assert.equal(resolveLocaleTag('zh'), 'zh-CN');
  assert.equal(resolveLocaleTag('zh-Hant-TW'), 'zh-TW');
  assert.equal(resolveLocaleTag('zh-Hant'), 'zh-TW');
  assert.equal(resolveLocaleTag('zh-HK'), 'zh-HK');
  assert.equal(resolveLocaleTag('zh-Hant-MO'), 'zh-HK');

  assert.equal(resolveLocaleTag('es-MX'), 'es-419');
  assert.equal(resolveLocaleTag('es-AR'), 'es-419');
  assert.equal(resolveLocaleTag('es-419'), 'es-419');
  assert.equal(resolveLocaleTag('es-ES'), 'es');
  assert.equal(resolveLocaleTag('es'), 'es');

  assert.equal(resolveLocaleTag('pt-BR'), 'pt-BR');
  assert.equal(resolveLocaleTag('pt'), 'pt-BR');
  assert.equal(resolveLocaleTag('pt-AO'), 'pt-BR');
  assert.equal(resolveLocaleTag('pt-PT'), 'pt-PT');

  assert.equal(resolveLocaleTag('en-XA'), 'en');
  assert.equal(resolveLocaleTag('en-GB'), 'en');
  assert.equal(resolveLocaleTag('fr-CA'), 'fr');
  assert.equal(resolveLocaleTag('de-AT'), 'de');
  assert.equal(resolveLocaleTag('uz-Latn-UZ'), 'uz');
  assert.equal(resolveLocaleTag('kk-Cyrl-KZ'), 'kk');
  assert.equal(resolveLocaleTag('tl-PH'), 'fil');
  assert.equal(resolveLocaleTag('iw-IL'), 'he');
  assert.equal(resolveLocaleTag('in-ID'), 'id');
  assert.equal(resolveLocaleTag('no'), 'nb');
  assert.equal(resolveLocaleTag('unknown-XX'), null);
  assert.equal(resolveLocaleTag(''), null);
});

test('resolveHostLocale strictly follows Antigravity UI locale without leaking OS locale', () => {
  // Explicit Antigravity UI 'en' must stay 'en' even if macOS navigator is 'zh-CN'.
  assert.equal(
    resolveHostLocale({
      htmlLang: 'en',
      chromeUiLang: 'en',
      navigatorLanguages: ['zh-CN', 'ja-JP'],
      navigatorLanguage: 'zh-CN',
    }),
    'en',
  );
  // Explicit Antigravity UI 'ja' wins over OS 'zh-CN'.
  assert.equal(
    resolveHostLocale({
      htmlLang: 'ja',
      navigatorLanguages: ['zh-CN'],
      navigatorLanguage: 'zh-CN',
    }),
    'ja',
  );
  // Explicit unmapped Antigravity locale falls back cleanly to 'en' (not OS locale).
  assert.equal(
    resolveHostLocale({
      htmlLang: 'eo',
      navigatorLanguages: ['zh-CN'],
    }),
    'en',
  );
  // Empty htmlLang falls back to chromeUiLang.
  assert.equal(
    resolveHostLocale({
      htmlLang: '',
      chromeUiLang: 'kk',
      navigatorLanguages: ['en-US'],
    }),
    'kk',
  );
  // Both host signals empty fall back to navigatorLanguages.
  assert.equal(
    resolveHostLocale({
      htmlLang: '',
      chromeUiLang: '',
      navigatorLanguages: ['zh-Hans-JP', 'en-US'],
    }),
    'zh-CN',
  );
});

test('isRtlDirection respects explicit dir and RTL locale tags', () => {
  assert.equal(isRtlDirection('ar', ''), true);
  assert.equal(isRtlDirection('he', ''), true);
  assert.equal(isRtlDirection('fa', ''), true);
  assert.equal(isRtlDirection('ur', ''), true);
  assert.equal(isRtlDirection('en', 'rtl'), true);
  assert.equal(isRtlDirection('ar', 'ltr'), false);
  assert.equal(isRtlDirection('zh-CN', ''), false);
});

test('generated inject and dispose scripts compile cleanly with valid JS syntax', () => {
  const inject = buildInjectScript();
  assert.doesNotThrow(() => new vm.Script(inject, { filename: 'inject.js' }));
  assert.doesNotThrow(() => new vm.Script(DISPOSE_EXPR, { filename: 'dispose.js' }));
  assert.ok(inject.includes('-webkit-app-region:no-drag'));
  assert.ok(inject.includes('margin-inline-start:2px'));
  assert.ok(inject.includes('navigator.clipboard'));
  assert.ok(inject.includes('MutationObserver'));
  assert.ok(inject.includes('languagechange'));
  assert.ok(inject.includes('dispose'));
});

test('injected script localizes badge/tooltip, reacts to live <html lang/dir> changes, and disposes cleanly', async () => {
  const cid = '68175200-1f1e-44ea-aed4-ccf15a572964';
  const observers = [];
  const winListeners = new Map();
  let copiedText = '';

  class MockElement {
    constructor(tagName) {
      this.nodeType = 1;
      this.tagName = tagName.toUpperCase();
      this.attrs = new Map();
      this.dataset = {};
      this.style = {};
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
      this._textContent = '';
      this.className = '';
      this.dir = '';
      this.id = '';
      this.type = '';
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get firstElementChild() { return this.children[0] || null; }
    get firstChild() { return this.children[0] || null; }
    get nextSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 ? (this.parentElement.children[idx + 1] || null) : null;
    }
    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this.children = [];
      this._textContent = String(v);
    }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'id') this.id = String(v);
    }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    appendChild(child) {
      if (child.parentElement) child.remove();
      child.parentElement = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (child.parentElement) child.remove();
      child.parentElement = this;
      if (!ref) {
        this.children.push(child);
      } else {
        const idx = this.children.indexOf(ref);
        if (idx === -1) this.children.push(child);
        else this.children.splice(idx, 0, child);
      }
      return child;
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    dispatch(type, ev = {}) {
      const event = { stopPropagation() {}, preventDefault() {}, ...ev };
      for (const fn of this.listeners.get(type) || []) fn(event);
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (sel === 'nav' && cur.tagName === 'NAV') return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    getBoundingClientRect() {
      if (this.getAttribute('data-agy-session-uuid-tooltip') === 'true') {
        return { left: 0, right: 260, top: 0, bottom: 26, width: 260, height: 26 };
      }
      return { left: 320, right: 400, top: 10, bottom: 30, width: 80, height: 20 };
    }
  }

  const htmlEl = new MockElement('html');
  htmlEl.lang = 'zh-CN';
  htmlEl.dir = 'ltr';
  const headEl = new MockElement('head');
  const bodyEl = new MockElement('body');
  htmlEl.appendChild(headEl);
  htmlEl.appendChild(bodyEl);

  // Build localized Chinese breadcrumb structure (no English "Conversation:" aria-label).
  const outerRow = new MockElement('div');
  const navWrapper = new MockElement('div');
  const nav = new MockElement('nav');
  const ol = new MockElement('ol');
  const li = new MockElement('li');
  const seg = new MockElement('span');
  seg.setAttribute('data-testid', 'breadcrumb-segment');
  seg.setAttribute('aria-label', '对话：测试会话');
  li.appendChild(seg);
  ol.appendChild(li);
  nav.appendChild(ol);
  navWrapper.appendChild(nav);
  outerRow.appendChild(navWrapper);
  bodyEl.appendChild(outerRow);

  function findAll(root, pred, acc = []) {
    if (pred(root)) acc.push(root);
    for (const c of root.children) findAll(c, pred, acc);
    return acc;
  }

  const doc = {
    documentElement: htmlEl,
    head: headEl,
    body: bodyEl,
    createElement: (tag) => new MockElement(tag),
    createElementNS: (_ns, tag) => new MockElement(tag),
    getElementById: (id) => findAll(htmlEl, (el) => el.id === id)[0] || null,
    querySelector: (sel) => {
      if (sel === '[data-testid="breadcrumb-segment"][aria-label^="Conversation:"]') return null;
      if (sel === '[data-agy-session-uuid-tooltip="true"]') {
        return findAll(htmlEl, (el) => el.getAttribute('data-agy-session-uuid-tooltip') === 'true')[0] || null;
      }
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel === 'nav ol li:last-child [data-testid="breadcrumb-segment"]') return [seg];
      return [];
    },
    addEventListener: () => {},
  };

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.target = null;
      this.options = null;
      this.disconnected = false;
      observers.push(this);
    }
    observe(target, options) {
      this.target = target;
      this.options = options;
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  const win = {
    innerWidth: 1200,
    innerHeight: 800,
    document: doc,
    location: { pathname: `/c/${cid}`, search: '' },
    history: { pushState() {}, replaceState() {} },
    navigator: {
      language: 'zh-CN',
      languages: ['zh-CN'],
      clipboard: {
        writeText: async (text) => { copiedText = text; },
      },
    },
    chrome: { i18n: { getUILanguage: () => htmlEl.lang } },
    MutationObserver: MockMutationObserver,
    URLSearchParams,
    getComputedStyle: () => ({ display: 'flex' }),
    addEventListener: (type, fn) => {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      winListeners.get(type)?.delete(fn);
    },
    setTimeout,
    clearTimeout,
  };
  win.window = win;

  const ctx = vm.createContext(win);
  new vm.Script(buildInjectScript(), { filename: 'inject.js' }).runInContext(ctx);

  const api = win[BADGE_GLOBAL_KEY];
  assert.ok(api);
  assert.equal(api.version, BADGE_VERSION);
  assert.equal(api.getUuid(), cid);
  assert.equal(api.getLocale(), 'zh-CN');

  const badge = findAll(htmlEl, (el) => el.getAttribute('data-agy-session-uuid-badge') === 'true')[0];
  assert.ok(badge, 'Badge should mount even when breadcrumb aria-label is localized');
  assert.equal(badge.textContent, cid.slice(0, 8));
  assert.ok(badge.getAttribute('aria-label').includes('点击复制'));

  // Hover -> Chinese tooltip
  badge.dispatch('mouseenter');
  const tip = findAll(htmlEl, (el) => el.getAttribute('data-agy-session-uuid-tooltip') === 'true')[0];
  assert.ok(tip);
  assert.equal(tip.dataset.visible, 'true');
  assert.equal(tip.dir, 'ltr');
  assert.equal(tip.children[0].textContent, cid);
  assert.equal(tip.children[1].textContent, '点击复制');

  // Click -> copied state in Chinese
  badge.dispatch('click');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(copiedText, cid);
  assert.equal(tip.children[1].textContent, '已复制');
  assert.ok(badge.getAttribute('aria-label').includes('已复制'));

  // Live language switch to Japanese via <html lang="ja"> MutationObserver
  const langObs = observers.find((o) => o.target === htmlEl);
  assert.ok(langObs, 'Should observe documentElement lang/dir mutations');
  htmlEl.lang = 'ja';
  langObs.cb([{ type: 'attributes', attributeName: 'lang', target: htmlEl }]);
  assert.equal(api.getLocale(), 'ja');
  assert.equal(tip.children[1].textContent, 'コピーしました');
  assert.ok(badge.getAttribute('aria-label').includes('コピーしました'));

  // Live language switch to Arabic RTL via <html lang="ar" dir="rtl">
  htmlEl.lang = 'ar';
  htmlEl.dir = 'rtl';
  langObs.cb([{ type: 'attributes', attributeName: 'lang', target: htmlEl }]);
  assert.equal(api.getLocale(), 'ar');
  assert.equal(tip.dir, 'rtl');
  assert.equal(tip.children[0].dir, 'ltr');
  assert.equal(tip.children[1].textContent, 'تم النسخ');
  // RTL tooltip aligns right edge (400 - 260 = 140px)
  assert.equal(tip.style.left, '140px');

  // Dispose cleans up everything including both observers and window listeners
  const disposedResult = new vm.Script(DISPOSE_EXPR, { filename: 'dispose.js' }).runInContext(ctx);
  assert.equal(disposedResult, true);
  assert.equal(win[BADGE_GLOBAL_KEY], undefined);
  assert.ok(observers.every((o) => o.disconnected), 'All MutationObservers must be disconnected');
  assert.equal(winListeners.get('languagechange')?.size || 0, 0);
  assert.equal(findAll(htmlEl, (el) => el.getAttribute('data-agy-session-uuid-badge') === 'true').length, 0);
  assert.equal(findAll(htmlEl, (el) => el.getAttribute('data-agy-session-uuid-tooltip') === 'true').length, 0);
});
