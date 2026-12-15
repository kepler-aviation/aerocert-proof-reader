export interface OrganizationProfile {
  name: string;
  organizationId?: string | null;
  jurisdiction?: string | null;
  registrationNumber?: string | null;
}

function normalizeProfileValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim();
  return normalized.length > 0 ? normalized : null;
}

export function buildOrganizationProfile(input: OrganizationProfile): OrganizationProfile {
  return {
    name: normalizeProfileValue(input.name) || 'Unknown organization',
    organizationId: normalizeProfileValue(input.organizationId),
    jurisdiction: normalizeProfileValue(input.jurisdiction),
    registrationNumber: normalizeProfileValue(input.registrationNumber),
  };
}

export function canonicalizeOrganizationProfile(profile: OrganizationProfile): string {
  const normalized = buildOrganizationProfile(profile);
  return JSON.stringify({
    jurisdiction: normalized.jurisdiction,
    name: normalized.name,
    organizationId: normalized.organizationId,
    registrationNumber: normalized.registrationNumber,
  });
}

export async function hashOrganizationProfile(profile: OrganizationProfile): Promise<string> {
  const canonical = canonicalizeOrganizationProfile(profile);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  const bytes = new Uint8Array(buf);
  return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
