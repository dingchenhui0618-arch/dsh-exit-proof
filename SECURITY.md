# Security and data boundary

`dsh-exit-proof` is a local diagnostics plugin. It runs network probes from the
machine that hosts DeepSeek Harness and renders what it observed. It is not a
security boundary and it does not make routing decisions.

## What leaves the machine

Only the requests needed for the four probe groups:

- HTTPS GET to the configured domestic targets (default `www.baidu.com`,
  `www.taobao.com`, `www.qq.com`).
- HTTPS GET to `myip.ipip.net`, `api.ipify.org`, and `ipinfo.io` until one
  returns a parseable egress IP.
- DNS lookups for `whoami.akamai.net` and the hostnames of the configured
  targets.
- TCP connect to the configured proxy host/port; optionally one HTTP `CONNECT`
  request for `www.baidu.com:443` through that local proxy.

No telemetry, analytics, update check, or remote logging is sent elsewhere.

## What is stored

Nothing is written to disk by this plugin. The latest snapshot lives in the
host plugin's memory and is lost when the plugin or harness restarts. The
`GET /dsh-exit-proof/report.json` route returns the in-memory snapshot to the
local caller; it is not a durable audit log.

## What is never read

- `~/.dsh` credentials, profiles, sessions, or settings.
- Environment variables that look like API keys or tokens.
- Proxy client configuration files (Clash, Mihomo, sing-box, etc.).
- Phone, router, or upstream node state.

The plugin has no credentials, no API keys, and no model calls.

## Rendering and route exposure

- Host route is a prefix route under `/dsh-exit-proof` registered with the
  harness `webServer`; exposure follows the harness's local web server.
- The result card is self-contained HTML with **no script**. The response sets
  `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; ...`
  and `X-Content-Type-Options: nosniff`.
- Every dynamic value is HTML-escaped before it enters the card.
- Card addresses are masked by default. Full egress IP, resolver address and
  system DNS servers are shown only when the local caller appends `?full=1`.
  Treat a `?full=1` card as local-only; do not publish it.

## Known exposure by design

- Egress and DNS endpoints see the machine's public IP and request metadata.
  That is unavoidable when measuring the egress path.
- The optional CONNECT probe tells the local proxy the target authority
  `www.baidu.com:443`. It does not send application data.
- TLS certificates are verified normally; the plugin does not disable
  certificate validation or add trust exceptions.

## Reporting a problem

Open an issue at
https://github.com/dingchenhui0618-arch/dsh-exit-proof/issues with the failing
probe, platform, and the redacted JSON from `/dsh-exit-proof/report.json`.
Remove the full egress IP before attaching anything publicly.
