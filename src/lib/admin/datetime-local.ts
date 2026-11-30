/**
 * <input type="datetime-local"> values are wall-clock times in the admin's zone, without an
 * offset ("2026-11-29T09:30"). The API wants ISO instants.
 */

/** "2026-11-29T09:30" (local) -> ISO instant, or null when empty/invalid. */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO instant -> "2026-11-29T09:30" in the browser's zone, for the input's value. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
