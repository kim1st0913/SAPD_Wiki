# Open Issues

本文件现在只保留当前仍需处理或确认的问题、问题模板和治理入口。已关闭问题的完整记录已归档，避免当前入口继续膨胀。

## 治理入口

- 当前未关闭问题数：8
- 当前文件另保留 1 项已退役记录和 3 项已关闭记录。
- 已关闭归档问题数：192
- 全量索引：`docs/06-implementation/open-issues-index.md`
- 已关闭问题归档：`docs/05-archive/open-issues-history/2026-06.md`
- 重复编号待治理：`OI-044`、`OI-092`，索引中使用 `OI-xxx#n` 区分历史条目。

## 建单门槛

默认不为小问题新建 `OI`。小问题应直接修复、在 `progress.md` 记录，并在任务完成反馈中给出验证结果和必要的页面验收入口。

不建单的典型情形：文案、轻微样式、单页局部交互、小范围空态；本轮可直接修复且自动验证已覆盖；不涉及业务判断、数据源、审计矩阵、安全边界或多页面契约；代码清理、命名修正、测试补充。

满足以下至少一项才建 `OI`：影响多个页面、多个数据域或全局契约；涉及源 Excel、SQLite、正式 JSON、字典、标准、LC、环境、导入或导出边界；涉及安全、用户数据、GitHub 同步边界或本地 API/token 边界；需要新增 / 扩展审计脚本、防回归矩阵或长期观察；需要用户业务判断或人工验收后才能关闭；本轮无法完整修复，或严重性为中 / 高。

修复后处理：自动验证已覆盖、无需用户业务判断的问题，可以直接标记为 `已关闭 / 自动验收通过` 并归档；需要用户验收的问题，状态可为 `已修复 / 待用户验收`，但最终反馈必须给出固定入口、导航路径、预期现象和关闭条件；用户确认后必须及时关闭 / 归档，不能长期停留在“已修复 / 待页面验收”。

## 当前未关闭问题

本轮 OI-199、OI-203 至 OI-205 的[隔离结果与复验方法](four-group-acceptance-0.4.3.md)已登记。保留每项原始现象，当前风险以处理进展和关闭条件为准。

| 编号 | 状态 | 标题 |
|---|---|---|
| OI-205 | 隔离验收通过，正式环境待验 | 跨模块定位与证据回看可能落到错误分支 |
| OI-204 | 隔离验收通过，正式环境待验 | 草稿保护、批量结果与 Issue 回到原对象 |
| OI-203 | 隔离验收通过，正式环境待验 | 重导可能覆盖人工裁定，阻断批次仍能批准 |
| OI-202 | 隔离已实施，正式环境待验 | 成熟度重导、锁定快照与 L2 草稿的评分一致性 |
| OI-201 | R2.1 已移入独立 Demo / open for future migration | 安全运行知识页面、来源保真、结构化调研题与 MCP 查询 |
| OI-199 | 本机限定路径部分接收，性能与跨端待验 | MCP 正确性、性能、连接与审计、跨端和安装态 |
| OI-197 | V3 提案已就绪 / 分批业务复核中 | 成熟度评分依据与当前能力字典尚未全量映射 |
| OI-138 | Web 已实施，人工可读性待验 | 关注点关系图谱标签与节点 / 连线碰撞 |

## 最近关闭问题

| 编号 | 状态 | 标题 |
|---|---|---|
| OI-206 | 已关闭 / 自动验收通过 | 岗位关联在三个导出视图回退为候选 |
| OI-207 | 已关闭 / 自动验收通过 | 核对交付包与已确认的查询库、前端数据是否一致 |
| OI-200 | 已退役 / 不执行 | MCP 双时代协议与 Web/App 前端分流 |
| OI-128 | 已关闭 / 自动验收通过 | USER-WRITE-UI-1：批注 / 工作台用户写入入口 |

## 问题记录模板

## OI-000：问题标题

- 状态：
- 严重性：低 / 中 / 高
- 类型：数据 / 前端 / ETL / 文档 / 需求
- 对象或页面：
- 现象：
- 影响：
- 建单理由：
- 当前处理：
- 需要确认：
- 验收入口：
- 关闭条件：
- 修复说明：
- 验证结果：

## 当前问题详情

2026-12-12 新增 OI-202 至 OI-205，依据[四线实施方案](four-track-plan-0.4.3.md)。下述样例路径相对于本地 `artifacts/four-track-043/`，修复前脚本通过代表复现问题。

## OI-206：岗位关联在三个导出视图回退为候选

- 状态：已关闭 / 自动验收通过
- 第八批关闭依据　28 个岗位、23 项职能、46 对映射与确认表及三个投影一致，独立导出、正反向读回和 OI-038 回归通过。Web 与 Mac 采用同一批准版本，实际安装副本使用独立目录和合成用户库。见[第八批验收](../07-governance/project-test-workflow-and-case-matrix.md)。
- 2026-12-29 0.5.0 的 Mac 候选内岗位确认文件、查询库与前端投影均与本机交付输入一致。本次已在新装和升级副本核对双向关系。原应用标识下的人工操作另归发布验收。
- 2026-12-27 第六批。临时 Mac 运行目录已核对本机确认版本。岗位确认件与查询库、资产、页面组成一套校验，内容被替换后即使重算局部清单也拒绝。正式安装和升级尚未验收。
- 严重性：高
- 类型：字典 / 导出 / 人工裁定
- 2026-12-27 用户授权沿用已确认关系。本机三份岗位包及 5173 引用接口复核 28 岗位、23 职能、46 对关系，OI-038 专项检查零问题。当时尚未完成新装和升级验证。
- 2026-12-27 第五批。临时 Mac 与 Windows 运行目录核对岗位文件和摘要，动态投影均保留 46 对。真实后端和安装态单独验证。
- 现象　7 月 1 日 OI-038 已逐项确认 28 个岗位、23 个职能的 46 对映射。重导前后岗位和职能编码、名称吻合，导出器重建候选 ID 并回退状态，三包各 46 条。动态维护投影的 28 个岗位也未显示关联。沿用确认清单复核两条实现路径，详见[核查记录](data-quality-audit-0.4.3.md)。
- 2026-12-26 [隔离修复与恢复](data-repair-rehearsal-0.5.0.md)沿用 OI-038 已确认的 46 对映射，逐项比对三包、动态接口和表格中的正式 ID、名称和引用状态。缺少映射或计数不符仍显示待复核。
- 2026-12-27 联合候选同时核对岗位确认文件、三包及双向接口。28 个岗位、23 个职能、46 对映射一致。
- 回归要求　随包携带校验清单和岗位映射，复查正式入口、桌面端和 `audit_oi038_gartner_mapping_review.mjs`。

## OI-207：技术措施来源补登与安装态一致性

- 状态：已关闭 / 自动验收通过
- 第八批关闭依据　业务确认已在 12 月 27 日完成。已按对象逐条核对 534 条引用的原文及服务定位，78 页读回无重复、缺失或错配。后续执行自动复验，不再重复提请确认。Web 与 Mac 采用同一批准版本，实际安装副本使用独立目录和合成用户库。见[第八批验收](../07-governance/project-test-workflow-and-case-matrix.md)。
- 2026-12-29 [Mac 镜像](../09-delivery/desktop-packaging-runbook.md)已核对 `base-805df1d3765c540d`、内容资产及打包后的前端文件。随后的新装、升级重启各完成一次独立读回，沿用原业务裁定。
- 2026-12-27 第六批。临时 Mac 应用和本机数据对照，查询库、资产、岗位及前端目录的错版均被拒绝。服务释义专项中提及的 F322 为已记录的同一冲突。26 项措施按原裁定保留，不再要求确认。
- 严重性：高
- 类型：来源 / 审批 / 发布
- 2026-12-27 用户确认现表限于已核实字段使用。本机 `base-805df1d3765c540d` 已保存 26 项的 534 条来源，八个独立导出入口和 5173 读回已验。三份旧原件仍缺，保留历史任务与审批。拒绝新库与旧前端混装。
- 业务裁定　OI-098 确认多表来源，OI-174 确认 32 项。6 月 20 日验收总包、分包和来源包时，32 项缺证数为 0。环境与对象关联已另行安排，不作为关闭本项的前提。
- 原因　6 月 19 日补录的 26 项在库中缺少来源文件标识、哈希与逐项引用。12 月 21 日加入的导出前检查要求核对这些记录。三类导出均在写入前停止，业务裁定仍有效。
- 复核　[同 ID 来源复验](data-repair-rehearsal-0.5.0.md)逐一对照原件，当前 534 条已记录坐标全部同文。F322 编号与名称冲突，G539 的两处关联锚点因投影限额未显示，分开记录。无需重新确认 26 项。
- 2026-12-27 [联合候选](data-publication-rehearsal-0.5.0.md)以现表核对 534 条引用并在副本登记。三种隔离导出通过，旧审批未扩大，537 个基线文件逐字节恢复。
- 回归要求　交付时自动核对查询库、前端、岗位及资产版本，验证来源定位、更新与回退。检查失败时先查部署和实际差异，已确认字段不再送审。

## OI-205：跨模块定位与证据回看可能落到错误分支

- 状态：隔离验收通过，正式环境待验
- 2026-12-27 第六批。四档视窗完成服务回访，标准、搜索与生命周期核对 28 帧。临时 Mac 应用从服务返回原图后，焦点、服务和筛选一致。生产安装态另验。
- 严重性：高
- 类型：shared runtime / 标准 / 环境 / 生命周期
- 2026-12-27 第五批。等保三级 8.1.1.10 已在临时宿主中回到原行，另验含坐标的旧记录。无法唯一识别的分组记录不按相似标题猜配。
- 对象或页面：环境选择、标准表、数据生命周期、来源与批注
- 现象　环境树同一对象出现两次时，显式选择 E2 却返回 E1。同名过程 B 可读到 A 的策略。过期框架或表可能退回首项，证据不全也可能显示一致。
- 影响　检索、详情、来源和批注可能指向不同对象，影响业务判断。
- 当前处理　已按路径和 ID 校验同名过程、分支与标准表。来源响应必须有核定身份，失败时可重读。35 项隔离浏览器用例通过。
- 验收入口与关闭条件　以搜索、树和 Issue 三入口复核桌面重开。等保和 CSF 的 223 行定位、DT-04 和 DT-05 阶段关系已在本机验证，安装态仍待复核。OI-189 策略行验收有效。160 项服务释义另行研究。详见[已确认事项和当前缺口](data-quality-audit-0.4.3.md)。

## OI-204：草稿保护、批量结果与 Issue 回到原对象

- 状态：隔离验收通过，正式环境待验
- 2026-12-27 第六批。独立 Issue 的取消后退曾覆盖原清单记录。修复后重放标准 8.1.1.10 的对象级、字段级 Issue，取消、保存、放弃与重返清单均通过。双草稿取消保留两个输入。安装后重开仍需验收。
- 严重性：高
- 类型：shared runtime / 用户状态 / 导航
- 2026-12-27 第五批。同一目标下按所选 Issue ID 回访，草稿拦截期间保留原操作。桌面临时库已测，真实升级和安装态仍待验。
- 对象或页面：搜索、批注抽屉、工作台与 ISSUE清单
- 现象　草稿确认前选中对象可能已改变，转入清单时可清空内容。混合结果按请求数准备成功文案并清空选择。隔离 Web 中能保存 SDO-23 批注并找到清单记录，详情缺少可操作的原行入口。
- 影响　有丢失输入、误认已成功和无法复查原证据的风险。现有入口验收 OI-128 的历史结论保留。
- 当前处理　已将未保存输入的确认前置，保存失败留在原对象。按响应保留失败项并允许单独重试。Web 六条路径和两套后端的副本恢复通过。
- 验收入口与关闭条件　从 RASP 第二项返回 SDO-23 原行，再回清单验证选中、筛选与键盘焦点。另行确认正式用户库变更，核对升级、回滚与安装态旧记录。

## OI-203：重导可能覆盖人工裁定，阻断批次仍能批准

- 状态：隔离验收通过，正式环境待验
- 2026-12-27 第六批。[审批与恢复](../03-import-etl/import-approval-idempotency-and-retention-contract.md)把保留人工裁定绑定到版本、目标和动作，错误对象、重复批准、过期预览均被拒绝。恢复写入独立新库，三张表五行与清理前逐项一致。原库保留。
- 严重性：高
- 类型：ETL / 数据治理 / 审批与发布
- 2026-12-27 第五批。隔离预检复核 3,065 项字段、审批登记和备份。当前候选不允许正式发布，补齐历史文件也不会自动授予替换权限。
- 对象或页面：知识对象、关系、来源、导入批次及发布清单
- 现象　合成批次 j2 覆盖受保护对象，j3 含阻断仍批准。j7 覆盖受保护关系和暂存后更新的值，j8 移除了受保护关系。
- 影响　对象、关系、来源和人工裁定可能不再一致。现有证据限内存样例，未判定实际知识库已发生损失。
- 当前处理　已保护人工对象与关系，事务内检查批次和依赖。基础库导出与内容发布分开复核，脚本覆盖 j1–j8、同文件跨表、并发漂移、回滚和旧包可读。
- 2026-12-27 隔离数据候选只在专用目录导出。原任务的审批范围保持不变。已按 OI-207 确认的字段切换本机版本，旧演练库仍被拒绝。
- 验收入口与关闭条件　依据[审批合同](../03-import-etl/import-approval-idempotency-and-retention-contract.md)核验正式发布范围、授权责任人和可选关系清单，复核首个获授权批次及上一版本恢复。未授权分支继续阻断。

## OI-202：成熟度重导、锁定快照与 L2 草稿的评分一致性

- 第八批　独立复验说明保留、合并格错误定位及部分可比复评，对照 U01 至 U40 记录分支，保留未测的用户迁入和安装环境条件。

- 2026-12-29 第七批已补旧记录输入保护、来源变更、重导和报告重试。U01 至 U40 均有按环境的实测范围与缺口，见[第七批验收](../07-governance/project-test-workflow-and-case-matrix.md)。本轮 Mac 使用独立宿主和合成项目，仍待目标安装环境逐项复测。V3 留在 OI-197。
- 状态：隔离已实施，正式环境待验
- 2026-12-27 第六批。[本机工作区](../08-maturity/050-persistence.md)默认入口与旧版查看已分开。隔离 Web 串测四条用模路径、评分交换、报告、归档和复评。双服务核对同请求重试、竞写、过期评分、四段逐项缺一及重发。临时 Mac 复验切换与恢复。按[用例对照](../08-maturity/043-isolated-workspace-acceptance.md)保留分支和安装态缺口，未迁入用户项目。
- 严重性：高
- 2026-12-27 补入 [M-A-050-PLAN](../../task_plan.md)。P0 核实正式默认入口与新版工作区功能一致、旧模式可恢复，在独立 Web、双服务与正式安装环境逐项复测 [U01—U40](../08-maturity/043-isolated-workspace-acceptance.md)。P1 补跨客户和跨期串测。覆盖范围与证据缺失时不得给出总体提升结论。临时宿主与合成专项不能代替缺失的安装验收。OI-197 由成熟度专项继续讨论。
- 2026-12-27 第五批。同项目跨窗口写入以修订校验。冲突时保留输入，取消核对不改动草稿。删除后刷新不再恢复旧对象。保存等待期间修改的内容可再次保存。未迁移真实用户资料。
- 2026-12-27 服务落盘后中断响应，浏览器重试建项保持一个项目。评分后补写说明在取回原回执后另存，重启回读一致。试用退出已验证清单移除，库内保留修订记录。
- 2026-12-27 [持久化](../08-maturity/050-persistence.md)在独立目录验证 185 点项目重启、确认导入、报告下载、锁定及另库恢复。未移动实际项目。
- 类型：成熟度 / 评分 / 导入 / 报告
- 对象或页面：成熟度工作台、评分文件导入与报告
- 2026-12-26 [存储演练](../08-maturity/050-storage-rehearsal.md)已在合成项目验证升级、进程重启、报告重开、写盘失败后的续办和原件回退。正式用户库、桌面安装态与平台并发仍待验收。
- 现象　解锁后上传 L2 自评、L4 目标可继续按旧复核 L4 出报告。三种零成功上传记为部分成功。L2 旧草稿可覆盖较新的下级手调，单维修改可能写入其他维度。
- 影响　可见输入与正式结果不一致，下一步保存可能覆盖未点选项。与 OI-197 的评分字典业务复核分开。
- 当前处理　编辑期以可见分为准。历史只读和新结果生成分开检查。导入先预览、再确认。写入前按项目、模板、能力、侧别与修订重验。
- 专项进展　[隔离模式与 40 项检查](../08-maturity/043-isolated-workspace-acceptance.md)覆盖只读原件、模板快照、单维保存、两阶段上传和报告文件。已在网页验证旧 L4 解锁重导、取消零写入、单侧清空、归档和恢复，跨端与正式迁移保留。
- 验收入口与关闭条件　从工作台进入成熟度，独立复核历史项目、原文件、评分与版次。验证零成功零写入、部分成功确认、手调后返回、单维与统一、锁定只读，检查桌面端真实文件、重开和落盘。

## OI-201：安全运行模块、来源保真、能力关联与 MCP 查询

> R2.1 当前状态（2026-09-17）：安全运行七页已提取至 `demos/security-operations-r2/` 独立审阅 Demo；主版本前端入口、专用 API / backend route、candidate 配置 / 脚本 / 数据包和专用测试已移除。以下候选 Web 运行记录保留作历史证据，不代表主版本当前运行态。

- 状态：独立 Demo 已完成静态快照与 845 / 1280 / 1920 / 3440 视口验收；OI 保持 open，仅等待未来是否重新纳入主线的迁移裁定
- 严重性：中
- 类型：产品 / 内容治理 / 数据 / ETL / API / MCP / shared runtime / 用户状态边界
- 对象或页面：一级 `安全运行` 及六个 `/security-operations/*` 二级页面；八个逻辑业务来源、当前 `01-000` 快照及第二快照缺口、现有安全能力框架、内容查询库、基础知识库、固定五个 MCP 工具和全局批注叠加层。
- 现象：候选 Web 已形成七个独立 Tab、稳定内容版本、结构化问题 / 指标 / 威胁 / 来源和候选能力关系；`总体思路` 已以 01-000 第 1—10 章为唯一主轴，第 4 章五个核心思路可定位第 5—8 章展开。当前剩余边界不是技术身份、映射或图示逐项审核，而是其余页面职责复核、是否授权正式 freeze / apply，以及其后的 App / DMG 集成验收。
- 影响：candidate-only Web 已可用于本地产品体验和内容查询，但不能把候选关系冒充正式 active，不能让正式 MCP 提前返回安全运行对象，也不能用 5173 验收替代 App / DMG 或发布验收。
- 建单理由：跨来源资产、正式双库、ETL、API、MCP、shared frontend、用户数据和 App 发布边界，且需要内容保真与业务融合裁定，不能作为单页小修改处理。
- 当前处理：权威候选 bundle SHA-256 为 `5fb801e33ef6bf907cd92179735c8ea34f47073a1f04b29fe73665fedeba68a6`；投影包含 2445 个知识项、2096 条关系、393 个 section、458 个调研问题、59 个指标、8 个来源与 4 个显式缺口、119 条能力映射（`formal_active=0 / policy=66 / deferred=53`）和 603 条当前威胁记录。技术身份、旧映射审核流和逐图确认不再作为用户待办；总体思路、V0.2 完整正文和结构化运行体系已分离，30-010 仅作数据视角补充。
- 需要确认：未来若要重新纳入主版本，需重新审阅来源、候选 bundle、API / `dataClient` 接缝及跨平台 UAT，并单独授权 formal freeze / apply；Windows、发布、commit / push 和打包继续分别授权。
- 验收入口：`demos/security-operations-r2/README.md`、`demos/security-operations-r2/tests/test_demo_static.mjs`、`demos/security-operations-r2/tools/audit-boundary.mjs` 及 `artifacts/security-operations-r2-extraction-backup-20260917/MANIFEST.json`。
- 关闭条件：用户明确未来不再迁移并要求关闭，或在另行授权后完成正式迁移、MCP 与 App / DMG / Windows UAT；未授权的正式链与发布边界不得为关闭 Issue 而擅自执行。
- 修复说明：WP0—WP5 已完成来源治理、稳定对象和内容投影、候选构建 / 审计、八类 API、正式 MCP 隔离、六页 shared frontend 与 Web 集成验收。当前保持 `candidate-only`，正式 base / content、用户库和来源文件未写，正式 active 与正式 MCP 安全运行结果均为 0。
- 验证结果：候选 27 / 27、API 22 / 22、前端 12 / 12、文档治理与独立 audit PASS。主控先在隔离 5189 预览以 1024 / 1280 / 1920 / 2560 / 3396 五档宽度实测 01-000 总览、五个核心节点定位和 V0.2 章节深链；console error=0，无整页横向溢出或正文尾部空白。随后关闭 5189，把候选 Runtime 固化到项目候选目录，并把安全运行接口及 digest 纳入 5173 guard；普通 stable 启动已恢复并通过浏览器验收。这是 shared Web runtime UI 证据，不代表正式 apply 或 App / DMG 验收。

## OI-199：本机Codex限定原生business路径已接收，跨端与安装态仍待完成

- 第八批　双代 SDK 独立列举与回退通过，原装独立命令超时，真实模型首答未测。

- 2026-12-29 [两代 SDK 与桥接五工具](protocol-acp-b7-0.5.0.md)已验证审计关联及失败回退。独立客户端仍超时，模型完整首答尚未实测，跨客户端与安装态仍分别验收。
- 2026-12-27 第五批。[第五批客户端验收](protocol-acp-b5-0.5.0.md)覆盖两代服务、已装桥接、双窗口和异常重启。独立列举命令仍会在收到消息后超时并返回 0。合成查询计时不等于模型首答时长。
- 2026-12-27 第六批。[独立客户端与协作](protocol-acp-b6-0.5.0.md)验证两代 SDK 的六种入口、首条有效查询与审计。原第三方命令在收到工具目录后仍约 120 秒超时，退出码可能为 0。已用工具回包和准确审计记录判定，不把收到目录当成完整首答。尚未接入真实付费代理。

- 2026-12-27 [隔离联调](protocol-acp-b4-0.5.0.md)新增两代 SDK 和已装 mcp-remote 桥接，六种组合通过。该包的独立列举程序覆盖了消息回调，两代服务均返回目录但程序超时后退出 0。保留失败记录。未验证真实模型、付费代理和安装态。
- 2026-12-26 [候选协议与任务恢复](protocol-acp-acceptance-0.5.0.md)完成本地回环复测。SDK 1.28.1 仍为正式入口，2.3.0 只作候选。真实客户端、代理及安装环境未参与，合成计时不代表正式首答。
- 2026-12-13 现行 1.28.1 已修复失败初始化误登记。`fixed-v1` 16 项、两套各 101 项隔离 HTTP 与两个真实断连路径通过，设置页服务、连接、审计分项失败与恢复通过。真实客户端首答、跨端和安装态未验。候选 SDK 2.3.0 的版本头冲突另见[实施草案](protocol-acp-rollout-0.4.3.md)，正式依赖未切换。
- 2026-12-12 补充。按[四线实施方案](four-track-plan-0.4.3.md)分别复核有据反馈、查询等价和客户端行为。连接、审计子请求失败在隔离样例中被解释为空或不可用且无错误信息。关闭前须分别验证失联、停止、恢复，核对单图上限、历史兼容及客户端实际呈图。本次未改协议或完成跨端验收。

- 2026-10-21当前摘要：在此前LC-DT默认relations案例之后，用户授权仅将同一`gpt-6-luna`本题配置从max改为high并复验一次。首个范围事实25.976秒，30秒目标通过；具体策略事实随final交付，完整final在182.357秒结束，超过180秒2.357。四策略原文、两条能力链及4张实返图通过，但方法组织仍部分、原始首答整体未完整通过。一次观察降低82.455秒不作纯effort因果或稳定SLO。诊断将主要等待定位在客户端/模型响应边界，不证明生产代码故障。high仅本次，未改全局默认；本轮停止，不自动二次调参/补丁。30/180是合理工程目标而非已证SLO，不能放宽阈值追认。详见 `artifacts/mcp-agent-usability-v12/lcdt-latency-20261021/acceptance.md` 与 `acceptance.json`；10/20案例继续保留其历史结论。

- 2026-10-20当前摘要：本机Codex原生MCP可选business路径具备限定日常使用基础，限已记录配置及已验业务链路；整体V1.2仍部分完成。另有一项LC-DT加工/使用访问控制咨询在原生默认relations下获限定辅助使用接收：首答部分接收，基于本轮返回的第28页图像补正后本例交付接收；44.318秒首次有效反馈与264.812秒final未达30/180目标。该案例不验证business非L2投影或全LC-DT。历史首答失败保留；非L2直接/反向语义、特定PPTX矩阵单元/标准、自定义图符及其他投影/模型按业务依赖条件触发。WorkBuddy及其他客户端、M5性能对照、整体默认迁移、App/DMG和Windows实包仍未完成。OI保持open，范围与证据见 `artifacts/mcp-agent-usability-v12/closure-20261020/adoption-boundary.md` 及 `artifacts/mcp-agent-usability-v12/lcdt-native-20261020/acceptance.md`。

> 以下日期记录按其原时点保留；2026-10-19及更早的N2/R2、LC-DT和其他覆盖状态均为历史记录，不代表当前Codex限定路径未验证，也不据此声称底层数据损坏。

- 历史记录（截至2026-10-19，R2）：下述compact误过滤和A大表展示已最小修复并通过保存结果回放；主控接收。随后独立新会话一次题7次原生调用、实际原图、所需关系/框架/样例取齐，63行中间表分7批显示且关键字段一致；到300秒预算仍无正文/audit/业务final，记录302.343s停止，完整首答未通过。R2未触发compact，仅接收其离线验证。该首答失败只反映当次执行；不覆盖2026-10-20的Codex限定采用裁定。证据 `artifacts/mcp-agent-usability-v12/native-fresh-20261019-r2/acceptance.md`。

- 历史记录（截至2026-10-19，当时N2进度）：M1/M2按限定范围接收；共享1 MiB图片预算已加载，C1功能和Codex原图/组合交付通过，但当时M3数值资源门未验。N0/N1状态与按需A接点已经主控接收。独立全新会话N2达到事前五分钟预算后停止，记录309.253s/11次原生调用，无正文、audit或业务final，首答未通过；实际图片与69行中间表关键字段仅限定接收。确认consumer遗漏compact公共`data.relation.type`，导致原生10条样例预览0；A示例一次展示59行也待收窄。该段描述10月19日时点，已由10月20日接收的完整Codex首答与本机资源门结果更新；M5、默认迁移、跨客户端及发布边界仍保留。细节见 `artifacts/mcp-agent-usability-v12/native-fresh-20261019/acceptance.md`、`main-acceptance.md`、`n0-n1-worker-report-20261019.md` 及V1.2实施计划。
- 2026-10-02 最新候选进展：三库、两个生命周期包、工作簿和 9 原件备份完成且核验通过，另存当前控制/身份快照；正式三库/两包 SHA 未变。AP 活动 36→43 误拆已由只读查询投影修正为 8 阶段/36 活动，旧 43 记录/关系保留，独立源跨度与 Source 匹配、异常回退、分页及隔离 HTTP 通过；**稳定 MCP 尚未加载该候选，AP 原生验收仍待重载边界确认**。海报主要可见文字候选完成复核但未正式可查询，极小标签及其他文档全部图文覆盖尚未验收，旧 .ppt 仍无样本。不能称全部优化完成；见 compact 报告 29.13—29.15。
- 2026-10-02 加载事故与恢复：未完成控制库备份即停服，临时运行目录自动清理，旧 74 审计/48 客户端登记按用户决定暂不恢复；身份与密钥有部分备份，正式三库/两个生命周期包 SHA 始终相同。现已完成稳定 Web 专用持久 root、停服/自动重启前一致性备份失败即拒绝的代码门槛及独立保护测试，5173/28775 恢复在线并保留新运行快照；LC-DT 真实原生 29 请求取得完整 7 阶段/63 行/252 槽、来源/配对/反向引用和空白状态通过。不得宣称旧历史已保全或所有资料已识别；AP 活动误拆、海报正文识别、旧 .ppt 无样本仍保留。事故事实、授权和验收见 compact 报告 29.9—29.12。
- 2026-10-02 当前范围纠正：用户要求有真实内容缺失才逐项举证，否则优化接口；同时纳入已纳管 PPT/PPTX、PDF、HTML 内容识别、正文搜索、详情与来源。AP 原文存在、活动误拆与 DT 页面包已有完整矩阵不再统称“基础库缺失”；下述 9 月 30 日单库缺口判断不能推出全系统内容丢失，亦不自动授权重导。须以实际运行时和基础库/内容资产库/受控包的完整取数链定位 owner。原开发、原测试会话已启动；主控原生 Search 已成功执行，目录缺失不再是当前 blocker。尚未宣称全量覆盖或开发完成，正式数据与生成包不写。详见 compact 报告第 29 节。

- 2026-09-30 AP / DT 全源复核补充：AP 原文字段已保存，但 D 列 36 源活动误拆为正式 43 项，且部分业务字段 / 参考来源缺少精确来源坐标；DT 主表 7 阶段、31 场景正文匹配，H/I 源条目可还原，完整策略矩阵仍未正式保存。源 hash 批准边界同时适用于 AP 与 DT，候选修复范围不能只做 DT 或只补接口白名单。O/P 原文存在不记为内容丢失；测试错误 owner 导致的 H/I 14 缺项已撤销。完整入库与原生验收仍未通过；用户已刷新但本轮实际目录仍无 SAPD，不重复要求刷新。细目及后续正式写库门槛见 compact 报告第 28 节。
- 2026-09-30 LC-DT 正式数据缺口与客户端验收：源表/网页包存在 63 策略行、252 四级槽位（232 非空），正式导入只保留阶段级关联，base/content 不含逐行策略正文。当前源 hash 的最新批准任务未选择 LC-DT，包未绑定 source hash；不能把 113 聚合边或类别/序号冒充矩阵，不能绕过 base-only 合同直接读取源表/旧包。后续需确认 LC-DT 来源版本，定义并保存逐行策略及服务/模块/措施配对，经隔离 staging/review/approve、来源/幂等/查询验证后，再批准正式数据变更。消费回放结构保全已验，详细自主回答仍未验；本轮原生重测前主控实际工具目录缺少 sapd_wiki_web，无新业务调用，待用户重连。详见 compact 报告第 27 节；不扩展到其他客户端或实包 UAT。
- 2026-09-21 后续修复与未关闭边界：下述连接记录 502 已由移除 100 条人为拒绝修复；超过 100 条回归、最终 142 项 API 读取、设置页实际展示及重启前历史 ID 保留均通过。正常并发立即 429 亦已修复，8 请求实际全成功。有限正式 focus 聚合、摘要与 output schema 通过独立验收；普通原生问答仍漏项/重复且约 169 秒，30 秒首次实质反馈/90 秒概览未通过。稳定服务提供新路由/类型说明，但新建 Codex 子任务仍见上一版目录；没有自动刷新入口，操作 Codex 设置亦被工具限制。需用户刷新 sapd_wiki_web 后复验，不将其他客户端/实包 UAT 拉入当前范围；详见 compact 报告第 14 节。
- 2026-09-21 独立查询验收补充：当前 Codex 原生 MCP 已能读取紧凑结构化关系结果，T-AS.AM 135 项以 60/60/15 三页完整取回；本轮客户端范围仅 Codex，不以 WorkBuddy 未验作为查询优化门槛。保留的审计接口 `/api/v1/mcp/audit` 正常记录工具、条数和耗时；连接记录接口 `/api/v1/mcp/connections` 则返回 `502 / SNAPSHOT_INVALID`。只读核对发现本轮开发开始前已有 105 条连接记录，而 `ControlService._project_connections` 拒绝超过 100 条的列表，`read_connections` 未截断/分页；这是既有列表与校验口径不一致，不是连接记录被删除。该问题单独保留在本 OI，本轮不扩展关系查询写集、不清理或删除连接历史；后续须在超过 100 条记录的场景恢复可读并保留历史。
- 状态：本机Codex限定原生business路径与本机有界图片资源门已接收；OI保持open，跨客户端、App/DMG及Windows安装态仍待对应验收
- 严重性：高
- 类型：架构 / 本地 API / 数据授权 / macOS / Windows / 客户端兼容
- 对象或页面：本地 MCP Sidecar、正式基础库只读 Runtime、系统设置 AI 集成页、v2 Web 控制面、Electron / macOS 启动链和固定 WorkBuddy JSON。
- 现象：现有回环Streamable HTTP五只读工具合同保持。本机Codex在记录配置与一项真实任务中完成可选business路径、完整业务答案、来源及原图交付；隔离资源1+4请求也通过预登记门。LC-DT新路径、非L2直接/反向语义、特定PPTX矩阵/图符和其他投影或模型未由该单题覆盖。
- 影响：限定Codex路径可作为本机日常使用基础，但不能由单例推广为稳定SLO、全库/全资料覆盖、跨客户端兼容或跨平台安装态交付。
- 建单理由：协议现场证据已完成，但仍涉及跨平台 App、安装包、正式基础数据、用户数据隔离和目标客户端验证。
- 当前处理：采用边界、当前Codex配置和证据入口以 `artifacts/mcp-agent-usability-v12/closure-20261020/adoption-boundary.md` 为准。v10.1与省略view时的relations默认不变；helper及其回退职责保留，不宣称切换流程已经演练。LC-DT复杂咨询或非L2等能力只有在准备正式承诺且证据不足时，才触发一个真实最小场景；视觉按具体答案依赖取证。WorkBuddy、M5、整体默认迁移、其他客户端和发布分别暂缓，不自动排队。
- 需要确认：若未来要承诺LC-DT复杂咨询或非L2/特定视觉能力，先确认业务依赖与证据缺口，仅在证据不足时选择一项真实最小场景。WorkBuddy、M5性能对照/默认迁移、其他客户端、App/DMG及Windows安装态需各自另行决定。
- 验收入口：`artifacts/mcp-agent-usability-v12/closure-20261020/adoption-boundary.md`、`artifacts/mcp-agent-usability-v12/closure-20261020/client-matrix.json`、`artifacts/mcp-agent-usability-v12/label-contract-native-20261020/acceptance.json`、`docs/01-architecture/contracts/mcp/loopback-http-v2/README.md`。
- 关闭条件：本次只完成Codex限定采用裁定，OI整体仍保持open。正式关闭仍须按承诺范围完成App/macOS与Windows安装态的启动、停止、重启、端口冲突、退出清理及用户库隔离验收，并验证目标客户端导入配置、连接和兼容性记录；已验协议/知识调用能力可复用，未验项随正式承诺范围恢复，当前暂缓不取消原门。不得把历史首答失败误记为当前路径无效，也不得以单题通过关闭跨端、WorkBuddy、M5、其他客户端或实包验收。
- 修复说明：新增当前回环 HTTP v2 合同；Sidecar 改为匿名 SDK Streamable HTTP，控制面收敛为 v2 状态和启停 / 诊断动作，系统设置移除证书 / 客户端 / 审计 / OAuth 表单，Electron / macOS 启动不再下发证书或秘密。五工具仍通过共享查询服务返回业务对象、关系和脱敏来源证据，继续排除用户数据、源文件、本地路径、系统配置、凭据、日志和非受控 SQL。
- 验证结果：2026-10-20本机Codex原生单题11次调用0错误，20.921秒有效反馈/135.137秒完整final；32对象/59路径、六框架250项/6个样例及实际原图通过本题验收。隔离1+4资源观察5/5成功，峰值119.125 MiB、增量14.6875 MiB，预登记门通过。上述均为既有证据复用，本次文档收尾未新增原生调用、业务测试或资源测量。2026-09-20协议控制面记录保留为历史，不能替代WorkBuddy、实包或其他客户端验收。
## OI-200：MCP 双时代协议与 Web/App 前端分流（已退役）

- 状态：已退役 / 不执行（2026-09-20）
- 当前裁定：本记录以下的双时代协议、第二产品端口、OAuth / 证书 / Token / Keychain / DPAPI 方案均为历史背景，
  已被 `docs/01-architecture/contracts/mcp/loopback-http-v2/README.md` 取代，不得按旧关闭条件继续实施。
- 严重性：中
- 类型：架构 / MCP 协议 / OAuth / shared runtime / Web / App / 客户端兼容 / 打包
- 对象或页面：`src/sapd_wiki/local_mcp/transport.py`、五工具注册与 OAuth、`/settings/ai-integration`、Web MCP `28775`、App MCP `28776`、Codex、WorkBuddy / `mcp-remote`、macOS / Windows 打包运行时。
- 现象：当前服务固定以 MCP `2025-11-25` 为 canonical 版本并依赖 Python MCP SDK v1；MCP `2026-07-28` 和 Python SDK v2 已正式发布，但当前 WorkBuddy 链路中的 `mcp-remote 0.1.38` 仍使用旧版 `initialize` 流程，Codex 对新版协议的实际协商和 OAuth UI 兼容矩阵尚未形成发布证据。直接替换旧协议或拆分多套开发环境都会扩大当前稳定链路风险。
- 影响：若维持旧协议，现有客户端可继续工作，但未来只支持 `2026-07-28` 的客户端可能无法连接；若直接切为 modern-only，则 WorkBuddy 和旧 Codex 会中断。Web 与 App 共用前端代码，但必须分别控制各自后端和 Sidecar，不能因协议升级发生端口、证书、授权或控制状态串线。
- 建单理由：涉及协议、OAuth、安全、Web/App 共享前端、客户端矩阵、打包与回退边界，需跨版本长期验证；用户明确要求先保留计划，只有后续再次明确要求开发时才执行。
- 当前处理：采用“一套代码、一个依赖环境、两个产品端口、每个端口一个双协议服务”的方案；不建立额外虚拟环境、长期 Sidecar、协议专用端口或并行代码分支。`28775` 始终属于 Web，`28776` 始终属于 App；同一 `/mcp` 端点按客户端自动协商 Legacy `2025-11-25` 或 Modern `2026-07-28`。开发顺序固定为：先在当前 SDK 下增加不改变行为的协议适配层；随后在同一依赖环境中一次性升级 SDK，但仍以 legacy profile 验证旧链；再仅在 Web `28775` 启用 dual 作为先行门禁；最后经打包与客户端矩阵通过后才在 App `28776` 启用 dual。不得把协议选择作为普通用户开关。
- 前端分流：继续复用同一前端 bundle 和相对 `/api/v1/*` 数据入口，由后端控制快照以向后兼容的可选字段返回 `runtime_surface=web|desktop_app`、`protocol_profile=legacy|dual` 和 `supported_protocol_versions`。Web 页面只显示、复制和控制 `28775`，建议配置名 `sapd_wiki_web`；App 页面只显示、复制和控制 `28776`，建议配置名 `sapd_wiki_app`。WorkBuddy 正式引导只由 App 当前 Runtime 生成 `28776` URL 与 CA 路径；Web 只提供当前 `28775` 的开发测试配置，不推测或跨控 App。客户端第一次成功调用后可记录最近协议版本和连接方式，但 OAuth 授权不按协议重复创建。
- 不变边界：继续保留 DCR、旧 `initialize`、五个只读工具、现有 `/mcp` URL、OAuth scope、控制库、token/refresh token、证书、Keychain / DPAPI、端口分工和用户数据边界；不得为协议升级重新生成证书、清空授权、修改真实用户数据库或停止另一运行面的 Sidecar。现代协议能力只允许增量加入，不得删除 Legacy 直到目标客户端矩阵明确允许。
- 需要确认：只有用户后续明确提出“开始 OI-200”后才允许升级 SDK、增加 dual profile 或修改前端协议呈现；在此之前保持当前 canonical `2025-11-25` 和运行行为不变。
- 验收入口：Legacy `initialize → tools/list → tools/call`；Modern `server/discover → tools/list → tools/call`；`/settings/ai-integration`；Codex 直连；WorkBuddy → `mcp-remote` → App `28776`；Web `28775` / App `28776` 并行进程、控制状态、OAuth、证书与审计隔离矩阵。
- 关闭条件：`28775` 与 `28776` 均在同一端点稳定支持双时代协议；WorkBuddy 旧链和目标 Codex 版本通过 OAuth、五工具、刷新、撤销、重启和负向安全矩阵；Web/App 前端只控制各自运行面；macOS / Windows 安装态通过；legacy 回退不改 URL、证书、授权或用户数据。只有目标客户端不再需要 Legacy 且用户另行批准，才可讨论移除旧协议。
- 回退方案：第一层把内部 `protocol_profile` 从 `dual` 恢复为 `legacy`，不改变 URL、证书和授权；第二层保留当前 `mcp==1.28.1` 依赖锁与 0.3.0 App 构建产物，在 SDK v2 本身回归时恢复已记录的依赖与适配层变更。回退不得删除控制库、token、Keychain 条目或用户数据。
- 修复说明：本 Issue 仅固化后续开发方案和边界，当前未升级 MCP SDK、未实现 modern 协议、未修改前端、未改变运行中的 `28775` / `28776`。
- 验证结果：计划建立时确认当前 `mcp-remote 0.1.38` 内置 `@modelcontextprotocol/sdk 1.25.3`，仍以 `2025-11-25 + initialize` 工作；当前代码依赖锁为 `mcp==1.28.1`。阶段 0 的 OAuth discovery issuer 精确匹配作为独立小修复实施，不视为 OI-200 已启动。
## OI-197：成熟度评分依据 V3 提案业务复核

- 状态：V3 提案已就绪 / 分批业务复核中
- 严重性：高
- 类型：数据 / 成熟度 / 当前字典 / 源 Excel / 业务确认
- 对象或页面：成熟度基础模板中的 3 个 L0、10 个 L1、32 个 L2、91 个关注点、160 条关注点—安全技术服务关系和 185 个评估点。
- 现象：早期映射审计识别的 8 个名称漂移和 7 个无来源关注点已经纳入统一 V3 业务审阅提案。当前已形成指南 v1.4、91 个关注点评分基线主表、差异说明、185 个评估点 / 3,700 个等级维度单元的离线工作台和结构化提案，但尚未取得完整业务裁定和正式迁移授权。
- 影响：V3 提案可以继续审阅和修订，但在业务裁定完成前不能替换正式 V2.1 Rubric 字典、评分规则、API、XLSX、正式数据或历史结果。
- 建单理由：涉及源 Excel、受保护当前字典、成熟度评分对象粒度、导入 / 导出和业务判断，且本轮无法自动关闭。
- 当前处理：采用分批复核，不要求用户一次人工逐格验收全部 3,700 个单元。第一批确认连续等级范围、自定义模板通用基线、T-IN.IP L2—L5、T-OF 条件适用与 L3 起评、L4 的受控运行 / 可比较结果 / 偏差纠正 / 效果验证，以及 L5 去 AI 必选化；第二批只处理工作台中被否决或标记争议的对象。早期 15 项映射裁定继续作为重点对象，不再单独维护另一套候选表。
- 需要确认：用户先裁定上述全局规则和例外，再按争议对象复核拆分 / 补齐 Rubric、建议校准标题和具体评分文字；未标记争议的对象保留当前 V3 提案。指标库已经退出本轮正式提案，未来如立项必须另行确认来源、口径、数据质量和批准机制。
- 验收入口：`docs/08-maturity/oi-197-maturity-rubric-review-workbench.html`、`docs/08-maturity/sapd-v3-scoring-baseline-master.md` 和结构化提案 JSON。
- 关闭条件：91 个关注点、160 条服务关系和 185 个评估点全部唯一绑定评分依据，争议项有明确裁定，生成物与审阅结果一致；随后由用户另行决定是否授权正式迁移。
- 修复说明：当前仅推进业务审阅提案、生成器和契约审计，不修改当前字典、源 Excel、正式 JSON / SQLite、正式评分数据、历史项目、用户库、ETL 或 DMG。
- 验证结果：V3 提案保持 91 个关注点、160 条服务关系、185 个评估点和 3,700 个等级维度单元；2026-08-03 当前工作树成熟度合同 `236 / 236` 和相关 Python 语法检查通过，当前正式 V2.1 和保护数据未被替换。
## OI-138：关注点关系图谱标签与节点 / 连线碰撞

- 第八批　四档 544 幅首屏完整。960×700 仍有 3 幅需全图，密图连线交叉与人工阅读另计。

- 2026-12-29 第七批 68 个密集图视图交叉边对合计 1,797，未发现边穿过无关节点或节点重叠。全部 544 个视图的首屏裁切由 81 降至 26，显式全图均完整。缩小后的正文与角标可读性、密集交叉区域的人工判断仍待确认。
- 状态：Web 已实施，人工可读性待验
- 2026-12-27 第六批。四档各 136 张默认图按同一节点、边和业务摘要比较。交叉边对数从 2,974 降为 1,913，未发现节点或标签碰撞、连线穿节点。20 次标准展开收起均恢复原位，逐条追踪和键盘操作见[测试矩阵](../07-governance/project-test-workflow-and-case-matrix.md)。密集图仍有交叉，保留人工阅读验收。
- 类型：前端 / 图谱布局 / 设计
- 2026-12-27 第五批。临时 macOS 应用验证 T-AS.IA 在缩放、窗口重绘后保持键盘焦点，目录服务聚焦与返回全图可用。全图的非平面交叉仍需人工判断。
- 对象或页面：`安全能力映射` 关注点关系图谱，路由 `/capability-mapping`，当前组件 `CapabilityNetwork` 和 `CapabilityNetworkLayout`。
- 现象：用户截图指出关注点图谱中部分圆点、标签和连线仍存在碰撞，例如底部节点标签贴近或压到纵向连线，局部空间没有被充分利用。
- 影响：图谱阅读时会误解节点归属或连线路径，降低关系图谱作为“关系检查视图”的可读性。
- 当前处理：2026-06-08 已按“小步修正、不大调”的原则，仅在 `LocalRelationNetworkGraph` 中新增标签候选位选择器。每个非中心节点标签会在右、左、上、下和四个斜向位置中选择碰撞成本最低的位置，避让其它节点、已放置标签和主要连线；节点布局、业务关系、颜色语义和整体图谱结构不变。Canvas 新增 `data-layout-label-overlaps` 指标，便于后续回归。用户反馈首次修复后页面“没有变化”，复查发现动态加载的 `LocalRelationNetworkGraph.js` 版本号未递增，浏览器可能仍使用旧组件；已同步递增 `app.js` 和图谱组件动态加载版本，并提高曲线路径避让权重、让外圈叶子节点优先把标签放到上下外侧。随后用户继续通过 Product Design 复核指出截图中仍能看到曲线贴近 / 穿过非目标节点附近；已追加轻量边线避障，不移动节点，只在普通曲线靠近无关圆点时调整控制点向外侧绕开。2026-06-08 曾尝试为具体关注点图谱新增结构化径向扇区布局，但用户明确反馈“不是扇区，而是星形分布，分散的，不碰撞”；现已撤回 `focus_relation_overview` 扇区策略，恢复原先星形 / 力导向分散效果，只保留并收紧标签候选位和边线轻量避让，避免因硬分区造成节点集中。2026-06-08 用户进一步指出“节点碰撞=0”不能代表最深层连线不交叉；已将图谱质量指标扩展为四项：`data-layout-overlaps`、`data-layout-label-overlaps`、`data-layout-edge-crossings`、`data-layout-edge-node-intrusions`，分别覆盖节点、标签、边线交叉和边线侵入非端点节点安全区。2026-06-08 按用户明确复现对象 `T-AS.AD-01` 重新测试后确认，默认图谱测试无效；真实对象初始为 `edgeCrossings=5`、`edgeNodeIntrusions=2`、`labelOverlaps=1`。当前已针对技术视角分支做局部解缠：只处理 `view_technical` 下的作用域 / 服务 / 模块子树，按作用域语义让数据、网络、物理、软件、主机、硬件分散占位，用户截图中的 `软件应用` 与 `数据与信息 -> 数据分库分表 -> 数据安全存储` 局部交叉已消除；全图仍有管理视角 2 处交叉、标准分支若干侵入和 1 处标签重叠。2026-07-06 用户明确要求 `OI-138` 不关闭，作为老问题长期保留，后续想修时随时继续。
- 最新处理：2026-07-14 用户裁定按冻结清单完整回退 P0-3。全量 91 个关注点复核证明上一版仍有跨对象标签重叠、连线侵入 / 交叉，`T-AS.AD-02 / 03` 未解决，标准分支仍可出现 UUID 编码节点，“恢复自动布局”业务含义不清且部分场景无可见效果。上一版只通过少数黄金对象和合成压力图，不能作为系统性修复。
- 2026-12-27 用户确认 R5.2 后重新实施。隔离 Web 四档窗口共 544 张默认图，联合检查节点、标签和角标，无碰撞或连线穿过无关对象。106 张可平面绘制的业务图未发现线线交叉。17 张非平面图保留交叉，1440×900 下 T-AS.IA 全图有 299 对交叉边。已验证聚焦、还原、拖动和控制项收起。下方旧版回退记录仅适用于历史实现。
- 需要确认：在 5173 试用密集图的聚焦和回访，复核业务可读性。尚未穷举任意筛选与拖动序列，保留本项。
- 关闭条件：用户明确接受旧版碰撞为长期限制并要求关闭，或未来独立方案通过全部 91 个关注点、UUID 禁显、控制语义、几何指标和人工可读性验收。不得用少量黄金样例关闭。
- 修复说明：本轮恢复 `app.js`、`styles.css`、`LocalRelationNetworkGraph.js` 到冻结的实施前 SHA-256；`relationGraphModel.js` 未修改。删除 P0-3 控制器、视图策略、配置、专项审计，移除测试套件 / 脚本索引挂钩并恢复前端治理基线。2026-06-08 以前的星形图谱基线与轻量避让保留，P0-1、P0-2、P0-4 及其他活动改动不变。
- 验证结果：回退后三项运行文件哈希分别为 `0d0e742642c17c5fd490fab737dfdba15d5573d6c4dd253e434f1ebec55f0c4b`、`9ccaedf89190bacc74fa1a37781047cb62e88b409b8ebb3d9a3462e6839ec31b`、`4726413d5504c76174b1783d6898c76c09838faf2237ca83a550d0dcfe316fee`，与冻结备份一致。完整 `static / frontend`、P0-1、P0-2、P0-4、能力 ViewModel、前端治理、capability HTTP/API smoke、5173 守护和定向 JS 语法通过；P0-3 专项已删除 / 停用，不计为通过。旧版图谱碰撞仍是已知限制。
## OI-128：USER-WRITE-UI-1：批注 / 工作台用户写入入口（已关闭）

- 状态：已关闭 / 自动验收通过（2026-08-03）
- 类型：前端 / 用户数据 / Delivery Bundle
- 对象或页面：ZIP alpha 桌面包、`sapd_wiki_user.sqlite3`、安全能力映射 / 知识库字典 / 标准框架 / 安全指南、右侧浮层批注抽屉与工作台。
- 现象：ZIP alpha 后端已具备 `user_favorites` 写入 API 和 user DB 自动创建能力；`OI-128A / OI-128B` 已验证页面可写入用户库，但当前横向 `加入关注清单 / 收藏备注` 条语义较弱，不适合作为长期用户工作入口。
- 影响：当前 Windows 包只能验收解压启动、页面访问、base 数据读取、user DB 自动创建、日志和诊断包；页面级用户写入能力不能作为本轮验收项。
- 当前处理：2026-06-03 已新增正式设计文档 `docs/06-implementation/user-workspace-v1-to-v4-design.md`，固定 V1A 收藏 / 轻备注、V1B 备注 / 标签、V2 我的工作区、V3 新增 / 复制编辑、V4 导出路线。`OI-128A` 已先在安全能力映射页对象详情区实现关注清单 / 收藏备注入口，并补齐开发 API 与 ZIP runtime 的收藏保存 / 撤销路径；`OI-128B` 已把同一用户动作组件复用到安全知识、标准 / 框架和安全指南页面。2026-06-04 已新增 `docs/06-implementation/workspace-annotation-and-capability-remix-design.md`，固定后续下线横向收藏条，改为右侧上浮批注抽屉和工作台方向；同日 `OI-128C` 已实现右侧浮层批注抽屉第一版。2026-06-04 用户截图复核发现第一版存在列表冗余、不可编辑、切页不收起、上下文重复、当前页计数错误、搜索框异常、草稿跨页残留和行 / 字段锚点缺失等问题；`OI-128C` 修正版已继续收敛右侧抽屉 UX / 逻辑、Apple shell 组件基线和 Office Word 式批注栏设计，新增精确上下文锚点定位、固定宽度抽屉、长标题截断悬停展示和原页面纯高亮标记。2026-06-05 进一步确认 LC-AP / LC-DT 页面缺少统一值级锚点，已把生命周期字段、生命周期 chip、数据场景、策略文本和参考数据接入 `data-annotation-value` / `data-copy-text` 契约；共享 `display.relationChip` 也默认输出同一锚点属性。2026-06-05 追加全工程批注契约治理：普通 `td` 表格单元格增加值级兜底，知识库字典、标准 / 框架折叠目录定位可自动展开父级分组，手写关系 chip 和详情字段统一接入 `display.annotationValueAttrs`，`scripts/audit_user_annotation_contract.mjs` 升级为跨页面动态渲染审计，防止值批注再次退化为行批注。2026-06-05 用户再次截图验证发现：`/standards/nist-csf-2` 保存后无可见常驻高亮、`/development-security` 高亮样式偏离约定基准、`/data-security` / 模块值定位后高亮不可见或回退；已新增 `docs/06-implementation/global-annotation-requirements-and-regression-matrix.md` 作为全局批注需求与页面级验收矩阵。2026-06-05 继续按用户“批注是叠加层”判断修复 overlay 架构：知识库表格行渲染后统一挂载稳定 `data-annotation-target-ref`，批注标记 / 定位优先使用稳定目标，再退回旧 `field_value` / `table_row` 兼容锚点；行级和单元格级高亮穿透到 `td` / `th`，避免被标准页、CSF 行、生命周期矩阵等表格背景盖住；资源版本更新到 `annotation-global-20260605-2`。2026-06-05 最新严格回归已收口：当前用户库 24 条保存批注真实 Chrome 严格回归 `24/24 pass`，覆盖值级 / 行级粒度、点击后常态保留、无批注误高亮、模块 / 措施 chip 定位和多页面上下文恢复。2026-06-05 二次人工抽查问题已修复：安全技术措施 / 模块 / 服务常态与定位高亮、点击页面后常态保留、非首屏定位抽屉滚动保持、抽屉视口完整性均纳入真实 Chrome 严格回归并通过；下一步只做最终人工抽查和 checkpoint，不继续扩大批注功能。
- 追加修复：2026-06-05 用户再次确认安全技术措施 / 模块 / 服务仍无常态和定位高亮。复查确认根因是旧回归只验证 `data-user-note-anchor-marked / active` 属性，未验证视觉样式；技术 chip 的语义色规则，尤其 `.relation-chip.technical-chip:not(.module-chip):not(.measure-chip)`，会覆盖批注背景。已将批注 chip 覆盖层放到所有 chip 语义色规则之后，并补齐 `technical-chip service-chip` specificity；资源版本更新到 `annotation-global-20260605-4`。
- 追加视觉修复：2026-06-05 用户截图确认普通态高亮仍呈横向黄色长条。已将普通态从背景铺底改为贴文字的琥珀下划线；行级普通态只保留左侧标识，不再铺整行黄色；关系 chip 保留原语义底色并叠加低噪声下划线 / 边框。脚本新增 `normalStripeOk` 和 `normal_visual_stripe_too_wide`，防止普通态宽背景条再次被验收脚本放过；资源版本更新到 `annotation-global-20260605-5`。
- 追加后续变更：2026-06-05 用户继续反馈定位后高亮落到文字后方、L0-L2 批注无常态高亮、普通态高亮线需要加深加粗但不遮挡文字、几个指南 / 幻灯片页无法添加批注。已补齐 L0-L2 树节点对象高亮、幻灯片页 / slide stage 批注目标、定位滚动 `inline: nearest`、普通态下划线加深加粗，以及标准映射按需加载后的值锚点。标准映射 ViewModel 固定为 projection / workbench 为主，已加载 standards 包只补充不覆盖，避免 `NIST CSF` 加载后覆盖后端 projection 中的 `AT-6`；同时把 ISO 等按需加载标准框架 / 控制项补入 `localRelationMap`，保证关注点页 DOM 具备稳定 `standard-framework-name` 值锚点。
- 基线固化：2026-06-05 用户确认该问题基本验收通过，后续有问题再按 bug fix 处理。当前批注设计已作为全局基线固化到 `global-annotation-requirements-and-regression-matrix.md` 与 `frontend-global-design-baseline-2026-05-30.md`，并新增“新页面接入清单”。后续新增页面必须先声明页面对象、值锚点、行锚点、幻灯片 / 子页上下文和回归命令，不再逐页重新调试批注样式、定位逻辑和抽屉行为。
- 追加修复：2026-06-08 用户要求右侧批注抽屉顶部“当前页 N 条 / 批注 / 收起”区域锁定不滑动，并指出首次 sticky 修法遮挡内容、过于草率。已撤回 sticky 叠层方案，改为 `.annotation-drawer-panel` 固定外框不滚动、`.annotation-drawer-header` 作为普通固定头部、`.annotation-drawer-fixed` 固定对象信息 / 添加批注 / 保存按钮、`.annotation-drawer-scroll` 仅承载下方批注列表滚动；抽屉底部增加 48px 留白，不再贴到页面最底；删除保存按钮左侧“写入用户库，不修改基础数据”说明文字；同步切换滚动记忆和重绘保留逻辑，递增 `styles.css` 缓存版本，并在 `scripts/audit_user_annotation_contract.mjs` 增加 `annotation_drawer_locked_header_contract_missing` 防回归断言。
- 最新验证：2026-06-05 带视觉断言和长条防回归的真实 Chrome 回归通过：`node scripts/audit_saved_user_annotations.mjs --url http://127.0.0.1:5173 --allow-system-chrome --debug-port 9410 --width 1800 --height 1200 --compact` 返回 `noteCount=24`、`passed=24`、`failed=0`、`failures=[]`、`consoleIssues=[]`。脚本已新增 `normalVisualHighlight` / `activeVisualHighlight` / `normalStripeOk`，第 6 安全技术措施、第 7 安全技术模块、第 8 安全技术服务、第 24 安全技术模块均满足常态与定位视觉高亮，截图对应的 `1.6 接收其他应用数据` 也满足 `normalStripeOk=true`。
- 最新验证：2026-06-05 后续变更真实 Chrome 全量回归通过：`node scripts/audit_saved_user_annotations.mjs --url http://127.0.0.1:5173 --allow-system-chrome --debug-port 9433 --width 1800 --height 1200 --compact` 返回 `noteCount=28`、`auditedNoteCount=28`、`passed=28`、`failed=0`、`failures=[]`、`consoleIssues=[]`。单点与连续场景验证包括 `--only-ordinal 1` 的 ISO 标准框架值、`--only-ordinal 23` 的 `AT-6` 控制项，以及 `--from-ordinal 15 --to-ordinal 23 --debug-state` 的标准包加载后不覆盖 projection 场景，均通过。
- 提交后补充验证：2026-06-05 checkpoint 提交后发现当前用户库已扩展到 33 条保存批注，首次补跑全量回归抓出 4 条指南 / 幻灯片缩略图批注缺少定位态视觉高亮。已只针对 `.guide-slide-stage` / `.guide-thumb` 定位态补齐琥珀下沿并推进 `styles.css` 缓存版本到 `annotation-global-20260605-8`。随后定点 4 条回归通过，全量真实 Chrome 回归 `node scripts/audit_saved_user_annotations.mjs --url http://127.0.0.1:5173 --allow-system-chrome --debug-port 9446 --width 1800 --height 1200 --compact` 返回 `noteCount=33`、`auditedNoteCount=33`、`passed=33`、`failed=0`、`failures=[]`、`consoleIssues=[]`。
- 后续范围：导出格式扩展、能力重组、导入和 Skill 集成不属于 OI-128 关闭条件；如用户启动，按独立需求或新 Issue 处理，不重新把已验收基线改回“部分完成”。
- 修复说明：`OI-128A / OI-128B / OI-128C` 已实现并通过多轮 API、契约、页面和真实批注回归，当前范围已满足关闭条件。正式入口由 `user_notes` 承载批注，并提供 `待复核`、`数据篮` 和 `工作台`；用户写入只影响 `sapd_wiki_user.sqlite3`，不回写基础库。后续新增页面继续复用既有锚点和回归契约。
- 验证结果：2026-06-03 通过本地 `5173` API 写入 / 读取 / 删除闭环验证：`POST /api/v1/user/favorites` 写入 `base:capability_focus:OI-128A-SMOKE` 成功，`GET` 可读，`DELETE` 后列表消失；`node scripts/frontend_smoke_check.mjs --page capability --url http://127.0.0.1:5173` 通过。2026-06-03 `OI-128B` 真实 Chrome 回归覆盖 `/knowledge/technical-services`、`/knowledge/capabilities`、`/standards/mlps-level-3`、`/guides/security-architecture-modeling-language`，均有 `userObjectActionsProbe.count=1`、`consoleIssues=0`。2026-06-04 `OI-128C` 通过 `POST /api/v1/user/notes`、`GET`、`PATCH`、`DELETE` 本地 API 闭环；真实 Chrome 回归覆盖 `/capability-mapping`、`/knowledge/technical-services`、`/standards/mlps-level-3`、`/guides/security-architecture-modeling-language`，均确认右侧批注抽屉存在、可展开、旧横向条数量为 0、`workspaceWidthDelta=0`、`consoleIssues=0`。2026-06-05 `node scripts/audit_user_annotation_contract.mjs` 通过，动态渲染样例确认 `LC-AP=14`、`LC-DT=11`、参考数据 `3` 个值级锚点。2026-06-05 全局版审计通过，覆盖能力映射技术 / 管理、信息化环境、技术服务、技术模块、技术措施、LC-AP 参考数据、详情面板、标准 / 框架和折叠目录定位契约。2026-06-05 overlay 修复后 `node --check frontend/capability-browser/app.js`、`node scripts/audit_user_annotation_contract.mjs`、`node scripts/audit_frontend_display_contract.mjs`、`node scripts/audit_frontend_lazy_load_contract.mjs`、`python3 scripts/dev_server_guard.py --status`、`git diff --check` 均通过；轻量 smoke 覆盖 `/capability-mapping`、`/environment-mapping`、`/development-security`、`/data-security`、`/knowledge/capabilities`、`/knowledge/technical-services`、`/knowledge/technical`、`/knowledge/technical-measures`、`/knowledge/functions`、`/knowledge/processes`、`/standards/nist-csf-2`、`/standards/mlps-level-3`、`/standards/iso-27001-2022`、`/standards/cis-csc-v8`、`/standards/crf`、`/standards/nist-800-53-rev5`、`/standards/dsp-level-2`、`/guides/security-architecture-modeling-language` 均通过；本轮未启动系统 Chrome，避免复现 Chrome 崩溃。2026-06-05 严格真实 Chrome 回归通过：`node scripts/audit_saved_user_annotations.mjs --url http://127.0.0.1:5173 --allow-system-chrome --debug-port 9397 --width 1800 --height 1200 --compact` 返回 `noteCount=24`、`passed=24`、`failed=0`、`consoleIssues=[]`，并逐条满足 `granularityOk=true`、`persistentAfterClick=true`、`unexpectedMarkedCount=0`。2026-06-05 二次严格真实 Chrome 回归通过：`node scripts/audit_saved_user_annotations.mjs --url http://127.0.0.1:5173 --allow-system-chrome --debug-port 9404 --width 1800 --height 1200 --compact` 返回 `noteCount=24`、`passed=24`、`failed=0`、`consoleIssues=[]`，并逐条满足 `normalMarkedBeforeLocate=true`、`activeAfterJump=true`、`granularityOk=true`、`persistentAfterClick=true`、`drawerPanelOk=true`、`currentNoteCardOk=true`、`drawerScrollPreserved=true`、`locateButtonClicked=true`、`unexpectedMarkedCount=0`。2026-06-07 数据篮最小 API smoke 通过：`node scripts/smoke_user_data_basket_api.mjs` 在临时 ZIP bundle / 临时 user DB 中验证 token 拒绝、创建数据篮、条目 upsert、读取、删除条目和删除数据篮闭环。2026-06-08 批注抽屉固定表单 / 独立列表滚动区验证通过：`node --check frontend/capability-browser/components/UserAnnotationDrawer.js`、`node --check frontend/capability-browser/app.js`、`node --check scripts/audit_user_annotation_contract.mjs`、`node scripts/audit_user_annotation_contract.mjs`、定向结构断言 `node -e ...`、定向 `git diff --check`、`python3 scripts/dev_server_guard.py --status`、`node scripts/frontend_smoke_check.mjs --page capability --route /capability-mapping --url http://127.0.0.1:5173` 均通过；内置 Browser 在 `/capability-mapping` 验证抽屉展开后固定区 bottom 为 `430`、保存按钮 bottom 为 `415`、列表滚动区 top 为 `430`、底部留白为 `48px`、保存按钮左侧文案仅剩 `保存批注`，滚动列表后固定区 top 保持 `152` 不变；本轮未启动系统 Chrome。
