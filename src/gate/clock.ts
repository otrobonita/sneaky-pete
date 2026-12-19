// The only module in Sneaky Pete that reads the system clock (specification, section 2.7).

/** Reads the system clock once and returns it as an ISO 8601 string in UTC. */
export function readSystemClock(): string {
  return new Date().toISOString();
}

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * Checks an explicit `now` value. Returns it as an ISO 8601 string in UTC with milliseconds,
 * or null when the text is not a full date and time with a zone.
 */
export function normalizeNow(text: string): string | null {
  if (!ISO_INSTANT.test(text)) return null;
  const milliseconds = Date.parse(text);
  if (Number.isNaN(milliseconds)) return null;
  return new Date(milliseconds).toISOString();
}
