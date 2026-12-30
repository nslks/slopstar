import type { components } from "@slopstar/shared/api";

export type Health = components["schemas"]["Health"];

export async function fetchHealth(signal: AbortSignal): Promise<Health> {
  const response = await fetch("/api/health", { signal });
  if (!response.ok) throw new Error(`Health check failed with status ${String(response.status)}`);
  return (await response.json()) as Health;
}
