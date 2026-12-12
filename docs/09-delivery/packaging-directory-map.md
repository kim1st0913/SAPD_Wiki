# 桌面端打包目录地图

> 状态：`生效中 / 当前事实源`
>
> 更新日期：2026-12-12

本文档用于区分打包源码、流程编排、生成产物、发布证据和已停用的打包材料，并补充 `desktop-packaging-runbook.md` 中的具体操作步骤。

## 1. 生产责任归属

| 平台 | 源码责任方 | 编排责任方 | 发布权威来源 |
|---|---|---|---|
| Windows x64 | 当前工作树源码 + 正式本地只读数据 | `scripts/package_windows_local.py`；缺 backend 时兼容 `windows-code-bundle.yml` | 本地 `apps/electron/releases/<version>/` 中的一个 no-license ZIP |
| macOS ARM64 | 已确认的 Mac 主工作区状态 | `apps/macos/SAPDWiki/script/package_dmg.sh` | 本地验证通过的 DMG 及其哈希和验收证据 |

公开仓不得包含正式 SQLite 数据库、Delivery Data、安装器、恢复包、用户数据库或私有发布凭据。

## 2. 本地目录合同

```text
.github/workflows/
  data-boundary.yml                       生效中的公开数据边界门禁
  windows-code-bundle.yml                 手动 source_sha backend 代码产物（当前工作树配置）

apps/
  README.md                               平台目录索引
  electron/                               Windows Electron 源码
    .build/                               已忽略的 Runtime、解包目录和构建工作区
      archive/                            保留的本地构建快照，禁止作为发布输入
    dist/                                 Electron Builder 临时输出；构建后可清理
    releases/<version>/                   Windows no-license ZIP 的本地交付目录
  macos/SAPDWiki/                         macOS Swift App 源码
    script/                               本地 macOS 构建和 DMG 入口
    .build/                               已忽略的构建和缓存工作区
      packaging/                          临时 App 和 DMG staging；不是交付物
      archive/                            保留的旧缓存目录结构
    dist/releases/<version>/              已验收 DMG 的本地权威目录
      license/                            授权版 DMG（仅在明确要求时生成）
      no-license/                         无授权版 DMG

scripts/
  build_zip_bundle.py                     共用的受控 Runtime 组装器
  check_bundle_runtime.py                 共用的 Runtime 校验器
  package_backend_pyinstaller.py          共用的原生 backend 打包器
  create_user_db.py                       空用户数据库模板创建器
  package_windows_local.py                Windows 唯一正式本地 ZIP 入口
  prepare_windows_electron_runtime.py     Windows Runtime 组装责任脚本
  package_backend_windows.ps1             backend 构建兼容封装（非本地总入口）
  verify_windows_installer.ps1            旧安装器验证脚本（历史）
  windows_delivery_data.py                旧不可变数据包合同（历史）
  retired/zip-alpha/                      历史 ZIP 发布封装和启停模板

docs/05-archive/delivery-retired-2026-07/
  workflows/build-windows-backend.yml     已退役的公开 backend-only workflow
```

Windows 当前操作只认 `scripts/package_windows_local.py`。它每次从当前源码和正式本地数据合包；
`.build/` 只存缓存 / staging，`apps/electron/releases/<version>/` 只存最终 ZIP。旧私有编排、
NSIS 和 Delivery Data 文件仍可供历史追溯，但不再是当前 owner。

## 3. GitHub Workflow 合同

当前入口不调用私有整包 workflow，也不使用 schedule / watcher。需要 Windows backend 时只兼容
公开仓的 `windows-code-bundle.yml`：输入为 `source_sha`，产物只包含 backend，保留期 1 天。
工作树中的配置已收窄为单 Windows backend job、20 分钟上限；尚未 push，因此远端仍可能显示旧的
Windows 60 分钟 + Ubuntu attest 10 分钟配置。已有成功 job 约 159—181 秒；Runner / 账户账单状态
只按可核实权限报告，不在此处推测。

云产物只作为 backend 来源，正式数据库、前端生成数据、完整 ZIP 和真实用户数据始终留在本地。
缺失时的 dispatch 由本次明确的本地打包调用最多执行一次；失败或响应不明停止，不自动重试。
历史私有 workflow（installer、compare、promote、synthetic）和曾经的 watcher 只作归档记录，不
指导当前交付。

## 4. 本地产物保存规则

- macOS 最终安装包只进入 `dist/releases/<version>/<variant>/`；版本目录不可覆盖，同名文件存在时打包必须失败关闭。
- macOS `0.4.1` 和 `0.4.2` 只生成 `no-license`，保留的旧 `license` 仅作历史证据。
- Windows 最终交付权威是本地 `apps/electron/releases/<version>/` 下的一个 no-license ZIP；不创建 GitHub Release、latest 别名或第二份分享包。
- `.app`、DMG staging、Electron 解包目录、Runtime 组装目录、backend 缓存和中间文件只能进入 `.build/`，不得与最终 ZIP 混放。
- 过期的 Electron `.build/runtime-template` 存在被 Electron Builder 误打包的风险。必须将旧快照移入 `.build/archive/`，使下一次本地构建在重新准备 Runtime 前保持失败关闭。
- 只保留 `0.3.0` 及之后的桌面安装包；低于 `0.3.0` 的 DMG、Setup 和对应 blockmap 删除。该保留规则不自动删除正式数据备份、恢复清单或发布验收记录。
- 除非某个明确的验证任务规定了证据路径，否则不得把打包产物复制到 `data/exports/worker-verify/`。

## 5. 当前本地分类

- Windows 唯一入口：`scripts/package_windows_local.py`；Runtime 准备由
  `scripts/prepare_windows_electron_runtime.py` 负责；
- Windows backend 长期缓存：`apps/electron/.build/backend-cache/`；不可把临时 checkout 或旧
  成品当作正式 backend 输入；
- Windows 最终 ZIP：`apps/electron/releases/<version>/SAPD-Wiki-<version>-no-license-win-x64-<YYYYMMDD-HHMMSS>.zip`；
  同一调用只生成这一份成品，时间戳使用本地时区；
- Windows 程序目录建议：`D:\SAPDWiki-App`；用户已选数据路径和
  `D:\SAPD WIKI\SAPDWiki\Runtime` 由升级 / 移除程序目录保留；
- Windows 完整 ZIP、正式数据库和生成数据不上传 GitHub；无独立 hash / SHA / 签名门禁。本轮
  `apps/electron/releases/0.4.2/SAPD-Wiki-0.4.2-no-license-win-x64-20260918-180800.zip`
  已完成本地完整性与隔离 HTTP health 验收；Windows 10/11 真机 UAT 未完成前，不称为正式 Windows Release；
- macOS DMG：`apps/macos/SAPDWiki/dist/releases/0.3.0/`、`0.3.5/`、`0.4.0/`、`0.4.1/`、`0.4.2/`；
- 0.4.2 冻结制品及指纹见[打包手册](desktop-packaging-runbook.md)。0.4.3 为开发版本，尚未生成桌面包。
- macOS 中间物：`apps/macos/SAPDWiki/.build/packaging/`；
- 旧 macOS staging：`apps/macos/SAPDWiki/.build/archive/packaging-staging/`，仅作历史排查；
- 低于 `0.3.0` 的本地桌面安装包仍不在当前保留范围。
