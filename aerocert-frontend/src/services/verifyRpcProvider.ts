import {
  FetchRequest, Interface, JsonRpcApiProvider, Network, toQuantity, type JsonRpcError, type JsonRpcPayload, type JsonRpcResult,
} from 'ethers';

// The connection the public pages read the blockchain through. It asks the
// same questions as a plain provider and hands back the same answers; what
// changes is how they travel:
//   - the configured endpoint is asked first and trusted as it always was;
//   - when it refuses or stays silent, the fallback endpoints are asked
//     together and an answer counts only if two of them, run by different
//     operators, give the very same one. A lone or contradicted fallback is
//     no answer at all, so it can never make a proof look valid;
//   - two fallbacks that agree because both lag behind would still show a
//     revoked proof as valid. Each one first says how far it has read: one
//     whose last block is old, or far behind the other, is left out, and the
//     rest are asked about the same block;
//   - for a pack, the questions asked together leave in one request, through
//     the Multicall3 contract when the network has it, else as one JSON-RPC
//     batch. Two hundred proofs cost a handful of requests, not hundreds. A
//     request that is refused or contradicted is asked again in smaller
//     pieces, so only the proofs really left without an answer stay unchecked.

/** Same address on every network it is deployed to, Avalanche and Fuji included. */
export const MULTICALL3_ADDRESS = '0xcA11bde05977b3631167028862bE2a173976CA11';
const MULTICALL3_ABI = [
  'function aggregate3((address target, bool allowFailure, bytes callData)[] calls) view returns ((bool success, bytes returnData)[])',
];

const REQUEST_TIMEOUT_MS = 3_500;
const REFUSAL_ATTEMPTS = 3;
const REFUSAL_SLOT_MS = 400;
const GROUP_MAX_CALLS = 100;
const GROUP_STALL_MS = 25;
const GROUP_GAP_MS = 60;
/** How many more requests one refused or contradicted group may cost before what is left stays unanswered. */
const PIECE_REQUESTS = 14;
const PIECE_WAIT_MS = 300;
const QUICK_FAILURE_MS = 2_000;
/** A fallback whose last block is older than this, by the clock of the browser, is not up to date. */
const FALLBACK_MAX_AGE_MS = 120_000;
/** Nor is one this many blocks behind another fallback. */
const FALLBACK_MAX_BLOCK_GAP = 30;
const REFUSAL_CODES = new Set([-32005, -32029, -32097, 429]);
const REFUSAL_MESSAGE = /rate.?limit|too many requests|capacity|limit exceeded|throttl/i;
/** Marks, inside this provider only, a question left without an answer. Never sent to an endpoint. */
const NO_ANSWER_CODE = -32_043_043;

type BlockTarget = { index: number; block: string };
type RpcAnswer = JsonRpcResult | JsonRpcError;

export interface VerifyRpcProviderOptions {
  /** Send the calls asked together as one request. For a pack, not for one proof. */
  grouped?: boolean;
  timeoutMs?: number;
  /** A saved reader compares all selected sources, including the first one. */
  compareAll?: {
    post: (url: string, payload: JsonRpcPayload | JsonRpcPayload[]) => Promise<RpcAnswer[]>;
    disagree: () => void;
  };
}

const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

/**
 * The network gave no answer that can be relied on. Read as a transport
 * failure, never as a refusal by a contract. `next` says what is worth
 * trying: `smaller` after a refusal or a contradiction, which smaller pieces
 * may get past; `again` when one endpoint answered and the other dropped;
 * nothing when the network stayed silent.
 */
const noAnswer = (message: string, next?: 'smaller' | 'again') => Object.assign(new Error(message), { code: 'NETWORK_ERROR' as const, next });

const nextTry = (error: unknown): unknown => (error as { next?: unknown } | null)?.next;
const isWorthAskingSmaller = (error: unknown): boolean => nextTry(error) === 'smaller';
/** What to try after fallbacks failed: smaller pieces if one refused, the same again if one at least answered. */
const afterFallbacks = (outcomes: PromiseSettledResult<unknown>[]): 'smaller' | 'again' | undefined => {
  if (outcomes.some((outcome) => outcome.status === 'rejected' && isWorthAskingSmaller(outcome.reason))) return 'smaller';
  return outcomes.some((outcome) => outcome.status === 'fulfilled') ? 'again' : undefined;
};

const unanswered = (payload: JsonRpcPayload, error: unknown): JsonRpcError => ({
  id: payload.id,
  error: { code: NO_ANSWER_CODE, message: error instanceof Error ? error.message : 'The public network gave no reliable answer.' },
});

const isRefusal = (answer: RpcAnswer): boolean => 'error' in answer
  && (REFUSAL_CODES.has(Number(answer.error.code)) || REFUSAL_MESSAGE.test(String(answer.error.message ?? '')));

/** A read of the latest state with nothing but a target and its question. */
function plainCall(payload: JsonRpcPayload): { to: string; data: string } | null {
  if (payload.method !== 'eth_call' || !Array.isArray(payload.params)) return null;
  const [transaction, blockTag] = payload.params as [Record<string, unknown> | undefined, unknown];
  if (!transaction || blockTag !== 'latest') return null;
  const keys = Object.keys(transaction);
  if (keys.length !== 2 || typeof transaction.to !== 'string' || typeof transaction.data !== 'string') return null;
  return { to: transaction.to, data: transaction.data };
}

/** The same question, about one given block instead of whichever is the latest for the endpoint asked. */
function atBlock(payload: JsonRpcPayload, block: string): JsonRpcPayload {
  if (payload.method !== 'eth_call' || !Array.isArray(payload.params) || payload.params[1] !== 'latest') return payload;
  return { ...payload, params: [payload.params[0], block] };
}

/** What an answer says, without the wording that differs from one endpoint to the next. */
function answerPrint(answer: RpcAnswer | undefined): string {
  if (!answer) return 'none';
  if ('error' in answer) return `error:${String((answer.error as { data?: unknown }).data ?? '0x').toLowerCase()}`;
  return `result:${JSON.stringify(answer.result).toLowerCase()}`;
}

export class VerifyRpcProvider extends JsonRpcApiProvider {
  readonly #urls: readonly string[];
  readonly #chainId: number;
  readonly #grouped: boolean;
  readonly #timeoutMs: number;
  readonly #compareAll: VerifyRpcProviderOptions['compareAll'];
  readonly #required: number;
  /** Pin each source once per check. Site fallbacks share a block, the reader compares each latest state. */
  #upToDate: Promise<BlockTarget[]> | null = null;
  /** Set once the configured endpoint failed. It lasts as long as this provider: one check. */
  #firstFailed = false;
  #multicall: Interface | null;
  #lane: Promise<unknown> = Promise.resolve();

  constructor(chainId: number, urls: readonly string[], options: VerifyRpcProviderOptions = {}) {
    const grouped = options.grouped === true;
    super(Network.from(chainId), {
      staticNetwork: true,
      ...(grouped ? { batchMaxCount: GROUP_MAX_CALLS, batchStallTime: GROUP_STALL_MS } : {}),
    });
    this.#urls = urls;
    this.#compareAll = options.compareAll;
    // The saved reader reports a lone answer separately and checks which operators confirmed it.
    this.#required = this.#compareAll ? 1 : 2;
    this.#chainId = chainId;
    this.#grouped = grouped;
    this.#timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
    this.#multicall = grouped ? new Interface(MULTICALL3_ABI) : null;
  }

  /** Every request goes over HTTP, so the provider starts with its first request, as the HTTP provider of ethers does. */
  override async send(method: string, params: unknown[] | Record<string, unknown>): Promise<unknown> {
    this._start();
    return super.send(method, params);
  }

  override async _send(payload: JsonRpcPayload | JsonRpcPayload[]): Promise<RpcAnswer[]> {
    if (!this.#grouped) return this.#ask(payload);
    return this.#oneAtATime(() => this.#inPieces(Array.isArray(payload) ? payload : [payload], { requests: PIECE_REQUESTS }, 0));
  }

  override getRpcError(payload: JsonRpcPayload, error: JsonRpcError): Error {
    if (error.error?.code === NO_ANSWER_CODE) return noAnswer(String(error.error.message));
    return super.getRpcError(payload, error);
  }

  /**
   * Asks the questions together. When that is refused or contradicted, waits
   * a little and asks each half on its own, down to one question, so the
   * questions that can be answered are, and only the others are left without
   * an answer. `spare` bounds what one group may cost the endpoints. A
   * network that stays silent is not asked again: it already took its time.
   */
  async #inPieces(payloads: JsonRpcPayload[], spare: { requests: number }, depth: number): Promise<RpcAnswer[]> {
    const asked = Date.now();
    try {
      return await this.#askGrouped(payloads);
    } catch (error) {
      const alone = payloads.length === 1;
      const smaller = isWorthAskingSmaller(error) && !(alone && depth > 0);
      // Asked once more as it is: one endpoint answered and the other dropped, or the connection failed at once.
      const again = depth === 0 && (nextTry(error) === 'again' || Date.now() - asked < QUICK_FAILURE_MS);
      if (!(smaller || again) || spare.requests < 1) return payloads.map((payload) => unanswered(payload, error));
      await sleep(depth < 2 ? PIECE_WAIT_MS * (depth + 1) : GROUP_GAP_MS);
      const half = Math.ceil(payloads.length / 2);
      const answers: RpcAnswer[] = [];
      for (const piece of !smaller || alone ? [payloads] : [payloads.slice(0, half), payloads.slice(half)]) {
        if (answers.length > 0) await sleep(GROUP_GAP_MS);
        if (spare.requests > 0) {
          spare.requests -= 1;
          answers.push(...await this.#inPieces(piece, spare, depth + 1));
        } else answers.push(...piece.map((payload) => unanswered(payload, error)));
      }
      return answers;
    }
  }

  /** Requests of a pack leave one after the other, a short gap apart. */
  #oneAtATime<Result>(task: () => Promise<Result>): Promise<Result> {
    const run = this.#lane.then(task);
    this.#lane = run.then(() => sleep(GROUP_GAP_MS), () => sleep(GROUP_GAP_MS));
    return run;
  }

  #askMany(payloads: JsonRpcPayload[]): Promise<RpcAnswer[]> {
    return this.#ask(payloads.length === 1 ? payloads[0] : payloads);
  }

  async #askGrouped(payloads: JsonRpcPayload[]): Promise<RpcAnswer[]> {
    const multicall = this.#multicall;
    const calls = payloads.map(plainCall);
    if (!multicall || payloads.length < 2 || calls.some((call) => !call)) return this.#askMany(payloads);

    const asked = new Map<string, number>();
    const questions: { target: string; allowFailure: boolean; callData: string }[] = [];
    const position = calls.map((call) => {
      const { to, data } = call as { to: string; data: string };
      const key = `${to.toLowerCase()}:${data.toLowerCase()}`;
      if (!asked.has(key)) {
        asked.set(key, questions.length);
        questions.push({ target: to, allowFailure: true, callData: data });
      }
      return asked.get(key) as number;
    });

    const [answer] = await this.#ask({
      jsonrpc: '2.0',
      id: payloads[0].id,
      method: 'eth_call',
      params: [{ to: MULTICALL3_ADDRESS, data: multicall.encodeFunctionData('aggregate3', [questions]) }, 'latest'],
    });
    let results: { success: boolean; returnData: string }[] | null = null;
    if (answer && 'result' in answer) {
      try {
        results = Array.from(multicall.decodeFunctionResult('aggregate3', answer.result as string)[0] as Iterable<[boolean, string]>)
          .map(([success, returnData]) => ({ success, returnData }));
      } catch {
        results = null;
      }
    }
    if (!results || results.length !== questions.length) {
      // No Multicall3 on this network: the same questions go as one plain batch.
      this.#multicall = null;
      return this.#askMany(payloads);
    }
    const grouped = results;
    // A question that failed inside the group says nothing yet: the group may
    // be what failed. It is asked again on its own, so "the contract refused"
    // is only ever said by the contract.
    const failed = payloads.filter((_, index) => !grouped[position[index]].success);
    const direct = failed.length > 0 ? await this.#askMany(failed) : [];
    return payloads.map((payload, index): RpcAnswer => {
      const { success, returnData } = grouped[position[index]];
      if (success) return { id: payload.id, result: returnData };
      const own = direct.find((candidate) => candidate.id === payload.id);
      if (!own) throw noAnswer('A question of the group got no answer of its own.');
      return own;
    });
  }

  /** The configured endpoint first. Once it failed, two up-to-date fallbacks that agree. */
  async #ask(payload: JsonRpcPayload | JsonRpcPayload[]): Promise<RpcAnswer[]> {
    if (!this.#compareAll && !this.#firstFailed) {
      try {
        return await this.#post(0, payload);
      } catch (error) {
        if (this.#urls.length === 1) throw error;
        this.#firstFailed = true;
      }
    }
    const targets = await this.#upToDateFallbacks();
    const expected = Array.isArray(payload) ? payload : [payload];
    const outcomes = await Promise.allSettled(targets.map(({ index, block }) => {
      const pinned = expected.map((one) => atBlock(one, block));
      return this.#post(index, Array.isArray(payload) ? pinned : pinned[0]);
    }));
    const heard = outcomes.flatMap((outcome) => (outcome.status === 'fulfilled' ? [outcome.value] : []));
    if (heard.length < this.#required) throw noAnswer('No second endpoint confirmed the answer.', afterFallbacks(outcomes));
    const print = (answers: RpcAnswer[]) => expected.map(({ id }) => answerPrint(answers.find((answer) => answer.id === id))).join('|');
    const first = print(heard[0]);
    if (heard.some((answers) => print(answers) !== first)) {
      this.#compareAll?.disagree();
      throw noAnswer('Two endpoints gave different answers.', 'smaller');
    }
    return heard[0];
  }

  #upToDateFallbacks(): Promise<BlockTarget[]> {
    if (!this.#upToDate) {
      const reading = this.#readUpToDateFallbacks();
      reading.catch(() => { if (this.#upToDate === reading) this.#upToDate = null; });
      this.#upToDate = reading;
    }
    return this.#upToDate;
  }

  async #readUpToDateFallbacks(): Promise<BlockTarget[]> {
    const start = this.#compareAll ? 0 : 1;
    const asked = await Promise.allSettled(this.#urls.slice(start).map((_, offset) => this.#lastBlock(offset + start)));
    const now = Date.now();
    const recent = asked.flatMap((outcome) => (
      outcome.status === 'fulfilled' && now - outcome.value.minedAt <= FALLBACK_MAX_AGE_MS ? [outcome.value] : []
    ));
    const highest = Math.max(...recent.map(({ height }) => height));
    const together = recent.filter(({ height }) => highest - height <= FALLBACK_MAX_BLOCK_GAP);
    if (this.#compareAll) {
      // Even if the heights disagree, ask every recent source so a withdrawal stays visible.
      if (together.length !== recent.length) this.#compareAll.disagree();
      return recent.map(({ index, height }) => ({ index, block: toQuantity(height) }));
    }
    if (together.length < this.#required) {
      throw noAnswer('No two fallback endpoints are up to date.', recent.length < 2 ? afterFallbacks(asked) : undefined);
    }
    const block = toQuantity(Math.min(...together.map(({ height }) => height)));
    return together.map(({ index }) => ({ index, block }));
  }

  /** The network a fallback serves and how far it has read. It proves nothing about honesty: agreement does. */
  async #lastBlock(index: number): Promise<{ index: number; height: number; minedAt: number }> {
    const [network, block] = await this.#post(index, [
      { jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] },
      { jsonrpc: '2.0', id: 2, method: 'eth_getBlockByNumber', params: ['latest', false] },
    ]).then((answers) => [1, 2].map((id) => answers.find((answer) => answer.id === id)));
    if (!network || !('result' in network) || Number(BigInt(network.result as string)) !== this.#chainId) {
      throw noAnswer('The fallback endpoint serves another network.');
    }
    const last = block && 'result' in block ? block.result as { number?: string; timestamp?: string } | null : null;
    if (!last?.number || !last.timestamp) throw noAnswer('The fallback endpoint did not say how far it has read.');
    return { index, height: Number(BigInt(last.number)), minedAt: Number(BigInt(last.timestamp)) * 1000 };
  }

  async #post(index: number, payload: JsonRpcPayload | JsonRpcPayload[]): Promise<RpcAnswer[]> {
    if (this.#compareAll) return this.#compareAll.post(this.#urls[index], payload);
    const request = new FetchRequest(this.#urls[index]);
    request.timeout = this.#timeoutMs;
    request.setThrottleParams({ slotInterval: REFUSAL_SLOT_MS, maxAttempts: REFUSAL_ATTEMPTS });
    request.setHeader('content-type', 'application/json');
    request.body = JSON.stringify(payload);
    const response = await request.send();
    // 599 is how ethers reports a 429 it already retried.
    if (response.statusCode === 429 || response.statusCode === 599) throw noAnswer('The endpoint refused the request.', 'smaller');
    response.assertOk();
    const body = response.bodyJson as RpcAnswer | RpcAnswer[];
    const answers = Array.isArray(body) ? body : [body];
    const expected = Array.isArray(payload) ? payload : [payload];
    if (answers.some(isRefusal)) throw noAnswer('The endpoint refused the request.', 'smaller');
    if (expected.some(({ id }) => !answers.some((answer) => answer?.id === id))) throw noAnswer('The endpoint left a question without an answer.');
    return answers;
  }
}
