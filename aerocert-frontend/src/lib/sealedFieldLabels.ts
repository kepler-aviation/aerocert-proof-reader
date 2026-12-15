/**
 * The labels a person gave the fields of a free form or of a form read from a
 * document, sealed in the proof so that it says "A/C Reg: F-HBXA" by itself.
 *
 * They live under one reserved entry of the free part of the content, as
 * "key=label" texts: the format of the proof does not change, and proofs
 * issued before, or from a standard template, carry no such entry. It is read
 * only when the issuance marked it (see reservedEntries): an older proof that
 * used the same name keeps it as an ordinary field.
 * The labels are text typed by someone else: bounded, and only ever shown as
 * plain text.
 */
import { markedValue, type RecordedAt } from './reservedEntries';

export const FIELD_LABELS_KEY = 'aerocert:fieldLabels';

const LABEL_MAX_LENGTH = 100;
const MAX_LABELS = 100;
const FIELD_KEY = /^[a-z0-9_]{1,100}$/;
const FREE_FORM_SCHEMA = /^adhoc:/;

export type FieldLabels = Readonly<Record<string, string>>;


const hasControl = (text: string) => [...text].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);
const isLabel = (label: string) => label.length > 0 && label.length <= LABEL_MAX_LENGTH && !hasControl(label);

/** "holder_name" read as "Holder name": the label any screen can rebuild from the key alone. */
function keyInWords(key: string): string {
  const words = key.replace(/_+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The entry to seal: only for a free form, and only the labels no screen could rebuild from their key. */
export function fieldLabelsEntry(
  schema: string,
  fields: readonly { name: string; label?: string }[],
  data: Readonly<Record<string, unknown>>,
  formatKey: (key: string) => string,
): Record<string, string[]> {
  if (!FREE_FORM_SCHEMA.test(schema)) return {};
  const labels = fields
    .filter((field) => FIELD_KEY.test(field.name) && Object.prototype.hasOwnProperty.call(data, field.name))
    .map((field) => ({ key: field.name, label: (field.label ?? '').trim() }))
    .filter(({ key, label }) => isLabel(label) && label !== formatKey(key) && label !== keyInWords(key))
    .slice(0, MAX_LABELS)
    .map(({ key, label }) => `${key}=${label}`);
  return labels.length ? { [FIELD_LABELS_KEY]: labels } : {};
}

/** The sealed labels of a proof, by field key; empty when there are none or when the entry is not well formed. */
export function readSealedFieldLabels(metadata: Readonly<Record<string, unknown>> | null | undefined, recordedAt: RecordedAt): FieldLabels {
  const entry = markedValue(metadata, FIELD_LABELS_KEY, recordedAt);
  if (!metadata || !Array.isArray(entry) || entry.length > MAX_LABELS) return {};
  const fields = Object.keys(metadata).filter((key) => key !== FIELD_LABELS_KEY);
  const labels: Record<string, string> = Object.create(null);
  for (const item of entry) {
    if (typeof item !== 'string') return {};
    const split = item.indexOf('=');
    const key = item.slice(0, split);
    const label = item.slice(split + 1);
    if (split < 1 || !FIELD_KEY.test(key) || !fields.includes(key) || !isLabel(label) || key in labels) return {};
    labels[key] = label;
  }
  return labels;
}
