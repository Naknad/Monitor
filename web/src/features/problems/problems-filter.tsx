// SPDX-License-Identifier: AGPL-3.0-only
import type { FormEvent } from 'react';
import {
  ACK_STATUS_ACK,
  ACK_STATUS_ALL,
  ACK_STATUS_UNACK,
  TAG_EVAL_TYPE_AND_OR,
  TAG_EVAL_TYPE_OR,
  TAG_OPERATOR_EQUAL,
  TAG_OPERATOR_LIKE,
} from '@/shared/api/zabbix-enums';
import { useI18n } from '@/shared/lib/i18n';
import { Button } from '@/shared/ui/button';
import { Plus, X } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import type { HostGroupOption, ProblemTag, ProblemsFilter } from './api';

const SELECT_CLASS =
  'h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-2 focus:outline-sky-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

const LABEL_CLASS = 'block space-y-1 text-xs font-medium text-slate-600 dark:text-slate-300';

interface ProblemsFilterFormProps {
  draft: ProblemsFilter;
  groups: HostGroupOption[];
  onChange: (next: ProblemsFilter) => void;
  onApply: () => void;
  onReset: () => void;
}

export function ProblemsFilterForm({
  draft,
  groups,
  onChange,
  onApply,
  onReset,
}: ProblemsFilterFormProps) {
  const { t } = useI18n();

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    onApply();
  }

  function updateTag(index: number, patch: Partial<ProblemTag>): void {
    onChange({
      ...draft,
      tags: draft.tags.map((tag, i) => (i === index ? { ...tag, ...patch } : tag)),
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className={LABEL_CLASS}>
          <span>{t('filter.groups')}</span>
          <select
            value={draft.groupid}
            onChange={(event) => onChange({ ...draft, groupid: event.target.value })}
            className={SELECT_CLASS}
          >
            <option value="">{t('filter.allGroups')}</option>
            {groups.map((group) => (
              <option key={group.groupid} value={group.groupid}>
                {group.name}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('filter.host')}</span>
          <Input
            placeholder={t('filter.hostPlaceholder')}
            value={draft.host}
            onChange={(event) => onChange({ ...draft, host: event.target.value })}
            className="max-w-40"
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('filter.problemName')}</span>
          <Input
            placeholder={t('filter.namePlaceholder')}
            value={draft.name}
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
            className="max-w-56"
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('filter.ackStatus')}</span>
          <select
            value={draft.ackStatus}
            onChange={(event) => onChange({ ...draft, ackStatus: Number(event.target.value) })}
            className={SELECT_CLASS}
          >
            <option value={ACK_STATUS_ALL}>{t('filter.ackAll')}</option>
            <option value={ACK_STATUS_ACK}>{t('filter.ackAck')}</option>
            <option value={ACK_STATUS_UNACK}>{t('filter.ackUnack')}</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {t('filter.tags')}
        </span>
        {draft.tags.map((tag, index) => (
          <div key={index} className="flex items-center gap-1">
            <Input
              placeholder={t('filter.tagPlaceholder')}
              aria-label={t('filter.tagPlaceholder')}
              value={tag.tag}
              onChange={(event) => updateTag(index, { tag: event.target.value })}
              className="max-w-32"
            />
            <select
              value={tag.operator}
              aria-label={t('filter.operator')}
              onChange={(event) => updateTag(index, { operator: Number(event.target.value) })}
              className={SELECT_CLASS}
            >
              <option value={TAG_OPERATOR_LIKE}>{t('filter.operatorContains')}</option>
              <option value={TAG_OPERATOR_EQUAL}>{t('filter.operatorEquals')}</option>
            </select>
            <Input
              placeholder={t('filter.valuePlaceholder')}
              aria-label={t('filter.valuePlaceholder')}
              value={tag.value}
              onChange={(event) => updateTag(index, { value: event.target.value })}
              className="max-w-32"
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('filter.removeTag')}
              onClick={() => onChange({ ...draft, tags: draft.tags.filter((_, i) => i !== index) })}
            >
              <X />
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            onChange({
              ...draft,
              tags: [...draft.tags, { tag: '', value: '', operator: TAG_OPERATOR_LIKE }],
            })
          }
        >
          <Plus aria-hidden />
          {t('filter.addTag')}
        </Button>
        {draft.tags.length > 1 && (
          <select
            value={draft.evaltype}
            aria-label={t('filter.evaltype')}
            onChange={(event) => onChange({ ...draft, evaltype: Number(event.target.value) })}
            className={SELECT_CLASS}
          >
            <option value={TAG_EVAL_TYPE_AND_OR}>{t('filter.evalAndOr')}</option>
            <option value={TAG_EVAL_TYPE_OR}>{t('filter.evalOr')}</option>
          </select>
        )}
      </div>

      <div className="flex gap-2">
        <Button type="submit" size="sm">
          {t('common.apply')}
        </Button>
        <Button variant="outline" size="sm" onClick={onReset}>
          {t('common.reset')}
        </Button>
      </div>
    </form>
  );
}
