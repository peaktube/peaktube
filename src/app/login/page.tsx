"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "./actions";

const input = "rounded-xl border border-zinc-300 bg-transparent px-4 py-2.5 dark:border-zinc-700";

export default function Login() {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [signInState, signInAction, signingIn] = useActionState<AuthState, FormData>(signIn, {});
  const [signUpState, signUpAction, signingUp] = useActionState<AuthState, FormData>(signUp, {});
  const isSignUp = mode === "signup";
  const error = isSignUp ? signUpState.error : signInState.error;
  const pending = isSignUp ? signingUp : signingIn;

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 py-6 sm:py-10">
      <div>
        <h1 className="text-2xl font-bold">{isSignUp ? "Join Peak Tube" : "Welcome back"}</h1>
        <p className="text-sm text-zinc-500">{isSignUp ? "Pick a username and you’re in." : "Sign in with your email and password."}</p>
      </div>
      <form key={mode} action={isSignUp ? signUpAction : signInAction} className="flex flex-col gap-3">
        {isSignUp && (
          <div className="flex items-center rounded-xl border border-zinc-300 px-4 dark:border-zinc-700">
            <span className="text-zinc-400">@</span>
            <input
              name="username"
              required
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              pattern="[A-Za-z0-9_]{3,20}"
              title="3–20 letters, numbers or underscores"
              placeholder="username"
              className="flex-1 bg-transparent px-1 py-2.5 outline-none"
            />
          </div>
        )}
        <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={input} />
        <input
          name="password"
          type="password"
          required
          minLength={isSignUp ? 8 : undefined}
          autoComplete={isSignUp ? "new-password" : "current-password"}
          placeholder={isSignUp ? "Password (8+ characters)" : "Password"}
          className={input}
        />
        <button disabled={pending} className="rounded-full bg-zinc-900 px-4 py-2.5 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900">
          {pending ? "One sec…" : isSignUp ? "Create account" : "Sign in"}
        </button>
      </form>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <p className="text-center text-sm text-zinc-500">
        {isSignUp ? "Already have an account? " : "New here? "}
        <button onClick={() => setMode(isSignUp ? "signin" : "signup")} className="font-medium text-red-600 hover:underline">
          {isSignUp ? "Sign in" : "Create one"}
        </button>
      </p>
    </div>
  );
}
