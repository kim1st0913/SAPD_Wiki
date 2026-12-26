# 0.5.0 D 组数据修复演练

**隔离候选已验证，完整导出仍受阻。** 本次沿用 [0.4.3 历史核查](data-quality-audit-0.4.3.md) 的业务决定，读取同版副本。在全新的目录中保存原样基线和候选数据，未改正式包、原始工作簿、受保护字典或用户库。查询库和内容资产库均保留原始字节。当前工具不提供正式部署入口。

## 候选与边界

| 核对项 | 隔离结果 | 继续适用的限制 |
|---|---|---|
| OI-206 岗位与职能 | 28 个岗位关联 23 项职能，共 46 对。维护总包、两份引用分包和动态维护接口各核对 46 对 | 沿用 OI-038 人工决定，仅修复展示引用。未新增物理关系 |
| 标准定位 | 等保三级 113 行、CSF Core 106 行、CSF Tiers 4 行逐项对上当前原件、正式对象与库内历史证据。全表复验 4,893 行对应 3,425 个不同对象 | 保留原文和既有关联，不将当期工作簿冒充历史原件。三表旧位置引用失效时需重新选中对象 |
| 版本 | 查询库指纹前缀 `9633c30bda62`，父源 `188f20efed31`，资产库 `64824deda937`。投影与知识版本均为 `base-9633c30bda621ad2` | 父源取自查询库元数据。另核对两库的清单、发布标识、9 份原文档引用及 182 个资源的长度和 SHA-256 |
| OI-207 措施 | 26 项与 6 月 19 日清单和同步结果逐项同 ID、同名。维护、生命周期和完整工作台三个导出器均拒绝写出候选，首项为 API 网关 | 暂不绑定来源。须核定每项环境上下文、对象和来源批次，由有权人员确认后补正式凭证，再跑发布预检 |
| 服务及策略 | 保留 160 个服务的缺定义提示，160 对明确关注点关联未变。M40 保留 AP、OS，M55 保留 DI | 不从上下文补边。DT-04、DT-05 正式阶段关系多出的 3 项继续按原问题核查 |

### 来源和对象身份

[岗位投影](../../src/sapd_wiki/reviewed_roles.py)核对确认状态、岗位编号、类别、名称以及按确认顺序排列的职能编码和名称。只压缩连续空白并处理分号，按岗位编号排序后校验已确认字段的摘要。再次导出时从当前唯一、活跃的职能取得正式 ID。待复核、同码异名、重复记录或缺失映射都会中止本次导出。候选中的三份岗位包采用定点修复，逐项比较，允许改变的业务字段只有岗位确认状态、职能 ID 和职能确认状态。完整维护包的发布审批保持原样。

候选的 `data/database/base-manifest.json` 增加 `role_review_sha256`。同目录的 `oi038-reviewed-roles.json` 只含已确认的明细，不含关键词建议和本机路径。动态引用页从正式库解析当前 ID，同时核对映射文件与清单指纹。缺少其中一项、文件污染、角色或职能有歧义时，引用接口返回 503。两者均不存在的旧版维持旧行为。后续正式打包前须配套携带已验证的清单和映射文件，并在发行包中重验，不能单独替换清单或以本轮数据演练作为安装验收。

[标准导出器](../../src/sapd_wiki/exports.py)在三表中额外保留 `controlId` 或 `tierId`，行标识使用 `表 ID:original:原编号`，不改变展示列。[来源解析器](../../src/sapd_wiki/maintenance_evidence.py)要求框架与分表匹配、生成时间一致、行标识和原编号唯一，并按对象类型及章节检查活跃来源。层级使用 `standard_tier`。重排行仍可查，旧位置、错框架、重复编号或索引与表的生成时间不一致均拒绝返回。其余 4,670 行仅随标准包更新生成时间。

### 措施缺口

按实际合并区展开现表的 130 个同名区域，得到 169 行上下文。历史 149 个 G 列坐标仅 2 个仍同文。对同一措施，现表 141 行的对象和作用域组合可在旧 D/E 同行锚点中找到，169 行的服务文本分别可在旧 F 列集合找到。历史元数据缺 B/C 环境，且 D/E 记录已经去重。两个集合分别命中不能证明它们在历史原件中处于同一行或同一业务环境。

其中 168 行的服务编号和名称均与现行正式服务匹配。作用域映射表 F322 的编号 `I-AP&T-AS.IA-04` 对应“应用凭证管理”，该格名称“应用资源授权”对应 `I-AP&T-AS.IA-03`。差异保留在 `measures.jsonl` 的 `service_conflict`，没有据此更改服务或措施。

本版工作簿获批的表范围与措施对象的正式来源归属分开核查。26 项均缺来源文件、匹配哈希和正式对象凭证。历史多来源决定仍然有效，不以同名、颜色、旧坐标或同工作簿的其他审批补写。候选通过只表示修复范围与预期阻断均可复现。

## 本地复验

从隔离工作树根目录运行。沿用 0.4.3 核查用的工作簿、已确认岗位 CSV、查询库和整套前端数据。另需同版资产库、原开发清单，以及 `data/exports/worker-verify/security-measures-sync-and-env-containment/` 内的 `01-missing-security-measures.csv` 与 `02-sqlite-targeted-sync-report.json`。原始业务材料、候选、恢复副本和明细只留本地。只有公开代码时可运行合成测试，两个候选测试默认略过。

```sh
source .venv-local-mcp-web/bin/activate
export PYTHONPATH=src
python -B -m unittest tests.test_data_repair_050 tests.test_maintenance_evidence
run="$PWD/artifacts/quality-050-local"
python -B scripts/rehearse_data_repair_050.py --source-root . --output "$run"
(cd "$run" && shasum -a 256 -c SHA256SUMS)
script="$PWD/scripts/audit_oi038_gartner_mapping_review.mjs"
(cd "$run/candidate" && node "$script")
SAPD_QUALITY_050_RUN="$run" SAPD_QUALITY_043_SOURCE="$PWD" python -B -m unittest \
  tests.test_data_repair_050 tests.test_maintenance_evidence \
  tests.test_capability_focus_projection tests.test_data_quality_043
python -B scripts/rehearse_data_repair_050.py --restore "$run" --output "$run-restored"
diff -qr "$run/baseline" "$run-restored"
```

[演练脚本](../../scripts/rehearse_data_repair_050.py)要求目标目录未创建。已有路径、源目录中的受保护位置、活动数据库旁文件、输入不一致或恢复前校验失败均返回 2。普通模式返回 0 表示完成演练，`--strict` 在有发布阻断时保留结果并返回 1。恢复时先复核整个演练目录，再将 `baseline/` 中的数据库、旧清单和前端数据复制到另一新目录，逐文件复验。不会覆盖 `candidate/`、原始输入或已有目标。复验时沿用同一批只读输入，换一个新输出目录。

本次基线 537 个文件，候选 538 个文件，共 17 个文件新增或变化。恢复副本与基线 537 个文件逐字节一致。`inputs.json`、`changes.json` 和 `SHA256SUMS` 分别记录输入、实际变动和输出指纹。`roles.jsonl`、`standards.jsonl`、`measures.jsonl` 分别按每包每对、每项标准、每个措施保存核查细节。`approvals.json` 保存范围、首个错误和导出器未写出文件的验证结果。

[定向测试](../../tests/test_data_repair_050.py)中的候选测试通过随机本机端口只读核查版本、岗位和三张表的代表性证据及失效引用，另以生产来源解析器检查十表全部行。旧版 HTTP 测试单独使用原始数据根。两类测试均不验证浏览器绘制和桌面安装。
