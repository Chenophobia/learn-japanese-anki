import { useCallback, useEffect, useState } from "react";
import { useRevalidate } from "./useRevalidate.ts";

export function useAuthedJson<T>(url: string): T | null {
  const [data, setData] = useState<T | null>(null);

  const load = useCallback(() => {
    void fetch(url).then((res) => {
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      void res.json().then((body: T) => setData(body));
    });
  }, [url]);

  useEffect(load, [load]);
  useRevalidate(load);

  return data;
}
