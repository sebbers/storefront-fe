"use client";

import { useEffect, useRef } from "react";

import { track, type EventName, type EventProperties } from "@/lib/analytics";

/**
 * Fires one analytics event when it mounts (and again if `dedupeKey` changes), e.g. product_view
 * on a server-rendered product page. Renders nothing. Not for page_view, which is automatic.
 */
export function TrackEvent({ name, properties, dedupeKey }: { name: EventName; properties: EventProperties; dedupeKey: string }) {
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (sent.current === dedupeKey) return;
    sent.current = dedupeKey;
    track(name, properties);
    // properties are a fresh object every render; dedupeKey identifies them
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, dedupeKey]);
  return null;
}
