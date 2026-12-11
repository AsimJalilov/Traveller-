'use client';
import { startTransition, type FormEvent } from 'react';

/**
 * React 19 resets uncontrolled forms after a form action — so a validation error would wipe
 * what the user typed. Submitting through onSubmit keeps the values; the `action` prop stays
 * on the <form> as a no-JavaScript fallback.
 */
export function submitKeepingValues(dispatch: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  };
}
