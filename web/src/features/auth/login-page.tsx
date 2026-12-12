// SPDX-License-Identifier: AGPL-3.0-only
import { LoginForm } from './login-form';

export function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 dark:bg-slate-950">
      <LoginForm />
    </div>
  );
}
