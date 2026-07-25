import Link from "next/link";

export function Nav() {
  return (
    <nav className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-background/95 px-3 py-3 backdrop-blur sm:gap-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3 sm:gap-6">
        <Link href="/" className="shrink-0 text-sm font-bold tracking-widest uppercase">
          Recon
        </Link>
        <Link href="/markets" className="shrink-0 text-sm text-muted-foreground transition-colors hover:text-foreground">
          Markets
        </Link>
      </div>
    </nav>
  );
}
