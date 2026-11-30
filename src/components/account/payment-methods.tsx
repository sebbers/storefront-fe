"use client";

import { CreditCardIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { usePaymentMethods, useRemovePaymentMethod, useSetDefaultPaymentMethod, type PaymentMethod } from "@/lib/account/hooks";
import type { User } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";

import { AddCardButton } from "./add-card-dialog";
import { ConfirmDialog } from "./confirm-dialog";
import { cardLabel } from "./status-badges";

/** `initialUser` is the server's copy (see AccountPage), so the user id is known on first render. */
export function PaymentMethodsPage({ initialUser }: { initialUser: User }) {
  const methods = usePaymentMethods();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Payment methods"
        description="Saved cards for subscriptions and usage invoices. The default card pays for new charges."
        actions={<AddCardButton userId={initialUser.id} />}
      />
      {methods.isPending ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading cards">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : methods.isError ? (
        <ErrorState error={methods.error} onRetry={() => methods.refetch()} isRetrying={methods.isFetching} />
      ) : methods.data.length === 0 ? (
        <EmptyState
          icon={<CreditCardIcon aria-hidden />}
          title="No saved cards"
          description="Add a card to pay for subscriptions and usage without entering it each time."
          action={<AddCardButton userId={initialUser.id} />}
        />
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Saved cards">
          {methods.data.map((pm) => (
            <li key={pm.id}>
              <PaymentMethodRow method={pm} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PaymentMethodRow({ method }: { method: PaymentMethod }) {
  const setDefault = useSetDefaultPaymentMethod();
  const remove = useRemovePaymentMethod();
  const label = cardLabel(method);
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <CreditCardIcon className="size-5" aria-hidden />
          </div>
          <div className="flex flex-col">
            <span className="flex items-center gap-2 font-medium">
              {label}
              {method.is_default ? <Badge variant="secondary">Default</Badge> : null}
            </span>
            <span className="text-sm text-muted-foreground">
              {method.exp_month && method.exp_year ? `Expires ${String(method.exp_month).padStart(2, "0")}/${method.exp_year} · ` : null}
              Added <DateTime value={method.created_at} />
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          {!method.is_default ? (
            <Button
              variant="outline"
              size="sm"
              disabled={setDefault.isPending}
              onClick={() =>
                setDefault.mutate(method.id, {
                  onSuccess: () => toast.success(`${label} is now your default card.`),
                  onError: (e) => toast.error(errorMessage(e)),
                })
              }
            >
              {setDefault.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
              Make default
            </Button>
          ) : null}
          <ConfirmDialog
            trigger={<Button variant="ghost" size="sm" className="text-destructive" aria-label={`Remove ${label}`} />}
            triggerLabel="Remove"
            title={`Remove ${label}?`}
            description="Subscriptions charged to this card move to your other saved card. Your only card can't be removed while a subscription uses it."
            confirmLabel="Remove card"
            destructive
            onConfirm={async () => {
              await remove.mutateAsync(method.id);
              toast.success(`${label} removed.`);
            }}
          />
        </div>
      </CardContent>
    </Card>
  );
}
