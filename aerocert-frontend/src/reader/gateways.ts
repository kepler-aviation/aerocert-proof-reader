import { Interface, type JsonRpcPayload } from 'ethers';
import { PUBLIC_VERIFY_RPC_URLS, REGISTRY_ABI_FRAGMENTS } from '../services/blockchainVerify';
import { ORGANIZATION_REGISTRY_ABI, PROOF_REGISTRY_ABI } from '../services/organizationRegistryVerify';
import { verifyProofOnChain, type ProofChainVerdict } from '../services/proofChainVerify';
import { VerifyRpcProvider } from '../services/verifyRpcProvider';
import type { Proof } from './proof';

const contracts = new Interface([...REGISTRY_ABI_FRAGMENTS, ...ORGANIZATION_REGISTRY_ABI, ...PROOF_REGISTRY_ABI]);

export function gatewayUrl(value: string) {
  const url = new URL(value);
  const local = ['127.0.0.1', 'localhost'].includes(url.hostname);
  if (value.length > 1024 || url.username || url.password || url.hash
      || (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
      || /(^|\.)aerocert\.co\.?$/i.test(url.hostname)) throw Error();
  return url.href;
}

async function readJson(response: Response) {
  if (!response.ok || !response.body) throw Error();
  const stream = response.body.getReader();
  const bytes = new Uint8Array(256 * 1024);
  let length = 0;
  try {
    while (true) {
      const chunk = await stream.read();
      if (chunk.done) break;
      bytes.set(chunk.value, length);
      length += chunk.value.length;
    }
  } finally {
    await stream.cancel();
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)));
}

async function post(url: string, payload: JsonRpcPayload | JsonRpcPayload[], signal: AbortSignal) {
  const body = await readJson(await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal,
  }));
  const replies = Array.isArray(body) ? body : [body];
  const questions = Array.isArray(payload) ? payload : [payload];
  if (replies.length !== questions.length) throw Error();
  return questions.map(({ id, method, params }) => {
    const reply = replies.find((answer) => answer?.id === id);
    if (reply?.jsonrpc !== '2.0') throw Error();
    const result = reply.result;
    if ('error' in reply) {
      // Only a contract revert is meaningful for a pre-organization registry.
      const refused = reply.error?.code === 3
        || (reply.error?.code === -32000 && reply.error.message === 'execution reverted');
      if (method !== 'eth_call' || 'result' in reply || !refused) throw Error();
      return { id, error: { code: 3, message: 'execution reverted', data: '0x' } };
    }
    const quantity = (n: unknown) => typeof n === 'string' && /^0x[0-9a-f]{1,13}$/i.test(n);
    if (method === 'eth_getBlockByNumber') {
      if (!quantity(result?.number) || !quantity(result?.timestamp)
        || Number(result.timestamp) * 1000 > Date.now() + 60_000) throw Error();
      return { id, result: { number: result.number, timestamp: result.timestamp } };
    }
    if (typeof result !== 'string' || (method === 'eth_chainId' ? !quantity(result)
      : method !== 'eth_call' || !/^0x(?:[a-f0-9]{64}){1,5}$/i.test(result))) throw Error();
    if (method === 'eth_call') {
      // Decoders can accept noncanonical values, including 2 as a true boolean.
      const call = Array.isArray(params) && contracts.getFunction(params[0].data.slice(0, 10));
      if (!call || contracts.encodeFunctionResult(call, contracts.decodeFunctionResult(call, result)) !== result.toLowerCase()) throw Error();
    }
    return { id, result };
  });
}

export interface Reading {
  verdict?: ProofChainVerdict;
  conflict: boolean;
  confirmed: boolean;
  withdrawalReported: boolean;
  sources: { url: string; answered: boolean }[];
  checkedAt: Date;
}

export async function checkNetwork({ payload, hash, supported }: Proof, urls: string[], signal: AbortSignal): Promise<Reading> {
  if (!supported) throw Error();
  const sources = [...new Set(urls.map(gatewayUrl))].map(url => ({ url, answered: false }));
  if (!sources.length || sources.length > 4) throw Error();
  const suggested = PUBLIC_VERIFY_RPC_URLS[payload.chainId === 43114 ? 'mainnet' : 'fuji'].map(gatewayUrl);
  const incomplete = new Set<string>();
  const withdrawals = new Set<string>();
  let conflict = false;
  const provider = new VerifyRpcProvider(payload.chainId, sources.map(s => s.url), {
    compareAll: {
      disagree: () => { conflict = true; },
      post: async (url, request) => {
        const source = sources.find(s => s.url === url)!;
        try {
          const answers = await post(url, request, AbortSignal.any([signal, AbortSignal.timeout(4500)]));
          if (!Array.isArray(request) && request.method === 'eth_call') {
            source.answered = !incomplete.has(url);
            const reply = answers[0];
            const selector = Array.isArray(request.params) && request.params[0].data.slice(0, 10);
            if (typeof reply.result === 'string' && selector === contracts.getFunction('getHashInfo')!.selector) {
              const info = contracts.decodeFunctionResult('getHashInfo', reply.result);
              if (info.exists && info.isRevoked) withdrawals.add(url);
            }
          }
          return answers;
        } catch {
          incomplete.add(url);
          source.answered = false;
          throw Error('No reliable answer');
        }
      },
    },
  });
  try {
    const verdict = await verifyProofOnChain(hash, payload, provider).catch(() => undefined);
    // A conflicting initial registry read yields no verdict. Later calls only describe a confirmed withdrawal.
    const definitive = !conflict || verdict?.status === 'revoked';
    const independent = sources.filter(({ url, answered }) => suggested.includes(url)
      && (verdict?.status === 'revoked' ? withdrawals.has(url) : answered));
    return {
      verdict: definitive ? verdict : undefined, conflict, sources, checkedAt: new Date(),
      confirmed: definitive && independent.length >= 2, withdrawalReported: withdrawals.size > 0,
    };
  } finally {
    provider.destroy();
  }
}
