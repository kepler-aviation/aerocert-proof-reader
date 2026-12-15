import { PrivacyCertSchema, type PrivacyCert } from '../crypto/privacyCertSchema';
import { hashOrganizationProfile } from '../crypto/organizationProfile';
import { decodeFragmentPayload, VERIFY_PAYLOAD_MAX_DECODED_BYTES } from '../lib/proofInput';
import { sha256Hex, trustedVerifyRegistryAddresses } from '../services/blockchainVerify';
import { trustedOrganizationRegistryAddresses } from '../services/organizationRegistryVerify';
import { detectProofGroup, type ProofGroupDetection } from '../lib/proofGroup';

type DisplayValue = string | boolean | null;

export interface Proof {
  raw: string;
  payload: PrivacyCert;
  display: { chainId: string; metadata: Record<string, DisplayValue | DisplayValue[]> };
  hash: string;
  supported: boolean;
  unlistedAddress: boolean;
  group: ProofGroupDetection['kind'];
}

export const LINK_LIMIT = 800_000;

export function readLink(text: string) {
  if (text.length > LINK_LIMIT) throw Error();
  const link = new URL(text.replace(/\s/g, ''));
  if (!['https:', 'http:'].includes(link.protocol) || link.username || link.password
    || !/\/verify\/?$/.test(link.pathname)) throw Error();
  const fragment = decodeURIComponent(link.hash);
  if (!/^#p=[A-Za-z0-9+/]+={0,2}$/.test(fragment)) throw Error();
  const decoded = decodeFragmentPayload(fragment);
  if (decoded.status !== 'ok') throw Error();
  return decoded.plaintext;
}

export async function readProof(raw: string): Promise<Proof> {
  if (new TextEncoder().encode(raw).length > VERIFY_PAYLOAD_MAX_DECODED_BYTES) throw Error();
  const parsed = PrivacyCertSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) throw Error();
  const payload = parsed.data;
  const { chainId, contractAddress, organizationRegistryAddress, organizationProfile, organizationProfileHash } = payload;
  if ((await hashOrganizationProfile(organizationProfile)).toLowerCase() !== organizationProfileHash.toLowerCase()) throw Error();
  // Only for display. Validation, group detection and verification use the same types as the public page.
  const display: Proof['display'] = JSON.parse(raw, (_key, value, context?: { source: string }) =>
    typeof value === 'number' ? context!.source : value);
  const listed = trustedVerifyRegistryAddresses(chainId).includes(contractAddress.toLowerCase())
    && (!organizationRegistryAddress || trustedOrganizationRegistryAddresses(chainId).includes(organizationRegistryAddress.toLowerCase()));
  return {
    raw, payload, display, hash: await sha256Hex(raw), supported: [43113, 43114].includes(chainId),
    unlistedAddress: !listed, group: detectProofGroup(payload).kind,
  };
}
