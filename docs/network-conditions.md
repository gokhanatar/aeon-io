# Global Network Conditions

## Principle

ÆON works on every network condition a real player might be on — fast
cable, congested mobile, satellite, captive portal, or carrier-grade NAT.

## High latency

- Lag compensation buffer is **200 ms by default**; clients with sustained
  RTT > 250 ms get a **400 ms buffer** (config-flagged automatically).
- Server tick is 20 Hz; clients with RTT > 400 ms see the server reduce
  their snapshot rate to **10 Hz** to keep bandwidth feasible.
- Client-side prediction does the heavy lifting; the game remains responsive
  locally even at 400 ms RTT.

## Packet loss

- Snapshot delta encoding includes a "sequence acknowledged" field; the
  server **retransmits unacknowledged deltas as full snapshots after
  100 ms**.
- Input packets include sequence numbers; the server tolerates 200 ms of
  out-of-order packets.
- At **sustained packet loss > 5%**, the client UI shows a discreet "network
  unstable" indicator.

## Asymmetric bandwidth (common on mobile)

- **Server upload bias:** snapshot delta encoding aggressively dedupes.
- **Client upload bias:** input packets are tiny (< 12 bytes typical).

## Carrier-grade NAT (CGNAT)

- Server doesn't trust client-reported IP — uses TCP source for rate-limit
  only.
- Friend codes don't depend on direct peer connection (server-mediated), so
  CGNAT players are never penalized for lacking a stable public IP.

## Captive portals (hotels, airports)

- WebSocket connection failure surfaces a helpful message: "your network may
  be blocking game traffic; try a different network".
- **Detection:** WS opens, then closes within **2 seconds without any
  frames** → likely a captive portal redirect intercepting the connection.

## Mobile-carrier quirks

- Some carriers in some regions throttle WebSocket traffic. Detected via a
  **low bandwidth + high latency combo**.
- When detected, the client surfaces the same "network may be blocking game
  traffic" style messaging rather than presenting a raw connection error.

## Great Firewall (China)

- China is gated for MVP (ICP filing required to operate inside — see
  `docs/launch-strategy.md`).
- The single-region MVP server is technically reachable from China, but
  performance is unpredictable due to Great Firewall interference; ÆON does
  not attempt to route around it or offer a China-optimized path in MVP.
- For a non-MVP launch in China, a local server with a partner is required
  rather than trying to serve China from the EU-central region.

## Network quality observability

- `/metrics` exports network-quality histograms per region:
  - `aeon_client_rtt_seconds{region=...}`
  - `aeon_packet_loss_ratio{region=...}`

## Summary table

| Condition | Threshold | Response |
|---|---|---|
| High RTT | > 250 ms sustained | Lag-comp buffer widens 200ms → 400ms |
| Very high RTT | > 400 ms sustained | Snapshot rate drops 20Hz → 10Hz |
| Packet loss (unacked delta) | 100 ms unacknowledged | Server retransmits full snapshot |
| Out-of-order tolerance | up to 200 ms | Input packets still accepted |
| Sustained packet loss | > 5% | "Network unstable" UI indicator |
| Captive portal | WS closes < 2s, no frames | "Network may be blocking game traffic" message |
| Carrier throttling | low bandwidth + high latency combo | Same blocking-network messaging |
| Great Firewall | China-origin traffic | Out of MVP scope; unpredictable performance, not actively mitigated |
