// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';
import { session, type Session } from './shared/api/session';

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

function renderApp(initialEntry: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function mockApiResult(result: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: '2.0', result, id: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
}

afterEach(() => {
  cleanup();
  session.clear();
  vi.unstubAllGlobals();
});

describe('app rendering', () => {
  it('renders the sign-in form on the login route', async () => {
    renderApp('/login');

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
  });

  it('renders the authenticated shell with the problems page', async () => {
    session.set(TEST_SESSION);
    mockApiResult([]);

    renderApp('/problems');

    expect(await screen.findByText('No problems match the current filters.')).toBeInTheDocument();
    expect(screen.getByText('admin')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hosts' })).toBeInTheDocument();
  });

  it('redirects to login when the session is absent', async () => {
    renderApp('/problems');

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('renders the latest data page with item values', async () => {
    session.set(TEST_SESSION);
    mockApiResult([
      {
        itemid: '300',
        hostid: '1',
        name: 'CPU load',
        name_resolved: 'CPU load',
        key_: 'system.cpu.load',
        type: '0',
        delay: '1m',
        history: '90d',
        trends: '365d',
        value_type: '0',
        units: '',
        state: '1',
        error: 'Unsupported item key.',
        lastclock: '1000',
        lastvalue: '1.5',
        prevvalue: '1.0',
        hosts: [{ hostid: '1', name: 'demo-app' }],
        tags: [{ tag: 'scope', value: 'cpu' }],
        valuemap: [],
      },
    ]);

    renderApp('/latest-data');

    expect(await screen.findByText('CPU load')).toBeInTheDocument();
    expect(screen.getByText('demo-app')).toBeInTheDocument();
    expect(screen.getByText('1.5')).toBeInTheDocument();
    expect(screen.getByText('+0.5')).toBeInTheDocument();
    expect(screen.getByText('Unsupported item key.')).toBeInTheDocument();
    expect(screen.getByText('scope: cpu')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Latest data' })).toBeInTheDocument();
  });

  it('renders problem details with history and the acknowledge form', async () => {
    session.set(TEST_SESSION);
    mockApiResult([
      {
        eventid: '100',
        name: 'Demo problem',
        severity: '4',
        clock: '1000',
        r_eventid: '0',
        acknowledged: '1',
        opdata: '',
        hosts: [{ hostid: '1', name: 'demo-app' }],
        tags: [{ tag: 'scope', value: 'demo' }],
        acknowledges: [
          {
            acknowledgeid: '1',
            userid: '1',
            clock: '1100',
            message: 'looking into it',
            action: '2',
            old_severity: '4',
            new_severity: '4',
            username: 'admin',
            name: '',
            surname: '',
          },
        ],
        relatedObject: { triggerid: '5', description: 'expr', manual_close: '1' },
      },
    ]);

    renderApp('/problems/100');

    expect(await screen.findByText('looking into it')).toBeInTheDocument();
    expect(screen.getByText('scope: demo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update problem' })).toBeInTheDocument();
    expect(screen.getByLabelText('Close problem')).toBeEnabled();
  });
});
