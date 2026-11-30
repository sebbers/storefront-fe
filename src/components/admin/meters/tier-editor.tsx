"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  MAX_TIERS,
  insertTierRow,
  priceTiers,
  removeTierRow,
  tierRangeLabel,
  validateTierRows,
  type TierRow,
  type TierRowErrors,
} from "@/lib/admin/tiers";
import { formatMoney } from "@/lib/money";

type TierEditorProps = {
  rows: TierRow[];
  onChange: (rows: TierRow[]) => void;
  /** Per-row errors to show (after a submit attempt). */
  rowErrors?: TierRowErrors[];
  /** A list-level error (from validation or the API's `tiers` field). */
  formError?: string | null;
  unit?: string;
  currency?: string;
};

/**
 * Graduated pricing tiers: each row covers units up to its bound, the last row is open-ended.
 * "From" is derived from the previous row, so ranges can't gap or overlap. A preview prices any
 * quantity with the current tiers, the same way the invoice run will.
 */
export function TierEditor({ rows, onChange, rowErrors = [], formError, unit = "units", currency = "USD" }: TierEditorProps) {
  const id = useId();
  const update = (rowId: string, patch: Partial<TierRow>) => onChange(rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));

  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={formError ? `${id}-error` : `${id}-help`}>
      <legend className="text-sm font-medium">Pricing tiers</legend>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        Graduated: each {unit.replace(/s$/, "")} is charged at the price of the tier it falls in. Unit prices are in {currency}; 0 makes a tier free.
      </p>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>From</TableHead>
              <TableHead>Up to (inclusive)</TableHead>
              <TableHead>Price per {unit.replace(/s$/, "")}</TableHead>
              <TableHead>
                <span className="sr-only">Remove</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, i) => {
              const last = i === rows.length - 1;
              const prevBound = i === 0 ? 0 : Number(rows[i - 1].upTo);
              const from = Number.isSafeInteger(prevBound) ? (prevBound + 1).toLocaleString("en-US") : "—";
              const err = rowErrors[i] ?? {};
              return (
                <TableRow key={row.id}>
                  <TableCell className="align-top tabular-nums text-muted-foreground">{from}</TableCell>
                  <TableCell className="align-top">
                    <Label htmlFor={`${id}-${row.id}-up`} className="sr-only">
                      Tier {i + 1} up to
                    </Label>
                    {last ? (
                      <Input id={`${id}-${row.id}-up`} value="" placeholder="and above" disabled className="w-32" aria-describedby={err.upTo ? `${id}-${row.id}-up-err` : undefined} />
                    ) : (
                      <Input
                        id={`${id}-${row.id}-up`}
                        inputMode="numeric"
                        value={row.upTo}
                        onChange={(e) => update(row.id, { upTo: e.target.value })}
                        className="w-32"
                        aria-invalid={err.upTo ? true : undefined}
                        aria-describedby={err.upTo ? `${id}-${row.id}-up-err` : undefined}
                      />
                    )}
                    {err.upTo ? (
                      <p id={`${id}-${row.id}-up-err`} className="mt-1 text-xs text-destructive">
                        {err.upTo}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className="align-top">
                    <Label htmlFor={`${id}-${row.id}-price`} className="sr-only">
                      Tier {i + 1} price per unit
                    </Label>
                    <Input
                      id={`${id}-${row.id}-price`}
                      inputMode="decimal"
                      placeholder="0.02"
                      value={row.unitPrice}
                      onChange={(e) => update(row.id, { unitPrice: e.target.value })}
                      className="w-32"
                      aria-invalid={err.unitPrice ? true : undefined}
                      aria-describedby={err.unitPrice ? `${id}-${row.id}-price-err` : undefined}
                    />
                    {err.unitPrice ? (
                      <p id={`${id}-${row.id}-price-err`} className="mt-1 text-xs text-destructive">
                        {err.unitPrice}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className="align-top text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={rows.length <= 1}
                      aria-label={`Remove tier ${i + 1}`}
                      onClick={() => onChange(removeTierRow(rows, row.id))}
                    >
                      <Trash2Icon aria-hidden />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {formError ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <Button type="button" variant="outline" size="sm" className="self-start" disabled={rows.length >= MAX_TIERS} onClick={() => onChange(insertTierRow(rows))}>
        <PlusIcon aria-hidden /> Add tier
      </Button>
      <TierPreview rows={rows} unit={unit} currency={currency} />
    </fieldset>
  );
}

function TierPreview({ rows, unit, currency }: { rows: TierRow[]; unit: string; currency: string }) {
  const id = useId();
  const [quantity, setQuantity] = useState("10000");
  const valid = validateTierRows(rows, currency);
  const q = /^\d{1,12}$/.test(quantity) ? Number(quantity) : null;
  const priced = valid.ok && q !== null ? priceTiers(valid.tiers, q) : null;
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-muted/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor={id} className="text-sm">
          Preview: price for
        </Label>
        <Input id={id} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-7 w-32" />
        <span className="text-sm text-muted-foreground">{unit}</span>
        <output htmlFor={id} className="ml-auto text-sm font-semibold tabular-nums" aria-live="polite">
          {priced ? formatMoney(priced.amountCents, currency) : "—"}
        </output>
      </div>
      {priced ? (
        <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
          {priced.charges
            .filter((c) => c.units > 0)
            .map((c) => (
              <li key={c.fromUnit} className="flex justify-between gap-2 tabular-nums">
                <span>
                  {tierRangeLabel(c.fromUnit, c.upTo)}: {c.units.toLocaleString("en-US")} × {formatMoney(c.unitCents, currency)}
                </span>
                <span>{formatMoney(c.amountCents, currency)}</span>
              </li>
            ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">{valid.ok ? "Enter a whole quantity." : "Fix the tiers to see a preview."}</p>
      )}
    </div>
  );
}
