export function Brand({ logo, name }: { logo?: string | null; name: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-3">
      {logo ? (
        <img src={`/api/assets/${logo}`} alt="" className="size-9 shrink-0 rounded-lg object-contain" />
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] p-1.5 shadow-sm">
          <img src="/orchid-logo.svg" alt="" className="h-full w-full object-contain" />
        </span>
      )}
      <span className="truncate font-bold text-lg">{name}</span>
    </span>
  );
}
