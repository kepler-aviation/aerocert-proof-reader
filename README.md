# AeroCert proof reader

A single file that reads an AeroCert proof without AeroCert.

Keep `proof-reader.html` next to the proofs you receive. If aerocert.co is ever unreachable, the file still opens in any recent browser and checks a proof directly against the public blockchain registry.

## How to use it

1. Download `proof-reader.html` from this repository and open it in a browser (double-click the file).
2. Drop the sheet handed to the holder (the PDF), or paste the complete proof link.
3. Read the result: the sealed content, who issued it, whether the proof is still valid or has been revoked, and whether what is printed differs from what was sealed.

The reader needs an internet connection to reach the public blockchain network. It does not contact aerocert.co or any AeroCert service. The sheet and the link stay on your device.

## Check that your copy is genuine

The file published here is byte for byte the one served at https://aerocert.co/proof-reader.html.

```
shasum -a 256 proof-reader.html
1d886c812384511c3c9c6bc96de955e6396da16554b88ba32421f99c476a7a79  proof-reader.html
```

On Windows: `certutil -hashfile proof-reader.html SHA256`.

The same value is in `SHA256SUMS`. Each new version of the reader is published here with its own checksum, and earlier versions stay available in the history of this repository.

## Keeping and sharing copies

You may download, keep and pass on unmodified copies of `proof-reader.html` to read and verify AeroCert proofs.

## Questions

support@aerocert.co
