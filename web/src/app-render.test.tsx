// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';
import { session, type Session } from './shared/api/session';
import { setLocale } from './shared/lib/i18n';
import { applyTheme } from './shared/lib/theme';

// jsdom has no canvas; the graph page only needs uPlot's lifecycle surface.
vi.mock('uplot', () => ({
  default: class {
    setData(): void {}
    setSize(): void {}
    destroy(): void {}
  },
}));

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

function mockApiSequence(results: unknown[]): void {
  const fetchMock = vi.fn();
  for (const result of results) {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ jsonrpc: '2.0', result, id: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }
  vi.stubGlobal('fetch', fetchMock);
}

function rawItem(overrides: Record<string, unknown> = {}) {
  return {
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
    state: '0',
    error: '',
    lastclock: '1000',
    lastvalue: '1.5',
    prevvalue: '1.0',
    master_itemid: '0',
    hosts: [{ hostid: '1', name: 'demo-app', status: '0' }],
    tags: [{ tag: 'scope', value: 'cpu' }],
    valuemap: [],
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  session.clear();
  setLocale('en');
  applyTheme('default-light');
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
        master_itemid: '0',
        hosts: [{ hostid: '1', name: 'demo-app', status: '0' }],
        tags: [{ tag: 'scope', value: 'cpu' }],
        valuemap: [],
      },
    ]);

    renderApp('/latest-data');

    expect(await screen.findByText('CPU load')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('demo-app')).toBeInTheDocument();
    expect(screen.getByText('1.5')).toBeInTheDocument();
    expect(screen.getByText('+0.5')).toBeInTheDocument();
    expect(screen.getByText('Unsupported item key.')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('scope: cpu')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Execute now: CPU load' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Latest data' })).toBeInTheDocument();
  });

  it('filters latest data through subfilter chips', async () => {
    session.set(TEST_SESSION);
    mockApiResult([
      rawItem(),
      rawItem({
        itemid: '301',
        hostid: '2',
        name: 'Disk space',
        name_resolved: 'Disk space',
        key_: 'vfs.fs.size',
        state: '1',
        hosts: [{ hostid: '2', name: 'demo-db', status: '0' }],
        tags: [{ tag: 'scope', value: 'mem' }],
      }),
    ]);

    renderApp('/latest-data');

    expect(await screen.findByText('CPU load')).toBeInTheDocument();
    expect(screen.getByText('Disk space')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'demo-db (1)' }));
    expect(screen.queryByText('CPU load')).not.toBeInTheDocument();
    expect(screen.getByText('Disk space')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'demo-db (1)' }));
    expect(screen.getByText('CPU load')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Normal (1)' }));
    expect(screen.getByText('CPU load')).toBeInTheDocument();
    expect(screen.queryByText('Disk space')).not.toBeInTheDocument();
  });

  it('renders the Russian locale across the shell and filters', async () => {
    setLocale('ru');
    session.set(TEST_SESSION);
    mockApiResult([]);

    renderApp('/problems');

    expect(await screen.findByRole('heading', { name: 'Проблемы' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Применить' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Выйти' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Последние данные' })).toBeInTheDocument();
    expect(await screen.findByText('Нет проблем, соответствующих фильтрам.')).toBeInTheDocument();
  });

  it('switches color themes from the header picker', async () => {
    session.set(TEST_SESSION);
    mockApiResult([]);

    renderApp('/problems');

    const picker = await screen.findByLabelText('Color theme');
    fireEvent.change(picker, { target: { value: 'dracula' } });
    expect(document.documentElement.dataset.theme).toBe('dracula');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.change(picker, { target: { value: 'ayu-light' } });
    expect(document.documentElement.dataset.theme).toBe('ayu-light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('renders the host groups page with host counters', async () => {
    session.set(TEST_SESSION);
    mockApiResult([{ groupid: '4', name: 'Linux servers', hosts: '2' }]);

    renderApp('/host-groups');

    expect(await screen.findByText('Linux servers')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Host groups' })).toBeInTheDocument();
  });

  it('renders the item graph page with a time range selector', async () => {
    session.set(TEST_SESSION);
    mockApiSequence([
      [
        {
          itemid: '300',
          name: 'CPU load',
          name_resolved: 'CPU load',
          value_type: '0',
          units: '%',
          history: '7d',
          trends: '365d',
          hosts: [{ hostid: '1', name: 'demo-app' }],
        },
      ],
      [
        { itemid: '300', clock: '2000', value: '2.5' },
        { itemid: '300', clock: '1000', value: '1.5' },
      ],
    ]);

    renderApp('/graphs/300');

    expect(await screen.findByRole('heading', { name: 'CPU load' })).toBeInTheDocument();
    expect(screen.getByLabelText('Time range')).toBeInTheDocument();
    expect(screen.getByText(/raw history/)).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Latest data' }),
    ).toBeInTheDocument();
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
