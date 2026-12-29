# SAPD Wiki macOS App

本目录是 SAPD Wiki 的 macOS App / DMG 支线，不并入当前前端数据治理主线。

## 目标

- 用 SwiftPM 构建一个原生 macOS `.app` 壳。
- App 启动现有 `SAPD-Wiki-Backend` 本地服务。
- App 用 `WKWebView` 打开 `127.0.0.1` 本地页面。
- 首次启动要求用户选择父级保存位置，并在 `<所选父级保存位置>/SAPDWiki` 下分开创建用户导入区 `import`、用户导出区 `export` 和系统运行区 `Runtime`。
- `.app` 包内携带干净的 `sapd_wiki_user.sqlite3` 空库模板；仅当所选保存位置下缺少用户库时，wrapper 才从包内模板创建新用户库。已有用户库默认复用，不因 Runtime 指纹变化被覆盖。

## 窗口和键盘

主窗口按屏幕可见范围安放，初始内容区为 1440 × 920 点，通常最小为 960 × 700 点。可见空间不足时优先保留标题栏和工具栏。关闭或退出前记录普通窗口位置，重开时优先恢复原屏幕，外接显示器断开后回到可见屏幕。普通窗口关闭或按 ⌘W 会隐藏应用。若处于全屏，先退出全屏，成功后才隐藏。转场期间重复关闭只处理一次，点击 Dock 图标或按 ⌘0 可取消待执行的关闭。全屏切换失败时保留窗口。⌘M 最小化，⌃⌘F 切换全屏。

页面使用系统字体和前端共享的自适应布局。WKWebView 保持 100% 页面缩放，Web 和桌面按同一可用宽度切换紧凑、普通和宽屏布局。⌘K、Tab、回车和 Esc 由当前页面处理。编辑菜单把撤销、重做、剪切、拷贝、粘贴和全选交给当前焦点所在的原生控件或 WebKit。原生网页对话框只接收当前本地服务同源主框架的请求，取消、Esc、关窗都不会自动确认。

仅隐藏窗口会保留当前网页和本机服务。未提交的输入仍在当前页面中，退出应用前请另行保存。页面进程异常中断时，应用会提示可能丢失未保存的输入，不自动刷新或重发操作。选择“稍后处理”可保留现状，点击刷新或“重新打开”可返回本机工作台。请先核对项目保存状态再继续编辑。

## 构建

```bash
apps/macos/SAPDWiki/script/build_and_run.sh build
```

默认会用 PyInstaller 从当前仓库源码构建目录式 `SAPD-Wiki-Backend`，入口可执行文件位于：

```text
apps/macos/SAPDWiki/.build/backend-work/backend/mac-arm64/SAPD-Wiki-Backend
```

同目录下的 `_internal/` 是 PyInstaller `onedir` 运行依赖，打包进 `.app` 后会放在 Runtime 根目录。不要只复制单个 `SAPD-Wiki-Backend` 文件，否则后端无法启动。

如果本地没有 PyInstaller 或 MCP 依赖，先准备支线专用 venv：

```bash
python3 -m venv apps/macos/SAPDWiki/.build/pyinstaller-venv
apps/macos/SAPDWiki/.build/pyinstaller-venv/bin/python -m pip install pyinstaller 'openpyxl>=3.1.0' 'cryptography==49.0.0' 'mcp[cli]==1.28.1' 'rfc8785==0.1.4' 'uvicorn==0.51.0'
```

产物：

```text
apps/macos/SAPDWiki/dist/SAPD Wiki.app
```

## 运行

```bash
apps/macos/SAPDWiki/script/build_and_run.sh
```

一般不应复用外部 backend。仅在诊断旧包时，可以显式允许外部 backend：

```bash
SAPD_WIKI_ALLOW_EXTERNAL_BACKEND=1 \
SAPD_WIKI_MAC_BACKEND="/path/to/SAPD-Wiki-Backend" \
apps/macos/SAPDWiki/script/build_and_run.sh
```

## 制作并检查 0.5.0 内测镜像

本次仅制作 `no-license` 版。制作过程不启动应用。请在仓库根目录使用同一个新建的 UTC 时间戳。临时镜像目录应位于仓库外，已有同名镜像会阻止制作。

```bash
export SAPD_WIKI_APP_VERSION=0.5.0
export SAPD_WIKI_DMG_VARIANT=no-license
export SAPD_WIKI_BUILD_STAMP="$(date -u +%Y%m%d-%H%M%SZ)"
export PYTHON_BIN="$PWD/apps/macos/SAPDWiki/.build/pyinstaller-venv/bin/python"
SAPD_WIKI_ALLOW_EXTERNAL_BACKEND=0 SAPD_WIKI_REBUILD_BACKEND=1 apps/macos/SAPDWiki/script/package_dmg.sh &&
  "$PYTHON_BIN" scripts/verify_mac_dmg_artifacts.py --variant no-license
```

默认输出到 `apps/macos/SAPDWiki/dist/releases/0.5.0/no-license/SAPD-Wiki-0.5.0-no-license-<timestamp>-mac-arm64.dmg`。校验器沿用制作时的 `SAPD_WIKI_RELEASES_DIR` 或 `SAPD_WIKI_DIST_DIR`。它只读挂载镜像，在临时副本核对启动和本机接口，不打开已安装的应用。安装时把 `SAPD Wiki.app` 拖到镜像内的 `Applications`，推出镜像后从“应用程序”启动。

本版不读取开发机报告目录。不要设置 `SAPD_WIKI_MATURITY_REPORT_SEED` 或 `SAPD_WIKI_MATURITY_REPORT_SEED_ARTIFACT`。打包时以交付版固定示例和本版算法生成报告，校验时独立重算并比对全部四件。两个固定示例均只读，已完成示例有一份演示报告，进行中示例不带报告。试用时创建临时副本。

程序自带报告位于 `Runtime/app/maturity-reports`。镜像中的 `Runtime/data/user` 仅含空库模板。用户首次安装且报告目录不存在时，应用会复制示例报告。升级保留已有报告目录，固定示例按本版评分读取程序自带报告。0.4.2 自带报告采用旧算法，不能替代本版示例。

## 内测分发与 Gatekeeper

当前默认是 ad-hoc 签名、未 notarize 的内测包。通过微信、浏览器或网盘分发到其他 Mac 后，首次打开外层 `SAPD Wiki.app` 仍可能出现“Apple 无法验证”的系统提示，需要在 `系统设置 -> 隐私与安全性` 中允许打开。

App 首次启动会要求设置父级保存位置，并在该位置下创建统一的 `SAPDWiki` 工作目录：

```text
SAPDWiki/
├── import/
│   ├── maturity-templates/
│   └── maturity-scores/
├── export/
│   ├── maturity-reports/
│   ├── maturity-scores/
│   ├── maturity-templates/
│   ├── issues/
│   └── diagnostics/
└── Runtime/
    └── data/user/
        ├── sapd_wiki_user.sqlite3
        ├── maturity/  （默认首次正常启动时初始化）
        └── maturity-reports/<projectId>/artifacts/<artifactId>/
```

- `import` 是默认文件选择入口，模板和评分文件仍可从任意本地目录选择，App 不移动或覆盖源文件。
- `export` 是用户交付文件目录；报告、评分表、模板、Issue 和诊断包按类别保存。
- `Runtime` 是系统内部目录，用于数据库、报告历史和日志；正常操作不要求用户进入该目录。
- “系统设置”可分别查看或更改本地工作目录、默认导入文件夹和导出文件夹，并可在 Finder 中打开对应位置。
- “系统设置 > AI功能集成”管理本机 MCP Sidecar、固定连接地址和只读工具状态。MCP 控制状态保存在 `Runtime/data/mcp`，不写入用户 SQLite。

为避免内置后端 `SAPD-Wiki-Backend` 在该目录下被 Gatekeeper 再次单独拦截，wrapper 会在启动后端前清理复制后 Runtime 的 `com.apple.quarantine` 属性，跳过 `data/user`，也不跟随符号链接。打包脚本也会显式签名 Runtime 内的 Mach-O 文件，再签外层 `.app`。

如需分发给无需手动放行的测试用户，需要配置 Developer ID 证书并完成 notarization。构建时可先指定签名身份：

```bash
SAPD_WIKI_CODESIGN_IDENTITY="Developer ID Application: <Name> (<TEAMID>)" \
apps/macos/SAPDWiki/script/package_dmg.sh
```

## 成熟度本地保存与兼容查看

0.5.0 候选在 macOS 上默认使用所选保存位置的 `Runtime/data/user/maturity`。首次正常启动时，后端只在该目录从未建立时创建空工作区。已有目录必须通过检查。空目录、版本不匹配或已回退的工作区都会停止启动，保留原件。旧项目不会迁入新工作区。

查看旧项目时，先保存当前项目。在应用菜单打开“系统设置”，勾选“使用兼容模式查看旧项目”，退出并重新打开原应用。旧项目与原应用的访问地址和端口有关。若提示正在使用备用入口，可先退出，关闭占用原入口的其他窗口再重开。选择“继续查看”时应核对项目，避免重复创建。应用不会搜索其他地址的记录。取消勾选并重启可恢复原先的工作区选择。

该偏好保存在当前应用的用户设置中，与安装包分开。排查启动时按以下顺序核对。

1. 桌面入口拒绝继承 `SAPD_MATURITY_CANDIDATE_DIR` 和 `SAPD_MATURITY_WORKSPACE_DIR`。清除演练环境后重启。开发用 Web 探针另按下节隔离。
2. 勾选兼容模式时，原生入口给本次进程传入 `--maturity-compatibility`。此时不挂载本机工作区，不改变原配置。不能同时传入 `--maturity-store-dir`。
3. 未勾选时沿用 `Runtime/config/app-config.json` 的布尔值 `maturity_persistence_enabled`。显式 `false` 继续使用兼容模式，显式 `true` 要求已有且有效的工作区。旧配置或新包明确关闭时，更新后保留关闭选择。省略字段时才按首次启动规则处理。显式指定目录只挂载已验工作区。
4. `SAPD-Wiki-Backend --bundle-root "$RUNTIME" --check-only` 只检查，不创建成熟度或用户库。工作区显示 `pending_initialization` 表示首次正常启动时才会创建。已有用户库为 0.2 时需预检、备份并经确认后走正式迁移流程。版本未知、结构不完整，或用户库丢失但仍有事务文件时停止启动。

## 更新和恢复

macOS 正式装配入口沿用 `script/build_and_run.sh` 调用的 `scripts/build_zip_bundle.py`。0.5.0 候选核对已批准的查询库、岗位审定文件、资产库和前端数据。原始海报由资产库提供，三个 `dashboard-home-demo` 文件排除在外。临时占位目录验证只覆盖装配和核验逻辑，不能代替签名、挂载或安装验收。

更新前请退出正在运行的应用，保留旧应用，另行备份完整的 SAPDWiki 和自选的导入、导出目录。回到 0.4.2 前应先另存新版期间的项目和报告，再配套恢复旧应用与升级前备份。程序副本不含用户库，不能代替个人资料备份。安装器仅暂存程序所有的组件，逐文件验证上版副本，核对新数据后再替换。应用中明确选择的上传、下载位置优先。早期仅写在旧配置里的自定义目录在升级时继承。已存在的用户库、成熟度工作区、报告和本机集成状态不随程序文件交换。

成功后，上版程序文件和校验记录保存在 `Runtime` 同级的 `.sapd-runtime-previous-*`。替换期间失败则自动复原。若应用中断，下次启动会先核对 `.sapd-runtime-pending` 中的前版副本，再恢复原组件。已恢复的事务保留在 `.sapd-runtime-recovered-*`。内容不匹配时保留现场并停止启动。不要手动抹除待处理目录或用程序备份覆盖用户库。程序切换完成后若后端拒绝既有工作区，应核查 `Runtime/logs/runtime.log`，按数据备份流程另行恢复。

## 数据篮与工作区导出

完成的任务把文件保存到当时选择的下载目录。再次下载时，服务核对任务、文件名、原目录身份和文件内容。切换到另一个下载目录后，即使有同名文件也不会发送。需要原件时，切回原目录并重启，或在原目录直接查看。旧版未绑定目录的任务只允许从原先的默认位置 `Runtime/data/exports` 下载。若原件损坏、移走或为链接，重新导出前请先核对原目录。

## 隔离桌面验收

在仓库根目录执行以下命令。第一条在合成目录运行无界面安装器和窗口规则测试。第二条仅编译临时宿主，每次生成独立的 bundle ID 和二进制路径，不启动应用或服务。

```bash
python3 -B -m unittest tests.test_macos_desktop_workspace tests.test_macos_runtime_integrity
python3 -B apps/macos/SAPDWiki/script/desktop_acceptance.py --prepare
```

获准运行本地验收后，从仓库根目录启动下列隔离服务。先把 `--prepare` 输出的二进制路径和标识赋给 `binary` 和 `bundleId`，并将 `PORT` 和 `MCP_PORT` 设为两个不同的空闲高位端口，避开 5173、日常 MCP 和其他在用端口。以下变量在同一个终端使用。首次运行创建目录，重启时复用 `D`，保留原有测试库。

```bash
D=$(mktemp -d /private/tmp/sapd-desktop.XXXXXXXX)
W="$D/SAPDWiki"
mkdir -p "$D/home" "$D/tmp" "$D/mcp" "$W/Runtime/data/user" "$W/import" "$W/export"
URL="http://127.0.0.1:${PORT:?}/"
PY="$PWD/.venv-local-mcp-web/bin/python"
UI="$PWD/frontend/capability-browser"
env -i PATH=/usr/bin:/bin:/usr/sbin:/sbin LANG=en_US.UTF-8 SAPD_MATURITY_WORKSPACE_DIR="$D/maturity" \
  HOME="$D/home" CFFIXED_USER_HOME="$D/home" TMPDIR="$D/tmp" PYTHONPATH="$PWD/src" \
  "$PY" -B -m sapd_wiki.cli serve --host 127.0.0.1 --port "$PORT" \
  --runtime-label desktop-acceptance --user-db "$W/Runtime/data/user/isolated.sqlite3" \
  --base-db "$PWD/data/database/sapd_wiki.sqlite3" \
  --content-asset-db "$PWD/data/database/sapd_content_assets.sqlite3" \
  --static-dir "$UI" --data-root "$UI/public/data" --app-data-root "$W" \
  --import-dir "$W/import" --export-dir "$W/export" \
  --mcp-runtime-root "$D/mcp" --mcp-port "${MCP_PORT:?}" --mcp-python "$PY" >"$D/server.log" 2>&1 &
serverPid=$!
```

确认 `server.log` 显示本次服务已启动并核对端口。验收目录须为本人持有、权限为 0700 的物理目录。默认使用独立的成熟度测试工作区。要测成熟度正式持久化流程，按该模块的流程单独准备临时库，删去上述服务命令中的 `SAPD_MATURITY_WORKSPACE_DIR="$D/maturity"`，再追加 `--maturity-store-dir "$W/Runtime/data/user/maturity"`。不继承日常库配置。

```bash
HOME="$D/home" CFFIXED_USER_HOME="$D/home" TMPDIR="$D/tmp" "$binary" --url "$URL" --session "$D" &
probePid=$!
# 等待本次 ready.json 生成后执行
python3 -B apps/macos/SAPDWiki/script/desktop_acceptance.py --check-session "$D" \
  --url "$URL" --bundle-id "$bundleId"
```

`--check-session` 先核对本次宿主回执、进程、地址、运行标签及应用、导入、导出和持久化用户库路径。可在后面加 `--issue "$issueId" "$route" "$targetRef"`，按保存时的三个值检查重启后记录唯一且目标一致。它只读取隔离服务，不输出会话令牌或批注正文。仍须在页面核对实际选中行与可视位置。

读取 `ready.json` 校验进程和 bundle ID。逐条原子写入 `command.json`，每条都使用新的整数 `id` 和 `action`，等待同一 `id` 的 `response.json`。`state` 可查窗口、缩放和焦点，`resize` 接受 `width`、`height`，`position` 接受 `x`、`y`，`key` 接受 `key` 与 `modifiers` 数组。`snapshot` 保存 WebKit 页面截图。窗口动作包括 `minimize`、`close`、`show`、`fullScreen` 和 `reopen`。使用 `windowState` 可独立查询当前全屏、转场、待关闭和活动空间状态，无需等待网页响应。`requestClose` 直接调用关窗委托，`toggleAndRequestClose`、`closeAndReopen` 复验同一轮中的转场与取消。它们不能替代正常关窗和键盘操作。`interruptWebContent` 仅模拟页面进程结束回调，`respondRecovery` 的 `accept` 决定是否确认重开。不得据此声称实际崩溃时能恢复未保存输入。

无需启动应用的窗口状态测试可从仓库根目录运行。

```bash
mac=apps/macos/SAPDWiki
mkdir -p "$mac/.build"
swiftc -swift-version 6 "$mac/Sources/SAPDWiki/DesktopWorkspace.swift" "$mac/script/WindowLifecycleTests.swift" -o "$mac/.build/window-lifecycle-tests" &&
  "$mac/.build/window-lifecycle-tests"
```

`eval` 的 `script` 仅供隔离页测试。触发原生对话框时先用 `setTimeout` 延迟动作并让脚本返回。弹窗期间使用 `sheet` 查看状态，`respond` 读取布尔值 `accept` 和可选的 `value`，也可用 `key` 发送原生 Enter 或 Escape。验完发送 `quit`，确认进程退出并停止独立后端。跨次验证窗口恢复要复用同一宿主和会话目录，启动前移走上一轮控制文件。

建议按下列次序复验业务路径。

1. 在 1440×900 窗口打开 T-AS.IA 网络图，从全屏按钮用 Tab 进入根节点。缩至 1100×760 后焦点仍在原节点。适配全图、聚焦目录服务并按 Escape，核对标签、连线与原有几何位置。
2. 在等保三级展开全部，选中 8.1.1.10 电磁防护并新建对象 Issue。从清单详情回到原对象，等待滚动结束，核对选中行、批注目标、可视区域与返回清单后的 Issue ID。旧组号仅在有准确坐标且对象一致时命中。另在同名环境分支和 AP、DT 阶段复验，检查筛选冲突、折叠祖先和失效目标。
3. 从应用页面两次下载相同指南，使用 `download` 查看 `state` 和 `path`。成功时两份文件都在 `$W/export` 下，同名文件顺延为 ` (2)`。核对原文件未变、两份摘要一致。用临时评分表核对 XLSX 下载和预览。
4. 通过上传按钮打开系统面板，`openPanel` 核对初始目录和类型，`chooseFile` 传入 `accept: false` 验证取消及焦点。接受时指定 `accept: true` 和 `name`，仅允许 `$W/import` 下本人持有的单链接 XLSX 普通文件。临时宿主将该文件交给 WebKit 回调后关闭面板，手工点选仍需另验。正式 App 不含此测试入口。
5. 发送 `quit` 后 `wait "$probePid"`，向本次 `serverPid` 发终止信号并等待退出。保留测试库、会话目录和同一宿主，移走旧回执及控制文件后重启二者，复查窗口、Issue ID、原对象和下载文件。最后同样退出，仅清理本次临时目录。

宿主复用正式窗口、菜单和 WebKit 桥，使用非持久化网页数据和独立的应用偏好。控制接口仅编入临时宿主。测试不覆盖 DMG 安装、授权或正式打包后端启动。

## 当前边界

- 当前是本地日常测试 App，不是正式签名 / 公证版。
- 目前使用 ad-hoc signing。
- 不做自动更新。
- 不修改原始 Excel、SQLite、正式前端数据包或用户批注数据库。
- DMG 是当前 macOS 交付链路；ZIP / bundle 脚本仍作为 Runtime 构建输入和诊断入口，不作为用户交付主入口。
- 后端采用 PyInstaller `onedir`，避免 `onefile` 每次启动自解压带来的等待。
- 同一 `.app` 版本重复启动时，会复用所选保存位置下指纹一致的 Runtime，避免每次复制完整前端包、基础库和后端依赖目录。
- 新 DMG / 新 Runtime 只在目标位置缺少用户库时创建空 `user_schema_0.3` 用户库；已有用户库默认保留。若旧测试库仍是 `user_schema_0.1`，应新选保存位置或做显式迁移，不通过打包流程静默覆盖用户数据。
