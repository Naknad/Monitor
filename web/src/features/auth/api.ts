// SPDX-License-Identifier: AGPL-3.0-only
import { rpcCall } from '@/shared/api/rpc';
import { session, sessionUserSchema, type SessionUser } from '@/shared/api/session';

export async function login(username: string, password: string): Promise<void> {
  const token = await rpcCall<string>('user.login', { username, password });
  const user = await fetchProfile(token);
  session.set({ token, user });
}

export async function fetchProfile(token: string): Promise<SessionUser> {
  const data = await rpcCall<unknown>('user.checkAuthentication', { sessionid: token });
  return sessionUserSchema.parse(data);
}

export async function logout(): Promise<void> {
  try {
    await rpcCall<boolean>('user.logout');
  } finally {
    session.clear();
  }
}
