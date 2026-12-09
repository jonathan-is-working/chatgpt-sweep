(function (root) {
  'use strict';

  class ApiError extends Error {
    constructor(message, { code = 'api', status = 0, retryAfterMs = 0 } = {}) {
      super(message);
      this.name = 'ApiError';
      this.code = code;
      this.status = status;
      this.retryAfterMs = retryAfterMs;
    }
  }

  const invalid = () => new ApiError('Unrecognized response from ChatGPT. Operation stopped.', { code: 'invalid_response' });
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const identity = value => typeof value === 'string' && value.trim() ? value : null;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function jwtSubject(token) {
    try {
      const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = part + '='.repeat((4 - part.length % 4) % 4);
      return identity(JSON.parse(root.atob(padded)).sub);
    } catch (_) {
      return null;
    }
  }

  function timestamp(value) {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string' && typeof value !== 'number') throw invalid();
    const time = typeof value === 'number' ? (Math.abs(value) < 1e12 ? value * 1000 : value) : Date.parse(value);
    if (!Number.isFinite(time) || !Number.isFinite(new Date(time).getTime())) throw invalid();
    return new Date(time).toISOString();
  }

  class Client {
    #fetch;
    #timeout;
    #session = null;
    #accountId = null;

    constructor({ fetchImpl = root.fetch, timeoutMs = 20000 } = {}) {
      if (typeof fetchImpl !== 'function' || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        throw new TypeError('Invalid API client configuration.');
      }
      this.#fetch = fetchImpl.bind(root);
      this.#timeout = timeoutMs;
    }

    async #request(url, options, read) {
      const controller = new AbortController();
      let timer;
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new ApiError('ChatGPT did not respond in time. Operation stopped.', { code: 'timeout' }));
          controller.abort();
        }, this.#timeout);
      });
      try {
        return await Promise.race([deadline, (async () => {
          const response = await this.#fetch(url, {
            ...options, credentials: 'include', cache: 'no-store', signal: controller.signal
          });
          if (!response || !Number.isInteger(response.status)) throw invalid();
          if (response.status === 401 || response.status === 403) {
            this.#session = null;
            throw new ApiError('Session expired or access denied. Sign in to ChatGPT again.', { code: 'auth', status: response.status });
          }
          if (response.status === 429) {
            const value = response.headers?.get('Retry-After');
            let retryAfterMs = 0;
            if (value && value.trim()) {
              retryAfterMs = /^\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) * 1000 : Date.parse(value) - Date.now();
            }
            throw new ApiError('Too many requests. Wait before trying again.', {
              code: 'rate_limit', status: 429,
              retryAfterMs: Number.isFinite(retryAfterMs) ? Math.max(0, retryAfterMs) : 0
            });
          }
          if (response.status < 200 || response.status >= 300) {
            throw new ApiError('ChatGPT rejected the request. Operation stopped.', { code: 'http', status: response.status });
          }
          return read(response);
        })()]);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError('Network error or unreadable response. Operation stopped.', { code: 'network' });
      } finally {
        clearTimeout(timer);
      }
    }

    async session() {
      try {
        const next = await this.#request('/api/auth/session', { method: 'GET' }, async response => {
          const body = await response.json();
          if (!record(body)) throw invalid();
          const token = identity(body.accessToken);
          const accountId = identity(body.user?.id) || identity(body.account?.id) || (token && jwtSubject(token));
          if (!token || !accountId) throw invalid();
          return { token, accountId };
        });
        if (this.#accountId !== null && this.#accountId !== next.accountId) {
          throw new ApiError('ChatGPT account changed. Reload the list before continuing.', { code: 'account_changed' });
        }
        this.#accountId = next.accountId;
        this.#session = next;
        return { ...next };
      } catch (error) {
        this.#session = null;
        throw error;
      }
    }

    async verifySession() {
      return this.session();
    }

    async listPage(offset = 0, limit = 100) {
      if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        throw new ApiError('Invalid pagination parameters.', { code: 'invalid_input' });
      }
      await this.verifySession();
      return this.#request(`/backend-api/conversations?offset=${offset}&limit=${limit}&order=updated`, {
        method: 'GET', headers: { Authorization: `Bearer ${this.#session.token}` }
      }, async response => {
        const body = await response.json();
        if (!record(body) || !Array.isArray(body.items) || !Number.isSafeInteger(body.total) || body.total < 0 || body.items.length > limit) throw invalid();
        const items = body.items.map(item => {
          if (!record(item) || !identity(item.id)) throw invalid();
          return {
            id: item.id,
            title: typeof item.title === 'string' && item.title.trim() ? item.title : 'Untitled',
            updatedAt: timestamp(item.update_time ?? item.create_time)
          };
        });
        const nextOffset = offset + items.length;
        const hasMore = nextOffset < body.total;
        if (!Number.isSafeInteger(nextOffset) || (hasMore && !items.length)) throw invalid();
        return { items, total: body.total, hasMore, nextOffset };
      });
    }

    async deleteChat(id) {
      if (typeof id !== 'string' || !uuid.test(id)) throw new ApiError('Invalid conversation ID.', { code: 'invalid_id' });
      if (!this.#session) throw new ApiError('Verify your session before deleting a conversation.', { code: 'auth' });
      return this.#request(`/backend-api/conversation/${id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${this.#session.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_visible: false })
      }, async response => {
        if (response.status === 204) return true;
        const body = await response.json();
        if (!record(body) || body.success !== true) throw invalid();
        return true;
      });
    }
  }

  root.SweepAPI = { Client, ApiError };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.SweepAPI;
})(globalThis);
