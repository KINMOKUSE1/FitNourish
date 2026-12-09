import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  '/home/jaythan/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell',
  '/home/jaythan/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome',
  process.env.CHROMIUM_PATH,
].filter(Boolean);

export function findChromium() {
  for (const path of CANDIDATES) if (existsSync(path)) return path;
  throw new Error('未找到 Chromium；可设置 CHROMIUM_PATH 后重试');
}

export class CdpConnection {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.waiters = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
        return;
      }
      if (msg.method) {
        this.waiters = this.waiters.filter((waiter) => {
          if (waiter.method !== msg.method) return true;
          if (waiter.sessionId && waiter.sessionId !== msg.sessionId) return true;
          waiter.resolve(msg.params);
          return false;
        });
      }
    });
  }

  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('CDP WebSocket 连接失败')), { once: true });
    });
    return new CdpConnection(ws);
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    const promise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('CDP 超时: ' + method));
      }, 20000);
      this.pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
    });
    this.ws.send(JSON.stringify(payload));
    return promise;
  }

  waitEvent(method, sessionId, timeout = 15000) {
    return new Promise((resolve, reject) => {
      const waiter = { method, sessionId, resolve };
      this.waiters.push(waiter);
      setTimeout(() => {
        this.waiters = this.waiters.filter((item) => item !== waiter);
        reject(new Error('等待事件超时: ' + method));
      }, timeout);
    });
  }

  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

export async function launchBrowser() {
  const binary = findChromium();
  const userDataDir = mkdtempSync(join(tmpdir(), 'fitnourish-cdp-'));
  const child = spawn(binary, [
    '--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', '--user-data-dir=' + userDataDir,
    '--hide-scrollbars', '--mute-audio', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => reject(new Error('Chromium 启动超时: ' + buffer)), 20000);
    const onData = (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    };
    child.stderr.on('data', onData);
    child.stdout.on('data', onData);
    child.on('error', (error) => { clearTimeout(timer); reject(error); });
    child.on('exit', (code) => {
      if (!buffer.includes('DevTools listening')) {
        clearTimeout(timer);
        reject(new Error('Chromium 退出，code=' + code + '\n' + buffer));
      }
    });
  });

  const connection = await CdpConnection.connect(wsUrl);
  return {
    child,
    connection,
    async newPage() {
      const { browserContextId } = await connection.send('Target.createBrowserContext', { disposeOnDetach: true });
      const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
      await connection.send('Page.enable', {}, sessionId);
      await connection.send('Runtime.enable', {}, sessionId);
      return new Page(connection, sessionId);
    },
    close() {
      connection.close();
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
      try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
    },
  };
}

export class Page {
  constructor(connection, sessionId) {
    this.connection = connection;
    this.sessionId = sessionId;
  }

  async navigate(url, timeout = 15000) {
    const loaded = this.connection.waitEvent('Page.loadEventFired', this.sessionId, timeout);
    await this.connection.send('Page.navigate', { url }, this.sessionId);
    await loaded;
  }

  async eval(expression) {
    const result = await this.connection.send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true, userGesture: true,
    }, this.sessionId);
    if (result.exceptionDetails) {
      throw new Error('页面脚本异常: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
    }
    return result.result?.value;
  }

  async waitFor(expression, timeout = 15000, interval = 100) {
    const deadline = Date.now() + timeout;
    let last;
    while (Date.now() < deadline) {
      try {
        last = await this.eval('Boolean(' + expression + ')');
        if (last) return true;
      } catch (error) { last = error.message; }
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
    throw new Error('等待条件超时: ' + expression + '；最后结果: ' + last);
  }

  async click(selector) {
    await this.waitFor('document.querySelector(' + JSON.stringify(selector) + ')');
    await this.eval('document.querySelector(' + JSON.stringify(selector) + ').click()');
  }

  async fill(selector, value) {
    await this.eval('(() => { const el = document.querySelector(' + JSON.stringify(selector) +
      '); el.value = ' + JSON.stringify(value) + '; el.dispatchEvent(new Event("input", { bubbles: true })); })()');
  }

  async text(selector) {
    return this.eval('document.querySelector(' + JSON.stringify(selector) + ')?.innerText || ""');
  }

  async setViewport(width = 1280, height = 900) {
    await this.connection.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: false,
    }, this.sessionId);
  }

  async submit(selector) {
    await this.eval('document.querySelector(' + JSON.stringify(selector) + ').requestSubmit()');
  }
}
