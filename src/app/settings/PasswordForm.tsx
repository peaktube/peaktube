"use client";

import { useActionState } from "react";
import { setPassword, type AuthState } from "../login/actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(setPassword, {});
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">Password</h2>
        <p className="text-sm text-zinc-500">Set or change the password you sign in with.</p>
      </div>
      <form action={action} className="flex max-w-sm gap-2">
        <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="New password" className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-transparent px-4 py-2.5 dark:border-zinc-700" />
        <button disabled={pending} className="shrink-0 rounded-full bg-zinc-900 px-5 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900">Save</button>
      </form>
      {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state.saved && <p className="text-sm text-emerald-600">Password saved.</p>}
    </section>
  );
}
