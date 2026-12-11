import { useCallback, useEffect, useState } from "react";

import { fetchHealth } from "../services/apiClient";
import type { HealthResponse } from "../types/api";

export interface HealthState {
  health: HealthResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useHealth(): HealthState {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState<number>(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchHealth(controller.signal)
      .then((data) => {
        setHealth(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setHealth(null);
        setError(err instanceof Error ? err.message : "Backend unreachable");
        setLoading(false);
      });

    return () => controller.abort();
  }, [tick]);

  return { health, loading, error, refresh };
}
