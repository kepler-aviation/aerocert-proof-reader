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
