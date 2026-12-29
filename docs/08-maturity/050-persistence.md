# 0.5.0 成熟度本地持久化与升级

常规 Web 服务和桌面应用默认将项目、评分和报告保存在独立的“本机工作区”。首次启动仅在默认目录不存在时创建空工作区。目录已存在时须核验通过才能打开。遇到未完成的初始化、已回退的目录或损坏的文件时保留现场，按下文恢复。笔记、收藏和基础知识库仍由原来的组件管理。

## 查找旧项目

进入成熟度评估首页，展开“保存方式”。本机模式只检查当前浏览器、当前地址下是否存在旧版记录。看到“旧项目未迁入”时，可以点击“下载旧版副本”，单独保存原始 JSON。此操作不会改写原件，也不会把旧项目加入当前工作区。迁入需核对副本并确认另建工作区，操作步骤见下文。

如需查看或继续编辑旧项目，先保存正在进行的工作。macOS 应用在“系统设置”中勾选“使用兼容模式查看旧项目”，重新启动应用。Web 端用兼容模式重启服务，在原浏览器打开原地址，协议、主机和端口都须相同。首页应显示“兼容模式 · 当前浏览器”。仅打开、查看和退出时，后台试算、报告恢复和示例换版均不改写旧项目原件。主动编辑仍保存到旧版记录。清理浏览器数据前请下载副本。

返回本机工作区时，取消勾选并重启应用，或将 Web 服务恢复为默认模式再重新打开页面。切换模式不会合并或删除两边的项目。

## 准备独立副本

以下步骤面向合成项目和独立副本。先停服，保存原件及其独立备份。全程使用物理绝对路径，目标的父目录必须已存在，目标目录应当是新的。拒绝相对路径、路径跳转、软链接、文件硬链接、工作区内嵌和未知目录内容。POSIX 目标目录须归当前用户且不可由组或其他用户写入。示例使用 macOS 临时路径和支持 SQLite `deserialize` 的项目 Python。

## 选择建库或迁入

```bash
PY="$PWD/.venv-local-mcp-web/bin/python"
CLI="$PWD/scripts/maturity_store.py"
D="$(mktemp -d /private/tmp/sapd-local.XXXXXXXX)"
unset SAPD_MATURITY_WORKSPACE_DIR SAPD_MATURITY_CANDIDATE_DIR
"$PY" "$CLI" init --target "$D/store"
"$PY" "$CLI" verify --target "$D/store"
```

新工作区可以立即使用。已有旧项目时，直接迁入另一个新目录。下面的命令从合成的旧库开始。先查看预检结果中的来源格式、项目、修订数以及只读原因 `holds`，确认后再执行升级。

```bash
"$PY" scripts/audit_maturity_legacy_continuation.py --fixture-dir "$D/old"
"$PY" "$CLI" preflight --source "$D/old" > "$D/checked.json"
cat "$D/checked.json"
HASH="$("$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["sourceHash"])' "$D/checked.json")"
"$PY" "$CLI" upgrade --source "$D/old" --target "$D/imported" --expect "$HASH"
"$PY" "$CLI" verify --target "$D/imported" --expect "$HASH"
```

| 来源 | 选择和处理 |
|---|---|
| 旧版 SQLite | 选择含 `maturity-test-v1.sqlite3` 和已登记报告组的停服副本目录。保留旧版本、评分、请求回执、模板和报告。原版依据完整的在评项目仍须显式预览及确认续评 |
| 旧浏览器 2.1 | 选择单个 JSON 文件，内容为 `sapd-wiki-maturity-controlled-demo-v2.1` 的原值。只读保留项目原件，保留删除标记和独立模板库的原始备份，不把已删除记录或固定示例作为可写项目迁入 |
| 第三批演练候选 | 选择[完整演练目录](050-storage-rehearsal.md)，包括其原始备份和未回退的候选。限原受支持的 POSIX 临时环境。预检指纹覆盖候选后来新增的修订和报告，不能沿用当初旧库的指纹 |
| 正式工作区 | 只用下文的 `backup` 和 `restore`。单个数据库文件、正在使用的工作区、已回退的演练和来源不明的目录不能作为升级输入 |

来源指纹核对相对文件名与原始字节。它能识别预检后的内容变化，不能证明提供人身份。迁入和备份按每份 SQLite 或浏览器文件集最多 512 MiB 检查，操作时需预留内存和磁盘空间。跨系统移动时须完整保存源文件字节。文件组缺失、项目与报告归属不符、未知结构、非离线日志或结构完整性失败时停止。工具输出 JSON，成功返回 `ok=true`，失败返回 `ok=false` 及非零退出码。

## 运行参数与隔离验证

Web 入口为 `serve`。常规服务省略模式参数或使用 `--maturity-mode local` 时，标准用户库 `sapd_wiki_user.sqlite3` 对应同级 `maturity` 目录。自定义 `--user-db` 文件名对应同级 `maturity-<摘要>`，摘要取文件名系统编码字节的 SHA-256 前 24 个十六进制字符。同目录中不同名称的用户库默认互相隔离。需要两个服务共用同一工作区时，显式传入同一 `--maturity-store-dir` 绝对路径。指定目录须已初始化并核验通过。

`--maturity-mode compat` 使用旧浏览器记录，与指定工作区路径和演练环境变量互斥。稳定预览端口 5173 继续沿用兼容模式，禁止挂载新版工作区、演练目录或临时用户态。临时服务 `--ephemeral-user-state` 默认不挂载新版工作区，需要时只能指定已核验的独立目录。两个演练入口 `SAPD_MATURITY_WORKSPACE_DIR` 和 `SAPD_MATURITY_CANDIDATE_DIR` 均不得与本机工作区混用。

Web 启动时先以只读方式核对已有普通用户库，工作区或普通用户库核验失败时均不改写普通用户库。首次使用时才初始化不存在的普通用户库或没有遗留事务文件的零字节文件。已有 0.3 库需保留 `user_meta`、`user_favorites`、`user_notes`、`user_change_logs` 和 `user_schema_migrations` 的核心字段，含已有批注的状态、页面、锚点、对象和标签字段。工作台等扩展表和可选的 `context_json` 不影响核心功能启动。Web 不自动创建这些扩展结构。已有 0.2 库先按[正式迁移流程](../06-implementation/user-database-governance-and-stable-key-design.md)备份并确认升级。版本缺失、未知、必要结构不全或运行中更换文件时，先核对原件，确认库和版本后再重启。

下面的示例隔离其他用户状态，使用独立知识包副本和非 5173 的本地端口。需要测试新库时，把 `STORE` 设为 `$D/store`。

```bash
STORE="$D/imported"
PYTHONPATH="$PWD/src" "$PY" -m sapd_wiki.cli serve \
  --host 127.0.0.1 --port 18493 --ephemeral-user-state \
  --base-db "$PWD/data/database/sapd_wiki.sqlite3" \
  --content-asset-db "$PWD/data/database/sapd_content_assets.sqlite3" \
  --import-dir "$D/import" --app-data-root "$D" --maturity-store-dir "$STORE"
```

`--ephemeral-user-state` 只让其余用户态和下载副本保持临时，服务停用后这些临时文件会清理。正式工作区中发布的报告原件仍可重开。

桌面后端在已准备好的独立运行目录上使用相同的参数。下列 `BUNDLE` 需由测试方指定，目录内有完整的运行时副本。沿用现有启动检查时，后端会在这个副本中初始化普通用户库并记录日志。不要对真实安装目录运行测试。

```bash
"$PY" scripts/run_local_server.py --bundle-root "$BUNDLE" --check-only --maturity-store-dir "$STORE"
"$PY" scripts/run_local_server.py --bundle-root "$BUNDLE" --no-browser --maturity-store-dir "$STORE"
```

桌面后端默认目录为 `<bundle-root>/data/user/maturity`。仅运行 `--check-only` 时，不创建成熟度工作区。缺省目录尚未建立时返回 `pending_initialization`，核验成功返回 `local_sqlite`。兼容模式可由应用设置选择，桌面命令行也可用 `--maturity-compatibility` 临时启动。已有部署的 `maturity_persistence_enabled` 配置保留严格布尔语义，显式 `true` 要求默认目录已初始化，`false` 使用兼容模式。用户无需修改应用包及运行目录内的文件。

## 页面、接口与复验

- 进入 `/workbench/maturity`，项目与模板页均显示当前保存方式。工作区标识仅用于接口核对。`GET /api/v1/maturity/workspace` 返回 `persistence=local_sqlite`、`storageVersion=2` 和完整 `workspaceId`。项目命令和评分、报告读写使用本次响应的 `workspaceId`。已有项目还需匹配项目 ID、修订和绑定。切换或恢复后，旧页面的写入会被拒绝。
- 保存后未收到回执时，在当前页重试。页面先用同一请求号和原内容取回回执，再用已确认的新修订提交后续编辑。服务端明确拒绝后重试或另开向导时使用新号。未确认的请求只留在当前页内存，关闭或刷新页面后先核对项目列表和已保存内容。
- 同一向导中，保存草稿后未收到回执，改按确认创建时会先找回原草稿，再用原项目标识与修订建项。反过来，已创建项目不会另存一份草稿。用不同的文件、模板来源或确认内容重新操作时，页面发送新选择，服务端仍会核对当前修订。
- 成功回执只确认提交时的内容。提交后继续填写的建项草稿、项目信息或 L2 批量设置会保留在编辑器中，需核对后再保存。离开有未提交设置的 L2 时，可以留在原处、放弃该能力的草稿或保存后继续。窗口关闭或刷新时，页面会对未保存输入请求浏览器提示。提示是否显示由浏览器决定，页面内存不能用于崩溃恢复。
- 用两个窗口打开同一工作区、同一项目。第一个窗口提交后，第二个窗口仍按旧修订提交时，服务端返回 `code=revision_conflict` 和 `conflict` 中的项目标识、最新修订及删除状态。旧窗口停止覆盖，页头显示未保存。先复制需要的内容，再点“载入新版”。页面核对工作区与修订后要求确认，取消仍保留输入。若另一窗口在冲突后又删除了项目，只有同项目更新的 `deletedProjectRevisions` 记录才能补证删除。列表缺项不能作为删除凭证。确认后只清理本项目，其他项目未提交的草稿保留。
- 评分检查按分组总数展示全部评估点。用 185 项空白项目检查第 80、81 和末项，逐项返回评分并核对目标维度和键盘焦点。评分文件的预览须与确认时的项目、修订、绑定及文件内容一致。来源未核实时仍须单独确认。评分表继续沿用 10,000 行、26 列的上限，按有值单元格和合并范围判断，忽略只设格式的空白尾行与尾列。公式或错误值须改为实际内容，以等号开头的纯文本可保留。单个字段超过 32,767 个字符或存在无法写入的字符时，导出会提示位置，避免截断。
- 建项向导选好自定义来源后，保存第 3 步草稿。另窗停用后恢复同名模板，重新载入项目列表并续办旧草稿。页面应保留客户与项目信息，回到第 2 步要求重新选取。来源不变的草稿可直接回到原步骤。仅填证据、仅填目标或先录入再清空的评估都要保留原绑定，更换结构请另建项目。
- 从自定义模板新建项目，核对来源模板版本和项目独立快照。保存单维评分，停服并用原参数重启，检查项目、评分与绑定。旧样本 `legacy-171` 先核对保留的 90 项，再确认续评，检查第 91 项。缺快照或锁定结果来历不符时只保留原件和原因，Dashboard 不显示其等级或计入可用结论。
- 固定示例只读，试用另建临时副本。完成评估后，客户报告四段未齐只能导出草稿。补齐后预览确认，核对历史版次、HTML 和 Markdown。桌面导出使用既有下载目录，重名另存。归档后禁止原位解锁、删除或改写，复评另建空白项目并保留前次修订引用。模板停用与恢复沿用原有新修订机制。
- 安装后可在合成工作区验证解锁重导。先生成第 1 版报告并保存一份 HTML，确认解锁后下载评分表。把一项的现状四维都改为 L2、目标四维都改为 L3，预览变更并确认。重启后重新下载，应只改这一项，历史第 1 版 HTML 应与原件一致。
- 比较已完成的复评时，同时核对客户、原始评分与锁定结果、评估范围和判据。前次共 171 项全部适用、本次共 185 项且 14 项不适用时，两次虽同为 171 项适用，仍须分别列出两次范围。仅口径一致的能力可列变化，总体差值留空。客户不同、原始依据缺失或结果已失效时不推断差值。

## 中断、备份与恢复

正式报告预览期间若继续改文字，请重新预览。确认出具后若未收到回执，在原页面点“核对上次出具回执”。系统重发已确认的同一请求，取回版次后再保存后续输入。新输入不进入刚才的正式版。未核对前，仍在本页的文字应另存备份。

报告文件写出前中断，可按原内容重试。文件已发布而回执尚未登记时，重开工作区会核对 HTML、Markdown 和 JSON 三份原件，换行也须一致。期间评估依据或客户报告内容已变更时，核实过的旧版只进历史。权限不足先检查原目录和文件的读写权限，文件缺失或内容有变化时请找回对应版次的原件。原件无法找回时，从已核验备份恢复到独立目录。

工作区根有 `store.lock`、`source/receipt.json`、原始备份 `source/original`、按需保留的 `source/snapshot`、`live/maturity-v2.sqlite3` 和 `published/receipt.json`。发布前检查应用标识、结构版本、来源、工作区身份、历史修订及登记报告。中断时不自动删除 `.partial-*` 或未发布的报告暂存目录。原件备份尚未完成时用原指纹和原件重跑相同命令。已有 `source` 后可脱离原件恢复。已发布工作区丢失 `live` 时拒绝重建，改用独立备份。

```bash
"$PY" "$CLI" resume --target "$STORE" --expect "$HASH"
"$PY" "$CLI" verify --target "$STORE" --expect "$HASH"
"$PY" "$CLI" backup --target "$STORE" --output "$D/archive" > "$D/saved.json"
cat "$D/saved.json"
SAVED="$("$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["sourceHash"])' "$D/saved.json")"
"$PY" "$CLI" restore --source "$D/archive" --target "$D/restored" --expect "$SAVED"
"$PY" "$CLI" verify --target "$D/restored" --expect "$SAVED"
```

示例的 `HASH` 对应 `$D/imported`，空库改用 `init` 回执中的指纹。备份封存当前修订及已发布报告。恢复后选择新的 `$D/restored`，保留原项目 ID 和绑定，同时分配新的工作区标识。重复升级和恢复只核对同源已发布目标，不重放旧数据。恢复后的核验同时对照本次备份中的历史修订、请求回执、模板、导出登记及已发布报告，覆盖最初迁入以后新增的工作。

若备份目录已落盘但进程在返回回执前退出，先运行 `"$PY" "$CLI" preflight --source "$D/archive"` 核对备份内容和 `sourceHash`。确认来源后用这个指纹恢复到新目录。若迁入或恢复在写出 `source` 后中断，可用原指纹执行 `resume`，再执行 `verify`。若回退目录已写出，原工作区不能继续挂载，先核对回退副本和仍保留的新增工作。

若决定回到迁入之前，停服后单独执行 `"$PY" "$CLI" rollback --target "$STORE" --expect "$HASH"`。回退将原始副本另存到 `rollback/original`，有候选或正式快照时同时保留 `rollback/snapshot`。服务不再挂载该工作区。不要直接挂载内部备份目录。旧版继续使用独立的原始副本，浏览器原值由原有环境保留。回退后 `live` 及新增工作仍保留，可用 `backup` 另行备份并 `restore` 到新目录。验证完毕后只回收本轮的合成测试目录。

## 定向测试

```bash
"$PY" tests/test_web_user_schema.py -v
"$PY" tests/test_maturity_store.py -v
"$PY" tests/test_maturity_upgrade.py -v
node tests/maturity_store_frontend.mjs
node scripts/audit_maturity_p2_regressions.mjs
node scripts/audit_maturity_l2_capability_batch_runtime.mjs
"$PY" scripts/audit_maturity_xlsx_exchange_contract.py
"$PY" scripts/audit_maturity_isolated_workspace.py
```

本组在 POSIX 子进程用系统文件大小限制触发真实写盘失败，核对已备份但未发布的状态，再移走来源，验证两次恢复和回退副本字节。另在迁入、备份、恢复和回退的目录更名完成后强制退出子进程，核对来源字节、目标状态和后续恢复。测试覆盖合成 SQLite、Node 工作台及桌面后端源码的 `--check-only`。桌面源码测试采用合成清单与最小数据库，独立于安装包、WKWebView、Windows 运行时、真实用户升级和断电恢复验收。
