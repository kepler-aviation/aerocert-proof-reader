import fuji from '../../aerocert-contracts/deployment-v4-fuji.json' with { type: 'json' };

// The site, printable guide and both downloads must start from the same
// public read policy. A deployment alone does not grant trust.
export function registrySettings(env = {}) {
  const addresses = {
    VITE_REGISTRY_ADDRESS: fuji.contracts.CertificateRegistryV4.contractAddress,
    VITE_ORGANIZATION_REGISTRY_ADDRESS: fuji.contracts.OrganizationRegistry.contractAddress,
    VITE_ANCHOR_REGISTRY_CONTRACT_ADDRESS: '0x961f5a0d18bcCbbc91D53d45D0Cc020e747fd8cb',
  };
  for (const [key, address] of Object.entries(addresses)) {
    if (!/^0x[0-9a-f]{40}$/i.test(address) || /^0x0{40}$/.test(address)) throw Error('Missing or invalid address: ' + key);
  }
  const settings = {
    ...addresses,
    VITE_RESERVED_ENTRIES_FROM: '2026-12-14T10:15:37Z',
    VITE_BLOCKCHAIN_NETWORK: 'fuji',
  };
  const registryKey = /^VITE_(?:(?:LEGACY|TRUSTED)_)?(?:(?:FUJI|MAINNET)_)?(?:ANCHOR_REGISTRY_CONTRACT|CONTRACT|ORG_REGISTRY|ORGANIZATION_REGISTRY|REGISTRY)_ADDRESS(?:ES)?$/;
  for (const [key, value] of Object.entries(env)) {
    if ((Object.hasOwn(settings, key) || registryKey.test(key)) && value !== (settings[key] ?? '')) {
      throw Error(key + ' conflicts with scripts/registries.mjs. Check the registry migration playbook before building.');
    }
  }
  return settings;
}
