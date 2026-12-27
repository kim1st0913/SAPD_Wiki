# 0.5.0 成熟度本地持久化与升级

Web 和桌面后端可显式挂载一个独立的成熟度工作区。未配置时沿用浏览器原有保存方式。即使磁盘上已有成熟度目录，也不会自动挂载、扫描浏览器或改写旧项目。切换模式需要重启服务并重新打开页面。使用中的笔记、收藏和基础知识库仍由原来的组件管理。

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

## 明确启用和关闭

Web 可在正常 `serve` 入口加 `--maturity-store-dir`。示例隔离其他用户状态，使用独立知识包副本和非 5173 的本地端口。需要测试新库时，把 `STORE` 设为 `$D/store`。

```bash
STORE="$D/imported"
PYTHONPATH="$PWD/src" "$PY" -m sapd_wiki.cli serve \
  --host 127.0.0.1 --port 18493 --ephemeral-user-state \
  --base-db "$PWD/data/database/sapd_wiki.sqlite3" \
  --content-asset-db "$PWD/data/database/sapd_content_assets.sqlite3" \
  --import-dir "$D/import" --app-data-root "$D" --maturity-store-dir "$STORE"
```

`--ephemeral-user-state` 只让其余用户态和下载副本保持临时，服务停用后这些临时文件会清理。正式工作区中发布的报告原件仍可重开。持久化入口与两个旧测试环境变量互斥，稳定预览端口不接受此参数。

桌面后端在已准备好的独立运行目录上使用相同的参数。下列 `BUNDLE` 需由测试方指定，目录内有完整的运行时副本。沿用现有启动检查时，后端会在这个副本中初始化普通用户库并记录日志。不要对真实安装目录运行测试。

```bash
"$PY" scripts/run_local_server.py --bundle-root "$BUNDLE" --check-only --maturity-store-dir "$STORE"
"$PY" scripts/run_local_server.py --bundle-root "$BUNDLE" --no-browser --maturity-store-dir "$STORE"
```

桌面另支持 `config/app-config.json` 的严格布尔项 `maturity_persistence_enabled`。设为 `true` 时只选择事先准备的 `<bundle-root>/data/user/maturity`。设为 `false` 时拒绝同时传入路径。配置与命令行指定不同目录时拒绝启动。配置项省略时，仅显式参数生效。启动失败时保留现场，核对目录、版本与回退状态，不能静默切换到其他库。关闭时去掉启动参数，并删除启用项或设为 `false`。切换不会删除本地工作区，也不向浏览器回写。

## 页面、接口与复验

- 进入 `/workbench/maturity`，项目列表标题旁显示“本地保存”和工作区短标识。`GET /api/v1/maturity/workspace` 返回 `persistence=local_sqlite`、`storageVersion=2` 和完整 `workspaceId`。项目命令和评分、报告读写使用本次响应的 `workspaceId`。已有项目还需匹配项目 ID、修订和绑定。切换或恢复后，旧页面的写入会被拒绝。
- 保存后未收到回执时，在当前页重试。页面先用同一请求号和原内容取回回执，再用已确认的新修订提交后续编辑。服务端明确拒绝后重试或另开向导时使用新号。未确认的请求只留在当前页内存，关闭或刷新页面后先核对项目列表和已保存内容。
- 同一向导中，保存草稿后未收到回执，改按确认创建时会先找回原草稿，再用原项目标识与修订建项。反过来，已创建项目不会另存一份草稿。用不同的文件、模板来源或确认内容重新操作时，页面发送新选择，服务端仍会核对当前修订。
- 成功回执只确认提交时的内容。提交后继续填写的建项草稿、项目信息或 L2 批量设置会保留在编辑器中，需核对后再保存。离开有未提交设置的 L2 时，可以留在原处、放弃该能力的草稿或保存后继续。窗口关闭或刷新时，页面会对未保存输入请求浏览器提示。提示是否显示由浏览器决定，页面内存不能用于崩溃恢复。
- 用两个窗口打开同一工作区、同一项目。第一个窗口提交后，第二个窗口仍按旧修订提交时，服务端返回 `code=revision_conflict` 和 `conflict` 中的项目标识、最新修订及删除状态。旧窗口停止覆盖，页头显示未保存。先复制需要的内容，再点“载入新版”。页面核对工作区与修订后要求确认，取消仍保留输入。若另一窗口在冲突后又删除了项目，只有同项目更新的 `deletedProjectRevisions` 记录才能补证删除。列表缺项不能作为删除凭证。确认后只清理本项目，其他项目未提交的草稿保留。
- 评分检查按分组总数展示全部评估点。用 185 项空白项目检查第 80、81 和末项，逐项返回评分并核对目标维度和键盘焦点。评分文件的预览须与确认时的项目、修订、绑定及文件内容一致。来源未核实时仍须单独确认。评分表继续沿用 10,000 行、26 列的上限，按有值单元格和合并范围判断，忽略只设格式的空白尾行与尾列。公式或错误值须改为实际内容，以等号开头的纯文本可保留。单个字段超过 32,767 个字符或存在无法写入的字符时，导出会提示位置，避免截断。
- 从自定义模板新建项目，核对来源模板版本和项目独立快照。保存单维评分，停服并用原参数重启，检查项目、评分与绑定。旧样本 `legacy-171` 先核对保留的 90 项，再确认续评，检查第 91 项。缺快照或锁定结果来历不符时只保留原件和原因，Dashboard 不显示其等级或计入可用结论。
- 固定示例只读，试用另建临时副本。完成评估后，客户报告四段未齐只能导出草稿。补齐后预览确认，核对历史版次、HTML 和 Markdown。桌面导出使用既有下载目录，重名另存。归档后禁止原位解锁、删除或改写，复评另建空白项目并保留前次修订引用。模板停用与恢复沿用原有新修订机制。

## 中断、备份与恢复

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
"$PY" tests/test_maturity_store.py -v
"$PY" tests/test_maturity_upgrade.py -v
node tests/maturity_store_frontend.mjs
node scripts/audit_maturity_p2_regressions.mjs
node scripts/audit_maturity_l2_capability_batch_runtime.mjs
"$PY" scripts/audit_maturity_xlsx_exchange_contract.py
"$PY" scripts/audit_maturity_isolated_workspace.py
```

本组在 POSIX 子进程用系统文件大小限制触发真实写盘失败，核对已备份但未发布的状态，再移走来源，验证两次恢复和回退副本字节。另在迁入、备份、恢复和回退的目录更名完成后强制退出子进程，核对来源字节、目标状态和后续恢复。测试覆盖合成 SQLite、Node 工作台及桌面后端源码的 `--check-only`。桌面源码测试采用合成清单与最小数据库，独立于安装包、WKWebView、Windows 运行时、真实用户升级和断电恢复验收。
