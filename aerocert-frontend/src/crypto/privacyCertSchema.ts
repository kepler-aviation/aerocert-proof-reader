import { PROOF_GROUP_DOCUMENT_TYPE } from '../lib/proofGroup';

// ---------------------------------------------------------------------------
// Privacy zero-knowledge certificate plaintext shape.
// Keep this validator dependency-free: the public /verify route runs under a
// strict CSP and must not load validation libraries that use eval/new Function.
// ---------------------------------------------------------------------------

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HEX_BYTES32_RE = /^0x[a-fA-F0-9]{64}$/;
const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

type MetadataPrimitive = string | number | boolean | null;
export type MetadataValue = MetadataPrimitive | MetadataPrimitive[];

export interface OrganizationProfile {
  name: string;
  organizationId?: string | null;
  jurisdiction?: string | null;
  registrationNumber?: string | null;
}

export interface PrivacyCert {
  v: 1;
  schema: string;
  documentType?: string;
  hashAlgorithm: 'SHA-256';
  chainId: number;
  chainName?: string;
  contractAddress: string;
  issuerOrganizationName: string;
  issuerWallet: string;
  organizationProfile: OrganizationProfile;
  organizationProfileHash: string;
  organizationRegistryAddress?: string;
  recipientName: string;
  courseName: string;
  issueDate: string;
  expiryDate?: string | null;
  certificateNumber: string;
  metadata: Record<string, MetadataValue>;
  issuerUserId?: string | null;
  issuerOrganizationId?: string | null;
}

interface ValidationIssue {
  path: Array<string | number>;
  message: string;
}

class PrivacyCertValidationError extends Error {
  issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    super(issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '));
    this.name = 'PrivacyCertValidationError';
    this.issues = issues;
  }
}

type SafeParseResult =
  | { success: true; data: PrivacyCert }
  | { success: false; error: PrivacyCertValidationError };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function addIssue(
  issues: ValidationIssue[],
  path: Array<string | number>,
  message: string,
): void {
  issues.push({ path, message });
}

// The kits published before 0.10.0 sealed these texts without any limit of their own. Such a proof is
// read whatever their length, within the limit on the whole content; a new proof keeps the limits.
type TextLimits = 'reading' | 'issuing';
const textLimit = (limits: TextLimits, max: number): number => (limits === 'issuing' ? max : Infinity);

function validateStrictKeys(
  value: Record<string, unknown>,
  allowedKeys: Set<string>,
  issues: ValidationIssue[],
  path: Array<string | number>,
): void {
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      addIssue(issues, [...path, key], 'Unknown field');
    }
  }
}

function validateString(
  value: unknown,
  issues: ValidationIssue[],
  path: string[],
  { min = 0, max, pattern }: { min?: number; max: number; pattern?: RegExp },
): void {
  if (typeof value !== 'string') {
    addIssue(issues, path, 'Expected string');
    return;
  }
  if (value.length < min) addIssue(issues, path, `Expected at least ${min} character(s)`);
  if (value.length > max) addIssue(issues, path, `Expected at most ${max} character(s)`);
  if (pattern && !pattern.test(value)) addIssue(issues, path, 'Invalid format');
}

function validateOptionalString(
  value: unknown,
  issues: ValidationIssue[],
  path: string[],
  options: { min?: number; max: number; pattern?: RegExp },
): void {
  if (value === undefined) return;
  validateString(value, issues, path, options);
}

function validateOptionalNullableString(
  value: unknown,
  issues: ValidationIssue[],
  path: string[],
  options: { min?: number; max: number },
): void {
  if (value === undefined || value === null) return;
  validateString(value, issues, path, options);
}

function validateMetadataPrimitive(
  value: unknown,
  issues: ValidationIssue[],
  path: Array<string | number>,
  limits: TextLimits,
): void {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return;
  if (typeof value === 'string') {
    if (value.length > textLimit(limits, 1000)) addIssue(issues, path, 'Expected at most 1000 character(s)');
    return;
  }
  addIssue(issues, path, 'Expected string, number, boolean, or null');
}

function validateMetadata(value: unknown, issues: ValidationIssue[], limits: TextLimits): void {
  if (!isRecord(value)) {
    addIssue(issues, ['metadata'], 'Expected object');
    return;
  }

  const entries = Object.entries(value);
  if (entries.length === 0) {
    addIssue(issues, ['metadata'], 'metadata must contain at least one field');
  }

  for (const [key, metadataValue] of entries) {
    if (key.length < 1 || key.length > 100) {
      addIssue(issues, ['metadata', key], 'Metadata key must be 1-100 characters');
    }
    if (Array.isArray(metadataValue)) {
      if (metadataValue.length > 100) {
        addIssue(issues, ['metadata', key], 'Expected at most 100 items');
      }
      metadataValue.forEach((item, index) => {
        validateMetadataPrimitive(item, issues, ['metadata', key, index], limits);
      });
    } else {
      validateMetadataPrimitive(metadataValue, issues, ['metadata', key], limits);
    }
  }
}

function validateOrganizationProfile(value: unknown, issues: ValidationIssue[], limits: TextLimits): void {
  if (!isRecord(value)) {
    addIssue(issues, ['organizationProfile'], 'Expected object');
    return;
  }

  validateStrictKeys(
    value,
    new Set(['name', 'organizationId', 'jurisdiction', 'registrationNumber']),
    issues,
    ['organizationProfile'],
  );
  validateString(value.name, issues, ['organizationProfile', 'name'], { min: 1, max: textLimit(limits, 200) });
  validateOptionalNullableString(
    value.organizationId,
    issues,
    ['organizationProfile', 'organizationId'],
    { min: 1, max: textLimit(limits, 200) },
  );
  validateOptionalNullableString(
    value.jurisdiction,
    issues,
    ['organizationProfile', 'jurisdiction'],
    { min: 1, max: textLimit(limits, 100) },
  );
  validateOptionalNullableString(
    value.registrationNumber,
    issues,
    ['organizationProfile', 'registrationNumber'],
    { min: 1, max: textLimit(limits, 100) },
  );
}

function validatePrivacyCert(value: unknown, asked: TextLimits): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(value)) {
    addIssue(issues, [], 'Expected object');
    return issues;
  }
  // Proof groups came with the limits, and every kit reads them with the limits.
  const limits = value.documentType === PROOF_GROUP_DOCUMENT_TYPE ? 'issuing' : asked;

  validateStrictKeys(
    value,
    new Set([
      'v',
      'schema',
      'documentType',
      'hashAlgorithm',
      'chainId',
      'chainName',
      'contractAddress',
      'issuerOrganizationName',
      'issuerWallet',
      'organizationProfile',
      'organizationProfileHash',
      'organizationRegistryAddress',
      'recipientName',
      'courseName',
      'issueDate',
      'expiryDate',
      'certificateNumber',
      'metadata',
      'issuerUserId',
      'issuerOrganizationId',
    ]),
    issues,
    [],
  );

  if (value.v !== 1) addIssue(issues, ['v'], 'Expected literal 1');
  validateString(value.schema, issues, ['schema'], { min: 1, max: textLimit(limits, 200) });
  validateOptionalString(value.documentType, issues, ['documentType'], { min: 1, max: textLimit(limits, 200) });
  if (value.hashAlgorithm !== 'SHA-256') {
    addIssue(issues, ['hashAlgorithm'], 'Expected SHA-256');
  }
  if (typeof value.chainId !== 'number' || !Number.isInteger(value.chainId) || value.chainId <= 0) {
    addIssue(issues, ['chainId'], 'Expected positive integer');
  }
  validateOptionalString(value.chainName, issues, ['chainName'], { min: 1, max: textLimit(limits, 100) });
  validateString(value.contractAddress, issues, ['contractAddress'], {
    min: 42,
    max: 42,
    pattern: EVM_ADDRESS_RE,
  });
  validateString(value.issuerOrganizationName, issues, ['issuerOrganizationName'], {
    min: 1,
    max: textLimit(limits, 200),
  });
  validateString(value.issuerWallet, issues, ['issuerWallet'], {
    min: 42,
    max: 42,
    pattern: EVM_ADDRESS_RE,
  });
  validateOrganizationProfile(value.organizationProfile, issues, limits);
  validateString(value.organizationProfileHash, issues, ['organizationProfileHash'], {
    min: 66,
    max: 66,
    pattern: HEX_BYTES32_RE,
  });
  validateOptionalString(value.organizationRegistryAddress, issues, ['organizationRegistryAddress'], {
    min: 42,
    max: 42,
    pattern: EVM_ADDRESS_RE,
  });
  validateString(value.recipientName, issues, ['recipientName'], { min: 1, max: textLimit(limits, 200) });
  validateString(value.courseName, issues, ['courseName'], { min: 1, max: textLimit(limits, 200) });
  validateString(value.issueDate, issues, ['issueDate'], {
    min: 10,
    max: 10,
    pattern: ISO_DATE_RE,
  });
  if (value.expiryDate !== undefined && value.expiryDate !== null) {
    validateString(value.expiryDate, issues, ['expiryDate'], {
      min: 10,
      max: 10,
      pattern: ISO_DATE_RE,
    });
  }
  validateString(value.certificateNumber, issues, ['certificateNumber'], { min: 1, max: textLimit(limits, 255) });
  validateMetadata(value.metadata, issues, limits);
  validateOptionalNullableString(value.issuerUserId, issues, ['issuerUserId'], { max: textLimit(limits, 200) });
  validateOptionalNullableString(value.issuerOrganizationId, issues, ['issuerOrganizationId'], {
    max: textLimit(limits, 200),
  });

  return issues;
}

function schemaFor(limits: TextLimits) {
  return {
    safeParse(value: unknown): SafeParseResult {
      const issues = validatePrivacyCert(value, limits);
      if (issues.length > 0) {
        return { success: false, error: new PrivacyCertValidationError(issues) };
      }
      return { success: true, data: value as PrivacyCert };
    },

    parse(value: unknown): PrivacyCert {
      const parsed = this.safeParse(value);
      if (!parsed.success) throw parsed.error;
      return parsed.data;
    },
  };
}

/** Reads a proof already sealed, by this site or by any published kit. */
export const PrivacyCertSchema = schemaFor('reading');

/** Checks the content of a proof about to be sealed. */
export const NewPrivacyCertSchema = schemaFor('issuing');
