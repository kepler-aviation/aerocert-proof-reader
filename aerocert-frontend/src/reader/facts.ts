import { getTemplateById } from '../lib/aviationTemplates';
import { formatDisplayDate } from '../lib/displayDate';
import { fieldKeyInWords, proofFieldLabel } from '../lib/fieldLabels';
import { isValidCalendarDate } from '../lib/calendarDate';
import { ISSUED_BY_KEY, readIssuedBy } from '../lib/issuedBy';
import { isMarkedReserved, type RecordedAt } from '../lib/reservedEntries';
import { readSealedFieldLabels } from '../lib/sealedFieldLabels';
import standard from '../lib/standardFieldLabels.json';
import type { Proof } from './proof';

function display(value: Proof['display']['metadata'][string]): string {
  if (Array.isArray(value)) return value.map(display).join('\n');
  return String(value);
}

const inWords = (key: string) => fieldKeyInWords(key) || key;

function summaryDate(value: string) {
  return isValidCalendarDate(value) ? formatDisplayDate(value) : value;
}

export function proofFacts({ payload: p, group, display: { metadata } }: Proof, recordedAt?: RecordedAt) {
  const template = getTemplateById(p.schema.split('@')[0]);
  const labels: Readonly<Record<string, string>> = p.documentType && Object.prototype.hasOwnProperty.call(standard, p.documentType)
    ? standard[p.documentType as keyof typeof standard] : {};
  const given = new Map(template?.fields.map(field => [field.name, field.label]));
  const keys = new Set([...given.keys(), ...Object.keys(labels), ...Object.keys(p.metadata)]);
  const sealed = readSealedFieldLabels(p.metadata, recordedAt);

  const fields = [
    { label: 'Issued to', value: p.recipientName },
    { label: 'Subject', value: p.courseName },
    { label: 'Document', value: p.documentType },
    { label: 'Number', value: p.certificateNumber },
    { label: 'Issued on', value: summaryDate(p.issueDate) },
    { label: 'End date', value: group === 'not-a-group' ? (p.expiryDate ? summaryDate(p.expiryDate) : 'No end date') : null },
    { label: 'Issuer', value: p.issuerOrganizationName },
    { label: 'Organization on record', value: p.organizationProfile.name !== p.issuerOrganizationName ? p.organizationProfile.name : null },
    { label: 'Registration number', value: p.organizationProfile.registrationNumber },
    { label: 'Jurisdiction', value: p.organizationProfile.jurisdiction },
    { label: 'Issued by', value: readIssuedBy(p.metadata, recordedAt) ? String(p.metadata[ISSUED_BY_KEY]) : null },
  ];
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(p.metadata, key) || isMarkedReserved(p.metadata, key, recordedAt)) continue;
    const label = proofFieldLabel(key, {
      documentType: p.documentType, given, sealed, recordedAt,
      earlier: field => given.get(field) ?? labels[field] ?? inWords(field),
      fallback: inWords,
    });
    fields.push({ label, value: display(metadata[key]) });
  }
  return fields.filter(row => row.value != null);
}
