import Link from "next/link";

/** Sub-page header used across the clone: a Back link + an H1 title. */
export function PageHeader({ title, back = "/" }: { title: string; back?: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <Link
        href={back}
        aria-label="Back"
        className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
      >
        ‹
      </Link>
      <h1 className="text-xl font-bold">{title}</h1>
    </div>
  );
}
