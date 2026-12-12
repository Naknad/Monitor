// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, ApiTransportError, isSessionExpired, rpcCall } from './rpc';
import { session, type Session } from './session';

const fetchMock = vi.fn();

const TEST_SESSION: Session = {
  token: 'token-1',
  user: {
    userid: '1',
    username: 'admin',
    name: '',
    surname: '',
    roleid: '3',
    theme: 'default',
    refresh: '30s',
    rows_per_page: '50',
  },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function rpcError(code: number, message: string, data?: string): Response {
  return jsonResponse({ jsonrpc: '2.0', error: { code, message, data }, id: 1 });
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  session.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('rpcCall', () => {
  it('sends a JSON-RPC envelope with the bearer token', async () => {
    session.set(TEST_SESSION);
    fetchMock.mockResolvedValue(jsonResponse({ jsonrpc: '2.0', result: ['ok'], id: 1 }));

    const result = await rpcCall<string[]>('host.get', { output: ['hostid'] });

    expect(result).toEqual(['ok']);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api_jsonrpc.php');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      'Content-Type': 'application/json-rpc',
      Authorization: 'Bearer token-1',
    });
    expect(JSON.parse(init.body)).toMatchObject({
      jsonrpc: '2.0',
      method: 'host.get',
      params: { output: ['hostid'] },
    });
  });

  it('omits the Authorization header for self-authenticating methods', async () => {
    session.set(TEST_SESSION);
    fetchMock.mockResolvedValue(jsonResponse({ jsonrpc: '2.0', result: 'token-2', id: 1 }));

    await rpcCall<string>('user.login', { username: 'admin', password: 'secret' });

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init.headers).not.toHaveProperty('Authorization');
  });

  it('throws ApiError carrying the code and the data detail', async () => {
    fetchMock.mockResolvedValue(rpcError(-32602, 'Invalid params.', 'Incorrect field "x".'));

    const error = await rpcCall('host.get').catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: -32602, detail: 'Incorrect field "x".' });
  });

  it('falls back to the error message when data is absent', async () => {
    fetchMock.mockResolvedValue(rpcError(-32500, 'Application error.'));

    await expect(rpcCall('host.get')).rejects.toMatchObject({ detail: 'Application error.' });
  });

  it('clears the session when the server reports an expired session', async () => {
    session.set(TEST_SESSION);
    fetchMock.mockResolvedValue(
      rpcError(-32602, 'Invalid params.', 'Session terminated, re-login, please.'),
    );

    const error = await rpcCall('host.get').catch((cause: unknown) => cause);

    expect(isSessionExpired(error)).toBe(true);
    expect(session.get()).toBeNull();
  });

  it('keeps the session on ordinary API errors', async () => {
    session.set(TEST_SESSION);
    fetchMock.mockResolvedValue(rpcError(-32500, 'Application error.', 'No permissions.'));

    await expect(rpcCall('host.get')).rejects.toBeInstanceOf(ApiError);
    expect(session.get()).toEqual(TEST_SESSION);
  });

  it('throws ApiTransportError on HTTP failures', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 502 }));

    await expect(rpcCall('host.get')).rejects.toBeInstanceOf(ApiTransportError);
  });

  it('throws ApiTransportError on network failures', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(rpcCall('host.get')).rejects.toBeInstanceOf(ApiTransportError);
  });

  it('throws ApiTransportError on malformed JSON-RPC envelopes', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ unexpected: true }));

    await expect(rpcCall('host.get')).rejects.toBeInstanceOf(ApiTransportError);
  });
});
