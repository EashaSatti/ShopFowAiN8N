export interface McpToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpToolsListResponse {
  tools: McpToolInfo[];
  count: number;
  refreshedAt: string;
  cached: boolean;
}

export interface McpToolCallResponse {
  tool: string;
  text: string;
  raw: unknown;
  durationMs: number;
  isWrite: boolean;
}

export interface JsonSchemaProperty {
  type?: string | string[];
  description?: string;
  enum?: Array<string | number | boolean>;
  default?: unknown;
}

const WRITE_KEYWORDS = [
  'append',
  'send',
  'create',
  'gmail',
  'sheets',
  'calendar',
  'insert',
  'delete',
  'update',
];

export function isWriteTool(name: string): boolean {
  const lower = name.toLowerCase();
  return WRITE_KEYWORDS.some((kw) => lower.includes(kw));
}

export function isExcludedTool(name: string): boolean {
  const normalized = name.toLowerCase().replace(/[_-]+/g, ' ');
  const isGoogleCalendar = normalized.includes('calendar');
  const isSimpleVectorStore =
    (normalized.includes('simple') && normalized.includes('vector')) ||
    (normalized.includes('vector') && normalized.includes('store'));
  return isGoogleCalendar || isSimpleVectorStore;
}

export function getKnowledgeBaseCandidates(tools: McpToolInfo[]): McpToolInfo[] {
  return tools.filter((t) => {
    const lower = t.name.toLowerCase();
    return lower.includes('vector') || lower.includes('knowledge') || lower.includes('store');
  });
}

export function getSchemaProperties(schema: Record<string, unknown>): {
  properties: Record<string, JsonSchemaProperty>;
  required: string[];
} {
  const rawProps = schema?.properties;
  const properties: Record<string, JsonSchemaProperty> =
    rawProps && typeof rawProps === 'object' ? (rawProps as Record<string, JsonSchemaProperty>) : {};
  const required = Array.isArray(schema?.required)
    ? schema.required.filter((item): item is string => typeof item === 'string')
    : [];
  return { properties, required };
}

export function normalizeSchemaType(prop: JsonSchemaProperty): string {
  if (Array.isArray(prop.type)) {
    const nonNull = prop.type.find((t) => t !== 'null');
    return nonNull ?? 'string';
  }
  return prop.type ?? 'string';
}

export function buildKbQueryArguments(tool: McpToolInfo, query: string): Record<string, unknown> {
  const { properties, required } = getSchemaProperties(tool.inputSchema);
  const keys = Object.keys(properties);
  if (keys.length === 0) return { input: query };
  const preferred = ['input', 'query', 'q', 'search', 'text', 'question', 'message'];
  for (const key of preferred) {
    if (keys.includes(key)) return { [key]: query };
  }
  if (required.length > 0 && keys.includes(required[0])) {
    return { [required[0]]: query };
  }
  return { [keys[0]]: query };
}
