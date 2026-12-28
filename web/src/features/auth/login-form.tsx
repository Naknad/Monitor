// SPDX-License-Identifier: AGPL-3.0-only
import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Activity } from '@/shared/ui/icons';
import { ApiError } from '@/shared/api/rpc';
import { useI18n } from '@/shared/lib/i18n';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { login } from './api';

export function LoginForm() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      await login(username, password);
      await navigate({ to: '/' });
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : t('login.unreachable'));
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center gap-2 text-xl font-semibold text-slate-900 dark:text-white">
        <Activity className="size-6 text-sky-500" aria-hidden />
        Monitor
      </div>

      <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
        <span>{t('login.username')}</span>
        <Input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
          autoFocus
          required
        />
      </label>

      <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
        <span>{t('login.password')}</span>
        <Input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
      </label>

      {error !== null && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending && <Spinner className="size-4 text-white" />}
        {t('login.signIn')}
      </Button>
    </form>
  );
}
