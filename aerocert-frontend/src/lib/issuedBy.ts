import { markedValue, type RecordedAt } from './reservedEntries';

/**
 * The person who issued a proof, kept in its content under a reserved entry so
 * that proofs issued before it existed, and readers built before it, are
 * unchanged. It is read only when the issuance marked it (see
 * reservedEntries): an older proof that used the same name keeps it as an
 * ordinary field. A name only: never an email address.
 */
export const ISSUED_BY_KEY = 'aerocert:issuedBy';
export function readIssuedBy(metadata: Record<string, unknown> | undefined | null, recordedAt: RecordedAt): string | null {
  const value = markedValue(metadata, ISSUED_BY_KEY, recordedAt);
  return typeof value === 'string' && value.trim() && !value.includes('@') ? value.trim() : null;
}
