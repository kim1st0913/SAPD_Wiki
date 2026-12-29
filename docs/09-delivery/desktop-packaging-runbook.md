# SAPD Wiki macOS / Windows 打包操作手册

> 状态：`active / current source of truth`
>
> 更新日期：2026-12-29
>
> 适用产物：macOS ARM64 DMG、Windows x64 no-license ZIP

## 当前版本与冻结记录

### 0.5.0 第八批候选

以 `a0ecdf0` 加本机第八批改动重建 ARM64 后端，采用临时签名的 no-license 单版。候选为 `apps/macos/SAPDWiki/dist/releases/0.5.0/no-license/SAPD-Wiki-0.5.0-no-license-20261229-104931Z-mac-arm64.dmg`，SHA-256 为 `7dc67e5d034b04f78f60bd22001df174f3d56f83c96b3e71f6e25347fced71b0`。未替换系统安装版，未公证或对外发布。

0.5.0 ARM64 单版通过独立目录新装、升级、重启和备份回退。26 项技术措施的 534 条来源及 46 对岗位职能映射，在 Web、Mac 新装及升级后均与批准版本一致。核对签名、文件、独立运行目录、健康身份及升级备份。每次核对按[批准版本与自动复验](../06-implementation/data-publication-rehearsal-0.5.0.md)运行。全屏关窗改为退出全屏后再隐藏。独立宿主实测原生关闭动作返回原桌面，重开时保留草稿。⌘W 菜单映射和状态测试通过。桌面空间在复验期间发生切换，未能确认前台全屏 ⌘W 的完整效果。原应用标识的 Finder 启动、实际 Dock 重开、外接屏热插拔和实际网页进程崩溃未验。

### 0.5.0 第七批候选

2026-12-29 以 `e1681e1` 加本机第七批改动重建 ARM64 后端，只构建 no-license 版。候选位于 `apps/macos/SAPDWiki/dist/releases/0.5.0/no-license/SAPD-Wiki-0.5.0-no-license-20261229-023326Z-mac-arm64.dmg`，SHA-256 为 `15ab98c45fb4dc9bc572992f1023a693d83b02914e0dea8ca47f0e69af7081b5`。本机临时签名，未公证或对外发布。

两版 DMG 分别只读挂载，复制到独立目录并核对签名和逐文件摘要。0.5.0 按打包规则处理资料归档和路径后，636 个前端文件全部一致。查询库版本为 `base-805df1d3765c540d`，内容资产和岗位确认文件与本机一致。用户目录仅含空库模板，固定示例放在程序目录。

隔离验收采用独立应用标识、临时用户目录和本机随机端口。Swift 宿主调用对应版本的安装逻辑和包内后端、前端。新装时生成独立工作区，固定示例损坏或缺失只影响该报告。升级后保留旧库、批注、收藏、旧报告和自定义路径。新版项目的 185 个评分条目在重启后逐项一致，切到兼容模式可读回同一旧项目，返回本机模式能继续原项目。安装中断后可恢复原目录。回退先另存新版目录，再恢复 0.4.2 应用数据和对应 WebKit 备份。恢复时 1,257 个文件与原目录一致，旧版启动后补算 185 项未评分结果并更新时间，项目编号、模板、评分输入及报告保持不变。未用正式应用标识从 Finder 启动，未覆盖已安装版本或迁入真实用户数据。

0.5.0 第七批的 Mac 候选用于本机隔离验收。每次装配都要核对后端、前端、查询库和内容资产的实际版本。备份旧运行目录并核实可恢复后再切换，升级中断须先恢复。不得带入个人工作区、用户报告或独立演示页面。程序目录的更新不能覆盖用户记录。

新建用户库和已有库分开检查。匹配的 0.3 库直接打开，重启须保持原文件和版本记录。0.2 库须按[用户库升级流程](../06-implementation/user-database-governance-and-stable-key-design.md)先预检、备份并确认。遇未知版本、损坏或事务副文件残留且主文件缺失时保留现场。旧项目在原应用、原浏览器和原地址查看。临时应用通过后仍要另验安装、覆盖升级、卸载重装及恢复。

0.4.3 [四组开发与隔离验收](../06-implementation/four-group-acceptance-0.4.3.md)已完成 Web 与临时运行时验证。本轮未构建、安装或发布。下一次交付按实际平台分别验证进程退出、MCP 分项状态、原对象回访、旧用户库兼容与导出路径。正式迁移须另有授权和可恢复备份。旧版批量按钮断言已按单维保存规则修正，桌面回归仍须验证保存、重开与失败恢复。

第二批共享前端和隔离评估的 Web 结果见[测试矩阵](../07-governance/project-test-workflow-and-case-matrix.md)。构建时不启用 `SAPD_AGENT_JOB_LAB`、`SAPD_MATURITY_WORKSPACE_DIR` 或 `SAPD_MATURITY_CANDIDATE_DIR`，不带入试用库、报告、临时运行密钥或 SDK 2 候选环境。26 项措施已按确认的原件补齐 534 条来源。本轮交付按[现行数据版本](../06-implementation/data-publication-rehearsal-0.5.0.md)核对查询库、资产、岗位和页面文件，旧演练副本不得装配。

[成熟度候选目录](../08-maturity/050-storage-rehearsal.md)仅限临时本机服务和隔离用户态，禁止用于 5173 和桌面安装态。[岗位修复副本](../06-implementation/data-repair-rehearsal-0.5.0.md)中的确认映射与校验清单须成套验收。现有发布包保持原样。

Web、macOS 和 Windows 的开发版本为 `0.5.0`。2026-12-12 冻结 `0.4.2`，保留已有源码检查点 `6a46064fb7c2ea66d0f4f2abbf3e8b87401f3aea` 及下列本地制品。检查点用于追溯源码，两个包按各自的文件指纹识别。未重新构建，也未把 9 月 20 日的成熟度修改追记为旧版交付内容。

| 0.4.2 本地制品 | SHA-256 |
|---|---|
| `apps/macos/SAPDWiki/dist/releases/0.4.2/no-license/SAPD-Wiki-0.4.2-no-license-20260917-083758Z-mac-arm64.dmg` | `026827d3789d8740c725d85a630a7e88d5ec64fdc057e8e23ba53d86d1faf184` |
| `apps/electron/releases/0.4.2/SAPD-Wiki-0.4.2-no-license-win-x64-20260918-180800.zip` | `d8539217402db90275ed03a3ef4a62d19d0d68cc8b6fea356e35556caa2512ec` |

## 1. 最简单的使用方式

### Windows

只有用户在当前任务中明确要求打包时，才运行仓库根目录的唯一入口：

```bash
python3 scripts/package_windows_local.py
```

这次调用按以下顺序执行：

1. 读取当前源码版本和工作树，不要求用户手填 SHA、版本或 backend 路径；
2. 先解析并准备 backend：优先复用 backend 输入匹配的本地缓存或同一源码的云 Artifact / 在途
   Run；确实缺失时，当前调用最多前台触发一次兼容的代码构建，失败、超时或身份不明即停止；
3. 再从当前源码和正式本地只读数据重新组装 Runtime，并创建空用户库模板；
4. 生成一个 Windows x64 `no-license` 扁平 ZIP，脚本只执行必要的数据和 ZIP 完整性检查；
5. 将最终 ZIP 留在本地。本次成品验收另从隔离解压副本做 HTTP health 检查，然后等待 Windows
   10 / 11 实机 UAT；入口不自动启动隔离 HTTP，不自动晋级或上传。

旧 NSIS、私有整包 Runner、Delivery Data Release 和旧任务编排只作历史记录。当前入口不创建
schedule / watcher，不自动失败重试，也不把独立 hash、SHA 或签名作为本地 ZIP 的额外门槛。

### macOS

在 SAPD Wiki 主工作区任务中说：

> 打最新的 macOS 包。先检查最新代码和正式数据，只生成 no-license DMG，完成 pre-DMG 和实包校验，不写真实用户库。

macOS 不迁移到 GitHub Runner。DMG 继续在正式 Mac 主工作区本地构建。
默认命令生成 ad-hoc 测试包；当前脚本不实现正式外部分发、公证或自动晋级。

## 2. 两个平台的区别

| 项目 | Windows | macOS |
|---|---|---|
| 代码来源 | 当前源码；backend 按实际输入匹配本地缓存或同源云产物 | 当前 Mac 主工作区中已确认的源码状态 |
| 正式数据来源 | 本地正式基础库、内容资产库和生成前端数据 | Mac 主工作区正式基础库和内容资产库 |
| 构建位置 | 本地隔离目录；缺 backend 时最多一次前台代码构建 | 当前 Mac 本机 |
| 桌面外壳 | Electron | Swift / SwiftUI + WKWebView |
| 最终格式 | no-license `.zip` | `.dmg` |
| 产物位置 | `apps/electron/releases/<version>/SAPD-Wiki-<version>-no-license-win-x64-<YYYYMMDD-HHMMSS>.zip` | `apps/macos/SAPDWiki/dist/` |
| 用户数据库 | 不包含真实用户库；本地创建空模板 | 不包含真实用户库；构建时创建空模板 |
| 正式发布前 | Windows 10 / 11 实机 UAT | DMG 挂载、App Runtime、本机 MCP 和目标客户端 UAT |

目录、脚本、GitHub workflow 和本地产物的 owner 统一见
`docs/09-delivery/packaging-directory-map.md`。Windows 最终 ZIP 只进入 `apps/electron/releases/`；
`.build/` 仅保存缓存和中间 staging，历史 workflow 不属于当前入口。

## 3. 共同数据规则

所有桌面包都必须携带同一类受控只读数据：

- 基础知识库；
- 内容资产库；
- 与数据库匹配的 manifest、版本和数据完整性；Windows 不以独立 SHA 作为 ZIP 通过门槛；
- 空用户库模板。

任何平台都不得把以下内容打进安装包或上传到公开 GitHub：

- 真实 `sapd_wiki_user.sqlite3`；
- 用户笔记、收藏、标签、历史记录和个人报告；
- `data/exports/`、恢复包和备份；
- 原始 Excel、客户原始资料和本机绝对路径；
- 开发日志、缓存、虚拟环境和 `node_modules/`。

“最新代码”不等于“最新数据”。打包前必须分别判断：

1. 代码是否更新；
2. 正式基础库是否更新；
3. 正式内容资产库是否更新；
4. 数据是否已经形成批准的交付快照。

正式数据库只能只读检查和复制。打包过程不得顺带运行 ETL、数据迁移、候选 apply 或评分规则更新。

所有 macOS / Windows 安装包的 Runtime 配置必须显式包含：

```json
{
  "mcp_platform_integration": true
}
```

此开关负责启动本地集成。当前 MCP 连接按[本机 HTTP v2 合同](../01-architecture/contracts/mcp/loopback-http-v2/README.md)验收。旧版本的用户 CA、证书、OAuth 与密钥存储步骤已退役。保留旧数据，升级时不得自动清除。

## 4. Windows 打包流程

### 4.1 手工入口与一次性决策

用户明确说“打包最新版”后，由当前任务运行 `python3 scripts/package_windows_local.py`。脚本
自动读取当前版本和源码，不要求用户输入 SHA。每次调用都重新合入当前正式本地数据；只有
backend 在输入未变化时才可复用缓存或同源云产物。

### 4.2 Backend 复用或单次构建

backend 处理按以下顺序执行：

1. 优先使用当前源码对应的本地缓存；当前源码只改前端、Electron 或文档时，可按实际 backend
   输入路径与缓存 `sourceRevision` 判断是否仍匹配；
2. 本地没有匹配缓存时，查询同一源码的成功云 Artifact 或在途 Run；
3. 仍然缺失时，只在这次明确的打包调用内前台触发一次兼容的
   `.github/workflows/windows-code-bundle.yml`，等待结果后继续或停止；失败、超时和响应不明确
   都停止，不再次 dispatch，不回退旧 backend。

工作树中的 workflow 已收窄为单 Windows backend job、20 分钟上限、Artifact 保留 1 天；这项
简化尚未 push，远端当前仍是旧的 Windows 60 分钟 + Ubuntu attest 10 分钟配置。近期成功的
Windows job 用时约 159—181 秒，公开标准 Runner 本身免费；账户存储和账单额度当前无权限确认，
不作猜测。无论云端形状如何，完整正式数据和最终 ZIP 只在本地合包。

### 4.3 本地数据合包

正式输入只有：

```text
data/database/sapd_wiki.sqlite3
data/database/sapd_content_assets.sqlite3
frontend/capability-browser/public/data/
```

每次入口调用都在本地隔离 staging 中复制这三类输入，并由 Runtime 准备脚本创建空用户库模板。
只检查必需 JSON 可解析、数据库可读、运行文件齐全和本次源数据集合完整；缺失即停止。明确排除
真实用户库、用户笔记、收藏、历史、导入导出、恢复包、源文档和缓存，不从旧成品静默回填。

### 4.4 本地 Electron / ZIP 组装

`package_windows_local.py` 负责调用 Runtime 准备脚本、合入当前 Electron 源码并生成一个最终 ZIP：

```text
apps/electron/releases/<version>/SAPD-Wiki-<version>-no-license-win-x64-<YYYYMMDD-HHMMSS>.zip
```

时间戳使用本地时区，并写入 ZIP 内说明。ZIP 根目录保持扁平，直接包含 `SAPD Wiki.exe`、
`resources/` 和 `使用说明.txt`。建议用户完全退出后把全部文件覆盖到 `D:\SAPDWiki-App`；既有
`D:\SAPD WIKI\SAPDWiki\Runtime` 和用户已选数据路径必须保留，不能卸载或删除。入口不创建
`latest` 别名、多个成品、新安装器或独立 hash / SHA / 签名门禁。

### 4.5 结果检查与交付边界

本地完成后报告文件名、路径、版本、大小、生成时区、数据完整性和用户库未写入结果。至少检查：

- ZIP 可解压，根目录扁平且中文说明可读；
- 9 个必需 JSON 可解析，两个正式数据库和空用户模板可读，包内没有真实用户库；
- 当前 `main` / no-license 配置、Runtime 文件和 backend 来源符合本次输入；
- 本次成品验收另从隔离解压副本启动 sidecar 并取得 HTTP health，再停止进程；这不是入口每次
  自动附加的检查，也不是独立 hash / SHA / 签名门禁；
- 最终 Windows PE 启动、写入、退出、升级和 Defender / SmartScreen 仍由 Windows 10 / 11 实机验证。

0.4.2 已验证 `apps/electron/releases/0.4.2/SAPD-Wiki-0.4.2-no-license-win-x64-20260918-180800.zip`，
大小 `455722240` bytes；531 个正式 data 文件、9 个必需 JSON、三 DB、空 user 业务表、中文说明、
当前 no-license `app.asar` 和 ZIP 完整性均通过。本次成品另在独立临时副本取得 Python HTTP health
`200 / data.status=ok` 后停止 server，未新增 GitHub Run。Windows PE 真机 UAT 仍待完成；Mac、5173
或静态检查不能替代它。Windows 本地结果不上传 GitHub，也不因缺少签名而自动失败。

### 4.6 Windows 人工 UAT

本地候选 ZIP 可作为本地交付候选；Windows 10 和 Windows 11 实机项目仍需在目标环境分别检查：

- 完全退出后覆盖 `D:\SAPDWiki-App` 并首次启动；
- 首页、导航和搜索；
- 导入与导出；
- MCP 五工具；
- 本机固定地址、端口冲突提示和正常退出后的端口释放。
- 目标客户端完成初始化、五工具调用和实际结果展示，核对连接与审计。
- 覆盖升级；
- 退出后的进程清理；
- 移除程序目录后仍保留用户已选数据路径和 `D:\SAPD WIKI\SAPDWiki\Runtime`；
- Defender 和 SmartScreen 实际状态。

当前 ZIP 未配置 Windows 代码签名；SmartScreen 状态应在实机记录，但签名不是本地 ZIP 的独立通过门槛。

Windows 10 / 11 实机证据仍待在目标环境完成，本轮不把它设为本地候选 ZIP 的额外生成或交付门槛。交付时使用已测试的同一个 ZIP，不得重新打包，也不得自动创建私有正式 Release。

## 5. macOS 打包流程

### 5.1 打包前

macOS 使用当前 Mac 主工作区，不从 Windows Delivery Data 取数据。开始前必须：

1. 检查 `git status`、当前 HEAD 和预期包含的未提交改动；
2. 不把来源不明的 dirty 文件带入发布；
3. 核对正式基础库和内容资产库路径、大小和 SHA-256；
4. 记录真实用户库 SHA-256，但不读取业务内容、不写入、不复制进 App；
5. 确认版本号、`license` / `no-license` 变体和签名方式。

默认正式数据输入由 `build_and_run.sh` 读取：

```text
data/database/sapd_wiki.sqlite3
data/database/sapd_content_assets.sqlite3
```

0.5.0 的 macOS 构建从当前交付示例的快照和评分生成一份示例报告，校验评分输入、结果和模板。程序所带文件在 `Runtime/app/maturity-reports`。不要设置 `SAPD_WIKI_MATURITY_REPORT_SEED` 或 `SAPD_WIKI_MATURITY_REPORT_SEED_ARTIFACT`。旧版用户报告随原数据保留，不参加打包。镜像内的 `data/user` 只含初始化模板库。

### 5.2 打包前门禁

稳定 5173 已启动时运行：

```bash
node scripts/run_project_test_suite.mjs \
  --suite pre-dmg \
  --url http://127.0.0.1:5173
```

该门禁检查代码、数据、前端、Runtime、用户库边界和 DMG / Web 一致性，但不会生成 DMG。

### 5.3 生成 DMG

只生成 `no-license` 内测包：

```bash
SAPD_WIKI_DMG_VARIANT=no-license \
SAPD_WIKI_APP_VERSION=<version> \
SAPD_WIKI_REBUILD_BACKEND=1 \
apps/macos/SAPDWiki/script/package_dmg.sh
```

0.5.0 直接调用打包脚本时默认生成 no-license。本轮仅验证该变体。如另行需要双版本，显式选择全部变体。

```bash
SAPD_WIKI_DMG_VARIANT=all \
SAPD_WIKI_APP_VERSION=<version> \
SAPD_WIKI_REBUILD_BACKEND=1 \
apps/macos/SAPDWiki/script/package_dmg.sh
```

最终产物位于（中间 `.app` 与 staging 位于 `.build/packaging/`）：

```text
apps/macos/SAPDWiki/dist/releases/<version>/license/
apps/macos/SAPDWiki/dist/releases/<version>/no-license/
```

`0.4.1` 和 `0.4.2` 的 macOS 包只保留 `no-license` 变体。当前 Windows 入口是本地合入正式只读数据后的
no-license ZIP；旧 NSIS 安装器和私有不可变 GitHub Release 流程仅保留为历史记录，本轮不启用。

本次只生成单一 macOS 变体时，严格 staging 审计使用：

```bash
node scripts/audit_mac_dmg_browser_parity_contract.mjs --strict-current-source --variant=no-license
```

每个 DMG 的 staging 根目录必须包含：

```text
SAPD Wiki.app
Applications -> /Applications
README-FIRST.md
```

用户打开 DMG 后，将 `SAPD Wiki.app` 拖到 `Applications` 图标完成安装，再从
macOS“应用程序”启动。该拖拽只安装 App，不改变首次初始化、Runtime、import、
export 或用户数据库的位置。

### 5.4 macOS 实包校验

按当前发布合同选择要验收的变体。验收已有单变体产物时，复用原构建时间戳，示例为 `no-license`：

```bash
node scripts/run_project_test_suite.mjs --suite artifact-validation --variant no-license --include-dmg-build --build-stamp YYYYMMDD-HHMMSSZ
```

这里只运行验收，不会执行 DMG 构建。`--variant` 同时传给实包校验器与 staging 审计。也可用 `SAPD_WIKI_BUILD_STAMP=YYYYMMDD-HHMMSSZ python3 scripts/verify_mac_dmg_artifacts.py --variant no-license` 单独检查实包。省略 `--variant` 时默认检查双变体，并比较两包的稳定 App 代码和核心 Runtime。

单跑 `--strict-current-source --variant=no-license` 的 staging 审计仍只提供暂存区证据。下列清单中的人工安装、启动和退出检查仍须单独记录。

打包完成后至少确认：

- `hdiutil verify` 通过；
- DMG 可只读挂载；
- 镜像内 `Applications` 是指向 `/Applications` 的符号链接，App 可拖动安装；
- `.app`、Runtime backend、前端和两座只读数据库存在；
- 包内数据库 SHA-256 与正式输入一致；
- 包内用户库业务表为空；
- Runtime 实际启动、health、核心页面和搜索通过；
- App 退出后 backend / MCP Sidecar 进程清理；
- 真实用户库、Keychain 和正式数据库未被测试写入；
- DMG 文件名、大小、版本、SHA-256 和签名状态已记录。

当前包是 ad-hoc signing、未 notarize 的内测包。其他 Mac 首次打开或 App
Translocation 变化后可能再次要求手工允许。正式分发仍需另行实现和验收 Developer ID、
notarization 与 stapling；不得用当前脚本产物冒充正式包。

下一次出包应从同一当前源码重建所选变体的 staging。安装后使用固定本机端口 `28775` 验证启动、完全退出、重新打开、握手失败不登记、正常调用与 `TOOL_CALL` 审计。另用隔离测试数据验证 Issue 回访、导出与旧库可读。Web 和包内服务脚本的通过记录只覆盖相应入口。

## 6. 用户数据与升级

两个平台的安装包都只带空用户库模板。首次启动时，只有目标数据目录不存在用户库才创建新库。

升级时：

- 程序 Runtime 可以更新；
- 正式只读数据库可以随新版本替换；
- 已存在的用户数据库必须保留；
- MCP 控制状态、历史资料和用户选择的数据目录不得被静默删除。
- 卸载默认不得删除用户选择的 `SAPDWiki` 数据目录。

任何需要迁移真实用户库 schema 的版本，都必须单独提供备份、dry-run、迁移和恢复证据，不能借打包流程静默执行。

## 7. 完成反馈必须包含

每次打包完成后向用户报告：

- 平台、版本和变体；
- 源码状态和正式数据输入路径；
- Windows ZIP 的文件名、绝对路径、大小、生成时本地时区和完整性结果；
- macOS DMG 的文件名、位置、大小、SHA-256 和签名 / notarization 状态；
- 尚需人工完成的 Windows 10 / 11 或 macOS 实包 UAT；
- 真实用户库是否保持不变。

Windows 不要求独立 hash、SHA 或签名门禁，也不上传完整 ZIP 或正式数据。

## 8. 相关入口

- [Windows 旧版安装器迁移记录](../05-archive/delivery-retired-2026-12/windows-github-installer-migration-plan-2026-07-27.md)　仅供追溯
- macOS App 具体命令：`../../apps/macos/SAPDWiki/README.md`
- macOS DMG / Web 一致性：`mac-dmg-browser-parity-contract.md`
- 发布验收矩阵：`release-acceptance-matrix-0.1.md`
- 私有 Windows UAT 模板：私有交付仓 `windows-uat-evidence.template.json`
