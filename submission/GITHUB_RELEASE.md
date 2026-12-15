# v0.1.0 · Balance & Peak Hours for DSH Desktop

First public release.

## Highlights

- Windows DSH Desktop title-bar capsule with **balance**, **today's estimated API spend**, and **current peak/off-peak period**.
- Click-through details: wallet split, request/token breakdown, price disclaimer, next switch countdown, 24-hour period bar.
- Automatic 60-second refresh, manual refresh, stale-data badge and last-success timestamp.
- Official account wallet + account-wide hourly usage estimate; API-key balance fallback; credentials stay in the Host.
- Zero runtime dependencies, no build step, no telemetry.

## Compatibility

- DSH Desktop `0.3.x` on Windows; tested on `0.3.0-rc.2` with the `desktop` profile.
- Requires DeepSeek account sign-in for today's account-wide usage. Actual charges come from DeepSeek's official billing.

## Assets

- `dsh-plugin-balance-titlebar-0.1.0.tgz` npm tarball
- `SHA256SUMS.txt` (attached separately if desired)

## License

MIT
