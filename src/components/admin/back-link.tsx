import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

/** "← Orders" above a detail page's title. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 hover:text-foreground">
      <ArrowLeftIcon className="size-3.5" aria-hidden />
      {children}
    </Link>
  );
}
