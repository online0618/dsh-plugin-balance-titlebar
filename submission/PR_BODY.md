## Summary

Adds `dsh-plugin-balance-titlebar`: a Windows DSH Desktop title-bar capsule showing the DeepSeek account balance, today's estimated account-wide API spend, and the current peak/off-peak period. Clicking opens a details card with wallet split, request/token breakdown, price estimate disclaimer, next switch and a 24-hour period bar. Balance uses the official DSH account service with an API-key fallback; today's estimate uses the account's official hourly usage buckets and published CNY prices. Credentials stay on the Host.

## Submission checklist

- [x] Added one file at `data/plugins/online0618__dsh-plugin-balance-titlebar.yml`; did not edit generated READMEs or other entries.
- [x] Repository is public with real working code and is at least 1 day old.
- [x] Repository has the `dsh-plugin` topic.
- [x] `package.json` declares `dsh.bundle` and `dsh.client`.
- [x] `category` is `usage`, matching the plugin's balance and token-usage functionality.
- [x] Description states what the plugin does and ends with a period.
- [x] `icon` is a GitHub-hosted raster PNG; screenshots are declared in this repository's `screenshots.json` and sensitive values are redacted.
- [x] Published to npm as `dsh-plugin-balance-titlebar@0.1.0`: https://www.npmjs.com/package/dsh-plugin-balance-titlebar
- [x] `repository` in `package.json` points at this repository.
- [x] v0.1.0 is tagged and published as a GitHub Release with the prebuilt tarball and SHA-256 checksum; latest GitHub Release v0.2.0 adds DSH Desktop 0.4.0-rc.1 compatibility (npm publication of 0.2.0 is pending); GitHub Actions CI is passing.

## Notes

- Windows DSH Desktop 0.4.x for GitHub v0.2.0 (npm 0.1.0 remains for 0.3.x); it intentionally renders nothing on other platforms.
- Not affiliated with DeepSeek. It reads balance from the DSH account service and today's account-wide usage from the signed-in platform usage endpoint, then estimates cost from the published price table; final billing belongs to the platform.
- No install scripts, no runtime dependencies, no telemetry. MIT licensed.
