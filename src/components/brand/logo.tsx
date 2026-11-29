import { cn } from "@/lib/utils";

/**
 * The Tillset mark: a navy tile with a "T" whose crossbar is a teal till drawer.
 * Decorative by default (aria-hidden); the wordmark next to it carries the name.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("size-7 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" className="stroke-white/10" />
      <rect x="7" y="8" width="18" height="5" rx="2.5" fill="#2DD4BF" />
      <rect x="13.5" y="11" width="5" height="14" rx="2.5" fill="#FFFFFF" />
    </svg>
  );
}

/** Mark + "Tillset" in the heading face. Use inside a link to "/" for the site header. */
export function Wordmark({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-heading text-lg font-semibold tracking-tight", className)}>
      <LogoMark className={markClassName} />
      <span>Tillset</span>
    </span>
  );
}
