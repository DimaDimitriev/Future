/** Границы дня в локальном часовом поясе менеджера → ISO для сервера. */
export const dayStartIso = (day: string): string => (day ? new Date(`${day}T00:00:00`).toISOString() : '');
export const dayEndIso = (day: string): string => (day ? new Date(`${day}T23:59:59.999`).toISOString() : '');

export function buildQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}
