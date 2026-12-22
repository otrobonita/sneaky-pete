// Signing of a report (specification, section 9.1): Ed25519 over the canonical JSON of the
// report with its signature set to null.

import { canonicalize } from '../core/canonical.js';
import type { RunReport } from '../core/types.js';

/** The exact bytes a report's signature covers. */
export function reportSigningInput(report: RunReport): string {
  return canonicalize({ ...report, signature: null });
}

/** Returns a copy of the report with a signature. `sign` is an Ed25519 signer over UTF-8. */
export function signReport(report: RunReport, sign: (message: string) => string): RunReport {
  return { ...report, signature: sign(reportSigningInput(report)) };
}
