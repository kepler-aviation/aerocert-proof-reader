import type { JsonRpcApiProvider } from 'ethers';
import {
  resolveTrustedPayloadRegistryAddress, verifyHashOnChain, type AnchorVerification,
} from './blockchainVerify';
import {
  readProofOrigin, resolveTrustedPayloadOrganizationRegistryAddress, verifyOrganizationOnChain,
  type OrganizationOnChainVerification, type ProofOrigin,
} from './organizationRegistryVerify';

// The on-chain verdict of one proof, read with direct RPC calls. The proof
// page and the audit pack page both go through here, so a proof has the same
// state on its own page and in a pack.

/** Where and by whom a proof says it was recorded. All of it is public on the blockchain. */
export interface ProofChainCoordinates {
  chainId: number;
  issuerWallet: string;
  /** Hash of the organization profile carried by the proof, computed from that profile. */
  organizationProfileHash: string;
  contractAddress?: string | null;
  organizationRegistryAddress?: string | null;
}

export type ProofChainVerdict =
  | { status: 'not-found'; anchor: AnchorVerification }
  /** `origin` is absent when it could not be read: the revocation stands on its own. */
  | { status: 'revoked'; anchor: AnchorVerification; origin?: ProofOrigin }
  | { status: 'issuer-mismatch'; anchor: AnchorVerification }
  | { status: 'profile-mismatch'; anchor: AnchorVerification }
  | { status: 'issuer-inactive'; anchor: AnchorVerification; organization: OrganizationOnChainVerification; origin: ProofOrigin }
  | { status: 'verified'; anchor: AnchorVerification; organization?: OrganizationOnChainVerification; origin: ProofOrigin };

export class OrganizationRegistryUnreachable extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = 'OrganizationRegistryUnreachable';
  }
}

/** The registry the proof names when AeroCert trusts it (an earlier registry), else the current one. */
export function trustedProofRegistryAddress(coordinates: ProofChainCoordinates): string | undefined {
  return resolveTrustedPayloadRegistryAddress(
    import.meta.env as Parameters<typeof resolveTrustedPayloadRegistryAddress>[0],
    coordinates.chainId,
    coordinates.contractAddress,
  ) || undefined;
}

export function readProofAnchor(
  dataHash: string,
  coordinates: ProofChainCoordinates,
  provider?: JsonRpcApiProvider,
): Promise<AnchorVerification> {
  const registryAddress = trustedProofRegistryAddress(coordinates);
  return verifyHashOnChain(dataHash, {
    chainId: coordinates.chainId,
    ...(registryAddress ? { registryAddress } : {}),
    ...(provider ? { provider } : {}),
  });
}

/**
 * Decides the verdict from what the registry holds for the proof. A proof the
 * registry does not hold, or holds as revoked, gets its verdict from that
 * reading alone. Every other verdict on a recorded proof says where the proof
 * comes from (a trial space or not), so no page can show one without the
 * other. Throws
 * `OrganizationRegistryUnreachable` when the organization of the proof, or
 * the organization registry, cannot be read: nothing is confirmed without it.
 */
export async function proofVerdictFromAnchor(
  anchor: AnchorVerification,
  coordinates: ProofChainCoordinates,
  provider?: JsonRpcApiProvider,
): Promise<ProofChainVerdict> {
  if (!anchor.recorded) return { status: 'not-found', anchor };
  const originOptions = { chainId: coordinates.chainId, proofRegistry: trustedProofRegistryAddress(coordinates), ...(provider ? { provider } : {}) };
  if (anchor.revoked) {
    const origin = await readProofOrigin(anchor.issuer, anchor.anchoredAt, originOptions).catch(() => undefined);
    return { status: 'revoked', anchor, ...(origin ? { origin } : {}) };
  }
  let origin: ProofOrigin;
  try {
    origin = await readProofOrigin(anchor.issuer, anchor.anchoredAt, originOptions);
  } catch (error) {
    throw new OrganizationRegistryUnreachable(error);
  }
  if (!anchor.issuer || coordinates.issuerWallet.toLowerCase() !== anchor.issuer.toLowerCase()) {
    return { status: 'issuer-mismatch', anchor };
  }
  if (anchor.organizationReadFailed) {
    throw new OrganizationRegistryUnreachable('The organization of this proof could not be read.');
  }
  if (
    anchor.organizationProfileHash
    && anchor.organizationProfileHash.toLowerCase() !== coordinates.organizationProfileHash.toLowerCase()
  ) {
    return { status: 'profile-mismatch', anchor };
  }
  if (!anchor.organizationProfileHash && !coordinates.organizationRegistryAddress) {
    return { status: 'verified', anchor, origin };
  }

  let organization: OrganizationOnChainVerification;
  try {
    const registryAddress = resolveTrustedPayloadOrganizationRegistryAddress(
      import.meta.env as Parameters<typeof resolveTrustedPayloadOrganizationRegistryAddress>[0],
      coordinates.chainId,
      coordinates.organizationRegistryAddress,
    );
    organization = await verifyOrganizationOnChain(coordinates.issuerWallet, coordinates.organizationProfileHash, {
      chainId: coordinates.chainId,
      ...(registryAddress ? { registryAddress } : {}),
      ...(provider ? { provider } : {}),
    });
  } catch (error) {
    throw new OrganizationRegistryUnreachable(error);
  }
  if (organization.checked && (!organization.organizationActive || !organization.walletActive)) {
    return { status: 'issuer-inactive', anchor, organization, origin };
  }
  return { status: 'verified', anchor, organization, origin };
}

export async function verifyProofOnChain(
  dataHash: string,
  coordinates: ProofChainCoordinates,
  provider?: JsonRpcApiProvider,
): Promise<ProofChainVerdict> {
  return proofVerdictFromAnchor(await readProofAnchor(dataHash, coordinates, provider), coordinates, provider);
}
