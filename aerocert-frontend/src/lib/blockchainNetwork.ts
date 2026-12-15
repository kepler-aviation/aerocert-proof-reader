export type BlockchainNetwork = 'fuji' | 'mainnet';

export const DEFAULT_BLOCKCHAIN_NETWORK: BlockchainNetwork = 'fuji';

export const resolveBlockchainNetwork = (value?: string | null): BlockchainNetwork => {
  const normalized = String(value || DEFAULT_BLOCKCHAIN_NETWORK).trim().toLowerCase();
  return normalized === 'mainnet' ? 'mainnet' : 'fuji';
};

export const getBlockchainNetwork = (): BlockchainNetwork => (
  resolveBlockchainNetwork(import.meta.env.VITE_BLOCKCHAIN_NETWORK)
);

export const getBlockchainNetworkLabel = (network: string | null | undefined = getBlockchainNetwork()): string => (
  resolveBlockchainNetwork(network) === 'mainnet'
    ? 'Avalanche Mainnet'
    : 'Avalanche Fuji Testnet'
);

export const getBlockchainPostureLabel = (network: string | null | undefined = getBlockchainNetwork()): string => (
  resolveBlockchainNetwork(network) === 'mainnet'
    ? 'Live network'
    : 'Test network'
);

// chain_id is the source of truth carried by each wallet and anchor. The Test/Live
// posture and the network label are derived from it. Unknown chains are treated as
// testnet (fail-safe: never imply "real" by default).
export const TEST_NETWORK_NOTICE = 'Recorded on a test network, not on the live network.';
export const FUJI_CHAIN_ID = 43113;
export const AVALANCHE_CHAIN_ID = 43114;

const CHAIN_META: Record<number, { network: BlockchainNetwork; label: string; testnet: boolean }> = {
  [FUJI_CHAIN_ID]: { network: 'fuji', label: 'Avalanche Fuji', testnet: true },
  [AVALANCHE_CHAIN_ID]: { network: 'mainnet', label: 'Avalanche C-Chain', testnet: false },
};

export const chainIdToNetwork = (chainId?: number | null): BlockchainNetwork => (
  chainId != null && CHAIN_META[chainId] ? CHAIN_META[chainId].network : 'fuji'
);

export const chainIdToLabel = (chainId?: number | null): string => (
  chainId != null && CHAIN_META[chainId] ? CHAIN_META[chainId].label : CHAIN_META[FUJI_CHAIN_ID].label
);

/** The network in words a reader needs: the exact chain name belongs to the technical details. */
export const chainIdToPlainName = (chainId?: number | null): string => (
  isTestnetChainId(chainId) ? 'the test network' : 'the live network'
);

export const isTestnetChainId = (chainId?: number | null): boolean => (
  chainId != null && CHAIN_META[chainId] ? CHAIN_META[chainId].testnet : true
);

// Short user-facing posture used by the network bar, the wallet chips, and the
// per-certificate badge on /verify.
export const chainIdToPosture = (chainId?: number | null): 'Test' | 'Live' => (
  isTestnetChainId(chainId) ? 'Test' : 'Live'
);
