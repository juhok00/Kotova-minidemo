'use client';

import { startTransition, useActionState, useState, type FormEvent } from 'react';
import { Banner, Button } from '@/shared/ui';
import { signIn, type SignInState } from '../actions';
import { DEMO_USERS } from '../demo-users';

const INITIAL_STATE: SignInState = { email: '', fieldErrors: {}, error: null };

const inputClasses =
  'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-sky-700';

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signIn, INITIAL_STATE);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // React resets a form after an action passed to `action`, which would put the controlled
  // selects back to their first option while the state still shows the old values. Submitting
  // through a transition keeps the customer's input in place after a server error.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  function fillDemoUser(user: (typeof DEMO_USERS)[number]) {
    setEmail(user.email);
    setPassword(user.password);
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="demo-heading" className="flex flex-col gap-2">
        <h2 id="demo-heading" className="text-sm font-medium text-slate-700">
          Demotunnukset (täyttää lomakkeen)
        </h2>
        <div className="flex flex-wrap gap-2">
          {DEMO_USERS.map((user) => (
            <Button key={user.email} variant="secondary" onClick={() => fillDemoUser(user)}>
              {user.label}
            </Button>
          ))}
        </div>
      </section>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {state.error && <Banner tone="error">{state.error}</Banner>}
        <div>
          <label htmlFor="email" className="text-sm font-medium">
            Sähköposti
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(state.fieldErrors.email)}
            aria-describedby={state.fieldErrors.email ? 'email-error' : undefined}
            className={inputClasses}
          />
          {state.fieldErrors.email && (
            <p id="email-error" className="mt-1 text-sm text-red-700">
              {state.fieldErrors.email}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="password" className="text-sm font-medium">
            Salasana
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(state.fieldErrors.password)}
            aria-describedby={state.fieldErrors.password ? 'password-error' : undefined}
            className={inputClasses}
          />
          {state.fieldErrors.password && (
            <p id="password-error" className="mt-1 text-sm text-red-700">
              {state.fieldErrors.password}
            </p>
          )}
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? 'Kirjaudutaan...' : 'Kirjaudu'}
        </Button>
      </form>
    </div>
  );
}
