const SESSION_KEY = 'fitnourish.session.v1';

/**
 * 会话只保存后端签发的 token 与显示信息；角色以 /api/auth/me 或登录响应为准。
 * storage 可注入，便于前端测试在 Node 中使用内存实现。
 */
export function createSessionStore(storage = globalThis.localStorage) {
  let cache;

  function read() {
    if (cache !== undefined) return cache;
    try {
      const raw = storage.getItem(SESSION_KEY);
      cache = raw ? JSON.parse(raw) : null;
    } catch {
      cache = null;
    }
    if (!cache || !cache.token) cache = null;
    return cache;
  }

  function save(value) {
    cache = value ? { ...value } : null;
    try {
      if (cache) storage.setItem(SESSION_KEY, JSON.stringify(cache));
      else storage.removeItem(SESSION_KEY);
    } catch {
      /* 浏览器禁用存储时仍允许本次会话在内存中工作 */
    }
  }

  function clear() {
    cache = null;
    try { storage.removeItem(SESSION_KEY); } catch { /* ignore */ }
  }

  return {
    read,
    save,
    clear,
    token() { return read()?.token ?? null; },
    user() { return read(); },
  };
}

export const SESSION_STORAGE_KEY = SESSION_KEY;
