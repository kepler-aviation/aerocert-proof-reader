import type { PrivacyCert } from '../crypto/privacyCertSchema';
import { proofLinkKey } from './proofLink';

// A proof group summary is an ordinary v=1 payload whose metadata lists the
// proofs an organization declares as belonging together. The contract is
// shared with the SDK (`proof_group_summary@1`, flat `proof_group_*` keys) and
// pinned by test-data/proof-group/vectors.json.

export const PROOF_GROUP_SCHEMA = 'proof_group_summary@1';
export const PROOF_GROUP_DOCUMENT_TYPE = 'Proof group summary';
export const PROOF_GROUP_MAX_MEMBERS = 100;

export type ProofGroupStatus = 'complete' | 'incomplete';

export interface ProofGroupMember {
  /** 1-based position in the declared order. */
  position: number;
  /** Lowercase `0x` + 64 hex. */
  dataHash: string;
  label: string | null;
  declaredTimeUtc: string | null;
  link: string | null;
}

export interface ProofGroupSummary {
  reference: string;
  name: string;
  status: ProofGroupStatus;
  members: ProofGroupMember[];
}

export type ProofGroupDetection =
  | { kind: 'not-a-group' }
  | { kind: 'invalid'; reason: string }
  | { kind: 'group'; group: ProofGroupSummary };

type ProofGroupCandidate = Pick<
  PrivacyCert,
  'schema' | 'documentType' | 'recipientName' | 'certificateNumber' | 'metadata'
>;

const MEMBER_HASH = /^0x[0-9a-fA-F]{64}$/;
const UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const SHORT_LINK = /^https:\/\/[^/\s]+\/q\/[A-Za-z0-9_-]+#k=[A-Za-z0-9_-]{43}$/;
const SHORT_LINK_PATH = /^\/q\/[A-Za-z0-9_-]+$/;
/** Same rule as the SDK: whitespace and zero-width spaces alone render as an empty label. */
const BLANK_LABEL = /^[\s\u200B]*$/;

class InvalidProofGroup extends Error {}

function fail(reason: string): never {
  throw new InvalidProofGroup(reason);
}

function isBlank(value: unknown): boolean {
  return typeof value !== 'string' || value.trim() === '';
}

function isUtcTimestamp(value: string): boolean {
  if (!UTC_TIMESTAMP.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 19) === value.slice(0, 19);
}

/**
 * Members whose links lead to the same proof (same site and token, by the rule the SDK shares), each set
 * in the declared order. Such a link opens one proof only, so the other member
 * cannot be opened from the group.
 */
export function sharedLinkGroups(members: readonly ProofGroupMember[]): number[][] {
  const byTarget = new Map<string, number[]>();
  for (const member of members) {
    if (!member.link) continue;
    const target = proofLinkKey(member.link) ?? member.link;
    byTarget.set(target, [...(byTarget.get(target) ?? []), member.position]);
  }
  return [...byTarget.values()].filter((positions) => positions.length > 1);
}

/** HTTPS short link `/q/<token>#k=<43-char base64url AES key>`, no credentials. */
export function isProofGroupShortLink(value: string): boolean {
  if (!SHORT_LINK.test(value)) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return url.username === '' && url.password === '' && SHORT_LINK_PATH.test(url.pathname);
}

function optionalColumn<T>(
  metadata: Record<string, unknown>,
  key: string,
  length: number,
  accepts: (value: unknown) => value is T,
): (T | null)[] {
  const value = metadata[key];
  if (value === undefined) return Array.from({ length }, () => null);
  if (!Array.isArray(value) || value.length !== length) {
    fail(`${key} must list one entry per proof.`);
  }
  return value.map((entry) => {
    if (entry === null) return null;
    if (!accepts(entry)) fail(`${key} contains an unreadable entry.`);
    return entry;
  });
}

function readGroup(payload: ProofGroupCandidate): ProofGroupSummary {
  if (payload.documentType !== PROOF_GROUP_DOCUMENT_TYPE) fail('Unexpected document type.');
  if (isBlank(payload.recipientName)) fail('The group has no name.');
  const metadata = payload.metadata ?? {};

  const reference = metadata.proof_group_ref;
  if (isBlank(reference)) fail('The group has no reference.');
  if (reference !== payload.certificateNumber) fail('The group reference does not match the summary number.');

  const status = metadata.proof_group_status;
  if (status !== 'complete' && status !== 'incomplete') fail('The group status is unreadable.');

  const hashes = metadata.proof_group_member_hashes;
  if (!Array.isArray(hashes) || hashes.length < 1 || hashes.length > PROOF_GROUP_MAX_MEMBERS) {
    fail(`The group must list between 1 and ${PROOF_GROUP_MAX_MEMBERS} proofs.`);
  }
  const normalizedHashes = hashes.map((hash) => {
    if (typeof hash !== 'string' || !MEMBER_HASH.test(hash)) fail('A proof fingerprint is malformed.');
    return hash.toLowerCase();
  });
  if (new Set(normalizedHashes).size !== normalizedHashes.length) fail('A proof is listed twice.');

  const count = metadata.proof_group_member_count;
  if (typeof count !== 'number' || !Number.isInteger(count) || count !== normalizedHashes.length) {
    fail('The declared number of proofs does not match the list.');
  }

  const length = normalizedHashes.length;
  const labels = optionalColumn(
    metadata,
    'proof_group_member_labels',
    length,
    (value): value is string => typeof value === 'string' && !BLANK_LABEL.test(value),
  );
  const times = optionalColumn(
    metadata,
    'proof_group_member_times_utc',
    length,
    (value): value is string => typeof value === 'string' && isUtcTimestamp(value),
  );
  const links = optionalColumn(
    metadata,
    'proof_group_member_links',
    length,
    (value): value is string => typeof value === 'string' && isProofGroupShortLink(value),
  );

  return {
    reference: reference as string,
    name: (payload.recipientName as string).trim(),
    status,
    members: normalizedHashes.map((dataHash, index) => ({
      position: index + 1,
      dataHash,
      label: labels[index]?.trim() ?? null,
      declaredTimeUtc: times[index],
      link: links[index],
    })),
  };
}

/**
 * Recognizes a proof group summary on its schema AND on the validity of its
 * group keys. A payload that claims the schema but breaks the contract is
 * reported as `invalid` so the page keeps the single-proof display and says
 * the list is unreadable, never a group verdict.
 */
export function detectProofGroup(payload: ProofGroupCandidate): ProofGroupDetection {
  if (payload.schema !== PROOF_GROUP_SCHEMA) return { kind: 'not-a-group' };
  try {
    return { kind: 'group', group: readGroup(payload) };
  } catch (error) {
    if (error instanceof InvalidProofGroup) return { kind: 'invalid', reason: error.message };
    throw error;
  }
}
