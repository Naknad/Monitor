// SPDX-License-Identifier: AGPL-3.0-only
import { ITEM_STATE_NORMAL, ITEM_STATE_NOTSUPPORTED } from '@/shared/api/zabbix-enums';
import type { LatestItem } from './api';

export interface TagValue {
  tag: string;
  value: string;
}

export interface SubfilterSelection {
  hostids: string[];
  tagnames: string[];
  tags: TagValue[];
  states: number[];
}

export const EMPTY_SUBFILTER: SubfilterSelection = {
  hostids: [],
  tagnames: [],
  tags: [],
  states: [],
};

export function isSubfilterSet(selection: SubfilterSelection): boolean {
  return (
    selection.hostids.length > 0 ||
    selection.tagnames.length > 0 ||
    selection.tags.length > 0 ||
    selection.states.length > 0
  );
}

interface GroupMatches {
  hostids: boolean;
  tagnames: boolean;
  tags: boolean;
  states: boolean;
}

function groupMatches(item: LatestItem, selection: SubfilterSelection): GroupMatches {
  return {
    hostids: selection.hostids.length === 0 || selection.hostids.includes(item.hostid),
    tagnames:
      selection.tagnames.length === 0 ||
      item.tags.some((tag) => selection.tagnames.includes(tag.tag)),
    tags:
      selection.tags.length === 0 ||
      item.tags.some((tag) =>
        selection.tags.some((chosen) => chosen.tag === tag.tag && chosen.value === tag.value),
      ),
    states: selection.states.length === 0 || selection.states.includes(item.state),
  };
}

function matchesAllExcept(matches: GroupMatches, except: keyof GroupMatches): boolean {
  return (Object.keys(matches) as (keyof GroupMatches)[]).every(
    (group) => group === except || matches[group],
  );
}

export function applySubfilters(items: LatestItem[], selection: SubfilterSelection): LatestItem[] {
  return items.filter((item) => {
    const matches = groupMatches(item, selection);
    return matches.hostids && matches.tagnames && matches.tags && matches.states;
  });
}

export interface SubfilterOption {
  label: string;
  count: number;
  selected: boolean;
}

export interface HostSubfilterOption extends SubfilterOption {
  hostid: string;
}

export interface TagnameSubfilterOption extends SubfilterOption {
  tag: string;
}

export interface TagSubfilterOption extends SubfilterOption {
  tag: string;
  value: string;
}

export interface StateSubfilterOption extends SubfilterOption {
  state: number;
}

export interface SubfilterOptions {
  hosts: HostSubfilterOption[];
  tagnames: TagnameSubfilterOption[];
  tags: TagSubfilterOption[];
  states: StateSubfilterOption[];
}

function byCountThenLabel(a: SubfilterOption, b: SubfilterOption): number {
  return b.count - a.count || a.label.localeCompare(b.label);
}

interface TagFacet {
  tag: string;
  value: string;
  option: SubfilterOption;
  items: Set<string>;
}

// Mirrors CControllerLatest::getSubfilters: an option counts items that match
// every other group. Unselected tag options additionally exclude items already
// matched through a selected option of the same group, so counts stay additive.
export function buildSubfilterOptions(
  items: LatestItem[],
  selection: SubfilterSelection,
): SubfilterOptions {
  const hosts = new Map<string, HostSubfilterOption>();
  const tagnames = new Map<string, TagFacet>();
  const tags = new Map<string, TagFacet>();
  const states = new Map<number, StateSubfilterOption>([
    [ITEM_STATE_NORMAL, { state: ITEM_STATE_NORMAL, label: 'Normal', count: 0, selected: false }],
    [
      ITEM_STATE_NOTSUPPORTED,
      { state: ITEM_STATE_NOTSUPPORTED, label: 'Not supported', count: 0, selected: false },
    ],
  ]);

  const matchedBySelectedTagnames = new Set<string>();
  const matchedBySelectedTags = new Set<string>();

  for (const item of items) {
    const matches = groupMatches(item, selection);

    if (matchesAllExcept(matches, 'hostids')) {
      const host = hosts.get(item.hostid) ?? {
        hostid: item.hostid,
        label: item.hosts.find((host) => host.hostid === item.hostid)?.name ?? item.hostid,
        count: 0,
        selected: selection.hostids.includes(item.hostid),
      };
      host.count += 1;
      hosts.set(item.hostid, host);
    }

    if (matchesAllExcept(matches, 'tagnames')) {
      if (selection.tagnames.length > 0 && matches.tagnames) {
        matchedBySelectedTagnames.add(item.itemid);
      }
      for (const tag of item.tags) {
        const facet = tagnames.get(tag.tag) ?? {
          tag: tag.tag,
          value: '',
          option: {
            label: tag.tag,
            count: 0,
            selected: selection.tagnames.includes(tag.tag),
          },
          items: new Set<string>(),
        };
        facet.items.add(item.itemid);
        tagnames.set(tag.tag, facet);
      }
    }

    if (matchesAllExcept(matches, 'tags')) {
      if (selection.tags.length > 0 && matches.tags) {
        matchedBySelectedTags.add(item.itemid);
      }
      for (const tag of item.tags) {
        const key = JSON.stringify([tag.tag, tag.value]);
        const facet = tags.get(key) ?? {
          tag: tag.tag,
          value: tag.value,
          option: {
            label: tag.value !== '' ? `${tag.tag}: ${tag.value}` : tag.tag,
            count: 0,
            selected: selection.tags.some(
              (chosen) => chosen.tag === tag.tag && chosen.value === tag.value,
            ),
          },
          items: new Set<string>(),
        };
        facet.items.add(item.itemid);
        tags.set(key, facet);
      }
    }

    if (matchesAllExcept(matches, 'states')) {
      const option = states.get(item.state);
      if (option !== undefined) {
        option.count += 1;
      }
    }
  }

  const tagnameOptions: TagnameSubfilterOption[] = [...tagnames.values()].map((facet) => ({
    tag: facet.tag,
    ...facet.option,
    count: facet.option.selected
      ? facet.items.size
      : [...facet.items].filter((itemid) => !matchedBySelectedTagnames.has(itemid)).length,
  }));

  const tagOptions: TagSubfilterOption[] = [...tags.values()].map((facet) => ({
    tag: facet.tag,
    value: facet.value,
    ...facet.option,
    count: facet.option.selected
      ? facet.items.size
      : [...facet.items].filter((itemid) => !matchedBySelectedTags.has(itemid)).length,
  }));

  const stateOptions = [...states.values()].map((option) => ({
    ...option,
    selected: selection.states.includes(option.state),
  }));

  return {
    hosts: [...hosts.values()].sort(byCountThenLabel),
    tagnames: tagnameOptions.sort(byCountThenLabel),
    tags: tagOptions.sort(byCountThenLabel),
    states: stateOptions,
  };
}
