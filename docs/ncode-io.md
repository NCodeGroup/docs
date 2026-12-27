# The ncode.io Domain

`ncode.io` is configured in Porkbun, in Cloudflare and in the NCodeGroup organization's settings on GitHub. No
infrastructure code manages it, so this page is its record: a change is made in a dashboard or through a provider's
API, as the `coordination` record was through Cloudflare's, and then written here. Each fact names its source and the
date it was read. Every fact a public source shows, DNS through Google Public DNS, the registry's RDAP record and
GitHub's API, was read again on 2026-11-29, except the `registration`, `jose` and `livecollections` records and their
sites' custom domains, read on 2026-12-05, the `secrets` record and its site's custom domain, read on 2026-12-11, and
the `coordination` record and its site's custom domain, read on 2026-12-27; a fact only a dashboard shows keeps the
date it was read there, 2026-11-18 or 2026-11-19, as [#55](https://github.com/NCodeGroup/docs/issues/55) recorded it.
The README's [One-time setup](../README.md#one-time-setup) section says what a library does to add a site under the
domain.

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

The zone's records, as Google Public DNS served them on 2026-11-29, the `registration`, `jose` and `livecollections`
records on 2026-12-05, the `secrets` record on 2026-12-11 and the `coordination` record on 2026-12-27, each answer
with `"AD": true`:

| Name | Type | Value | Why |
|---|---|---|---|
| `buffers` | CNAME | `ncodegroup.github.io` | NCodeGroup/Buffers' site |
| `brand` | CNAME | `ncodegroup.github.io` | NCodeGroup/brand's guide and specimens |
| `propertybag` | CNAME | `ncodegroup.github.io` | NCodeGroup/PropertyBag's site |
| `randomness` | CNAME | `ncodegroup.github.io` | NCodeGroup/Randomness' site |
| `disposables` | CNAME | `ncodegroup.github.io` | NCodeGroup/NCode.Disposables' site |
| `registration` | CNAME | `ncodegroup.github.io` | NCodeGroup/Registration's site |
| `jose` | CNAME | `ncodegroup.github.io` | NCodeGroup/Jose's site |
| `livecollections` | CNAME | `ncodegroup.github.io` | NCodeGroup/LiveCollections' site |
| `secrets` | CNAME | `ncodegroup.github.io` | NCodeGroup/Secrets' site |
| `coordination` | CNAME | `ncodegroup.github.io` | NCodeGroup/Coordination's site |
| `@` | CAA | `0 issue "letsencrypt.org"` | Only Let's Encrypt, GitHub Pages' certificate authority, may issue certificates |
| `@` | CAA | `0 issuewild ";"` | No certificate authority may issue a wildcard certificate; [Universal SSL](#universal-ssl) cancels it while it is on |
| `@` | MX | `0 .` | Null MX (RFC 7505): the domain receives no email |
| `@` | TXT | `v=spf1 -all` | No server may send email as `ncode.io` |
| `_dmarc` | TXT | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s` | Receivers reject mail that claims to be from `ncode.io` or a subdomain |
| `*._domainkey` | TXT | `v=DKIM1; p=` | An empty key: no DKIM selector is valid; `test._domainkey` answers with it |
| `_github-pages-challenge-NCodeGroup` | TXT | `944ea1bb4dc6063ba0a307d0e4fc35` | Keeps the organization's verification of the domain; deleting it lets the verification lapse |

The zone's SOA names `david.ns.cloudflare.com.` and `dns.cloudflare.com.`. The apex, `ncode.io`, has no A or AAAA
record and `www.ncode.io` has no record (DNS, 2026-11-29). [#54](https://github.com/NCodeGroup/docs/issues/54) tracks
adding them, for a hub page that lists every site; this page lists them once they are added.

### Universal SSL

Cloudflare's Universal SSL is on, its default (DNS, 2026-11-29). While it is on, Cloudflare publishes CAA records of
its own for the certificate authorities it uses, which its dashboard doesn't show: `issue` and `issuewild` for
`comodoca.com`, `digicert.com; cansignhttpexchanges=yes`, `letsencrypt.org`, `pki.goog; cansignhttpexchanges=yes`
and `ssl.com`. Google Public DNS served them beside the zone's own two on 2026-11-29, eleven CAA records in all, since
Cloudflare's `issue "letsencrypt.org"` is the same as the zone's: that is how the state was read. Their `issuewild`
records cancel the zone's `0 issuewild ";"`, so any of those authorities may issue a wildcard certificate for the
domain.

Nothing is proxied, so Universal SSL serves no purpose here. The recommended choice is to turn it off under
**SSL/TLS > Edge Certificates**, which leaves only the zone's own CAA records. The choice is the maintainer's, and is
to be recorded here ([#76](https://github.com/NCodeGroup/docs/issues/76)).

## DNSSEC: Cloudflare signs, Porkbun publishes the DS record

DNSSEC was turned on in Cloudflare under **DNS > Settings > DNSSEC**, with multi-signer DNSSEC off. Cloudflare holds
the keys and signs every record, including records added later. (Cloudflare dashboard, 2026-11-18.)

- **Keys:** a KSK with flags 257 and key tag 2371, and a ZSK with flags 256, both algorithm 13 (ECDSAP256SHA256),
  with a TTL of 3600 seconds. (DNS, 2026-11-29.)
- **DS record:** `ncode.io. 3600 IN DS 2371 13 2 E82C2905DDA78FD1764500F399C209F8501CF71732A443701B89D1D9712AB4A3`:
  key tag 2371, algorithm 13, digest type 2 (SHA-256). Porkbun holds it and the `.io` registry publishes it with a TTL
  of 3600 seconds, and RDAP shows the delegation as signed. (RDAP and DNS, 2026-11-29.)
- **The DS record matches the key:** its digest is the SHA-256 of the owner name, `ncode.io.`, in wire format followed
  by the KSK's DNSKEY RDATA (RFC 4034, section 5.1.4). Worked out from the published KSK on 2026-11-19 and again on
  2026-11-29, it gives key tag 2371 and the digest above.

### Turning it off

Disabling signing while a DS record is still published leaves validating resolvers with no way to check the answers,
and they fail to resolve every name in the zone. So, in this order:

1. Delete the DS record at Porkbun.
2. Wait until the `.io` registry no longer serves it, then at least its TTL, one hour, and preferably 24 hours.
3. Only then disable DNSSEC in Cloudflare.

### Changing the key

For Cloudflare re-signing with a new key, or a move to another DNS host:

1. Publish the new DS record at Porkbun next to the old one.
2. Wait for the TTL, one hour.
3. Remove the old DS record.

## GitHub

The NCodeGroup organization has verified `ncode.io` under **Settings > Pages > Verified domains**, which covers every
subdomain, so no other GitHub account can serve a site under it. (Organization settings, 2026-11-19.) GitHub's REST
API has no read of an organization's verified Pages domains, so 2026-11-29 shows only that the
`_github-pages-challenge-NCodeGroup` record that keeps the verification is still published.

Each site's repository sets its own custom domain under **Settings > Pages** and has **Enforce HTTPS** on. The first
five rows are the Pages sites the organization's 35 repositories had on 2026-11-29, each built by GitHub Actions, with
an approved certificate (`gh api repos/NCodeGroup/<repo>/pages`). NCodeGroup/Registration and NCodeGroup/Jose were
created after that read, and NCodeGroup/LiveCollections had no Pages site on 2026-11-29; the next three rows have one
too, read the same way on 2026-12-05. NCodeGroup/Secrets was created on 2026-12-10; the next row is its site, read the
same way on 2026-12-11. NCodeGroup/Coordination had no Pages site on 2026-11-29; the last row is its site, read the
same way on 2026-12-27:

| Repository | Custom domain | Enforce HTTPS | Certificate expires |
|---|---|---|---|
| NCodeGroup/Buffers | `buffers.ncode.io` | On | 2027-02-16 |
| NCodeGroup/brand | `brand.ncode.io` | On | 2027-02-16 |
| NCodeGroup/PropertyBag | `propertybag.ncode.io` | On | 2027-02-17 |
| NCodeGroup/Randomness | `randomness.ncode.io` | On | 2027-02-23 |
| NCodeGroup/NCode.Disposables | `disposables.ncode.io` | On | 2027-02-23 |
| NCodeGroup/Registration | `registration.ncode.io` | On | 2027-03-05 |
| NCodeGroup/Jose | `jose.ncode.io` | On | 2027-03-05 |
| NCodeGroup/LiveCollections | `livecollections.ncode.io` | On | 2027-03-04 |
| NCodeGroup/Secrets | `secrets.ncode.io` | On | 2027-03-10 |
| NCodeGroup/Coordination | `coordination.ncode.io` | On | 2027-03-27 |

GitHub Pages renews each certificate itself.

## Access

Who can change each part, by role:

- **The registration:** whoever holds the Porkbun account that holds `ncode.io`. Not readable from outside Porkbun,
  and RDAP redacts the registrant; to be recorded ([#76](https://github.com/NCodeGroup/docs/issues/76)).
- **The zone and its DNSSEC:** the members of the Cloudflare account that holds the `ncode.io` zone. Not readable from
  outside Cloudflare; to be recorded ([#76](https://github.com/NCodeGroup/docs/issues/76)).
- **The verified domain:** the NCodeGroup organization's owners, who manage **Settings > Pages > Verified domains**:
  one owner, [@polewskm](https://github.com/polewskm) (`gh api "orgs/NCodeGroup/members?role=admin"`, 2026-11-29).
- **A site's custom domain:** an administrator of the site's repository, as the README's
  [One-time setup](../README.md#one-time-setup) says.

## Before 2026-11-18

The domain was delegated to Microsoft 365's nameservers (`ns1`–`ns4.bdm.microsoftonline.com`) from a mail setup that
was never finished. It was removed from the Microsoft 365 tenant when DNS moved to Cloudflare. Nothing at Microsoft
depends on it. (#55, 2026-11-18.)

## How to check it

Anyone can run these; none needs an account.

- **Delegation:** `https://dns.google/resolve?name=ncode.io&type=NS` lists only the two Cloudflare nameservers.
- **DNSSEC:** `https://dns.google/resolve?name=ncode.io&type=DS` answers with the DS record above and `"AD": true`.
  `https://dns.google/resolve?name=buffers.ncode.io&type=CNAME` answers with `"Status": 0` and `"AD": true`. A
  `"Status": 2` (SERVFAIL) means the chain is broken. `https://dnsviz.net/d/ncode.io/analyze` shows each link.
- **The keys:** `https://dns.google/resolve?name=ncode.io&type=DNSKEY` lists the KSK and the ZSK. The DS digest is
  checked against the KSK as [DNSSEC](#dnssec-cloudflare-signs-porkbun-publishes-the-ds-record) says.
- **A record:** `https://dns.google/resolve?name=<name>&type=<type>`, such as `name=_dmarc.ncode.io&type=TXT` or
  `name=ncode.io&type=CAA`. A name or type with no record answers `"Status": 0` with no `Answer`, never `"Status": 3`
  (NXDOMAIN): that is how Cloudflare's signed zone denies it.
- **The registration:** `https://rdap.identitydigital.services/rdap/domain/ncode.io` gives the registrar, the
  `events` (registration, transfer, expiration), the `status` and the `secureDNS` DS data.
- **A site:** `gh api repos/NCodeGroup/<repo>/pages --jq '.cname, .https_enforced'` gives its custom domain and
  whether HTTPS is enforced; `gh api "orgs/NCodeGroup/members?role=admin" --jq '.[].login'` lists the organization's
  owners.

A cached answer can briefly look broken after a change. One SERVFAIL on Cloudflare's resolver right after the DS
record was published cleared on the next query (2026-11-19).
