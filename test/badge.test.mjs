/**
 * @fileoverview Unit and smoke tests for Session UUID Badge (Node built-in test runner).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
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
  assert.ok(mac[0].endsWith('Library/Application Support/Antigravity/DevToolsActivePort'));
  const win = getDevToolsPortCandidates('win32', 'C:\\Users\\alice', { APPDATA: 'C:\\Users\\alice\\AppData\\Roaming' });
  assert.ok(win.some((p) => p.includes('Antigravity') && p.endsWith('DevToolsActivePort')));
  const linux = getDevToolsPortCandidates('linux', '/home/alice', { XDG_CONFIG_HOME: '/home/alice/.cfg' });
  assert.equal(linux[0], '/home/alice/.cfg/Antigravity/DevToolsActivePort');
});

test('generated inject and dispose scripts compile cleanly with valid JS syntax', () => {
  const inject = buildInjectScript();
  assert.doesNotThrow(() => new vm.Script(inject, { filename: 'inject.js' }));
  assert.doesNotThrow(() => new vm.Script(DISPOSE_EXPR, { filename: 'dispose.js' }));
  assert.ok(inject.includes('-webkit-app-region:no-drag'));
  assert.ok(inject.includes('navigator.clipboard'));
  assert.ok(inject.includes('MutationObserver'));
  assert.ok(inject.includes('dispose'));
});
