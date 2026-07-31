# Supply Chain Security

## Principle

Every dependency is a trust decision. ÆON pins them, audits them, and bills
them.

## Pinned versions

- Every dependency in `package.json` has an **exact version** — no `^`, no
  `~`, no `latest`.
- Renovate / Dependabot updates are **reviewed manually**, not auto-merged.

## Lockfile integrity

- `pnpm-lock.yaml` is committed.
- `lockfile-lint` runs in CI and checks:
  - All package URLs come from the npm registry (no `http://` URLs).
  - No `git+http` or `git+ssh` dependencies.
  - The resolved field matches the integrity hash.

## Dependency audit

- `pnpm audit --prod` runs in CI on every commit.
- **High-severity findings block merge.**
- **Critical findings block release immediately.**

## SBOM (Software Bill of Materials)

- Generated at every release via `@cyclonedx/cdxgen`.
- Format: SPDX-compatible JSON.
- Committed to `docs/sbom/<version>.json`.
- Lists every transitive dependency with version, license, and integrity
  hash.

The `docs/sbom/` directory is created as part of this documentation pass;
actual SBOM generation runs at release time via the `cdxgen` CLI and is not
performed here (no release has been cut yet).

## Secrets management

- No secrets in committed code, ever.
- A pre-commit hook scans for common secret patterns (AWS keys, API keys,
  passwords).
- Production secrets are injected via env vars at the systemd-unit level.
- `.env.example` is committed; the real `.env` is never committed (listed in
  `.gitignore`).

## Security linting

`eslint-plugin-security` flags suspect patterns:

- `eval()`, `new Function()`
- Non-literal regex (potential ReDoS surface)
- Unsafe-buffer construction
- Timing-attack-vulnerable comparisons

Findings **block merge**.

## Vulnerability disclosure

- `security.txt` at `/.well-known/security.txt` with a contact email for
  vulnerability reports.
- A clear `security@aeon.io` address (or the equivalent for the fallback
  domain, see `docs/trademark.md`).
- Documented response timeline: **acknowledge within 72 hours**, **fix or
  mitigate within 30 days for high-severity** findings.

### `security.txt` template

```
Contact: mailto:security@aeon.io
Expires: 2027-07-30T00:00:00.000Z
Preferred-Languages: en
Canonical: https://aeon.io/.well-known/security.txt
Policy: https://aeon.io/security-policy
```

## CI enforcement summary

| Check | Tool | Gate |
|---|---|---|
| Exact-pinned versions | manual `package.json` convention + review | PR review |
| Lockfile integrity | `lockfile-lint` | CI, blocks merge on failure |
| Known-vulnerability scan | `pnpm audit --prod` | CI, blocks merge (high), blocks release (critical) |
| SBOM generation | `@cyclonedx/cdxgen` | Release pipeline, committed to `docs/sbom/<version>.json` |
| Insecure code patterns | `eslint-plugin-security` | CI, blocks merge |
| Secret leakage | pre-commit hook | Local + CI, blocks commit/merge |
| Vulnerability intake | `security.txt` | Always-on public contact channel |
