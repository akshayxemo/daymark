/** Accept only a small network-delay correction. Device clock skew and stale
 * requests use server receipt time; database processing is never counted. */
export function stopCutoff(receivedAt: Date, requestedAt?: string): Date {
  if (!requestedAt) return receivedAt;
  const requested = new Date(requestedAt);
  const delay = receivedAt.getTime() - requested.getTime();
  return Number.isFinite(delay) && delay >= 0 && delay <= 30_000 ? requested : receivedAt;
}
