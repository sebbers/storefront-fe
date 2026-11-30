import { CopyButton } from "@/components/ui/copy-button";
import { cn } from "@/lib/utils";

/** A read-only, scrollable, copyable JSON payload (webhook payloads, job payloads, audit diffs). */
export function JsonView({ value, label = "JSON", className }: { value: unknown; label?: string; className?: string }) {
  const text = JSON.stringify(value ?? null, null, 2);
  return (
    <div className={cn("relative rounded-lg border bg-muted/40", className)}>
      <div className="absolute top-1.5 right-1.5">
        <CopyButton value={text} label={`Copy ${label}`} />
      </div>
      <pre tabIndex={0} aria-label={label} className="max-h-[32rem] overflow-auto p-3 pr-12 font-mono text-xs leading-relaxed">
        {text}
      </pre>
    </div>
  );
}
