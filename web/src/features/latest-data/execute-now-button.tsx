// SPDX-License-Identifier: AGPL-3.0-only
import { useMutation } from '@tanstack/react-query';
import { useI18n } from '@/shared/lib/i18n';
import { Button } from '@/shared/ui/button';
import { Check, Zap } from '@/shared/ui/icons';
import { Spinner } from '@/shared/ui/spinner';
import { executeNow, isCheckNowAllowed, type LatestItem } from './api';

export function ExecuteNowButton({ item }: { item: LatestItem }) {
  const { t } = useI18n();
  const mutation = useMutation({ mutationFn: () => executeNow(item) });

  if (!isCheckNowAllowed(item)) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('latest.executeNowAria', { name: item.name })}
        title={mutation.isSuccess ? t('latest.requestSent') : t('latest.executeNow')}
        disabled={mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? (
          <Spinner className="size-4" />
        ) : mutation.isSuccess ? (
          <Check className="text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Zap />
        )}
      </Button>
      {mutation.error !== null && (
        <p
          role="alert"
          className="max-w-32 truncate text-xs text-red-600 dark:text-red-400"
          title={mutation.error.message}
        >
          {mutation.error.message}
        </p>
      )}
    </div>
  );
}
