// SPDX-License-Identifier: AGPL-3.0-only
import { Loader2 } from '@/shared/ui/icons';
import { cn } from '@/shared/lib/cn';

export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2
      role="status"
      aria-label="Loading"
      className={cn('size-5 animate-spin text-slate-400', className)}
    />
  );
}
