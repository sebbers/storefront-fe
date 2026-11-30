import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** One row of filters above a table; wraps on small screens. */
export function FilterBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="search" className={cn("mb-4 flex flex-wrap items-end gap-3", className)}>
      {children}
    </div>
  );
}

/** A labelled filter control. `htmlFor` must match the control's id. */
export function FilterField({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
