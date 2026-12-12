// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';
import { session } from './session';

const API_ENDPOINT = '/api_jsonrpc.php';

// Zabbix 8.0 rejects the Authorization header on methods that authenticate
// themselves (CLocalApiClient::requiresAuthentication); sending it is a -32602 error.
const HEADER_FORBIDDEN_METHODS = new Set([
  'user.login',
  'user.checkAuthentication',
  'device.onboard',
]);

export class ApiError extends Error {
  constructor(
    readonly code: number,
    readonly detail: string,
  ) {
    super(detail);
    this.name = 'ApiError';
  }
}

export class ApiTransportError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ApiTransportError';
  }
}

const SESSION_EXPIRED_PATTERN = /not authori[sz]ed|session terminated|re-login/i;

export function isSessionExpired(error: unknown): error is ApiError {
  return (
    error instanceof ApiError && error.code === -32602 && SESSION_EXPIRED_PATTERN.test(error.detail)
  );
}

const rpcEnvelopeSchema = z.union([
  z.object({ result: z.unknown() }),
  z.object({
    error: z.object({
      code: z.number(),
      message: z.string(),
      data: z.unknown().optional(),
    }),
  }),
]);

let requestId = 0;

export async function rpcCall<TResult>(method: string, params: object = {}): Promise<TResult> {
  const token = session.get()?.token;
  const headers: Record<string, string> = { 'Content-Type': 'application/json-rpc' };

  if (token !== undefined && !HEADER_FORBIDDEN_METHODS.has(method)) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', method, params, id: ++requestId }),
    });
  } catch (cause) {
    throw new ApiTransportError('API endpoint unreachable.', { cause });
  }

  if (!response.ok) {
    throw new ApiTransportError(`API endpoint returned HTTP ${response.status}.`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (cause) {
    throw new ApiTransportError('API endpoint returned malformed JSON.', { cause });
  }

  const envelope = rpcEnvelopeSchema.safeParse(payload);
  if (!envelope.success) {
    throw new ApiTransportError('API endpoint returned a malformed JSON-RPC envelope.');
  }

  if ('error' in envelope.data) {
    const { code, message, data } = envelope.data.error;
    const error = new ApiError(code, typeof data === 'string' && data !== '' ? data : message);

    if (isSessionExpired(error)) {
      session.clear();
    }

    throw error;
  }

  return envelope.data.result as TResult;
}
