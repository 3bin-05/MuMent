export interface StructuredLogEntry {
  request_id: string;
  endpoint: string;
  method: string;
  status: number;
  duration_ms: number;
  operation: string;
  user_id?: string;
  timestamp: string;
}

/**
 * Emits structured JSON operational logs.
 * Never logs access tokens, submission prose, passwords, or private evidence URLs.
 */
export function logOperation(entry: Omit<StructuredLogEntry, "timestamp">): void {
  const payload: StructuredLogEntry = {
    ...entry,
    timestamp: new Date().toISOString(),
  };
  console.log(JSON.stringify(payload));
}
