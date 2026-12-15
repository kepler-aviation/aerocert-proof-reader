import React from 'react';
import { isEarlierVerifyRegistry, trustedVerifyRegistryAddresses } from '../../../services/blockchainVerify';
import { trustedOrganizationRegistryAddresses } from '../../../services/organizationRegistryVerify';
import { currentProofRegistry, organizationRegistryReadWhenNoneNamed, trialSwitchOver } from './selfCheck';

const REGISTRY_NETWORKS = [
  { chainId: 43113, name: 'Avalanche Fuji test network (chainId 43113)' },
  { chainId: 43114, name: 'Avalanche C-Chain (chainId 43114)' },
] as const;

export function RegistryList({ heading: Heading = 'h3', standalone = false }: { heading?: 'h3' | 'h4'; standalone?: boolean }) {
  const switchOver = trialSwitchOver();
  return (
    <>
      {REGISTRY_NETWORKS.map(({ chainId, name }) => (
        <div className="pc-registry-network" role="region" aria-label={name} key={chainId}>
          <Heading>{name}</Heading>
          <p>
            <strong>Proof registries</strong>
            {trustedVerifyRegistryAddresses(chainId).map((address) => (
              <React.Fragment key={address}>
                <br /><code>{address}</code>
                {address === currentProofRegistry(chainId) && <em> current</em>}
                {isEarlierVerifyRegistry(chainId, address) && <em> earlier</em>}
              </React.Fragment>
            ))}
          </p>
          <p>
            <strong>Organization registries</strong>
            {trustedOrganizationRegistryAddresses(chainId).map((address) => (
              <React.Fragment key={address}><br /><code>{address}</code></React.Fragment>
            ))}
          </p>
          <p>
            <strong>Default organization registry</strong>
            <br />
            {organizationRegistryReadWhenNoneNamed(chainId)
              ? <code>{organizationRegistryReadWhenNoneNamed(chainId)}</code>
              : standalone ? 'None. The current issuer status may be unavailable.' : 'None. If you need the default, skip the lookup in step 10.'}
          </p>
        </div>
      ))}
      <p>
        <strong>Switch-over date for trial proofs</strong>
        <br />
        {switchOver
          ? <><code>{switchOver}</code> (UTC): a proof recorded before it is standard.</>
          : standalone ? 'None set. All Fuji proofs are checked for trial status.' : 'None set. Follow step 11 for all Fuji proofs.'}
      </p>
    </>
  );
}
