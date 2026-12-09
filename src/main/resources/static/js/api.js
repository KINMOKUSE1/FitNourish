export class ApiError extends Error {
  constructor(status, code, message, payload) {
    super(message || '请求失败');
    this.name = 'ApiError';
    this.status = status;
    this.code = code || null;
    this.payload = payload ?? null;
  }
}

/**
 * 统一 API 客户端。
 * - Authorization: Bearer <token>
 * - 401：清除本地会话并交给 onUnauthorized 引导登录（AC-01-02）
 * - 非 2xx：抛出携带服务端 code 的 ApiError，不伪造成功
 */
export function createApi({ fetchImpl = globalThis.fetch, session, baseUrl = '', onUnauthorized } = {}) {
  if (!session) throw new Error('createApi 需要 session store');

  async function request(method, path, { body, headers = {}, signal, skipUnauthorized = false } = {}) {
    const token = session.token();
    const finalHeaders = { Accept: 'application/json', ...headers };
    if (token) finalHeaders.Authorization = 'Bearer ' + token;
    let payloadBody;
    if (body !== undefined) {
      finalHeaders['Content-Type'] = 'application/json';
      payloadBody = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetchImpl(baseUrl + path, { method, headers: finalHeaders, body: payloadBody, signal });
    } catch (err) {
      throw new ApiError(0, 'NETWORK', '无法连接后端服务，请确认服务已启动。', null);
    }

    const text = await response.text();
    let payload = null;
    if (text) {
      try { payload = JSON.parse(text); } catch { payload = { error: text }; }
    }

    if (response.status === 401) {
      session.clear();
      const error = new ApiError(401, payload?.code || 'AUTH_REQUIRED', payload?.error || '会话已失效，请重新登录', payload);
      if (!skipUnauthorized) onUnauthorized?.(error);
      throw error;
    }

    if (!response.ok) {
      throw new ApiError(
        response.status,
        payload?.code || null,
        payload?.error || payload?.message || '请求失败（HTTP ' + response.status + '）',
        payload,
      );
    }

    return payload;
  }

  return {
    request,
    get: (path, options) => request('GET', path, options),
    post: (path, body, options = {}) => request('POST', path, { ...options, body }),
    put: (path, body, options = {}) => request('PUT', path, { ...options, body }),
    patch: (path, body, options = {}) => request('PATCH', path, { ...options, body }),
    del: (path, options) => request('DELETE', path, options),
  };
}
