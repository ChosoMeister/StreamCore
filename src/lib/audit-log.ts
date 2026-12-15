export function logSecurityEvent(
  event: string,
  details: Record<string, string | number | boolean | null | undefined>
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level: "security",
    event,
    ...details,
  };
  console.log(JSON.stringify(entry));
}
