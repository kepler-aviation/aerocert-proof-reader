# AeroCert proof reader

Keep [proof-reader.html](proof-reader.html) with the proofs you receive. This
single file opens an AeroCert proof even if Kepler Aviation or its website
is unavailable. You need no account, browser extension or AeroCert server.

## Open a proof

1. Download the HTML file and open it in a current browser with JavaScript enabled.
2. Drop the original proof PDF into the reader, or a photo or scan of its QR
   code. You can also paste the link of the QR code, or the **self-contained link**
   including everything after `#p=`, and choose **Read link**.
3. Compare the details in the reader with the document. The reader uses the
   attached proof data or a self-contained link from the PDF. It cannot certify how
   the page looks.
4. Connect to the internet and choose **Check current status** to check the
   public records for the issuer, expiry and revocation. Until then, the
   current status is unknown.

A printed QR code (`/q/…#k=…`) holds a code and a key, not the proof itself.
The reader looks for the matching encrypted copy in [copies](copies), then
opens it on your device with the key. If no copy was saved for this proof, use
the proof PDF or copy the self-contained link from the technical page or annex. Ask the
issuer or holder for either one if you only have a scan or a short link.
Keep these links private. Anyone with one can read the proof.

## Check your copy

Compare the SHA-256 digest with a **trusted** copy of [SHA256SUMS](SHA256SUMS).
For this version the expected digest is

```text
3238e07935d036b4cb87fdea6d245326378f2ee285890ed7a3d4416ebe6de8c6
```

Run `shasum -a 256 -c SHA256SUMS` on macOS, `sha256sum -c SHA256SUMS` on
Linux, or `Get-FileHash .\proof-reader.html -Algorithm SHA256` in Windows
PowerShell. On Windows compare the result above ignoring case. A match
confirms identical bytes. Get the expected digest independently if you
do not trust the download site.

## Build from source

Use Node.js 22.13 or later and npm 10. Run these commands from the repository root.

```sh
npm ci
npm run build
npm run verify
```

The build writes `proof-reader.html` in this directory. Verification computes
its digest again and fails if it differs from the checked-in `SHA256SUMS`.
The lockfile pins the dependency tree, including separate copies of the
same hashing library. Use `npm ci` to preserve that layout. The build embeds
the PDF worker, styles and scripts and needs no environment file.

Keep the [manual verification steps](aerocert-frontend/src/pages/public/content/selfCheck.ts)
and shared cryptography modules in the source tree. The minifier counts
characters even in code it later removes. The reader does not ask for a
password or start the password derivation worker.

## Host it yourself

Open the file directly or copy it unchanged to a static HTTPS site. Serve
it as HTML in its own page. Disable automatic script injection, rewriting
and minification. The browser checks the embedded script's digest. No
application server is required. A link to that page followed by `#p=` and the
proof content opens the proof directly. When sharing copies, include the license
and notices below.

## Encrypted copies

The [copies](copies) folder holds the encrypted copies of the proofs whose
issuers have them archived here. Each file is named by the SHA-256 digest of
the code in its QR link. It names neither the issuer nor the person, and it
opens only with the key in the link. The reader first asks GitHub, then the
jsDelivr mirror of this repository.

A daily job adds the copies of new proofs from the list published by AeroCert.
It never replaces or removes a saved copy by itself. If AeroCert stops, the
saved copies stay readable. Clone or fork this repository to keep your own set.
To use it, change `COPY_SOURCES` in
[shortLink.ts](aerocert-frontend/src/reader/shortLink.ts) and build the reader.

## Public records and privacy

Opening a file or pasting a self-contained link works locally. The reader does not send
the PDF, the photo, the link or its key to a server. For a QR link, it requests
a file named by the digest of the code, so the hosts above see that digest and
your network address. A status check sends the proof fingerprint
and public lookup details to selected network providers. These providers
also see your network address.

The reader supports Avalanche Fuji (test network, 43113) and Avalanche
C-Chain (main network, 43114). This build lists the same two addresses on
both networks. Each network has separate records. Check the network as
well as the address against an independent source.

- Proof registry, `0x666bdfeBD5de370aD2c8feb36B5f47114203DFe8`
- Organization registry and default, `0x58191bF9F9D2D7e48A6c96B8E2b78Fa34AFcE542`

Open **How to check the public records** in the reader for the effective
list. It uses trusted registries even if a document names an unfamiliar
address. The suggested gateways are

- Fuji
  - `https://api.avax-test.network/ext/bc/C/rpc`
  - `https://avalanche-fuji-c-chain-rpc.publicnode.com`
  - `https://avalanche-fuji.gateway.tenderly.co`
- C-Chain
  - `https://api.avax.network/ext/bc/C/rpc`
  - `https://avalanche-c-chain-rpc.publicnode.com`
  - `https://avalanche.gateway.tenderly.co`

Two suggested sources must confirm the result. A custom gateway cannot
replace them. If public sources stop responding, you can still read the
content locally, but the current status may remain unconfirmed.

## License and attribution

Apache License 2.0. See [LICENSE](LICENSE), [NOTICE](NOTICE) and
[THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES). Retain the applicable notices
when redistributing the reader or derivative works, including this credit

> AeroCert proof reader, Copyright 2026 Kepler Aviation

Mark modified files as required by Section 4. The license grants no rights
to the AeroCert name or trademarks beyond the limited descriptive uses
in Section 6. Third-party components retain their own licenses.
