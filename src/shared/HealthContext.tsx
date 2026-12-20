import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { apiRequest } from './api';
import type { HealthData } from './types';

interface HealthContextValue {
  health: HealthData | null;
  loading: boolean;
  error: string | null;
  refreshHealth: (options?: { force?: boolean; target?: 'all' | 'chat' | 'mcp' }) => Promise<void>;
}

const HealthContext = createContext<HealthContextValue | null>(null);

export function HealthProvider({ children }: { children: ReactNode }) {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshHealth = useCallback(
    async (options?: { force?: boolean; target?: 'all' | 'chat' | 'mcp' }) => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (options?.force) params.set('force', 'true');
      if (options?.target && options.target !== 'all') params.set('target', options.target);
      const query = params.toString();
      const res = await apiRequest<HealthData>(`/api/health${query ? `?${query}` : ''}`);
      if (res.ok) {
        setHealth(res.data);
      } else {
        setError(res.message);
      }
      setLoading(false);
    },
    [],
  );

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  return (
    <HealthContext.Provider value={{ health, loading, error, refreshHealth }}>
      {children}
    </HealthContext.Provider>
  );
}

export function useHealth(): HealthContextValue {
  const ctx = useContext(HealthContext);
  if (!ctx) throw new Error('useHealth must be used within HealthProvider');
  return ctx;
}
