# 安全与隐私

`dsh-plugin-balance-titlebar` 不是 DeepSeek 官方产品。本文件说明它读取什么、请求哪些地址，以及凭据边界，便于审查和自行判断是否安装。

## 数据访问

插件只做读取，不修改账号、余额、设置或会话内容，也不安装任何依赖或运行安装脚本。

| 数据 | 来源 | 说明 |
| --- | --- | --- |
| 现余额 | DSH 官方账号服务 `ctx.deepseekAccount.getBalance()` | 正常钱包 + 赠送钱包，按 CNY（其次 USD）汇总。 |
| 余额回退 | `GET https://api.deepseek.com/user/balance` | 仅当官方账号余额不可用或未登录时，用宿主 `DEEPSEEK_API_KEY` 查询。 |
| 今日消耗估算 | `GET {platformOrigin}/api/v0/usage/by_api_key/amount` | 宿主用 `ctx.deepseekAccount.getPlatformSession()` 的登录会话只读请求；按返回的每小时、按模型的 token 桶与官方公布价目表估算。 |

除了上述请求，本插件没有遥测、埋点、远程脚本、CDN 资源或自更新。默认 `platformOrigin` 为 `https://platform.deepseek.com`，其值由 DSH 账号服务的部署配置决定。

> **兼容性提示**：`/api/v0/usage/by_api_key/amount` 是 DSH / 平台账号当前使用的用量接口，不是本文档承诺长期不变的第三方公开 API。DSH 或平台更新后它可能改变；失败时插件保留上次值并标记过期，不会伪造 0。实际扣费以 DeepSeek 官方账单为准。

## 凭据边界

- `DEEPSEEK_API_KEY`、账号 token 和平台原始响应只存在于 DSH **Host** 进程内存中。
- 浏览器端只请求同源的 `/dsh-plugin-balance-titlebar/state.json`，拿到清洗后的金额、token 汇总、时间戳、中文错误摘要和节假日表。
- `state.json` 不包含凭据、账号 cookie、用户身份、原始 API key、`api_key` ID、`sensitive_id` 或平台原始响应。Host 测试对此有断言。
- Host 不把余额/用量写入磁盘；只有短 TTL 内存缓存和失败时保留的上次成功值，插件卸载时清空。
- 路由不添加 CORS 允许头，带 `Cache-Control: no-store`。在实测的 DSH Desktop 0.3.0-rc.2 中，不带会话直接请求该路由返回 401；插件自身不实现额外鉴权，依赖 DSH 的 Host/Web 服务边界。不要把 DSH Web 端口暴露到不可信网络。

## 上报问题

发现漏洞请不要在公开 issue 里贴账号数据、API Key、token 或完整截图。请使用本仓库 GitHub 的 **Security → Report a vulnerability**（私密安全通告）提交复现步骤、影响版本和最小化证据。

支持范围：`0.1.x`。
