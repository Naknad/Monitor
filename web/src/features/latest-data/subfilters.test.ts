// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import type { LatestItem } from './api';
import {
  applySubfilters,
  buildSubfilterOptions,
  EMPTY_SUBFILTER,
  isSubfilterSet,
  type SubfilterSelection,
} from './subfilters';

function makeItem(itemid: string, overrides: Partial<LatestItem> = {}): LatestItem {
  return {
    itemid,
    hostid: '1',
    name: `Item ${itemid}`,
    key_: 'demo.item',
    type: 0,
    delay: '1m',
    history: '90d',
    trends: '365d',
    value_type: 0,
    units: '',
    state: 0,
    error: '',
    lastclock: 1000,
    lastvalue: '1',
    prevvalue: '1',
    master_itemid: '0',
    hosts: [{ hostid: '1', name: 'demo-app', status: 0 }],
    tags: [],
    mappings: [],
    ...overrides,
  };
}

const ITEMS = [
  makeItem('1', { tags: [{ tag: 'scope', value: 'cpu' }] }),
  makeItem('2', { tags: [{ tag: 'scope', value: 'mem' }] }),
  makeItem('3', {
    hostid: '2',
    hosts: [{ hostid: '2', name: 'demo-db', status: 0 }],
    state: 1,
    tags: [{ tag: 'scope', value: 'cpu' }],
  }),
];

function selection(overrides: Partial<SubfilterSelection> = {}): SubfilterSelection {
  return { ...EMPTY_SUBFILTER, ...overrides };
}

describe('isSubfilterSet', () => {
  it('detects any non-empty group', () => {
    expect(isSubfilterSet(EMPTY_SUBFILTER)).toBe(false);
    expect(isSubfilterSet(selection({ hostids: ['1'] }))).toBe(true);
    expect(isSubfilterSet(selection({ tagnames: ['scope'] }))).toBe(true);
    expect(isSubfilterSet(selection({ tags: [{ tag: 'scope', value: 'cpu' }] }))).toBe(true);
    expect(isSubfilterSet(selection({ states: [1] }))).toBe(true);
  });
});

describe('applySubfilters', () => {
  it('returns all items for an empty selection', () => {
    expect(applySubfilters(ITEMS, EMPTY_SUBFILTER)).toEqual(ITEMS);
  });

  it('ORs values within the host group', () => {
    expect(applySubfilters(ITEMS, selection({ hostids: ['1', '2'] })).map((i) => i.itemid)).toEqual(
      ['1', '2', '3'],
    );
    expect(applySubfilters(ITEMS, selection({ hostids: ['2'] })).map((i) => i.itemid)).toEqual([
      '3',
    ]);
  });

  it('matches tag names regardless of value', () => {
    expect(applySubfilters(ITEMS, selection({ tagnames: ['scope'] })).map((i) => i.itemid)).toEqual(
      ['1', '2', '3'],
    );
    expect(applySubfilters(ITEMS, selection({ tagnames: ['missing'] }))).toEqual([]);
  });

  it('matches exact tag/value pairs', () => {
    expect(
      applySubfilters(ITEMS, selection({ tags: [{ tag: 'scope', value: 'cpu' }] })).map(
        (i) => i.itemid,
      ),
    ).toEqual(['1', '3']);
  });

  it('ANDs across groups', () => {
    expect(
      applySubfilters(
        ITEMS,
        selection({ hostids: ['1'], tags: [{ tag: 'scope', value: 'cpu' }] }),
      ).map((i) => i.itemid),
    ).toEqual(['1']);
    expect(
      applySubfilters(ITEMS, selection({ hostids: ['2'], states: [0] })).map((i) => i.itemid),
    ).toEqual([]);
  });

  it('filters by state', () => {
    expect(applySubfilters(ITEMS, selection({ states: [1] })).map((i) => i.itemid)).toEqual(['3']);
  });
});

describe('buildSubfilterOptions', () => {
  it('counts hosts, tag names, tag values and states over the whole set', () => {
    const options = buildSubfilterOptions(ITEMS, EMPTY_SUBFILTER);

    expect(options.hosts).toEqual([
      { hostid: '1', label: 'demo-app', count: 2, selected: false },
      { hostid: '2', label: 'demo-db', count: 1, selected: false },
    ]);
    expect(options.tagnames).toEqual([{ tag: 'scope', label: 'scope', count: 3, selected: false }]);
    expect(options.tags).toEqual([
      { tag: 'scope', value: 'cpu', label: 'scope: cpu', count: 2, selected: false },
      { tag: 'scope', value: 'mem', label: 'scope: mem', count: 1, selected: false },
    ]);
    expect(options.states).toEqual([
      { state: 0, label: 'Normal', count: 2, selected: false },
      { state: 1, label: 'Not supported', count: 1, selected: false },
    ]);
  });

  it('counts an option against items matching every other group', () => {
    const options = buildSubfilterOptions(ITEMS, selection({ hostids: ['1'] }));

    expect(options.hosts.find((host) => host.hostid === '2')).toMatchObject({
      count: 1,
      selected: false,
    });
    expect(options.hosts.find((host) => host.hostid === '1')).toMatchObject({
      count: 2,
      selected: true,
    });
    expect(options.tags.find((tag) => tag.value === 'cpu')).toMatchObject({ count: 1 });
  });

  it('excludes items already matched by selected tag names from unselected counts', () => {
    const items = [
      makeItem('1', {
        tags: [
          { tag: 'a', value: '1' },
          { tag: 'b', value: '2' },
        ],
      }),
      makeItem('2', { tags: [{ tag: 'a', value: '1' }] }),
    ];

    const options = buildSubfilterOptions(items, selection({ tagnames: ['a'] }));

    expect(options.tagnames.find((tag) => tag.tag === 'a')).toMatchObject({
      count: 2,
      selected: true,
    });
    expect(options.tagnames.find((tag) => tag.tag === 'b')).toMatchObject({
      count: 0,
      selected: false,
    });
  });

  it('excludes items already matched by selected tag pairs from unselected counts', () => {
    const items = [
      makeItem('1', {
        tags: [
          { tag: 'a', value: '1' },
          { tag: 'b', value: '2' },
        ],
      }),
      makeItem('2', { tags: [{ tag: 'a', value: '1' }] }),
      makeItem('3', { tags: [{ tag: 'b', value: '2' }] }),
    ];

    const options = buildSubfilterOptions(items, selection({ tags: [{ tag: 'a', value: '1' }] }));

    expect(options.tags.find((tag) => tag.tag === 'a')).toMatchObject({ count: 2, selected: true });
    expect(options.tags.find((tag) => tag.tag === 'b')).toMatchObject({
      count: 1,
      selected: false,
    });
  });

  it('keeps tag names containing a colon intact', () => {
    const items = [makeItem('1', { tags: [{ tag: 'a:b', value: 'c' }] })];

    const options = buildSubfilterOptions(items, EMPTY_SUBFILTER);

    expect(options.tags).toEqual([
      { tag: 'a:b', value: 'c', label: 'a:b: c', count: 1, selected: false },
    ]);
  });

  it('labels valueless tags by name and always offers both states', () => {
    const items = [makeItem('1', { tags: [{ tag: 'scope', value: '' }] })];

    const options = buildSubfilterOptions(items, EMPTY_SUBFILTER);

    expect(options.tags[0]).toMatchObject({ label: 'scope', value: '' });
    expect(options.states.map((state) => state.label)).toEqual(['Normal', 'Not supported']);
  });
});
