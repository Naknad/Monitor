// SPDX-License-Identifier: AGPL-3.0-only
import { useSyncExternalStore } from 'react';
import { z } from 'zod';

const STORAGE_KEY = 'monitor.session';

export const sessionUserSchema = z.object({
  userid: z.string(),
  username: z.string(),
  name: z.string(),
  surname: z.string(),
  roleid: z.string(),
  theme: z.string(),
  refresh: z.string(),
  rows_per_page: z.string(),
});

export type SessionUser = z.infer<typeof sessionUserSchema>;

const sessionSchema = z.object({
  token: z.string(),
  user: sessionUserSchema,
});

export type Session = z.infer<typeof sessionSchema>;

function readStoredSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw === null ? null : sessionSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

let currentSession: Session | null = readStoredSession();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

// sessionStorage keeps the session tab-scoped: closing the tab ends it,
// mirroring the PHP frontend's browser-session lifetime.
export const session = {
  get(): Session | null {
    return currentSession;
  },
  set(next: Session): void {
    currentSession = next;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    emit();
  },
  clear(): void {
    currentSession = null;
    sessionStorage.removeItem(STORAGE_KEY);
    emit();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useSession(): Session | null {
  return useSyncExternalStore(session.subscribe, session.get, session.get);
}
