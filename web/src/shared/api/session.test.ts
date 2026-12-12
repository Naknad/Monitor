// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import { session, type Session } from './session';

const STORAGE_KEY = 'monitor.session';

const TEST_SESSION: Session = {
  token: 'token-1',
  user: {
    userid: '1',
    username: 'admin',
    name: 'Zabbix',
    surname: 'Administrator',
    roleid: '3',
    theme: 'default',
    refresh: '30s',
    rows_per_page: '50',
  },
};

afterEach(() => {
  session.clear();
  sessionStorage.clear();
});

describe('session store', () => {
  it('persists the session to sessionStorage and reads it back', () => {
    session.set(TEST_SESSION);

    expect(session.get()).toEqual(TEST_SESSION);
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY)!)).toEqual(TEST_SESSION);
  });

  it('removes the session on clear', () => {
    session.set(TEST_SESSION);
    session.clear();

    expect(session.get()).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('notifies subscribers on set and clear, and stops after unsubscribe', () => {
    const listener = vi.fn();
    const unsubscribe = session.subscribe(listener);

    session.set(TEST_SESSION);
    expect(listener).toHaveBeenCalledTimes(1);

    session.clear();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    session.set(TEST_SESSION);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('ignores a corrupted stored session on module load', async () => {
    sessionStorage.setItem(STORAGE_KEY, '{invalid json');
    vi.resetModules();

    const { session: freshSession } = await import('./session');

    expect(freshSession.get()).toBeNull();
  });
});
