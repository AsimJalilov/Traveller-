export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-10 sm:px-6" aria-busy="true">
      <div className="h-10 w-2/3 max-w-md animate-pulse rounded-xl bg-ink-100" />
      <div className="mt-6 h-48 animate-pulse rounded-[1.75rem] bg-ink-100" />
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-80 animate-pulse rounded-[var(--radius-card)] bg-ink-100" />
        ))}
      </div>
    </div>
  );
}
