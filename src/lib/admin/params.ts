import { notFound } from "next/navigation";

/** A route's numeric id, or the 404 page for anything else ("abc", "-1", "1.5"). */
export function parseIdParam(value: string): number {
  if (!/^[1-9]\d{0,15}$/.test(value)) notFound();
  const id = Number(value);
  if (!Number.isSafeInteger(id)) notFound();
  return id;
}
