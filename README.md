# Balance & Peak Hours · DSH Desktop 标题栏余额插件

在 **Windows 版 DSH Desktop** 的标题栏空白区常驻显示 **DeepSeek 现余额、今日消耗估算、当前峰期/谷期**。点击胶囊展开账户与用量明细，不用切到网页后台查余额。

![标题栏收起态（金额已脱敏）](assets/screenshot-titlebar.png)

![余额与今日消耗明细（金额和用量数字已脱敏）](assets/screenshot-expanded.png)

> 截图来自真实的 DSH Desktop 运行窗口；公开仓库里的版本已把账户金额和用量数字模糊脱敏。

## 功能

- **现余额**：读 DeepSeek 官方账号的充值钱包 + 赠送钱包，显示总余额与拆分；账号接口不可用时回退到 `DEEPSEEK_API_KEY` 的 `/user/balance`。
- **今日消耗**：DeepSeek 开放平台**全账号**今日用量，覆盖该账号下全部 API key；按每小时 bucket 的北京时间峰谷档位与官方人民币价目表估算，**实际以平台账单为准**。
- **峰谷期**：显示当前是峰期还是谷期；悬停可看规则和下次切换，明细卡里带下次切换倒计时和 24 小时时段条。
- **明细卡**：今日请求数、token 总量、缓存命中 / 未命中 / 输出构成、按模型结果、充值/赠送拆分、更新时间。
- **更新**：每 60 秒自动刷新，窗口重新可见时刷新；点击明细里的「刷新」立即更新。
- **失败可辨认**：保留上次成功值但胶囊变淡并出现琥珀色「部分过期」标签；明细卡显示「上次成功 HH:mm:ss」和原因。首次加载显示 `--`，不会用 0 冒充余额或用量。
- **轻量**：纯 JavaScript、零 npm 依赖、零构建步骤；不改官方 asar/前端/Electron 外壳。

## 安装

要求 **DSH Desktop `0.4.x`（Windows）**，实测运行版本 `0.4.0-rc.1`。包在 `engines.dsh` 声明 `^0.4.0-rc.1`，不匹配的版本会被 DSH 拒绝加载；普通浏览器访问或 macOS 不显示该 Windows 标题栏胶囊。

### 从 GitHub Release 安装（0.2.0）

在 [Releases](https://github.com/online0618/dsh-plugin-balance-titlebar/releases) 下载 `dsh-plugin-balance-titlebar-0.2.0.tgz` 并解包，用本地目录安装；或直接克隆本仓库：

```sh
git clone https://github.com/online0618/dsh-plugin-balance-titlebar.git
```

在 DSH agent 中使用 `plugin_manager.install_bundle`，`target` 指向解包后的目录或仓库的绝对目录；或在支持桌面 profile 的 DSH 插件页选择「本地目录」。安装后插件自动出现在标题栏，无需重启 DSH Desktop。

### 更新与启用

- `git pull` 后若胶囊未出现或仍是旧版，在插件页把「余额与峰谷期」停用再启用，让插件重新装载；不需要手改 profile 的 `cordis.patch.yml`。
- 首版 `0.1.0` 只兼容 DSH Desktop `0.3.x`，在 `0.4.x` 上会被引擎检查拒绝；本版本 `0.2.0` 将 `engines.dsh` 明确声明为 `^0.4.0-rc.1`。

### npm 安装（0.2.0）

在 DSH 的插件页安装对应条目，或按 DSH 的 CLI 方式安装：

```sh
dsh plugin add dsh-plugin-balance-titlebar
```

`0.2.0` 兼容 DSH Desktop `0.4.x`（`^0.4.0-rc.1`）；npm 上的 `0.1.0` 仅支持 `0.3.x`，请确认安装到的是 `0.2.0`。

## 使用

| 操作 | 效果 |
| --- | --- |
| 看标题栏 | `余额 ¥xxx.xx ｜ 今日消耗 ≈ ¥xx.xx ｜ ● 谷期/峰期` 三项常显；绿色=谷期，琥珀色=峰期，同时用文字标识，不只靠颜色。 |
| 悬停胶囊 | 查看当前时段说明、下次切换时间与规则。 |
| 点击胶囊 | 打开/关闭明细卡；右侧箭头指示可展开。 |
| 点刷新 | 重新读取余额与用量；按钮变「刷新中」，图标旋转，完成后更新时间。 |
| 按 Esc / 点卡片外 | 关闭明细卡。 |

## 数据口径

### 余额

- 首选 DSH 官方账号服务：`ctx.deepseekAccount.getBalance()`；按币种优先 CNY，汇总 `normal_wallets`（充值/正常钱包）与 `bonus_wallets`（赠送）。
- 未登录或官方账号余额暂时不可用：回退到 `GET https://api.deepseek.com/user/balance`（宿主用 `DEEPSEEK_API_KEY`）。

### 今日消耗（估算）

- 宿主用 `ctx.deepseekAccount.getPlatformSession()` 的登录会话，只读请求 `GET {platformOrigin}/api/v0/usage/by_api_key/amount?start=<北京今日00:00>&end=<次日00:00>&tz=28800`。
- 接口返回按 API key、模型、小时分桶的 token 数；汇总所有 API key，按 **bucket 的北京时间**所属峰/谷档位计价。
- 标题栏用 `≈` 表示估算；若出现价目表未覆盖的模型，改显示 `≥`，并在明细里列出未定价模型，不假装已完整计价。
- 非模型 token 费用（如在计费的其他工具调用、非 token 产品）不包含在估算里，最终以平台账单为准。

### 峰谷规则

固定北京时间（UTC+8）：

- 周一至周五（不含法定节假日）**09:00–12:00、14:00–18:00** 为峰期。
- 其余时段、周末、法定节假日全天为谷期；调休上班的周末也按周末谷期。
- 默认内置 2026 年法定节假日表。新一年的放假安排发布后，可在 profile 的插件行覆盖：

```yaml
- id: dsh-plugin-balance-titlebar
  config:
    holidays:
      - '2027-01-01'
```

只有 Host 使用节假日表并随快照下发给 Client；修改后重新加载插件生效。

### 官方价目表（人民币，元 / 百万 tokens）

依据 [DeepSeek 官方《模型 & 价格》中文页](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)（2026-12-15 读取）：

| 模型档 | 缓存命中输入（谷 / 峰） | 缓存未命中输入（谷 / 峰） | 输出（谷 / 峰） |
| --- | --- | --- | --- |
| `deepseek-flash`（含旧 flash 名、`deepseek-chat` / `deepseek-reasoner` 等） | 0.02 / 0.04 | 1 / 2 | 4 / 8 |
| `deepseek-v4-pro` | 0.15 / 0.30 | 4.5 / 9 | 13.5 / 27 |

官方改价后编辑 `lib/domain.js` 顶部的 `PRICE_TABLE` 与 `priceForModel` 的归类别名（`lib/client.js` 不参与计价），并更新测试与 `CHANGELOG.md`。

## 隐私与安全

| 项目 | 行为 |
| --- | --- |
| 凭据 | API Key、账号 token、平台原始响应只在 **DSH Host** 进程内使用，不下发到页面、不写文件、不打印日志。 |
| Client 收到什么 | 同源 `/dsh-plugin-balance-titlebar/state.json` 只返回清洗后的金额、token 汇总、时间、中文错误摘要和节假日表。 |
| 网络请求 | 仅官方账号服务 / `platform.deepseek.com` 用量 / `api.deepseek.com` 余额回退；没有遥测、埋点、CDN 资源、远程脚本或自更新。 |
| 修改权限 | 只读。不改余额、账号、设置与会话；不运行安装脚本。 |
| 路由 | 无 CORS 允许头、`Cache-Control: no-store`；不带 DSH 会话直接访问返回 401；插件依赖 DSH Host 的鉴权边界，不要把 DSH Web 端口暴露到不可信网络。 |

更完整的边界与漏洞上报方式见 [SECURITY.md](SECURITY.md)。

> **非官方项目 / 接口兼容性提示**：本项目不是 DeepSeek 官方产品。全账号今日用量依赖 DSH 已登录会话访问平台用量端点 `/api/v0/usage/by_api_key/amount`，它不是对外承诺长期稳定的第三方 API；DSH 或平台更新后可能失效。失效时插件保留上次值并明确标过期，不会伪造 0。

## 配置

可选配置写在 profile 的插件行：

```yaml
- id: dsh-plugin-balance-titlebar
  config:
    holidays: ['2027-01-01']  # 覆盖默认 2026 年表；留空表示不按法定节假日减免
    cacheMs: 10000            # Host 快照内存缓存毫秒数，默认 10000
```

无必填配置。不要把密钥写进插件配置；余额回退用的是 DSH 自己的 `DEEPSEEK_API_KEY` 凭据。

## 已知限制

- 仅 Windows Desktop 渲染；其他环境静默不显示，不占网页内容。
- 标题栏右侧没有官方专属插槽，胶囊用 `shell.overlay` 固定在 Windows caption 行（`top:6px; right:146px`，高 28px）。DSH Desktop 大版本升级若改标题栏高度或原生按钮宽度，需要复核这两个值。
- 未登录账号时没有全账号官方用量，今日消耗显示不可用；余额可从 API key 回退。
- 今日消耗是按官方已公布价目表对 token 用量的估算，不是账单接口；汇率、价格变化、未定价模型或服务端附加费用都可能造成差异。
- 实测只覆盖 Windows 深色主题；样式只使用宿主语义 token，浅色主题未实拍验证。
- 只有 `0.4.x` 在 `engines.dsh` 兼容范围内（更早的 `0.3.x` 请用 `0.1.0`）；DSH 后续若变更 `deepseekAccount` 宿主 API 需要适配。

## 开发与自测

仓库不需要 `npm install`，没有构建步骤。使用 Node.js 24：

```sh
npm test                 # 24 项：domain / client / Host 集成
npm run check:release    # 公开包元数据、导出、图标、脱敏截图、screenshots.json 检查
```

目录：

| 路径 | 作用 |
| --- | --- |
| `lib/index.js` | Host：官方账号余额、用量读取、价格估算、缓存、同源路由。 |
| `lib/domain.js` | 纯函数：北京时区峰谷、节假日、价目表、钱包与用量响应归一化。 |
| `lib/client.js` | Client：`shell.overlay` 槽位、标题栏胶囊与明细卡、刷新/过期交互。 |
| `test/` | `node:test` 自动测试，无外部依赖。 |
| `locale/`、`icon.svg` | DSH 插件显示元数据与图标。 |
| `assets/`、`screenshots.json` | 社区目录与 README 用的脱敏截图、180px 图标位图。 |
| `docs/VERIFICATION.md` | 实际环境验证记录。 |
| `docs/RELEASE.md` | GitHub / npm / 社区目录发布步骤。 |
| `submission/` | 待提交的社区目录条目与 PR 草稿。 |

技术验证摘要见 [docs/VERIFICATION.md](docs/VERIFICATION.md)。发布流程见 [docs/RELEASE.md](docs/RELEASE.md)。

## License

[MIT](LICENSE)。DeepSeek、DeepSeek Harness 是其各自权利人的名称；本项目与 DeepSeek 官方无隶属关系。
*** End Patch
