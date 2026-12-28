# 发布清单

目标仓库：`https://github.com/online0618/dsh-plugin-balance-titlebar`。
npm 包名：`dsh-plugin-balance-titlebar`（npm 已发布 `0.1.0`、`0.2.0`；最新 `0.2.0` 对应 DSH Desktop `0.4.x`）。

> 发布前确认 `git status` 干净、`npm test` 与 `npm run check:release` 通过；操作者账号需拥有仓库与 npm 包的发布权限。

## A. GitHub 发布（0.2.0，2026-12-28）

1. 更新 `package.json` 版本、`engines.dsh`、`CHANGELOG.md`、README 与验证记录。
2. 本地复验并打 tag：

   ```sh
   npm test
   npm run check:release
   git tag -a v0.2.0 -m "v0.2.0"
   git push origin main
   git push origin v0.2.0
   ```

3. 生成发布附件（`npm pack`，另附 `SHA256SUMS.txt`）：

   ```sh
   npm pack --pack-destination ../releases/dsh-plugin-balance-titlebar/v0.2.0
   ```

4. 在 GitHub 创建 Release `v0.2.0`，说明取自 `submission/GITHUB_RELEASE.md`，附上 `dsh-plugin-balance-titlebar-0.2.0.tgz` 与 `SHA256SUMS.txt`。
5. GitHub Release 与 npm `0.2.0` 同步发布；`0.4.x` 用户可从 GitHub Release 或 npm 获取。

## B. npm 发布（0.2.0 已完成，2026-12-28）

1. 确认 `npm whoami --registry=https://registry.npmjs.org` 为 `online0618`。
2. 在本仓库根目录执行 `npm publish --registry=https://registry.npmjs.org --prefer-online`（`prepublishOnly` 会自动再跑 `npm test && npm run check:release`；没有依赖、安装脚本或构建脚本）。
3. 发布后检查 `npm view dsh-plugin-balance-titlebar@0.2.0 version engines dist.tarball --registry=https://registry.npmjs.org --prefer-online` 与 `dist-tags.latest`；README、`submission/PR_BODY.md` 与 Release 说明同步为已发布状态。

## C. 社区目录（awesome-dsh-plugin / 市场）

收录流程依据：[awesome-dsh-plugin contributing.md](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)（2026-12-15 读取）。

前置条件：

- GitHub 仓库公开、含真实可运行代码、且**创建满 1 天**（CI 自动检查）。
- 仓库有 `dsh-plugin` topic。
- `package.json` 声明 `dsh.bundle`（本包已有）。
- `repository` 指向收录仓库（本包已填 `online0618/dsh-plugin-balance-titlebar`）。

步骤：

1. Fork `awesome-dsh-plugin/awesome-dsh-plugin`。
2. 将 `submission/awesome-dsh-plugin/online0618__dsh-plugin-balance-titlebar.yml` 原样放到 fork 的 `data/plugins/` 下（文件名必须完全一致；一个 PR **只加这一个文件**）。
3. 不要手改生成的 `README.md` / `README.zh.md`，也不要动其他条目。
4. 提交 PR；PR 描述可参考 `submission/PR_BODY.md`，等仓库满 1 天后勾选对应项。
5. 该条目进的是社区精选目录，同时被 dsh-market 等市场读取；它不是 DeepSeek 官方审核或安全背书。

条目中的 `icon` 指向本仓库 `main` 分支 `assets/icon-180.png`（180×180 PNG）；`screenshots.json` 指向两张脱敏实拍截图。仓库推送后这些 URL/路径才可解析。

## D. 官方「发现」/ 自建索引（可选）

DSH 官方文档说明 [插件索引](https://deepseek-harness.github.io/deepseek-harness/guide/plugin-market.md)：DSH 不内置索引源，发布者可以把 Format 1 的 JSON 放在任意静态主机，用户到「插件 → 发现 → 添加索引源」添加。该路线需要单独托管并维护 `index.json`；本包优先走 GitHub Release + npm + awesome-dsh-plugin。发布和索引均由所有者账号操作，并自行承担维护责任。

## 版本升级

- 改 `package.json` 的版本与 `engines.dsh`、更新 `CHANGELOG.md`，打对应 `vX.Y.Z` tag；同步更新 `scripts/check-release.mjs` 里的引擎断言。
- 改 `lib/domain.js` 的价目表/规则时同步改测试，并核对 README 表格与验证说明。
- 社区目录条目只在仓库 URL、分类或简介变化时更新；版本由目录爬虫/市场自动读取。
- DSH 大版本升级后按验证记录中的步骤在真实桌面窗口复验：引擎兼容范围、`deepseekAccount` 宿主 API、`shell.overlay` 的标题栏几何，以及插件路由鉴权。

## 发布前自检

```sh
npm test
npm run check:release
npm pack --dry-run --json
git status --short
```

确认没有真实凭据、真实账号金额截图或本机绝对路径进入公开提交。
