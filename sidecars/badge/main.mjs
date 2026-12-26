/**
 * @fileoverview Background sidecar daemon for Session UUID Badge.
 * Connects read-only to Antigravity's local loopback CDP port (when launched with
 * --remote-debugging-port=0), injects the badge into hub pages, and cleanly removes
 * all DOM nodes/listeners when stopped or disabled.
 */

import { CdpSession, listHubTargets, readActiveCdpPort } from './cdp-client.mjs';
import { buildInjectScript, DISPOSE_EXPR } from './injector.mjs';

const POLL_INTERVAL_MS = 2500;
const INJECT_SCRIPT = buildInjectScript();

/** @type {Map<string, { session: CdpSession, scriptId: string | null }>} */
const attached = new Map();
let shuttingDown = false;
let lastStatus = '';
let pollTimer = null;

function logOnce(key, message) {
  if (lastStatus === key) return;
  lastStatus = key;
  console.log(`[antigravity-uuid-badge] ${message}`);
}

async function attachTarget(target) {
  const targetId = String(target.id || target.webSocketDebuggerUrl);
  if (attached.has(targetId) || shuttingDown) return;

  const session = new CdpSession(target.webSocketDebuggerUrl, () => {
    attached.delete(targetId);
  });

  attached.set(targetId, { session, scriptId: null });
  try {
    await session.connect();
    await session.send('Page.enable');
    const reg = await session.send('Page.addScriptToEvaluateOnNewDocument', {
      source: INJECT_SCRIPT,
    });
    const entry = attached.get(targetId);
    if (entry) entry.scriptId = reg?.identifier || null;
    await session.send('Runtime.evaluate', {
      expression: INJECT_SCRIPT,
      returnByValue: true,
    });
    logOnce(`attached:${attached.size}`, `attached to ${attached.size} hub window(s)`);
  } catch (err) {
    attached.delete(targetId);
    session.close();
    logOnce(`attach-err:${err.message}`, `attach failed: ${err.message}`);
  }
}

async function reconcile() {
  if (shuttingDown) return;
  const port = readActiveCdpPort();
  if (!port) {
    logOnce('no-port', 'DevToolsActivePort not found (start Antigravity with --remote-debugging-port=0)');
    for (const [id, entry] of attached) {
      entry.session.close();
      attached.delete(id);
    }
    return;
  }

  let targets;
  try {
    targets = await listHubTargets(port);
  } catch (err) {
    logOnce(`list-err:${err.message}`, `CDP endpoint unavailable on 127.0.0.1:${port}`);
    return;
  }

  const liveIds = new Set(targets.map((t) => String(t.id || t.webSocketDebuggerUrl)));
  for (const [id, entry] of attached) {
    if (!liveIds.has(id)) {
      entry.session.close();
      attached.delete(id);
    }
  }

  for (const target of targets) {
    await attachTarget(target);
  }

  if (targets.length === 0) {
    logOnce('no-hub', 'no Antigravity hub window target found yet');
  }
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  console.log(`[antigravity-uuid-badge] shutting down (${signal}), cleaning up renderer badge...`);
  const jobs = [];
  for (const [id, entry] of attached) {
    attached.delete(id);
    jobs.push(
      (async () => {
        try {
          if (entry.scriptId) {
            await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', {
              identifier: entry.scriptId,
            }, 1500);
          }
          await entry.session.send('Runtime.evaluate', {
            expression: DISPOSE_EXPR,
            returnByValue: true,
          }, 1500);
        } catch {
          // Best-effort cleanup if window is already closing.
        } finally {
          entry.session.close();
        }
      })(),
    );
  }
  await Promise.allSettled(jobs);
  process.exit(0);
}

process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
process.on('SIGINT', () => { void shutdown('SIGINT'); });
if (process.platform === 'win32') {
  process.on('SIGBREAK', () => { void shutdown('SIGBREAK'); });
}

console.log('[antigravity-uuid-badge] sidecar started');
await reconcile();
pollTimer = setInterval(() => {
  void reconcile();
}, POLL_INTERVAL_MS);
