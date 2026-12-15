import { reservedEntriesFrom } from '../../../lib/reservedEntries';
import { resolveVerifyRegistryAddress } from '../../../services/blockchainVerify';
import { resolveOrganizationRegistryAddress } from '../../../services/organizationRegistryVerify';

export function currentProofRegistry(chainId: number): string {
  return resolveVerifyRegistryAddress(import.meta.env as Parameters<typeof resolveVerifyRegistryAddress>[0], chainId).toLowerCase();
}

/** The organization registry the public page reads for a proof that names none, from its build; null when it reads none. */
export function organizationRegistryReadWhenNoneNamed(chainId: number): string | null {
  const address = resolveOrganizationRegistryAddress(import.meta.env as Parameters<typeof resolveOrganizationRegistryAddress>[0], chainId);
  return address ? address.toLowerCase() : null;
}

/** The switch-over date before which a proof is standard without reading its trial mark; null when none is set. */
export function trialSwitchOver(): string | null {
  const from = reservedEntriesFrom();
  return from === null ? null : new Date(from).toISOString();
}

export interface SelfCheckStep {
  title: string;
  text: string;
}

export const SELF_CHECK_INTRO =
  'You need the sealed content of the proof, a SHA-256 tool and read access to the Avalanche network. No AeroCert code or server is involved. The check has two levels. Steps 1 to 9 check the content. Step 10 checks the issuer and explains when its current status is unavailable. Last, the page says whether it comes from a trial space (step 11): a trial proof is never shown as a standard one. A PDF that carries the sealed content has an attached file named "aerocert-sealed-content.json" and prints the self-contained link, in full in its last pages when it is long. A PDF without this file does not carry it: use the self-contained link or the verification archive handed over with the proof, or ask the issuer for them.';

export const SELF_CHECK_STEPS: readonly SelfCheckStep[] = [
  {
    title: 'Take the sealed content',
    text: 'Start in a new, empty folder for each proof so you do not overwrite a previous file. From the PDF: open its attached files (the attachments panel of a PDF reader, or the command "pdfdetach -saveall" of poppler) and take the file "aerocert-sealed-content.json" as it is. From the link: the self-contained link ends with "#p=" followed by the content of the proof; take everything after "#p=" (on paper, join the printed lines without adding anything); if a messaging app turned "+", "/" or "=" into "%2B", "%2F" or "%3D", put them back; decode this text from Base64 (standard alphabet, with padding) into bytes. Either way, these bytes are the content of the proof: a JSON text in UTF-8. Keep them exactly as they are: do not reformat, reorder or re-encode them.',
  },
  {
    title: 'Compare the document with the sealed content',
    text: 'Open a copy of the decoded text locally and check each printed value, including names, dates and course titles. A changed page can still carry the original attachment and link. If any value differs, do not accept the document, even if the sealed content passes every check below.',
  },
  {
    title: 'Compute the fingerprint',
    text: 'Compute the SHA-256 of these bytes. Write the result as 64 lowercase hexadecimal characters with "0x" in front: this is the fingerprint of the proof.',
  },
  {
    title: 'Read where the proof is recorded',
    text: 'In the JSON, read "chainId" (43113 is the Avalanche Fuji test network, 43114 is the Avalanche C-Chain), "contractAddress" (the public registry) and "issuerWallet" (the signing key of the issuer).',
  },
  {
    title: 'Check that the registry is AeroCert\'s',
    text: 'An address must be "0x" followed by exactly 40 hexadecimal digits. If "contractAddress" or "issuerWallet" is missing or malformed, stop. "organizationRegistryAddress" is optional but must have the same format if present. If any of these checks fails, the proof is unreadable. Do not query the network. Look for "contractAddress" in the proof registries for that network, ignoring letter case. Use it if listed. Never query an unlisted address. For a well-formed but unlisted address, use the proof registry marked "current" for that network. Keep using the selected registry for all proof registry calls. Leave the sealed content unchanged.',
  },
  {
    title: 'Ask the public registry',
    text: 'Call the read-only function getHashInfo(bytes32) on the proof registry selected in step 5, with the fingerprint as its only argument. The call data is the first 4 bytes of the Keccak-256 of "getHashInfo(bytes32)", followed by the 32 bytes of the fingerprint. The answer is four values: exists (bool), issuer (address), timestamp (uint256) and isRevoked (bool).',
  },
  {
    title: 'Read the answer',
    text: 'The registry confirms this fingerprint and signing key when exists is true and issuer is "issuerWallet" (letter case does not matter). It was recorded at timestamp, in seconds since 1 January 1970 UTC. If exists and isRevoked are both true, the proof is revoked. This verdict is final, even if later checks fail or give different results. Go to step 11 only to check its origin. The issuer or the registry owner (currently AeroCert) can revoke a proof. Call getRevocationInfo(bytes32) to see who revoked it and when. When exists is false, this registry has no record of that content. One changed character is enough to change the fingerprint.',
  },
  {
    title: 'Check the end date',
    text: 'If the JSON has an "expiryDate" (year-month-day), the proof is valid until that day included.',
  },
  {
    title: 'Check the organization recorded with the proof',
    text: 'Build the JSON text {"jurisdiction":…,"name":…,"organizationId":…,"registrationNumber":…} from "organizationProfile", in this key order, with no spaces, each value trimmed, an empty or missing value written null, and an empty name written "Unknown organization". Its SHA-256, written as in step 3, must equal "organizationProfileHash". Call getHashOrganizationInfo(bytes32) on the proof registry selected in step 5 with the proof fingerprint. It returns an organization ID and a profile hash. Any nonzero profile hash must match "organizationProfileHash", even on an earlier registry. Only a registry marked "earlier" may lack a profile hash. If that contract refuses the call or returns a zero profile hash, continue to step 10 with no recorded profile. On any other registry, a refused call, a zero organization ID or a zero profile hash leaves the proof unconfirmed. A network error always leaves this check incomplete.',
  },
  {
    title: 'Check the identity of the issuer',
    text: 'If step 9 found no recorded profile hash and the JSON names no "organizationRegistryAddress", skip the issuer lookup and go to step 11. Otherwise, check the issuer even on a registry marked "earlier". Use "organizationRegistryAddress" if it is listed for this network. If it is absent or well-formed but unlisted, use the default organization registry for this network. If you need that fallback and it says "None", go to step 11 without checking the current issuer status. Otherwise call getOrganizationByWallet(address) with "issuerWallet". It returns organizationId (bytes32), profileHash (bytes32), organizationActive (bool), walletActive (bool) and custodyMode (uint8). Confirm the issuer only if organizationActive and walletActive are both true. If either is false, the issuer or its signing key is inactive. If the call fails or the answer is unreadable, leave the proof unconfirmed. For an active issuer and key, a different profileHash means the profile has changed since issuance. That change alone does not invalidate the proof. For an optional extra check when the page skips this lookup, call organizationRegistry() on the proof registry selected in step 5 and ask the registry it returns in the same way.',
  },
  {
    title: 'Tell a trial proof from a standard one',
    text: 'Only on the Fuji test network (43113). A proof is standard, with nothing to ask, when it is on the C-Chain (43114), when its registry is marked "earlier", or when it was recorded (the timestamp read in step 6) before the switch-over date shown in the list of AeroCert registries. Otherwise, call organizationRegistry() on the proof registry selected in step 5. It returns the organization registry bound to that proof registry. On that registry, call getOrganization(bytes32) with the Keccak-256 of the UTF-8 text "aerocert-trial-space:" followed by "issuerWallet" in lowercase. The answer is four values: profileHash (bytes32), active (bool), createdAt (uint256) and updatedAt (uint256). When profileHash is not the Keccak-256 of "aerocert-trial-space", the proof is standard: an empty entry and an entry with another fingerprint alike. When it is, the proof comes from a trial space if active is true or if the timestamp read in step 6 is not after updatedAt; otherwise it is standard. If this check fails and step 7 showed the proof was revoked, it stays revoked. Only the origin is unknown. Otherwise, a failed check leaves the proof unconfirmed.',
  },
];
