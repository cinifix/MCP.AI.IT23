export interface McpAuditEvent {
  timestamp: string;
  event: "mcp_tool_call" | "mcp_auth_rejected" | "mcp_session";
  toolName?: string;
  actorUserId?: string;
  actorRole?: string;
  status: "ok" | "error" | "denied";
  durationMs?: number;
  message: string;
}

export function logMcpEvent(event: Omit<McpAuditEvent, "timestamp">): void {
  const payload: McpAuditEvent = {
    timestamp: new Date().toISOString(),
    ...event,
  };
  console.log(JSON.stringify(payload));
}
