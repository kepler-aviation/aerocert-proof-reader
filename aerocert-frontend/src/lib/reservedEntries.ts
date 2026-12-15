/**
 * The entries of a proof's free part that AeroCert itself reads: who issued it
 * and the labels of its fields. Proofs issued before them could carry any
 * name in that part, these two and their mark included, and nothing in the
 * content can tell them apart without breaking verifiers already in service.
 * What tells them apart is when the proof was recorded: an entry is read as
 * AeroCert's only for content not recorded yet, or recorded from the
 * switch-over moment on, and only when the mark of the same content lists it.
 *
 * The switch-over moment is set at build time (VITE_RESERVED_ENTRIES_FROM, an
 * ISO date and time) to the moment these entries go live. Until it is set,
 * issuance writes none of them and no reader reads any: every proof stays as
 * proofs were before.
 */
export const RESERVED_MARK_KEY = 'aerocert:reserved';

export const RESERVED_NAMES = ['aerocert:issuedBy', 'aerocert:fieldLabels'] as const;

/** Content being prepared or previewed, before it is recorded. */
export const NOT_YET_RECORDED = 'not yet recorded';

/** When a proof was recorded: a date, NOT_YET_RECORDED, or null when unknown. */
export type RecordedAt = Date | string | number | typeof NOT_YET_RECORDED | null | undefined;

type Metadata = Readonly<Record<string, unknown>> | null | undefined;

/** The switch-over moment in milliseconds, or null while it is not set. */
export function reservedEntriesFrom(): number | null {
  const configured = import.meta.env.VITE_RESERVED_ENTRIES_FROM;
  if (typeof configured !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(configured.trim())) return null;
  const at = Date.parse(configured.trim());
  return Number.isFinite(at) ? at : null;
}

/** Whether content recorded at this moment is read the way of the switch-over: reserved entries, standard labels. */
export function readsReservedEntries(recordedAt: RecordedAt): boolean {
  const from = reservedEntriesFrom();
  if (from === null) return false;
  if (recordedAt === NOT_YET_RECORDED) return true;
  if (recordedAt === null || recordedAt === undefined || recordedAt === '') return false;
  const at = recordedAt instanceof Date ? recordedAt.getTime() : typeof recordedAt === 'number' ? recordedAt : Date.parse(recordedAt);
  return Number.isFinite(at) && at >= from;
}

/** The reserved entries this content marks as AeroCert's: none without a well-formed mark, or for content recorded before the switch-over. */
function markedNames(metadata: Metadata, recordedAt: RecordedAt): ReadonlySet<string> {
  const mark = metadata?.[RESERVED_MARK_KEY];
  if (!metadata || !readsReservedEntries(recordedAt) || !Array.isArray(mark) || mark.length === 0 || mark.length > RESERVED_NAMES.length) return new Set();
  const names = new Set<string>();
  for (const name of mark) {
    if (typeof name !== 'string' || !(RESERVED_NAMES as readonly string[]).includes(name) || names.has(name)) return new Set();
    if (!Object.prototype.hasOwnProperty.call(metadata, name)) return new Set();
    names.add(name);
  }
  return names;
}

/** Whether this entry is one AeroCert wrote and reads, to keep out of the fields of the proof. */
export function isMarkedReserved(metadata: Metadata, key: string, recordedAt: RecordedAt): boolean {
  const names = markedNames(metadata, recordedAt);
  return names.has(key) || (key === RESERVED_MARK_KEY && names.size > 0);
}

/** The value of a reserved entry this content marks; undefined otherwise. */
export function markedValue(metadata: Metadata, name: (typeof RESERVED_NAMES)[number], recordedAt: RecordedAt): unknown {
  return markedNames(metadata, recordedAt).has(name) ? metadata?.[name] : undefined;
}
