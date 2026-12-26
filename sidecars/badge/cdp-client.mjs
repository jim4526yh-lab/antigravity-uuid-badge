/**
 * @fileoverview Zero-dependency loopback-only CDP helpers for Session UUID Badge.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const HUB_PAGE_URL_RE = /^https?:\/\/127\.0\.0\.1:\d+\//;
export const LOOPBACK_WS_RE = /^ws:\/\/127\.0\.0\.1:\d+\//;

/**
 * Returns candidate DevToolsActivePort file paths for the current platform.
 * @param {NodeJS.Platform} [platform]
 * @param {string} [home]
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string[]}
 */
export function getDevToolsPortCandidates(
  platform = process.platform,
  home = os.homedir(),
  env = process.env,
) {
  const pathMod = platform === 'win32' ? path.win32 : path.posix;
  const out = [];
  const pushUnique = (candidate) => {
    if (candidate && !out.includes(candidate)) out.push(candidate);
  };
  if (env?.ANTIGRAVITY_USER_DATA_DIR) {
    pushUnique(pathMod.join(env.ANTIGRAVITY_USER_DATA_DIR, 'DevToolsActivePort'));
  }
  if (platform === 'darwin') {
    pushUnique(pathMod.join(home, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'));
    pushUnique(pathMod.join(home, 'Library', 'Application Support', 'Antigravity Desktop', 'DevToolsActivePort'));
  } else if (platform === 'win32') {
    const appData = env?.APPDATA || (home ? pathMod.join(home, 'AppData', 'Roaming') : '');
    const localAppData = env?.LOCALAPPDATA || (home ? pathMod.join(home, 'AppData', 'Local') : '');
    if (appData) pushUnique(pathMod.join(appData, 'Antigravity', 'DevToolsActivePort'));
    if (localAppData) pushUnique(pathMod.join(localAppData, 'Antigravity', 'DevToolsActivePort'));
  } else {
    const xdg = env?.XDG_CONFIG_HOME || pathMod.join(home, '.config');
    pushUnique(pathMod.join(xdg, 'Antigravity', 'DevToolsActivePort'));
  }
  return out;
}

/**
 * Reads the active loopback CDP port from DevToolsActivePort, or null if absent/invalid.
 * @param {string[]} [candidates]
 * @returns {number | null}
 */
export function readActiveCdpPort(candidates = getDevToolsPortCandidates()) {
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const firstLine = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/)[0]?.trim();
      const port = Number(firstLine);
      if (Number.isInteger(port) && port > 0 && port <= 65535) {
        return port;
      }
    } catch {
      // Ignore transient read/permission errors.
    }
  }
  return null;
}

/**
 * Strictly accepts only Antigravity main hub loopback page targets.
 * Excludes OAuth/external pages, data URLs, DevTools, and iframes.
 * @param {unknown} target
 * @returns {boolean}
 */
export function isHubPageTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const t = /** @type {{ type?: unknown, url?: unknown, webSocketDebuggerUrl?: unknown }} */ (target);
  return (
    t.type === 'page' &&
    typeof t.url === 'string' &&
    HUB_PAGE_URL_RE.test(t.url) &&
    typeof t.webSocketDebuggerUrl === 'string' &&
    LOOPBACK_WS_RE.test(t.webSocketDebuggerUrl)
  );
}

/**
 * Lists matching Antigravity hub targets from the loopback CDP endpoint.
 * @param {number} port
 * @param {number} [timeoutMs]
 */
export async function listHubTargets(port, timeoutMs = 2000) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`CDP /json/list returned HTTP ${res.status}`);
  }
  const list = await res.json();
  if (!Array.isArray(list)) return [];
  return list.filter(isHubPageTarget);
}

/**
 * Minimal loopback CDP WebSocket session backed by Node's native WebSocket.
 */
export class CdpSession {
  /**
   * @param {string} wsUrl
   * @param {() => void} [onClose]
   */
  constructor(wsUrl, onClose) {
    if (!LOOPBACK_WS_RE.test(wsUrl)) {
      throw new Error(`Refusing non-loopback CDP WebSocket URL: ${wsUrl}`);
    }
    this.wsUrl = wsUrl;
    this.onClose = onClose;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.closed = false;
  }

  /** @param {number} [timeoutMs] */
  connect(timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { ws.close(); } catch {}
          reject(new Error('CDP WebSocket connect timeout'));
        }
      }, timeoutMs);

      ws.addEventListener('open', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve();
        }
      });

      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (typeof msg.id === 'number' && this.pending.has(msg.id)) {
          const entry = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          clearTimeout(entry.timer);
          if (msg.error) {
            entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          } else {
            entry.resolve(msg.result);
          }
        }
      });

      ws.addEventListener('error', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('CDP WebSocket error'));
        }
      });

      ws.addEventListener('close', () => {
        this.closed = true;
        clearTimeout(timer);
        for (const [, entry] of this.pending) {
          clearTimeout(entry.timer);
          entry.reject(new Error('CDP session closed'));
        }
        this.pending.clear();
        if (typeof this.onClose === 'function') this.onClose();
      });
    });
  }

  /**
   * @param {string} method
   * @param {Record<string, unknown>} [params]
   * @param {number} [timeoutMs]
   */
  send(method, params = {}, timeoutMs = 4000) {
    if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('CDP session not open'));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  close() {
    this.closed = true;
    try {
      this.ws?.close();
    } catch {
      // Ignore close error.
    }
  }
}
