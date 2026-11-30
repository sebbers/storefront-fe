"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CopyButtonProps = {
  value: string;
  /** Accessible name, e.g. "Copy license key". */
  label?: string;
  /** Show the label as text next to the icon. Default: icon only. */
  showLabel?: boolean;
  onCopied?: () => void;
  className?: string;
  size?: "icon-sm" | "icon" | "sm" | "default";
  variant?: "ghost" | "outline" | "secondary";
};

/**
 * Copies `value` to the clipboard (license keys, redeem codes, ids). Confirms with a check icon
 * and a polite screen-reader announcement; a toast explains if the clipboard is unavailable.
 */
export function CopyButton({
  value,
  label = "Copy",
  showLabel = false,
  onCopied,
  className,
  size,
  variant = "ghost",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied?.();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it manually.");
    }
  }

  const Icon = copied ? CheckIcon : CopyIcon;
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size ?? (showLabel ? "sm" : "icon-sm")}
        onClick={copy}
        aria-label={showLabel ? undefined : label}
        className={cn(copied && "text-success", className)}
        data-copied={copied || undefined}
      >
        <Icon aria-hidden />
        {showLabel ? (copied ? "Copied" : label) : null}
      </Button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </>
  );
}

/** A license key (or code) in monospace with a copy button beside it. */
export function CopyableCode({ value, label = "Copy", className }: { value: string; label?: string; className?: string }) {
  return (
    <div
      data-slot="copyable-code"
      className={cn("flex min-w-0 items-center gap-1 rounded-lg border bg-muted/50 py-1 pr-1 pl-3", className)}
    >
      <code className="min-w-0 flex-1 truncate font-mono text-sm select-all">{value}</code>
      <CopyButton value={value} label={label} />
    </div>
  );
}
