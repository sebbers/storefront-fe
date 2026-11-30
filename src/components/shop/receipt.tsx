"use client";

import { DownloadIcon, KeyRoundIcon } from "lucide-react";

import { CopyableCode } from "@/components/ui/copy-button";
import { Money } from "@/components/ui/money";
import type { OrderDetail } from "@/lib/shop/types";

import { OrderSummaryRows } from "./order-summary";

/** The paid order: items, totals, license keys (with copy buttons) and download links. */
export function Receipt({ order }: { order: OrderDetail }) {
  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-col divide-y rounded-xl border">
        {order.items.map((item) => (
          <li key={item.id} className="flex flex-col gap-3 p-4">
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-medium">
                {item.product_name}
                {item.quantity > 1 ? <span className="text-muted-foreground"> × {item.quantity}</span> : null}
              </span>
              <Money cents={item.line_total_cents} currency={order.currency} className="font-medium" />
            </div>
            {item.license_keys.length ? (
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <KeyRoundIcon className="size-3.5" aria-hidden />
                  {item.license_keys.length === 1 ? "License key" : "License keys"}
                </p>
                <ul className="flex flex-col gap-2">
                  {item.license_keys.map((key) => (
                    <li key={key}>
                      <CopyableCode value={key} label={`Copy license key for ${item.product_name}`} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {item.download_url ? (
              <a
                href={item.download_url}
                className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                <DownloadIcon className="size-4" aria-hidden />
                Download {item.product_name}
              </a>
            ) : null}
          </li>
        ))}
      </ul>
      {order.license_keys_pending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Your license keys are being assigned. They&apos;ll appear here in a moment, and they&apos;re always in your account.
        </p>
      ) : null}
      <OrderSummaryRows totals={order} currency={order.currency} className="max-w-sm self-end sm:w-80" />
    </div>
  );
}
