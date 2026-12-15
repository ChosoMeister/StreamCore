export function Brand({ name, logo }: { name: string; logo?: string | null }) {
  return (
    <span dir="ltr" className="inline-flex min-w-0 items-center gap-2 text-xl font-bold tracking-tight">
      {logo ? (
        <img src={`/api/assets/${logo}`} alt="" className="size-9 object-contain" />
      ) : (
        <svg aria-hidden="true" viewBox="0 0 40 40" className="size-9 shrink-0 text-[var(--primary)]" fill="currentColor">
          <path d="M5 9Q5 0 13 4L34 16Q41 20 34 24L13 36Q5 40 5 31Z" />
          <path d="M15 13L27 20L15 27Z" fill="var(--primary-fg)" />
        </svg>
      )}
      <bdi className="truncate">{name}</bdi>
    </span>
  );
}
