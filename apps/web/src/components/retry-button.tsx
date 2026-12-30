'use client';

export function RetryButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700"
    >
      {label}
    </button>
  );
}
