# 验证记录

以下为脱敏摘要，不含账户余额、消耗金额或凭据。

## 2026-12-28 兼容性复验（DSH Desktop 0.4.0-rc.1）

### 环境

- DSH Desktop `0.4.0-rc.1`
- Windows `desktop` profile，深色主题
- Windows 11，Electron DSH 窗口
- Node.js `24.14.0`（仅用于测试与打包）

### 自动检查

- `npm test`：**24/24 通过**。
- `npm run check:release`：通过（manifest、导出、locale、图标、PNG 截图、隐私扫描；`dsh-plugin-balance-titlebar@0.2.0 · DSH ^0.4.0-rc.1`）。
- `node --check lib/index.js lib/client.js lib/domain.js`：通过。

### 0.4.0-rc.1 实机检查

- 更新前 `plugin_manager.list_bundles` 报 `incompatible-version`（`engines.dsh: ^0.3.0-rc.2`）；改为 `^0.4.0-rc.1` 后通过插件管理器重新启用，`plugin_manager.list_plugins` 出现 `include:dsh-plugin-balance-titlebar` 且 `fiberPhase: active`。
- `cordis_inspect` 的 `shell.overlay` occupant 列表出现 `id: deepseek-balance-titlebar, order: 40, active: true`。
- 实际 DSH Desktop 窗口的 Windows 标题栏右上角显示余额、今日消耗估算与峰期胶囊（实机画面仅本机查看，未提交未脱敏截图）。
- 不带 DSH 会话直接请求插件路由返回 `401`，响应带 `Cache-Control: no-store` 且无 CORS 允许头。
- 对照 DSH 0.4.0-rc.1 运行中 API：`deepseekAccount.getBalance`、`getPlatformSession`、`webServer.register`、`shell.overlay` 与 `data-windows-titlebar` 标记均存在；`getBalance` 返回结构仍为 `{ status: 'ready', value, bonusWallets }`，与 `normalizeAccountBalance` 的读取方式一致。
- 未在 0.4.0-rc.1 上重复实拍点击展开、手动刷新与浅色主题；这些交互沿用初版实现与自动测试覆盖。

## 2026-12-15 初版记录（DSH Desktop 0.3.0-rc.2）

### 环境

- DSH Desktop `0.3.0-rc.2`
- Windows `desktop` profile，深色主题
- Windows 11，Electron DSH 窗口（不是另起的替代服务或模拟页面）
- Node.js `24.14.0`（仅用于测试与打包）

### 自动测试

```sh
npm test
```

结果：**24/24 通过**。

- `test/domain.test.mjs`：北京时区换算、官方峰谷窗口分钟边界（08:59/09:00/11:59/12:00/13:59/14:00/17:59/18:00）、周末、法定节假日、跨周末/跨节假日下一界点、flash/pro 单价、未知模型、多 API key series 汇总、窗口外 bucket 忽略、空用量、钱包汇总与 API Key 回退。
- `test/client.test.mjs`：与 Host 一致的峰谷时钟、倒计时、金额/token 格式、主题 token 白名单、槽位注册、locale 默认表同步。
- `test/host.test.mjs`：账号成功、退出时 API Key 回退、用量失败首载、失败保留上次成功值、恢复清错、未知模型部分估算、缓存/强制刷新/405、节假日覆盖；断言快照 JSON 不含账号 token、API Key、平台 `api_key` ID / `sensitive_id`。

另运行 `npm run check:release` 检查公开包元数据、导出文件、图标位图、`screenshots.json` 与许可证。

### 真实运行窗口

- 用 `plugin_manager.install_bundle` 安装本地包，返回 `application: applied`；`plugin_manager.list_plugins` 显示对应条目的 `fiberPhase: active`。
- `cordis_inspect` 的 `shell.overlay` occupant 列表出现 `id: deepseek-balance-titlebar, active: true`。
- 胶囊在 Windows caption 行、原生窗口按钮左侧显示；切到其他会话仍常驻。
- 余额、今日消耗估算、请求数、token 总量、缓存命中/未命中/输出拆分与同一时刻的官方只读响应逐项一致（金额显示到分；原始数字未公开）。
- 保持卡片打开可观察到每 60 秒自动刷新；点「刷新」出现「刷新中」状态与旋转图标，完成后更新时间从 12:10:25 变为 12:10:48。
- 点击胶囊展开；Escape 关闭；点击卡片外部关闭。
- 首版使用的浮层背景 token 在深色主题过亮，核对主题定义后改用 `--dsw-alias-bg-layer-1`（胶囊）与 `--dsw-alias-bg-layer-2`（卡片）；只改 Client 经 HMR/recompose 生效，无需重启。

真实运行截图（原始版仅存本机验证目录；公开仓库的 `assets/screenshot-*.png` 已对金额与用量数字做模糊脱敏）。

### UI/UX 审阅

独立只读审阅真实截图，结论：**整体可用，通过，无阻塞交付项**。审阅指出加载/失败/过期态应更可感知；随后补充胶囊「部分过期」琥珀徽标、过期时使用「上次成功」时间而不再显示刷新失败时刻为更新时间，并增加下拉箭头。

### 未实机验证的边界

- 没有人为断网或篡改凭据去在线强制触发失败态；该行为由 Host 集成测试与 Client 条件渲染路径验证。
- 未切换系统浅色主题实拍；CSS 只使用宿主 light/dark 语义 token，并有 token 白名单测试。
- 发布者账号的 GitHub/npm 远端页面、社区目录 CI 需在真正发布后验证；仓库内提供 `submission/` 草稿与 `scripts/check-release.mjs` 本地预检。
