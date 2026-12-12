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
});