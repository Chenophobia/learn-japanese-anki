import { useCallback, useState } from "react";
import { useRevalidate } from "../shell/useRevalidate.ts";

export function Stats() {
  const [refreshes, bump] = useState(0);
  const reload = useCallback(() => bump((value) => value + 1), []);
  useRevalidate(reload);
  return (
    <section className="text-ink-muted text-sm">
      Your progress charts are coming soon. Refreshed count is now{" "}
      <strong data-testid="revalidate-count">{refreshes}</strong>.
    </section>
  );
}
