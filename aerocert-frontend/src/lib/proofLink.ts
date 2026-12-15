// The one rule that says whether two addresses are the same site and the same link. The kit, the verify form of the
// site and the reader of proof groups all use it, so a link the kit refuses as a repeat is a repeat on the site too.
//
// This file exists twice, byte for byte: packages/aerocert-sdk/src/proofLink.ts for the kit, and
// aerocert-frontend/src/lib/proofLink.ts for the site, whose build reaches only its own folder. A test of the site
// (proofLink.copy.test.ts) fails as soon as the two differ.
//
// - aerocert.co and www.aerocert.co, the addresses of AeroCert, are one site. Any other domain is compared as it is
//   written: atelier.example and www.atelier.example are two sites, which may serve two different proofs;
// - host case, a trailing dot, a default port and a trailing slash change nothing;
// - "//host/…" and "host/…" are full links, read as https.

/** The addresses AeroCert serves its pages from. */
export const AEROCERT_HOSTS: ReadonlySet<string> = new Set(['aerocert.co', 'www.aerocert.co']);
const AEROCERT_SITE = 'aerocert.co';

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** A pasted or declared address as a full link: "//host/…" and "host/…" are read as https. */
export function absoluteLink(value: string): string {
  const link = value.trim();
  if (HAS_SCHEME.test(link)) return link;
  return link.startsWith('//') ? `https:${link}` : `https://${link}`;
}

/** Where an address leads: its site and its path, or null when it is not a web address. */
export function proofLinkPlace(value: string): { site: string; path: string } | null {
  let url: URL;
  try {
    url = new URL(absoluteLink(value));
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const written = url.hostname.toLowerCase().replace(/\.$/, '');
  const host = AEROCERT_HOSTS.has(written) ? AEROCERT_SITE : written;
  return { site: url.port ? `${host}:${url.port}` : host, path: url.pathname.replace(/\/+$/, '') || '/' };
}

/** Whether two addresses are on the same site. */
export function sameSite(left: string, right: string): boolean {
  const a = proofLinkPlace(left);
  const b = proofLinkPlace(right);
  return Boolean(a && b && a.site === b.site);
}

/** What two links to the same proof share: same site, same path. Null when the address cannot be read. */
export function proofLinkKey(value: string): string | null {
  const place = proofLinkPlace(value);
  return place ? `${place.site}${place.path}` : null;
}
