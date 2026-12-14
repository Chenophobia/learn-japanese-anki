import { useCallback, useState } from "react";
import { useRevalidate } from "../shell/useRevalidate.ts";

export function CourseMap() {
  const [count, setCount] = useState(0);
  const onFire = useCallback(() => setCount((n) => n + 1), []);
  useRevalidate(onFire);
  return (
    <p className="text-ink-muted text-sm">
      The course map lands in a later ticket. Revalidated{" "}
      <span data-testid="revalidate-count">{count}</span> times.
    </p>
  );
}
