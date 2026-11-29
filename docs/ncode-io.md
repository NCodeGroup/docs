# The ncode.io Domain

`ncode.io` is configured by hand: in the Porkbun and Cloudflare dashboards and in the NCodeGroup organization's
settings on GitHub. No API token or infrastructure code manages it, so this page is its record. Each fact names its
source and the date it was read. Every fact a public source shows, DNS through Google Public DNS, the registry's RDAP
record and GitHub's API, was read again on 2026-11-29; a fact only a dashboard shows keeps the date it was read there,
2026-11-18 or 2026-11-19, as [#55](https://github.com/NCodeGroup/docs/issues/55) recorded it. The README's
[One-time setup](../README.md#one-time-setup) section says what a library does to add a site under the domain.

## Purpose

`ncode.io` serves NCodeGroup documentation alone, one subdomain per site. Products and marketing use other domains.
Nothing sends or receives email at `ncode.io`. (Decided when the domain was set up, 2026-11-18, #55.)

## Registrar: Porkbun

| Fact | Value | Source, read |
|---|---|---|
| Registrar | Porkbun LLC, IANA ID 1861 | RDAP, 2026-11-29 |
| Registered | 2016-03-20T00:30:01Z | RDAP, 2026-11-29 |
| Transferred to Porkbun | 2026-03-12T18:55:32Z | RDAP, 2026-11-29 |
| Expires | 2027-03-20T00:30:13Z | RDAP, 2026-11-29 |
| Registrar lock | On: the status is `client transfer prohibited` (clientTransferProhibited) and `client delete prohibited` (clientDeleteProhibited) | RDAP, 2026-11-29 |
| Auto-renew | Not readable from outside Porkbun; to be recorded ([#76](https://github.com/NCodeGroup/docs/issues/76)) | — |
| Nameservers | `david.ns.cloudflare.com` and `savanna.ns.cloudflare.com`, and no others | RDAP and DNS, 2026-11-29 |
| DNSSEC | One DS record, `ncode.io. 3600 IN DS 2371 13 2 E82C2905DDA78FD1764500F399C209F8501CF71732A443701B89D1D9712AB4A3`, as [DNSSEC](#dnssec-cloudflare-signs-porkbun-publishes-the-ds-record) below explains | RDAP and DNS, 2026-11-29 |
| URL forwarding | Not set | Porkbun dashboard, 2026-11-18 |

RDAP is the `.io` registry's record of the domain,
`https://rdap.identitydigital.services/rdap/domain/ncode.io`. It redacts the registrant.

## DNS: Cloudflare

The zone is on Cloudflare's Free plan. It was created with manual record entry; nothing was imported. Every record is
**DNS only** (the grey cloud), never proxied, and its TTL is Auto, which Cloudflare serves as 300 seconds. (Cloudflare
dashboard, 2026-11-18.)

The zone's records, as Google Public DNS served them on 2026-11-29, each answer with `"AD": true`:

| Name | Type | Value | Why |
|---|---|---|---|
| `buffers` | CNAME | `ncodegroup.github.io` | NCodeGroup/Buffers' site |
| `brand` | CNAME | `ncodegroup.github.io` | NCodeGroup/brand's guide and specimens |
| `propertybag` | CNAME | `ncodegroup.github.io` | NCodeGroup/PropertyBag's site |
| `randomness` | CNAME | `ncodegroup.github.io` | NCodeGroup/Randomness' site |
| `disposables` | CNAME | `ncodegroup.github.io` | NCodeGroup/NCode.Disposables' site |
| `@` | CAA | `0 issue "letsencrypt.org"` | Only Let's Encrypt, GitHub Pages' certificate authority, may issue certificates |
| `@` | CAA | `0 issuewild ";"` | No certificate authority may issue a wildcard certificate; [Universal SSL](#universal-ssl) cancels it while it is on |
| `@` | MX | `0 .` | Null MX (RFC 7505): the domain receives no email |
| `@` | TXT | `v=spf1 -all` | No server may send email as `ncode.io` |
| `_dmarc` | TXT | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s` | Receivers reject mail that claims to be from `ncode.io` or a subdomain |
| `*._domainkey` | TXT | `v=DKIM1; p=` | An empty key: no DKIM selector is valid; `test._domainkey` answers with it |
| `_github-pages-challenge-NCodeGroup` | TXT | `944ea1bb4dc6063ba0a307d0e4fc35` | Keeps the organization's verification of the domain; deleting it lets the verification lapse |

The zone's SOA names `david.ns.cloudflare.com.` and `dns.cloudflare.com.`. The apex, `ncode.io`, has no A or AAAA
record and `www.ncode.io` has no record (DNS, 2026-11-29): [#54](https://github.com/NCodeGroup/docs/issues/54) adds
them, for a hub page that lists every site, and this page lists them once it does.

### Universal SSL

Cloudflare's Universal SSL is on, its default. While it is on, Cloudflare publishes CAA records of its own for the
certificate authorities it uses, which its dashboard doesn't show: `issue` and `issuewild` for `comodoca.com`,
`digicert.com; cansignhttpexchanges=yes`, `letsencrypt.org`, `pki.goog; cansignhttpexchanges=yes` and `ssl.com`.
Google Public DNS served all ten beside the zone's own two on 2026-11-29, which is how the state was read. Their
`issuewild` records cancel the zone's `0 issuewild ";"`, so any of those authorities may issue a wildcard certificate
for the domain.

Nothing is proxied, so Universal SSL serves no purpose here. The recommended choice is to turn it off under
**SSL/TLS > Edge Certificates**, which leaves only the zone's own CAA records. The choice is the maintainer's, and is
to be recorded here ([#76](https://github.com/NCodeGroup/docs/issues/76)).
