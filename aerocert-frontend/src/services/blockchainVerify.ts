import fuji from '../../../aerocert-contracts/deployment-v4-fuji.json';
import { Contract, type JsonRpcApiProvider } from 'ethers';
import { VerifyRpcProvider } from './verifyRpcProvider';

// Public Fuji testnet RPC, same endpoint Avalanche docs and many third-party
// wallets use. Read-only call so no rate limit / API key needed for the
// expected verify volume. Override via VITE_AVALANCHE_RPC or the shared
// VITE_BLOCKCHAIN_RPC_URL build-time variable.
const DEFAULT_FUJI_RPC = 'https://api.avax-test.network/ext/bc/C/rpc';
const DEFAULT_MAINNET_RPC = 'https://api.avax.network/ext/bc/C/rpc';
// Public endpoints of the same networks run by other named operators
// (PublicNode by Allnodes, Tenderly), asked when the first one refuses or
// stays silent. Their answer counts only when both give the same one. Each was
// checked to answer browsers and to serve the network it names. Override with
// VITE_FUJI_RPC_FALLBACK_URLS and VITE_MAINNET_RPC_FALLBACK_URLS (a list of at
// least two; empty for none).
export const PUBLIC_VERIFY_RPC_URLS = {
  fuji: [DEFAULT_FUJI_RPC, 'https://avalanche-fuji-c-chain-rpc.publicnode.com', 'https://avalanche-fuji.gateway.tenderly.co'],
  mainnet: [DEFAULT_MAINNET_RPC, 'https://avalanche-c-chain-rpc.publicnode.com', 'https://avalanche.gateway.tenderly.co'],
} as const;
const FUJI_CHAIN_ID = 43113;
const AVALANCHE_CHAIN_ID = 43114;

// Local fixtures without a configured address use the recorded V4 deployment.
const DEFAULT_REGISTRY_ADDRESS = fuji.contracts.CertificateRegistryV4.contractAddress;

export type VerifyImportMetaEnv = {
  VITE_AVALANCHE_RPC?: string;
  VITE_AVALANCHE_FUJI_RPC?: string;
  VITE_AVALANCHE_MAINNET_RPC?: string;
  VITE_BLOCKCHAIN_RPC_URL?: string;
  VITE_BLOCKCHAIN_FUJI_RPC_URL?: string;
  VITE_BLOCKCHAIN_MAINNET_RPC_URL?: string;
  VITE_FUJI_RPC_URL?: string;
  VITE_MAINNET_RPC_URL?: string;
  VITE_FUJI_RPC_FALLBACK_URLS?: string;
  VITE_MAINNET_RPC_FALLBACK_URLS?: string;
  VITE_REGISTRY_ADDRESS?: string;
  VITE_FUJI_REGISTRY_ADDRESS?: string;
  VITE_MAINNET_REGISTRY_ADDRESS?: string;
  VITE_ANCHOR_REGISTRY_CONTRACT_ADDRESS?: string;
  VITE_FUJI_ANCHOR_REGISTRY_CONTRACT_ADDRESS?: string;
  VITE_MAINNET_ANCHOR_REGISTRY_CONTRACT_ADDRESS?: string;
  VITE_CONTRACT_ADDRESS?: string;
  VITE_FUJI_CONTRACT_ADDRESS?: string;
  VITE_MAINNET_CONTRACT_ADDRESS?: string;
  VITE_TRUSTED_REGISTRY_ADDRESSES?: string;
  VITE_TRUSTED_FUJI_REGISTRY_ADDRESSES?: string;
  VITE_TRUSTED_MAINNET_REGISTRY_ADDRESSES?: string;
  VITE_LEGACY_REGISTRY_ADDRESSES?: string;
  VITE_LEGACY_FUJI_REGISTRY_ADDRESSES?: string;
  VITE_LEGACY_MAINNET_REGISTRY_ADDRESSES?: string;
};

export const REGISTRY_ABI_FRAGMENTS = [
  'function isHashRecorded(bytes32 dataHash) external view returns (bool)',
  'function getHashInfo(bytes32 dataHash) external view returns (bool exists, address issuer, uint256 timestamp, bool isRevoked)',
  'function getHashOrganizationInfo(bytes32 dataHash) external view returns (bytes32 organizationId, bytes32 organizationProfileHash)',
  'function getRevocationInfo(bytes32 dataHash) external view returns (bool isRevoked, uint8 reasonCode, bytes32 reasonHash, uint256 timestamp, address revokedBy)',
];

export interface AnchorVerification {
  recorded: boolean;
  issuer?: string;
  organizationId?: string;
  organizationProfileHash?: string;
  /** The organization snapshot of the proof could not be read. No verdict may rest on it. */
  organizationReadFailed?: true;
  anchoredAt?: Date;
  revoked: boolean;
  revokedAt?: Date;
  revocationReasonCode?: number;
  revokedBy?: string;
}

export interface VerifyOptions {
  rpcUrl?: string;
  registryAddress?: string;
  chainId?: number;
  /** Pre-built ethers provider, lets tests inject a mock. */
  provider?: JsonRpcApiProvider;
}

const isMainnetChain = (chainId?: number | null): boolean => Number(chainId) === AVALANCHE_CHAIN_ID;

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

/** The registries named one by one in the configuration, trusted or legacy, for a network. */
function listedRegistryAddresses(env: VerifyImportMetaEnv | undefined, chainId: number): string[] {
  const mainnet = isMainnetChain(chainId);
  return [
    env?.VITE_TRUSTED_REGISTRY_ADDRESSES,
    env?.VITE_LEGACY_REGISTRY_ADDRESSES,
    mainnet ? env?.VITE_TRUSTED_MAINNET_REGISTRY_ADDRESSES : env?.VITE_TRUSTED_FUJI_REGISTRY_ADDRESSES,
    mainnet ? env?.VITE_LEGACY_MAINNET_REGISTRY_ADDRESSES : env?.VITE_LEGACY_FUJI_REGISTRY_ADDRESSES,
  ].flatMap(parseAddressList);
}

function trustedRegistryAddressSet(env: VerifyImportMetaEnv | undefined, chainId: number): Set<string> {
  const active = normalizeAddress(resolveVerifyRegistryAddress(env, chainId));
  return new Set<string>([
    DEFAULT_REGISTRY_ADDRESS.toLowerCase(),
    ...(active ? [active] : []),
    ...listedRegistryAddresses(env, chainId),
  ]);
}

/** The registries the public verification accepts on a network, as the public guide lists them. */
export function trustedVerifyRegistryAddresses(chainId: number): string[] {
  return [...trustedRegistryAddressSet(verifyEnv(), chainId)];
}

export function resolveVerifyRpcUrl(env?: VerifyImportMetaEnv, chainId: number = FUJI_CHAIN_ID): string {
  if (isMainnetChain(chainId)) {
    return env?.VITE_AVALANCHE_MAINNET_RPC
      || env?.VITE_MAINNET_RPC_URL
      || env?.VITE_BLOCKCHAIN_MAINNET_RPC_URL
      || DEFAULT_MAINNET_RPC;
  }

  return env?.VITE_AVALANCHE_FUJI_RPC
    || env?.VITE_FUJI_RPC_URL
    || env?.VITE_AVALANCHE_RPC
    || env?.VITE_BLOCKCHAIN_FUJI_RPC_URL
    || env?.VITE_BLOCKCHAIN_RPC_URL
    || DEFAULT_FUJI_RPC;
}

/**
 * The endpoints to ask for a network: the configured one, then its
 * fallbacks. The public fallbacks only follow the public endpoint: a custom
 * first endpoint (a local chain, a private node) gets the fallbacks its
 * configuration names, and no other.
 */
export function resolveVerifyRpcUrls(env?: VerifyImportMetaEnv, chainId: number = FUJI_CHAIN_ID): string[] {
  const mainnet = isMainnetChain(chainId);
  const first = resolveVerifyRpcUrl(env, chainId);
  const configured = mainnet ? env?.VITE_MAINNET_RPC_FALLBACK_URLS : env?.VITE_FUJI_RPC_FALLBACK_URLS;
  let fallbacks: string[] = [];
  if (configured !== undefined) fallbacks = configured.split(/[\s,;]+/).filter((url) => /^https?:\/\//.test(url));
  else if (first === (mainnet ? DEFAULT_MAINNET_RPC : DEFAULT_FUJI_RPC)) fallbacks = (mainnet ? PUBLIC_VERIFY_RPC_URLS.mainnet : PUBLIC_VERIFY_RPC_URLS.fuji).slice(1);
  return [...new Set([first, ...fallbacks])];
}

export function resolveVerifyRegistryAddress(env?: VerifyImportMetaEnv, chainId: number = FUJI_CHAIN_ID): string {
  if (isMainnetChain(chainId)) {
    return env?.VITE_MAINNET_REGISTRY_ADDRESS
      || env?.VITE_MAINNET_ANCHOR_REGISTRY_CONTRACT_ADDRESS
      || env?.VITE_MAINNET_CONTRACT_ADDRESS
      || env?.VITE_REGISTRY_ADDRESS
      || env?.VITE_ANCHOR_REGISTRY_CONTRACT_ADDRESS
      || env?.VITE_CONTRACT_ADDRESS
      || DEFAULT_REGISTRY_ADDRESS;
  }

  return env?.VITE_FUJI_REGISTRY_ADDRESS
    || env?.VITE_FUJI_ANCHOR_REGISTRY_CONTRACT_ADDRESS
    || env?.VITE_FUJI_CONTRACT_ADDRESS
    || env?.VITE_REGISTRY_ADDRESS
    || env?.VITE_ANCHOR_REGISTRY_CONTRACT_ADDRESS
    || env?.VITE_CONTRACT_ADDRESS
    || DEFAULT_REGISTRY_ADDRESS;
}

export function resolveTrustedPayloadRegistryAddress(
  env: VerifyImportMetaEnv | undefined,
  chainId: number = FUJI_CHAIN_ID,
  payloadRegistryAddress?: string | null,
): string | null {
  const payloadAddress = normalizeAddress(payloadRegistryAddress);
  if (!payloadAddress) return null;

  const activeAddress = normalizeAddress(resolveVerifyRegistryAddress(env, chainId));
  if (payloadAddress === activeAddress) return null;

  return trustedRegistryAddressSet(env, chainId).has(payloadAddress) ? payloadAddress : null;
}

function verifyEnv(): VerifyImportMetaEnv | undefined {
  return import.meta.env as VerifyImportMetaEnv | undefined;
}

/**
 * The provider the public pages read a network through: the configured
 * endpoint first, then its fallbacks. `grouped` is for a pack, whose many
 * reads leave together.
 */
export function createVerifyProvider(
  chainId: number = FUJI_CHAIN_ID,
  options: { rpcUrl?: string; grouped?: boolean } = {},
): JsonRpcApiProvider {
  const urls = options.rpcUrl ? [options.rpcUrl] : resolveVerifyRpcUrls(verifyEnv(), chainId);
  return new VerifyRpcProvider(chainId, urls, { grouped: options.grouped });
}

function registryAddr(opts?: VerifyOptions): string {
  if (opts?.registryAddress) return opts.registryAddress;
  return resolveVerifyRegistryAddress(verifyEnv(), opts?.chainId || FUJI_CHAIN_ID);
}

/**
 * Normalize a SHA-256 hex (with or without `0x`) to a `0x`-prefixed
 * lowercase 32-byte hex string suitable for the bytes32 ABI param.
 */
export function normalizeBytes32(hashHex: string): string {
  const clean = hashHex.replace(/^0x/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) {
    throw new Error(`Invalid SHA-256 hash: expected 64 hex chars, got ${clean.length}`);
  }
  return '0x' + clean;
}

/**
 * Compute SHA-256(plaintext) as a `0x`-prefixed hex string. Browser-native
 * via SubtleCrypto.
 */
export async function sha256Hex(plaintext: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(plaintext));
  const bytes = new Uint8Array(buf);
  return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The earlier registries, named one by one in the configuration (trusted or
 * legacy lists alike, as main reads them), which may keep no organization
 * snapshot for a proof. Only there may the registry refuse that read without
 * the proof being left unchecked.
 */
function isEarlierRegistry(env: VerifyImportMetaEnv | undefined, chainId: number, registryAddress: string | null | undefined): boolean {
  const address = normalizeAddress(registryAddress);
  if (!address || address === normalizeAddress(resolveVerifyRegistryAddress(env, chainId))) return false;
  return listedRegistryAddresses(env, chainId).includes(address);
}

/** Whether the proof names, as its registry, one of the earlier registries listed in the configuration. */
export function isEarlierVerifyRegistry(chainId: number, registryAddress: string | null | undefined): boolean {
  return isEarlierRegistry(verifyEnv(), chainId, registryAddress);
}

const isContractRefusal = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === 'CALL_EXCEPTION';

/**
 * Look up an anchor on Avalanche Fuji directly. No AeroCert backend involved.
 * Returns:
 *   - recorded=false: the hash is not on chain. Verification fails.
 *   - recorded=true, revoked=true: the hash was anchored then revoked.
 *   - recorded=true, revoked=false: anchor is valid.
 */
export async function verifyHashOnChain(
  hashHex: string,
  opts?: VerifyOptions,
): Promise<AnchorVerification> {
  const dataHash = normalizeBytes32(hashHex);
  const chainId = opts?.chainId || FUJI_CHAIN_ID;
  const registryAddress = registryAddr(opts);
  const provider = opts?.provider ?? createVerifyProvider(chainId, { rpcUrl: opts?.rpcUrl });
  const registry = new Contract(registryAddress, REGISTRY_ABI_FRAGMENTS, provider);

  // ethers v6 returns a Result (named-property proxy over an array).
  // Use NAMED access so an ABI reorder cannot silently swap fields.
  const info = await registry.getHashInfo(dataHash);
  const exists = Boolean(info.exists ?? info[0]);
  const issuer = String(info.issuer ?? info[1]);
  const timestamp = (info.timestamp ?? info[2]) as bigint;
  const isRevoked = Boolean(info.isRevoked ?? info[3]);
  if (!exists) {
    return { recorded: false, revoked: false };
  }
  const result: AnchorVerification = {
    recorded: true,
    issuer,
    anchoredAt: new Date(Number(timestamp) * 1000),
    revoked: isRevoked,
  };
  try {
    const organizationInfo = await registry.getHashOrganizationInfo(dataHash);
    const organizationId = String(organizationInfo.organizationId ?? organizationInfo[0]);
    const organizationProfileHash = String(
      organizationInfo.organizationProfileHash ?? organizationInfo[1],
    ).toLowerCase();
    if (organizationId !== `0x${'0'.repeat(64)}`) {
      result.organizationId = organizationId;
    }
    if (organizationProfileHash !== `0x${'0'.repeat(64)}`) {
      result.organizationProfileHash = organizationProfileHash;
    }
    // The current registry never records a proof without its organization:
    // an empty snapshot there is an endpoint answering badly, not a fact.
    if ((!result.organizationId || !result.organizationProfileHash) && !isEarlierRegistry(verifyEnv(), chainId, registryAddress)) {
      result.organizationReadFailed = true;
    }
  } catch (error) {
    // On the current registry every proof has an organization snapshot, so a
    // read that fails, for whatever reason, leaves the organization unread: a
    // forged profile must never pass because an endpoint answered badly.
    // Only an earlier registry, which has no such snapshot, may refuse it.
    if (!(isContractRefusal(error) && isEarlierRegistry(verifyEnv(), chainId, registryAddress))) {
      result.organizationReadFailed = true;
    }
  }
  if (isRevoked) {
    try {
      const rev = await registry.getRevocationInfo(dataHash);
      const reasonCode = Number(rev.reasonCode ?? rev[1]);
      const revTs = (rev.timestamp ?? rev[3]) as bigint;
      if (Number.isInteger(reasonCode) && reasonCode >= 1 && reasonCode <= 4) {
        result.revocationReasonCode = reasonCode;
      }
      if (revTs > 0n) result.revokedAt = new Date(Number(revTs) * 1000);
      const revokedBy = normalizeAddress(String(rev.revokedBy ?? rev[4]));
      if (revokedBy) result.revokedBy = revokedBy;
    } catch {
      // Best-effort enrichment; revocation timestamp is non-critical.
    }
  }
  return result;
}
