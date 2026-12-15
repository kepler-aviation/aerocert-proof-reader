import fuji from '../../../aerocert-contracts/deployment-v4-fuji.json';
import { Contract, id as keccakOfText, type JsonRpcApiProvider } from 'ethers';
import { isTestnetChainId } from '../lib/blockchainNetwork';
import { reservedEntriesFrom } from '../lib/reservedEntries';
import { createVerifyProvider, isEarlierVerifyRegistry, normalizeBytes32, resolveVerifyRegistryAddress } from './blockchainVerify';

const ZERO_BYTES32 = '0x0000000000000000000000000000000000000000000000000000000000000000';

type OrganizationRegistryEnv = {
  VITE_AVALANCHE_RPC?: string;
  VITE_BLOCKCHAIN_RPC_URL?: string;
  VITE_ORGANIZATION_REGISTRY_ADDRESS?: string;
  VITE_ORG_REGISTRY_ADDRESS?: string;
  VITE_FUJI_ORGANIZATION_REGISTRY_ADDRESS?: string;
  VITE_MAINNET_ORGANIZATION_REGISTRY_ADDRESS?: string;
  VITE_FUJI_ORG_REGISTRY_ADDRESS?: string;
  VITE_MAINNET_ORG_REGISTRY_ADDRESS?: string;
  VITE_TRUSTED_ORGANIZATION_REGISTRY_ADDRESSES?: string;
  VITE_TRUSTED_FUJI_ORGANIZATION_REGISTRY_ADDRESSES?: string;
  VITE_TRUSTED_MAINNET_ORGANIZATION_REGISTRY_ADDRESSES?: string;
  VITE_LEGACY_ORGANIZATION_REGISTRY_ADDRESSES?: string;
  VITE_LEGACY_FUJI_ORGANIZATION_REGISTRY_ADDRESSES?: string;
  VITE_LEGACY_MAINNET_ORGANIZATION_REGISTRY_ADDRESSES?: string;
};

const FUJI_CHAIN_ID = 43113;
const AVALANCHE_CHAIN_ID = 43114;
const DEFAULT_ORGANIZATION_REGISTRY_ADDRESS = fuji.contracts.OrganizationRegistry.contractAddress;

export const ORGANIZATION_REGISTRY_ABI = [
  'function getOrganizationByWallet(address wallet) external view returns (bytes32 organizationId, bytes32 profileHash, bool organizationActive, bool walletActive, uint8 custodyMode)',
  'function getOrganization(bytes32 organizationId) external view returns (bytes32 profileHash, bool active, uint256 createdAt, uint256 updatedAt)',
];

const TRIAL_MARK_PREFIX = 'aerocert-trial-space:';
const TRIAL_MARK_PROFILE_HASH = keccakOfText('aerocert-trial-space');

export interface OrganizationOnChainVerification {
  checked: boolean;
  organizationId?: string;
  profileHash?: string;
  organizationActive: boolean;
  walletActive: boolean;
  profileHashMatches: boolean;
  custodyMode?: number;
}

export interface OrganizationVerifyOptions {
  registryAddress?: string | null;
  rpcUrl?: string;
  chainId?: number;
  provider?: JsonRpcApiProvider;
}

function normalizeAddress(value?: string | null): string | null {
  const normalized = String(value || '').trim().toLowerCase();
  return /^0x[a-f0-9]{40}$/.test(normalized) ? normalized : null;
}

function parseAddressList(value?: string): string[] {
  return String(value || '')
    .split(/[\s,;]+/)
    .map((item) => normalizeAddress(item))
    .filter((item): item is string => Boolean(item));
}

function isMainnetChain(chainId?: number | null): boolean {
  return Number(chainId) === AVALANCHE_CHAIN_ID;
}

export function resolveOrganizationRegistryAddress(env?: OrganizationRegistryEnv, chainId = 43113): string | null {
  const isMainnet = isMainnetChain(chainId);
  const value = isMainnet
    ? env?.VITE_MAINNET_ORGANIZATION_REGISTRY_ADDRESS
      || env?.VITE_MAINNET_ORG_REGISTRY_ADDRESS
      || env?.VITE_ORGANIZATION_REGISTRY_ADDRESS
      || env?.VITE_ORG_REGISTRY_ADDRESS
      || ''
    : env?.VITE_FUJI_ORGANIZATION_REGISTRY_ADDRESS
      || env?.VITE_FUJI_ORG_REGISTRY_ADDRESS
      || env?.VITE_ORGANIZATION_REGISTRY_ADDRESS
      || env?.VITE_ORG_REGISTRY_ADDRESS
      || '';
  return /^0x[a-fA-F0-9]{40}$/.test(value) ? value : null;
}

function trustedOrganizationRegistryAddressSet(env: OrganizationRegistryEnv | undefined, chainId: number): Set<string> {
  const active = normalizeAddress(resolveOrganizationRegistryAddress(env, chainId));
  const addresses = new Set<string>([
    DEFAULT_ORGANIZATION_REGISTRY_ADDRESS.toLowerCase(),
    ...(active ? [active] : []),
    ...parseAddressList(env?.VITE_TRUSTED_ORGANIZATION_REGISTRY_ADDRESSES),
    ...parseAddressList(env?.VITE_LEGACY_ORGANIZATION_REGISTRY_ADDRESSES),
  ]);

  if (isMainnetChain(chainId)) {
    parseAddressList(env?.VITE_TRUSTED_MAINNET_ORGANIZATION_REGISTRY_ADDRESSES).forEach((address) => addresses.add(address));
    parseAddressList(env?.VITE_LEGACY_MAINNET_ORGANIZATION_REGISTRY_ADDRESSES).forEach((address) => addresses.add(address));
  } else {
    parseAddressList(env?.VITE_TRUSTED_FUJI_ORGANIZATION_REGISTRY_ADDRESSES).forEach((address) => addresses.add(address));
    parseAddressList(env?.VITE_LEGACY_FUJI_ORGANIZATION_REGISTRY_ADDRESSES).forEach((address) => addresses.add(address));
  }

  return addresses;
}

/** The organization registries a proof of this network may name, the one in use first. */
export function trustedOrganizationRegistryAddresses(chainId: number = FUJI_CHAIN_ID): string[] {
  const env = verifyEnv();
  const active = normalizeAddress(resolveOrganizationRegistryAddress(env, chainId));
  return [...new Set([...(active ? [active] : []), ...trustedOrganizationRegistryAddressSet(env, chainId)])];
}

export function resolveTrustedPayloadOrganizationRegistryAddress(
  env: OrganizationRegistryEnv | undefined,
  chainId: number = FUJI_CHAIN_ID,
  payloadRegistryAddress?: string | null,
): string | null {
  const payloadAddress = normalizeAddress(payloadRegistryAddress);
  if (!payloadAddress) return null;

  const activeAddress = normalizeAddress(resolveOrganizationRegistryAddress(env, chainId));
  if (payloadAddress === activeAddress) return null;

  return trustedOrganizationRegistryAddressSet(env, chainId).has(payloadAddress) ? payloadAddress : null;
}

function verifyEnv(): OrganizationRegistryEnv | undefined {
  return import.meta.env as OrganizationRegistryEnv | undefined;
}

export async function verifyOrganizationOnChain(
  issuerWallet: string,
  expectedProfileHash: string,
  opts?: OrganizationVerifyOptions,
): Promise<OrganizationOnChainVerification> {
  const registryAddress = opts?.registryAddress || resolveOrganizationRegistryAddress(verifyEnv(), opts?.chainId);
  if (!registryAddress) {
    return {
      checked: false,
      organizationActive: false,
      walletActive: false,
      profileHashMatches: false,
    };
  }

  const expected = normalizeBytes32(expectedProfileHash);
  const provider = opts?.provider ?? createVerifyProvider(opts?.chainId, { rpcUrl: opts?.rpcUrl });
  const registry = new Contract(registryAddress, ORGANIZATION_REGISTRY_ABI, provider);
  const info = await registry.getOrganizationByWallet(issuerWallet);

  const organizationId = String(info.organizationId ?? info[0]);
  const profileHash = String(info.profileHash ?? info[1]).toLowerCase();
  const organizationActive = Boolean(info.organizationActive ?? info[2]);
  const walletActive = Boolean(info.walletActive ?? info[3]);
  const custodyMode = Number(info.custodyMode ?? info[4]);

  return {
    checked: true,
    organizationId,
    profileHash,
    organizationActive,
    walletActive,
    profileHashMatches: profileHash !== ZERO_BYTES32 && profileHash === expected,
    custodyMode,
  };
}

/** Where a recorded proof comes from: a trial space, or an organization AeroCert accepted. */
export type ProofOrigin = 'trial' | 'standard';

/** The registry that tells trial proofs apart did not answer: no verdict may be shown without it. */
export class ProofOriginUnreadable extends Error {
  constructor() {
    super('The organization registry did not say whether this proof comes from a trial space.');
    this.name = 'ProofOriginUnreadable';
  }
}

export const PROOF_REGISTRY_ABI = ['function organizationRegistry() external view returns (address)'];

/**
 * AeroCert writes a mark in the organization registry for every wallet of a
 * trial space, and closes it the day the organization is accepted. A proof is
 * a trial proof when its wallet carries the mark and the proof was recorded
 * while the mark was open. Everything is read from the blockchain, never from
 * the link: `anchoredAt` is the recording time the registry of the proof
 * holds, and the organization registry is the one that registry of proofs is
 * bound to for good. Trial spaces exist on test networks only, and only from
 * the switch-over of the new version (VITE_RESERVED_ENTRIES_FROM), so a proof
 * recorded earlier, or in an earlier registry, is standard without a read.
 * Only an answer of the contract counts: an empty entry is "no mark", while a
 * refusal or an answer that cannot be decoded leaves the origin unread and
 * throws `ProofOriginUnreadable`.
 */
export async function readProofOrigin(
  issuerWallet: string | undefined,
  anchoredAt: Date | undefined,
  opts?: Pick<OrganizationVerifyOptions, 'chainId' | 'provider'> & { proofRegistry?: string | null },
): Promise<ProofOrigin> {
  const chainId = opts?.chainId ?? FUJI_CHAIN_ID;
  if (!isTestnetChainId(chainId)) return 'standard';
  const wallet = normalizeAddress(issuerWallet);
  if (!wallet || !anchoredAt) throw new ProofOriginUnreadable();
  const switchOver = reservedEntriesFrom();
  if (switchOver !== null && anchoredAt.getTime() < switchOver) return 'standard';
  const proofRegistry = normalizeAddress(opts?.proofRegistry) ?? resolveVerifyRegistryAddress(verifyEnv() as Parameters<typeof resolveVerifyRegistryAddress>[0], chainId);
  if (isEarlierVerifyRegistry(chainId, proofRegistry)) return 'standard';
  const provider = opts?.provider ?? createVerifyProvider(chainId);
  try {
    const organizationRegistry = String(await new Contract(proofRegistry, PROOF_REGISTRY_ABI, provider).organizationRegistry());
    const mark = await new Contract(organizationRegistry, ORGANIZATION_REGISTRY_ABI, provider)
      .getOrganization(keccakOfText(`${TRIAL_MARK_PREFIX}${wallet}`));
    if (String(mark.profileHash ?? mark[0]).toLowerCase() !== TRIAL_MARK_PROFILE_HASH) return 'standard';
    return Boolean(mark.active ?? mark[1]) || Math.floor(anchoredAt.getTime() / 1000) <= Number(mark.updatedAt ?? mark[3]) ? 'trial' : 'standard';
  } catch {
    throw new ProofOriginUnreadable();
  }
}
