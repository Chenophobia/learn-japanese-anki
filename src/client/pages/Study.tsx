import { useCallback, useState } from "react";
import { useRevalidate } from "../shell/useRevalidate.ts";

export function Study() {
  const [reloads, setReloads] = useState(0);
  const refetch = useCallback(() => setReloads((n) => n + 1), []);
  useRevalidate(refetch);
  return (
    <p className="text-ink-muted text-sm" data-testid="study-placeholder">
      Study cards arrive in a later ticket. <span data-testid="revalidate-count">{reloads}</span>
    </p>
  );
}
