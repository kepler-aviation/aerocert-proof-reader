import STANDARD from './standardFieldLabels.json';
import { readsReservedEntries, type RecordedAt } from './reservedEntries';

const STANDARD_LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = STANDARD;

/** "authorization_ref" read as "Authorization Ref": the label of a field no model names. */
export function fieldKeyInWords(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export interface FieldLabelSource {
  /** The name of the template the proof was issued with, as sealed in it. */
  documentType?: string | null;
  /** Labels sealed in the proof itself. */
  sealed?: Readonly<Record<string, string>>;
  /** Labels of the template in hand, when the screen has it. */
  given?: Readonly<Record<string, string>> | ReadonlyMap<string, string>;
  recordedAt: RecordedAt;
  /** How this screen labelled fields before the switch-over: proofs recorded before it keep their look. */
  earlier: (key: string) => string;
  /** A reader comparing exact text keeps an unlabelled field's original key. */
  fallback?: (key: string) => string;
}

/**
 * The label of a field of a proof, the same on every screen, the sheet and the
 * public page: the label sealed in the proof, else the one of its template
 * (the template in hand, else the standard template of that name), else the
 * key in words. Proofs recorded before the switch-over keep the labels each
 * screen gave them.
 */
export function proofFieldLabel(key: string, source: FieldLabelSource): string {
  const sealed = source.sealed?.[key];
  if (typeof sealed === 'string' && sealed) return sealed;
  if (Object.prototype.hasOwnProperty.call(Object.prototype, key)) return key;
  if (!readsReservedEntries(source.recordedAt)) return source.earlier(key);
  const given = source.given instanceof Map ? source.given.get(key) : (source.given as Record<string, string> | undefined)?.[key];
  return given || STANDARD_LABELS[source.documentType ?? '']?.[key] || (source.fallback ?? fieldKeyInWords)(key);
}
