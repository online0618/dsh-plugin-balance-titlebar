# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 的描述习惯，版本号使用 SemVer。

## [0.2.0] - 2026-12-28

### Changed

- 兼容 DSH Desktop `0.4.0-rc.1`：`engines.dsh` 由 `^0.3.0-rc.2` 更新为 `^0.4.0-rc.1`，并把传给 `deepseekAccount.getBalance` 的客户端版本标识同步为 `0.4.0-rc.1`。
- README 的安装与兼容说明切换到 DSH Desktop `0.4.x`，补充从 GitHub Release 获取 `0.2.0` 的步骤。
- 发布前自检脚本改为校验新的 `engines.dsh`。

### Verified

- 离线测试 24/24 通过；`npm run check:release` 通过；`node --check` 通过。
- 在 DSH Desktop `0.4.0-rc.1` 的 `desktop` profile 中重新启用，确认插件行 `fiberPhase: active`、`shell.overlay` 的 `deepseek-balance-titlebar` 胶囊已激活，并且实际窗口标题栏正常显示。
- 复核 0.4.0-rc.1 中 `deepseekAccount.getBalance/getPlatformSession`、`webServer.register`、`shell.overlay` 与 `data-windows-titlebar` 标记仍可用；未带会话请求插件路由返回 401。
- 已发布到 GitHub `v0.2.0` 与 npm `0.2.0`；npm 上的 `0.1.0` 保留给 DSH Desktop `0.3.x`。

## [0.1.0] - 2026-12-15

首个公开准备版。

### Added

- Windows 版 DSH Desktop 标题栏胶囊：常驻显示现余额、今日消耗估算、当前峰期/谷期与展开箭头。
- 点击展开明细：充值/赠送拆分、今日请求数、token 总量与缓存命中/未命中/输出构成、按模型计价结果、下一峰谷切换与倒计时、24 小时时段条。
- 宿主侧官方余额读取（`deepseekAccount.getBalance`）与 API Key `/user/balance` 回退。
- 官方开放平台全账号今日用量汇总，按北京时间 bucket 与官方人民币价目表估算；未知模型标为部分估算。
- 北京时间峰谷时钟：工作日 09:00–12:00、14:00–18:00 为峰期；周末、2026 年法定节假日全天谷期；可配置覆盖节假日表。
- 每 60 秒自动刷新、手动刷新、Host 短缓存；失败时保留上次成功值并显示「部分过期」与「上次成功」时间。
- 中英 locale、本地 SVG 图标、社区目录用 180px 位图、实际界面脱敏截图。
- 24 项自动测试与发布前自检脚本。

### Security

- 凭据仅留在 Host；Client 不读取 token，API 返回原始字段不下发页面。
- 官方账号不可用时才尝试 API Key 余额回退；两种失败均不显示为 0。

### Tested

- DSH Desktop `0.3.0-rc.2`，Windows `desktop` profile。
- 单元/集成测试 24/24；实际窗口安装、展开、关闭、自动刷新与手动刷新通过。
