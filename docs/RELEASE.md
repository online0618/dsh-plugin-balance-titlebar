# 发布清单

目标仓库：`https://github.com/online0618/dsh-plugin-balance-titlebar`。
npm 包名：`dsh-plugin-balance-titlebar`（2026-12-15 查询 registry 为 404，尚未被占用）。

> 发布前请确认 `gh auth status` 与 `npm whoami` 已登录对应账号，再执行下面步骤；操作者账号拥有发布权限。

## A. 首次公开发布

1. 登录 GitHub CLI：`gh auth login`（账号 `online0618`）。
2. 确认仓库名 `online0618/dsh-plugin-balance-titlebar` 可用后创建公开仓库并推送：

   ```sh
   gh repo create online0618/dsh-plugin-balance-titlebar --public --source=. --remote=origin --push
   git push origin v0.1.0
   ```

3. 给仓库加 topic：`gh repo edit online0618/dsh-plugin-balance-titlebar --add-topic dsh-plugin`。
4. 登录 npm：`npm login`，确认 `npm whoami`。
5. 再跑一遍 `npm test && npm run check:release && npm pack --dry-run`。
6. 发布：`npm publish`。`prepublishOnly` 会自动再跑 `npm test && npm run check:release`；没有依赖、安装脚本或构建脚本。
7. 按 [awesome 贡献指南](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md) 的提示，首次发布后检查 registry：`dist-tags.latest` 应为 `0.1.0` 且 `dist.tarball` 可下载。新包刚 publish 可能短暂不可用/出现 placeholder，稍后重查。
8. 建 GitHub Release（tag `v0.1.0`），可用 `submission/GITHUB_RELEASE.md` 作说明。

## B. 提交社区目录（awesome-dsh-plugin / 市场）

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

## C. 官方「发现」/ 自建索引（可选）

DSH 官方文档说明 [插件索引](https://deepseek-harness.github.io/deepseek-harness/guide/plugin-market.md)：DSH 不内置索引源，发布者可以把 Format 1 的 JSON 放在任意静态主机，用户到「插件 → 发现 → 添加索引源」添加。该路线需要单独托管并维护 `index.json`；本包优先走 npm + awesome-dsh-plugin。发布和索引均由所有者账号操作，并自行承担维护责任。

## 版本升级

- 改 `package.json` 与 `CHANGELOG.md`，打对应 `vX.Y.Z` tag。
- 改 `lib/domain.js` 的价目表/规则时同步改测试，并核对 README 表格与验证说明。
- 社区目录条目只在仓库 URL、分类或简介变化时更新；版本由目录爬虫/市场自动读取。
- DSH 大版本升级后按验证记录中的步骤在真实桌面窗口复验 `shell.overlay` 的标题栏几何与 `deepseekAccount` 宿主 API。

## 发布前自检

```sh
npm test
npm run check:release
npm pack --dry-run --json
git status --short
```

确认没有真实凭据、真实账号金额截图或本机绝对路径进入公开提交。
