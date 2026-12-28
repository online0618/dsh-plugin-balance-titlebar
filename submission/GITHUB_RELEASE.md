# v0.2.0 · Balance & Peak Hours for DSH Desktop

Compatibility update for DSH Desktop 0.4.0-rc.1.

## Changes

- `engines.dsh` raised from `^0.3.0-rc.2` to `^0.4.0-rc.1`, so the bundle can be enabled again on DSH Desktop 0.4.x.
- The client metadata version sent to `deepseekAccount.getBalance` is now `0.4.0-rc.1`.
- README documents both GitHub Release and npm installation for 0.4.x. npm `0.2.0` matches this release; `0.1.0` remains the older 0.3.x-only package.

## Compatibility

- DSH Desktop `0.4.x` on Windows; verified on `0.4.0-rc.1` with the `desktop` profile.
- Re-verified against the running 0.4.0-rc.1 APIs: `deepseekAccount.getBalance` / `getPlatformSession`, `webServer.register`, `shell.overlay`, and `data-windows-titlebar`.
- Full feature set from 0.1.0 is unchanged: balance, today's estimated API spend, current peak/off-peak period, details card, refresh/stale states, and zero runtime dependencies.
- Requires DeepSeek account sign-in for today's account-wide usage. Actual charges come from DeepSeek's official billing.

## Assets

- `dsh-plugin-balance-titlebar-0.2.0.tgz` (tarball built with `npm pack`)
- `SHA256SUMS.txt`

## License

MIT
