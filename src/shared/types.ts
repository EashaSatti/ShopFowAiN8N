export interface ApiErrorBody {
  code: string;
  message: string;
}

export type ApiResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiErrorBody };

export interface FeatureHealth {
  configured: boolean;
  reachable: boolean;
  status: 'healthy' | 'warning' | 'error' | 'unconfigured';
  message: string;
  checkedAt: string;
}

export interface HealthData {
  chat: FeatureHealth;
  mcpTools: FeatureHealth;
  products: FeatureHealth;
  env: {
    N8N_CHAT_WEBHOOK_URL: { set: boolean; masked: string | null };
    N8N_MCP_SERVER_URL: { set: boolean; masked: string | null };
    ADMIN_PASSWORD: { set: boolean };
  };
  checkedAt: string;
}
