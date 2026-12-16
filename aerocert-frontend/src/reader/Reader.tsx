import { useEffect, useRef, useState } from 'react';
import { RegistryList } from '../pages/public/content/RegistryList';
import { PUBLIC_VERIFY_RPC_URLS } from '../services/blockchainVerify';
import { FUJI_CHAIN_ID, TEST_NETWORK_NOTICE } from '../lib/blockchainNetwork';
import { proofFacts } from './facts';
import { formatDisplayDate } from '../lib/displayDate';
import { checkNetwork, type Reading } from './gateways';
import { extractPdf, MissingProofData } from './pdf';
import { NoCode, readPhoto } from './photo';
import { LINK_LIMIT, readLink, readProof, type Proof } from './proof';
import { MissingCopy, parseShortLink, readShortLink, UnreachableCopies, WrongKey } from './shortLink';
import { AlertTriangle, CheckCircle, HelpCircle } from 'lucide-react';
import { nextStep, statusOf } from './status';

function sourceName(url: string) {
  switch (new URL(url).hostname) {
    case 'api.avax.network':
    case 'api.avax-test.network': return 'Avalanche';
    case 'avalanche-fuji-c-chain-rpc.publicnode.com':
    case 'avalanche-c-chain-rpc.publicnode.com': return 'PublicNode';
    case 'avalanche-fuji.gateway.tenderly.co':
    case 'avalanche.gateway.tenderly.co': return 'Tenderly';
    default: return 'Your added source';
  }
}

function Results({ proof, reset }: { proof: Proof; reset: () => void }) {
  const { payload: p } = proof;
  const [reading, setReading] = useState<Reading>();
  const [withdrawal, setWithdrawal] = useState<'reported' | 'confirmed'>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const request = useRef<AbortController | null>(null);
  const options = PUBLIC_VERIFY_RPC_URLS[p.chainId === 43114 ? 'mainnet' : 'fuji'];
  const [selected, setSelected] = useState<string[]>([...options]);
  const [custom, setCustom] = useState('');
  const sourcesPanel = useRef<HTMLDetailsElement>(null);
  const verdict = reading?.verdict;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (!busy && !error) heading.current?.focus(); }, [busy, error, reading]);
  const current = statusOf(proof, reading);
  const status = withdrawal === 'confirmed' ? 'Revoked' : busy ? 'Checking the network…'
    : withdrawal && current === 'Valid' ? 'Unknown · sources disagree' : current;
  const accepted = status === 'Valid';
  const confirmed = reading?.confirmed && (verdict?.status === 'verified' || verdict?.status === 'issuer-inactive');
  const caution = withdrawal || (verdict && !accepted && reading?.confirmed && status !== 'List intact · proofs not checked');
  const advice = nextStep(status);
  const Icon = caution ? AlertTriangle : accepted ? CheckCircle : HelpCircle;
  const withdrawnAt = verdict?.anchor.revokedAt;
  const group = proof.group === 'group';
  const fields = proofFacts(proof, verdict?.anchor.anchoredAt);
  async function check() {
    const controller = new AbortController();
    request.current = controller;
    setReading(undefined);
    setBusy(true);
    setError(false);
    try {
      const result = await checkNetwork(proof, custom.trim() ? [...selected, custom.trim()] : selected, controller.signal);
      if (result.withdrawalReported) {
        setWithdrawal(previous => previous === 'confirmed' || (result.confirmed && result.verdict?.status === 'revoked')
          ? 'confirmed' : 'reported');
      }
      setReading(result);
      if (sourcesPanel.current) sourcesPanel.current.open = false;
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  const sourcesCheck = proof.supported && <fieldset disabled={busy}>
    <legend>{reading ? 'Check with other sources' : 'Check for a withdrawal or expiry'}</legend>
    {!reading && <p>The selected sources receive a code identifying the proof and public record details. Your PDF stays on this device.</p>}
    <details ref={sourcesPanel}><summary>Choose sources ({selected.length + Number(!!custom.trim())})</summary>
      {options.map(url => <label key={url} className="choice">
        <input type="checkbox" checked={selected.includes(url)}
          onChange={e => setSelected(e.target.checked ? [...selected, url] : selected.filter(item => item !== url))} />{sourceName(url)}
      </label>)}
      <label>Add another source<input type="url" maxLength={1024} autoComplete="off" placeholder="https://" value={custom} onChange={e => setCustom(e.target.value)} /></label>
      <p>An added source cannot replace the two suggested sources needed to confirm the result.</p>
    </details>
    <button disabled={!selected.length && !custom.trim()} onClick={check}>{reading ? 'Check again' : 'Check current status'}</button>
    {error && <p role="alert">Enter a public address starting with https:// or use the suggested sources.</p>}
  </fieldset>;
  return <>
    <div className="top"><h1>Proof reader</h1><button className="quiet" onClick={() => { request.current?.abort(); reset(); }}>Open another</button></div>
    <section className={caution ? 'alert' : accepted ? 'good' : 'neutral'}>
      <div role="status" aria-live="polite">
        <small>Current proof status</small>
        <h2 tabIndex={-1} ref={heading}><Icon size={26} aria-hidden="true" />{status}</h2>
        {withdrawal && status !== 'Revoked' && <p className="warning">A source reports that this proof was revoked. Do not accept it.</p>}
        {withdrawnAt && Number.isFinite(withdrawnAt.getTime()) && <p>Withdrawal reported on {formatDisplayDate(withdrawnAt.toISOString().slice(0, 10))}.</p>}
        {reading?.conflict && verdict?.status === 'revoked' && <p>The sources agree on the withdrawal but disagree on further details.</p>}
        {group && <p>This check covers the list only. Ask for each proof and open its PDF or self-contained link here, one at a time.</p>}
        {proof.group === 'invalid' && <p>The list cannot be read. No individual proof has been checked.</p>}
        {p.chainId === FUJI_CHAIN_ID && <p>{TEST_NETWORK_NOTICE}</p>}
        {verdict && 'origin' in verdict && verdict.origin === 'trial' && <p>
          <strong>Not an official certificate</strong> · Issued from a trial space. AeroCert has not verified the company name.
        </p>}
      </div>
      {reading && !reading.confirmed && !caution && advice && <p>{advice}</p>}
      {!reading?.confirmed && sourcesCheck}
      {caution ? advice && <p className="instruction">{advice}</p>
        : <p className="instruction">Accept the document only if it shows exactly these details.</p>}
      <p>The reader checks what was certified. It cannot verify how the PDF looks.</p>
      <dl className="reference">{fields.map(({ label, value }, i) => <div key={i}>
        <dt><bdi>{label}</bdi></dt><dd><bdi>{value}</bdi></dd>
      </div>)}</dl>
      {(!reading || reading.confirmed) && !caution && advice && <p>{advice}</p>}
      {proof.supported && proof.unlistedAddress && <p>This proof names an unfamiliar address. The reader uses the trusted list of public records instead.</p>}
      {reading && <div>
        <small>Checked {reading.checkedAt.toLocaleString('en-GB')}</small>
        <details><summary>Sources used ({reading.sources.length})</summary>
          {reading.sources.map(source => <p key={source.url} className="source">
            {sourceName(source.url)} · {source.answered ? 'Answered' : 'No complete answer'}<br />
            <code>{source.url}</code>
          </p>)}
        </details>
      </div>}
      {reading?.confirmed && sourcesCheck}
    </section>
    <section>
      <h2>Issuer check</h2>
      <p>The issuer supplied the name on the proof. {confirmed ? 'The signing address matches the public record.' : 'The issuer has not been confirmed.'}</p>
      {confirmed && verdict?.status === 'verified' && verdict.organization?.checked && <p>Organization and signing key active.
        {!verdict.organization.profileHashMatches && ' The organization has changed its profile.'}</p>}
      <details>
        <summary>Signing details</summary>
        <p>Signing address on the proof<br /><code>{p.issuerWallet}</code></p>
        {verdict?.anchor.issuer && verdict.anchor.issuer.toLowerCase() !== p.issuerWallet.toLowerCase()
          && <p>Signing address in the public record<br /><code>{verdict.anchor.issuer}</code></p>}
      </details>
      <details><summary>Technical details</summary>
        <p>Network · {p.chainName} ({proof.display.chainId})</p>
        <p>Proof fingerprint (a unique code calculated from the data)<br /><code>{proof.hash}</code></p>
        <p>Full record</p><pre>{proof.raw}</pre>
      </details>
    </section>
  </>;
}

/** A QR link needs its sealed copy, a self-contained link carries the whole proof. */
async function readAnyLink(text: string) {
  const short = parseShortLink(text);
  return readProof(short ? await readShortLink(short) : readLink(text));
}

async function readPdf(file: File) {
  let data;
  try { data = await extractPdf(file); }
  catch (reason) {
    if (!(reason instanceof MissingProofData) || !reason.scannedLink) throw reason;
    return readAnyLink(reason.scannedLink);
  }
  return readProof(data);
}

const isPhoto = (file: File) => file.type.startsWith('image/');

const isLinkProblem = (reason: unknown) => [MissingCopy, UnreachableCopies, WrongKey].some(kind => reason instanceof kind);

function linkProblem(reason: unknown) {
  if (reason instanceof MissingCopy) return 'There is no saved copy of this proof outside AeroCert. This does not mean the document is false. Open the original PDF here, or paste the self-contained link if the last pages print one. Without one of them, this sheet alone cannot be checked.';
  if (reason instanceof UnreachableCopies) return 'The saved copies cannot be reached. Check your connection and try again, or open the proof PDF here.';
  if (reason instanceof WrongKey) return 'This QR link does not open the saved copy. A character may be missing or changed. Scan the code again.';
  return 'Cannot read this link. Copy all of it, including the part after #, or open the proof PDF here.';
}

export function Reader() {
  const [input, setInput] = useState<Proof>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!/^#[pk]=/.test(window.location.hash)) return;
    let active = true;
    setBusy(true);
    // A copy opened from a folder has no web address: only the part after # matters for a self-contained link.
    const { hash, href } = window.location;
    void Promise.resolve().then(() => readAnyLink(hash.startsWith('#p=') ? 'https://reader.invalid/' + hash : href))
      .then(proof => { if (active) setInput(proof); })
      .catch(reason => { if (active) setError(linkProblem(reason)); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);
  function reset() {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    setInput(undefined);
    setTimeout(() => picker.current?.focus());
  }

  async function open(file?: File) {
    if (busy) return;
    setError('');
    setBusy(true);
    const photo = Boolean(file && isPhoto(file));
    try {
      setInput(file && !photo ? await readPdf(file) : await readAnyLink(file ? await readPhoto(file) : link));
      setLink('');
    } catch (reason) {
      if (reason instanceof MissingProofData) {
        setError('No proof data and no QR code found in this PDF. Open the original file you received, or take a photo of the QR code. This does not mean the document is false.');
      } else if (reason instanceof NoCode) {
        setError('No QR code found in this photo. Take it again from closer, flat and in good light.');
      } else if (file && !photo && !isLinkProblem(reason)) {
        setError('Cannot read this file. Choose the original PDF you received (up to 12 MB), or a photo of its QR code.');
      } else setError(linkProblem(reason));
    } finally { setBusy(false); }
  }
  return <>
    <header>AeroCert <span>Independent verification</span></header>
    {input ? <Results proof={input} reset={reset} /> : <>
      <h1>Proof reader</h1>
      <p>Open the proof PDF, a photo of its QR code, or its link. You can then check the current status online.</p>
      <section>
        <label className="drop" onDragOver={e => e.preventDefault()} onDrop={e => {
          e.preventDefault();
          if (e.dataTransfer.files.length === 1) void open(e.dataTransfer.files[0]);
          else setError('Drop one file at a time.');
        }}>
          <strong>Choose the PDF, or a photo of the QR code<span className="drag-copy">, or drop it here</span></strong>
          <span>Choose a file</span>
          <input ref={picker} type="file" accept="application/pdf,.pdf,image/*" disabled={busy} onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void open(file);
          }} />
        </label>
        <label>Or paste a link of the proof: the short one of the QR code, or the self-contained one
          <textarea rows={3} autoComplete="off" spellCheck={false} maxLength={LINK_LIMIT} value={link} placeholder="https://…" onChange={e => setLink(e.target.value)} />
        </label>
        <button disabled={busy || !link.trim()} onClick={() => open()}>Read link</button>
        <p>Your file and the key in the link stay on this device. A photo of the QR code is enough if the issuer had this proof archived: the reader fetches an encrypted copy that only this key opens.</p>
        {busy && <p role="status">Reading…</p>}
        {error && <p role="alert">{error}</p>}
      </section>
    </>}
    <details className="list"><summary>How to check the public records</summary>
      <p>A registry is a public record of proofs or issuers. Compare this list with an independently saved copy of the printed guide “Verify without AeroCert”. Check the network and registry addresses on the proof. If a valid address is missing from this list, the reader uses the current proof registry or the default organization registry for that network. Ask the issuer for its copy if needed. Do not trust a list supplied only with a disputed PDF.</p>
      <RegistryList standalone />
    </details>
  </>;
}
