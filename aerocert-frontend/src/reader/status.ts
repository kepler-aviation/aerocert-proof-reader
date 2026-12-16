import { getExpiredDate } from '../lib/proofInput';
import type { Reading } from './gateways';
import type { Proof } from './proof';

export function statusOf({ payload, supported, group }: Proof, reading?: Reading) {
  if (!supported) return 'Unknown · network not supported';
  if (!reading) return 'Unknown · network not checked';
  const verdict = reading.verdict;
  if (reading.conflict && verdict?.status !== 'revoked') return 'Unknown · sources disagree';
  if (!reading.confirmed && verdict) {
    return reading.sources.filter(source => source.answered).length <= 1
      ? 'Unconfirmed · one source' : 'Unconfirmed · another source needed';
  }
  switch (verdict?.status) {
    case 'revoked': return 'Revoked';
    case 'not-found': return 'No matching record';
    case 'issuer-inactive': return 'Issuer no longer active';
    case 'profile-mismatch':
    case 'issuer-mismatch': return 'Issuer does not match';
    case 'verified':
      if (getExpiredDate(payload.expiryDate, group !== 'not-a-group')) return 'Expired';
      if (verdict.origin === 'trial') return 'Trial proof';
      if (group === 'invalid') return 'Unreadable proof list';
      return group === 'group' ? 'List intact · proofs not checked' : 'Valid';
    default: return 'Unknown · network check failed';
  }
}

export function nextStep(status: string) {
  switch (status) {
    case 'Unknown · network not checked': return 'Connect to the internet and choose “Check current status” to see if the proof is still valid.';
    case 'Unknown · network not supported': return 'Ask the issuer how to check this proof on its network.';
    case 'Unknown · network check failed': return 'The check could not finish. Check your internet connection and try again.';
    case 'Unknown · sources disagree': return 'Sources are still catching up. Check again in a minute.';
    case 'Unconfirmed · one source':
    case 'Unconfirmed · another source needed': return 'Choose at least two of the suggested sources and check again before accepting this proof.';
    case 'Revoked': return 'Do not accept this proof. Ignore any status printed on the PDF.';
    case 'Expired': return 'The end date has passed. Ask for a current proof.';
    case 'No matching record': return 'Do not accept this proof: no public record matches its content. If you can, ask the issuer for the original document.';
    case 'Issuer no longer active': return 'The issuer or its signing key is inactive. Ask the issuer for a current proof.';
    case 'Issuer does not match': return 'Do not accept this proof. Contact the issuer directly.';
    case 'Trial proof': return 'This is a trial. Ask for an official proof.';
    case 'Unreadable proof list': return 'Ask for the original list and check each proof separately.';
  }
}
