# 0.5.0 成熟度存储升级演练

本轮给 [0.4.3 隔离工作区](043-isolated-workspace-acceptance.md)增加独立的第二版 SQLite 候选。D1—D5、计分规则、报告版次和 U27 续评条件沿用原约定。仅用合成数据或单独准备的隔离副本。原工作区、浏览器存储、标准知识包和正式用户数据库都不接受原位改写。

## 从合成项目开始

在仓库根运行。示例使用 macOS 的物理临时目录。Linux 可把 `/private/tmp` 改为 `/tmp`。需要支持 SQLite `deserialize` 的项目 Python。每次新演练用独立的临时目录。

```bash
PY="$PWD/.venv-local-mcp-web/bin/python"
CLI="$PWD/scripts/maturity_upgrade.py"
D="$(mktemp -d /private/tmp/sapd-maturity.XXXXXXXX)"
unset SAPD_MATURITY_CANDIDATE_DIR SAPD_MATURITY_WORKSPACE_DIR
"$PY" scripts/audit_maturity_legacy_continuation.py --fixture-dir "$D/old"
"$PY" "$CLI" preflight --source "$D/old" > "$D/checked.json"
cat "$D/checked.json"
HASH="$("$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["sourceHash"])' "$D/checked.json")"
"$PY" "$CLI" upgrade --source "$D/old" --target "$D/run" --expect "$HASH"
"$PY" "$CLI" verify --target "$D/run" --expect "$HASH"
```

先看预检结果，核对格式、记录数和 `holds`。样本有 7 个项目、13 个修订，4 个项目因原修订、权重或判据不全而只能查原件。`legacy-171` 保留 90/171 项输入，项目修订仍为 2。只有显式核对原版本并确认续评才会产生修订 3，接续第 91 项。`legacy-locked` 沿用历史锁定状态。预检只读。CLI 成功时输出 `ok=true`，拒绝时输出 `ok=false` 并以非零状态退出。

### 可选的临时服务复验

在有独立基础知识包副本的工作树，用空闲的非 5173 回环端口和临时用户态。以下命令只在这个进程选择候选。不要传 `--mcp-platform-integration`。桌面安装程序不属于本次演练入口。

```bash
env -u SAPD_MATURITY_WORKSPACE_DIR SAPD_MATURITY_CANDIDATE_DIR="$D/run" \
  PYTHONPATH="$PWD/src" "$PY" -m sapd_wiki.cli serve \
  --host 127.0.0.1 --port 18493 --ephemeral-user-state \
  --base-db "$PWD/data/database/sapd_wiki.sqlite3" \
  --content-asset-db "$PWD/data/database/sapd_content_assets.sqlite3" \
  --export-dir "$D/export" --import-dir "$D/import" --app-data-root "$D"
```

从成熟度工作台进入旧版项目。在评项目先核对后确认，再只改第 91 项某一维，重开同一目录检查绑定、修订、前 90 项和未完成说明。用合成客户另建自定义模板并校验，创建空白项目，完成后补齐四段正文并预览、确认正式报告。归档后原件不可解锁、删除或改写。另建复评，核对前次修订、空评分和空证据。关闭服务，再运行 `verify`，用同一命令重启查看新记录。

- `SAPD_MATURITY_CANDIDATE_DIR` 指向演练根 `$D/run`。旧变量 `SAPD_MATURITY_WORKSPACE_DIR` 只挂载原版测试目录或已回退的隔离目录。同时设置会拒绝。两个变量均未设置时保留既有默认行为。
- 既有两套服务共享工作区模块。`GET /api/v1/maturity/workspace` 的候选响应保留 `persistence=isolated_sqlite` 并返回 `storageVersion=2`。摘要和项目命令仍走 `/api/v1/maturity/summary` 和 `/api/v1/maturity/project`。CLI 不直接写正式用户库或开启服务。
- 工具和服务使用同一演练目录锁。执行升级、恢复、复核和回退前停止测试服务。若遇正在写入、文件缺件或指纹变化，保留现场，先核对原因。

## 准入与数据范围

| 输入 | 准入和保存口径 |
|---|---|
| 旧版隔离目录 | 只接受 `maturity-test-v1.sqlite3` 和已登记的报告三文件目录。核对 SQLite 结构、版本、完整性、项目及最后修订、请求回执、模板、评估实例、结果和报告归属。存在未处理的 WAL、日志、未知表、未知文件、报告缺件或内容不符时停止 |
| 浏览器 2.1 文件 | `--source` 指定单独的 JSON 文件，内容为 `sapd-wiki-maturity-controlled-demo-v2.1` 键的原值。工具不连接浏览器。保留文件原字节、删除标记和模板库。已删除项目和固定示例不成为活动记录。独立模板库仅随备份保留，不授予新来源资格 |
| 运行边界 | POSIX 物理临时路径，拒绝相对路径、软链接、文件硬链接、源与目标嵌套、其他演练的内部目录和未知目标。工作区文件总量上限为 512 MiB，使用内存核对离线副本。来源指纹由相对文件名和原始文件 SHA-256 共同确定，只验证内容一致性，不证明提交人身份 |

浏览器合成样本可用下列内容保存为单独的 `old.json`。复用预检和升级命令，把来源换成该文件，并改用另一空目标和本文件的新指纹。

```json
{
  "version": "2.1",
  "projects": {
    "local:old": {
      "project": {"id": "local:old", "name": "演练旧项目", "status": "scoring"},
      "template": null,
      "scoreEntries": [{"scoreItemId": "legacy", "note": "旧备注"}]
    }
  },
  "deletedProjectIds": [],
  "templateLibrary": []
}
```

浏览器记录没有服务端独立原修订。候选仅建只读投影，`browserArchive=true`、`legacyLocked=true`，修订号 1 仅用于定位，不补发评分绑定。锁定项目可从同一快照内的原能力判据展开原评估点。缺原件时标记 `snapshotMissing`，不从当前标准回填。通过项目命令提交 `{"action":"original_record","id":"local:old","revision":1}`，业务返回的 `record` 是原始项目对象。若有已登记的 SQLite 历史报告，按项目、修订、绑定和 `artifactId` 读 `history`。旧浏览器附件不自动登记为新正式报告。

### 锁定结论和摘要

浏览器锁定记录按项目 ID、模板和知识快照、实际计分版本、输入指纹、结果指纹与完成状态核验。输入沿用原计算的评估点顺序，忽略更新时间。结果仅核对原计算指纹覆盖的摘要、类别、能力与差距，保留原件，不重新计分。专用判据按评估点、所属 L2 以及原计算包含的能力结果逐格核对来源、版本和正文。只有浏览器保存时省去的专用判据字段才允许从同一原快照的 L2 展开。

旧浏览器工作台有三项兼容条件，限只读原件。标准模板的字典编号与模板快照编号相同。建项时项目记录 `sapd-maturity-v2.1.0`，实际计算和摘要记录 `sapd-maturity-v2.2.0`。JavaScript 保存时会把 `100.0` 写成 `100`，核对时仅按原算法规定的浮点字段恢复表示，计数和不适用项目的零百分比仍保留整数。上述条件不授予续评权限，不适用于 SQLite 正式绑定。

结果失效或身份无法核对时，保留原件和原因，候选的项目摘要与 Dashboard 不展示该等级和指数，也不计入可用结果数。已锁定的历史项目仍计入历史项目总数。未绑定的在评项目只显示续评核对，原结论不随工作区详情返回。

## 失败恢复与回退

```bash
"$PY" "$CLI" resume --target "$D/run" --expect "$HASH"
"$PY" "$CLI" verify --target "$D/run" --expect "$HASH"
"$PY" "$CLI" rollback --target "$D/run" --expect "$HASH"
"$PY" "$CLI" verify --target "$D/run" --expect "$HASH"
```

1. 备份在独立目录创建。写入和复核完成后才把它公布为 `backup/`。若此前中断，用原件及原指纹重跑 `upgrade`。未完成的 `.partial-*` 不作为可打开工作区，也不覆盖或自动删除。
2. 已有 `backup/` 后，`resume` 可脱离来源重建候选。候选数据库 `candidate/maturity-v2.sqlite3` 在副本内事务升级，设置 `application_id=0x5341504D` 和 `user_version=2`，另存迁入来源、只读原因及浏览器原件。核对修订、模板、回执和原报告后才公布整个 `candidate/`。重复执行复核既有候选，保留迁入后的新修订。
3. 候选损坏时，`rollback` 从已核实备份复制到 `restored/`。回退按原字节核对 SQLite 和报告，保留候选及其新增记录，停止候选挂载。若备份或既有回退副本已变化则拒绝覆盖。源文件、备份、候选和回退目录各自独立。
4. SQLite 回退后用上面的临时服务命令，把 `env` 一行改为 `env -u SAPD_MATURITY_CANDIDATE_DIR SAPD_MATURITY_WORKSPACE_DIR="$D/run/restored" \`。浏览器回退只生成 `restored/browser-2.1.json`，不向浏览器回写。新一轮演练另选目标。完成核对后按测试目录整体回收合成样本。

## 本地复验

```bash
"$PY" tests/test_maturity_upgrade.py -v
"$PY" scripts/audit_maturity_isolated_workspace.py
"$PY" scripts/audit_maturity_legacy_continuation.py
```

[浏览器旧记录样本](../../tests/maturity_browser_upgrade_v21.mjs)由专项测试调用 Node，执行实际工作台的建项、完成与本地保存代码。它使用内存存储替身和 Python 既有计分模块，经过 JavaScript 原生 JSON 序列化。单个适用项与其余不适用项一同入库，核验正常锁定读取及知识、算法、项目、输入、结果、判据与过期状态反例。该项未启动浏览器。

专项测试涵盖归档、报告、模板、复评、续评、浏览器历史、链接、错版、备份防改和真实写盘失败。子进程通过系统文件大小限制使扩容失败，移走来源后再从备份恢复。已有工作区和 U27 回归分别核对报告登记及续评反例。这里的证据限合成样本与服务模块。正式迁入、生产用户库、Windows 和 macOS 安装态、断电恢复及完整浏览器验收需各自取证。
