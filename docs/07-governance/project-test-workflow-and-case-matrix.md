# SAPD Wiki 项目测试流程与用例矩阵

本文档固定 SAPD Wiki 的工程测试流程。目标是让每个环节可以独立执行，也可以按发布链路完整执行；同时覆盖当前 macOS DMG 打包交付。

后续 Codex 会话可以直接调用 `$sapd-wiki-project-test` skill；skill 负责按当前风险选择测试套件，并以本文档作为测试矩阵权威来源。项目范围、数据保护和授权边界由当前请求与 `AGENTS.md` 决定。

## 使用场景

| 场景 | 执行入口 | 是否构建 DMG | 用途 |
|---|---|---:|---|
| 基础边界自检 | `node scripts/run_project_test_suite.mjs --suite quick` | 否 | 边界不明确、多文件修改或相关基础契约可能受影响时使用；不是每个小修的默认步骤 |
| 提交前 | `node scripts/run_project_test_suite.mjs --suite pre-commit` | 否 | 代码 / 文档 / 契约修改进入 checkpoint 前 |
| 打包前 | `node scripts/run_project_test_suite.mjs --suite pre-dmg --url http://127.0.0.1:5173` | 否 | 确认 5173、数据边界、用户库和交付契约可进入打包 |
| 完整工程回归 | `node scripts/run_project_test_suite.mjs --full --url http://127.0.0.1:5173` | 否 | 覆盖当前工程主要自动验证（含 MCP 套件），不生成新产物 |
| 发布完整链路（双变体） | `node scripts/run_project_test_suite.mjs --suite release-full --include-dmg-build --url http://127.0.0.1:5173` | 是 | 仅在当前发布合同授权 `license` / `no-license` 双变体时使用；单变体按当前打包手册执行 |

默认不启动系统 Chrome；只有用户明确批准真实浏览器回归时，才追加 `--allow-system-chrome`。

## 0.5.0 第八批开发与复验

第八批以 `a0ecdf0` 为起点。项目目录中的 `artifacts/050/batch8-20261229/` 保存本地验收记录。运行套件新增 [OI-207 来源全量复核](../../scripts/verify_measure_sources_050.py)，覆盖每一项的证据定位、分页和版本身份。发包时还需绑定实际运行实例，见[数据复验步骤](../06-implementation/data-publication-rehearsal-0.5.0.md)。

| 路径 | 通过条件 |
|---|---|
| A 成熟度 | 老项目保留独立手调，评分表逐行识别合并层级和异常输入，历史计划与复评各取正确版本 |
| B 应用布局 | 960 宽项目表首屏可见，1280 与 1518 两处分界正文连续。按节点、标签、连线、边界和焦点分别记录几何结果 |
| C 协议 | [双代 SDK 和独立入口](../06-implementation/protocol-acp-b8-0.5.0.md)均核对五项工具，过期授权不继承，回执丢失不重复投递 |
| D 桌面 | 退出全屏后才隐藏，核对原桌面活动状态及重新打开的草稿，使用独立目录验证升级、重启和备份回退 |

本机整合完成。工程回归 91 条、打包前 82 条和产物核验 2 条均通过，三套检查有重合。成熟度已复验行业模板、跨客户复用、交换、报告、跟踪及复评。等级全改但仍有独立说明未覆盖时，保留对应侧的手调保护。40 项用例的分支与未测条件逐项记在本机 `acceptance/a/matrix.md`。

图谱在 1100、1280、1440、1728 四档各 136 幅，默认视野超界数从 9、10、5、2 减至 0。68 幅密图仍有 1797 对交叉，未增加。额外 52 幅中，960×700 的 IA、LA、IA-02 保留可读比例，选择全图后可见全部节点。成熟度项目表在 960×700 的顶部从约 972 回到 297 像素。

独立 SDK 列举与两代五工具回退通过。原装独立命令收到应答后约 120 秒才以 0 退出，测试仍判失败。无法保证个人指令完全隔离，未发送订阅试题，首答耗时不作结论。

0.5.0 ARM64 单版通过独立目录新装、升级、重启和备份回退。26 项技术措施的 534 条来源及 46 对岗位职能映射，在 Web、Mac 新装及升级后均与批准版本一致。全屏关窗改为退出全屏后再隐藏。独立宿主实测原生关闭动作返回原桌面，重开时保留草稿。⌘W 菜单映射和状态测试通过。桌面空间在复验期间发生切换，未能确认前台全屏 ⌘W 的完整效果。原应用标识的 Finder 启动、实际 Dock 重开、外接屏热插拔和实际网页进程崩溃未验。

## 0.5.0 第七批开发与复验

| 范围 | 已验证 | 保留边界 |
|---|---|---|
| A 成熟度 | 从含证据或目标的旧记录恢复，切换来源前复核原草稿。报告等待保存时继续输入，第二笔保存成功才允许预览。发布写盘前后终止进程并按原请求续办，仅登记一版。缺件及内容被改时拒绝读原件 | U01 至 U40 在本机逐条列出操作和缺口，Web、双服务、故障注入分开统计。未导入真实客户项目 |
| B 关系图及返回 | 在 1100、1280、1440、1728 四档窗口共测 544 幅，20 次展开和 17 个局部图。17 幅密图在四档下首屏全部完整。交叉边对合计 1,913 降至 1,797，28 个视图减少、40 个持平。未发现节点重叠或边穿过无关节点。Issue、草稿、关联服务和标准条款按原对象回访 | 为降低交叉，折点 2,062 增至 2,205。首屏保留 72% 缩放下限，仍有 26 幅首屏显示不全，原为 81 幅。点击“全图”均完整。最小正文约 8.64 CSS 像素，密集图阅读仍需人工确认 |
| C 客户端与协作 | [同进程五工具核验及回退](../06-implementation/protocol-acp-b7-0.5.0.md)以两代 SDK 执行，三轮 15 次调用的响应与审计逐条核对四个版本。ACP 实际等待 65 秒后仍能明确拒绝并留稿。取消、停止与注入时钟模拟授权过期均终止 | 原装独立命令收到目录后仍会超时。未登录的隔离预检发现空目录会话仍加载模拟全局指令。未能确认登录会话可排除个人指令，实发 0 题。未切换正式 SDK 或连接付费代理 |
| D 安装与数据 | 用现行标准和固定项目生成随包示例，逐件核验。外部报告不能作构建输入。缺失或损坏示例只影响该报告，工作区内其他项目仍可打开 | 镜像与隔离测试见[打包手册](../09-delivery/desktop-packaging-runbook.md)。本机临时签名不构成公证或发布 |

本机集成版通过九套 90 条工程检查。打包前 81 条、实物核验 2 条分别通过，检查范围存在重叠。Mac 单版候选在独立目录通过新装、从 0.4.2 升级、重启、中断恢复和备份回退。通过独立应用标识的 Swift 宿主加载包内运行目录，使用真实安装逻辑和合成记录。未用正式应用标识从 Finder 启动，未覆盖已安装版本或迁入真实用户数据。

起点为 `e1681e1`。工程套件的迁移检查使用 `--synthetic-user` 创建旧版结构和一条合成批注、一条收藏，调用现行初始化逻辑，重开后检查 13 张新增表、工作区字段、唯一约束和原有记录。再次初始化不得重复登记迁移。该用例独立于 Mac 0.4.2 实物升级，旧包随附的模板库已经是 0.3。

## 0.5.0 第六批开发与复验

基线为 GitHub main 的 `78f914f`。四组开发使用 GPT-6.3 Astra xhigh，独立验收使用 GPT-6.2 Sol max。写入均在隔离库或临时应用内完成。正式知识库对照版本为 `base-805df1d3765c540d`。历史 0.4.3 探针使用更新前的对照副本，预期差异只用于验证历史问题。内容资源测试另用 T4 候选双库。

| 方向 | 已验证的行为 | 尚未覆盖 |
|---|---|---|
| [成熟度](../08-maturity/050-persistence.md) | 标准 185 点，按模板裁剪为 171 点。跨客户复用从 0/171 开始，复制调整不动原件。评分交换、草稿与正式报告、改进记录、归档、另建复评均在浏览器串测。双服务重试只写一次。另一项目 185 点中有 14 点不适用，比较结果为部分可比，未输出总差值 | 正式安装、真实用户迁入及逐项未验变体见[原用例表](../08-maturity/043-isolated-workspace-acceptance.md) |
| 图谱和回访 | 1,100、1,280、1,440 和 1,728 四种窗口宽度，各测 136 图。68 个密集场景中 58 个交叉减少，10 个持平。交叉边对数由 769、811、729、665 降至 490、531、464、428。无节点或标签碰撞，连线没有穿越节点。标准项展开收起 20 次均恢复原位。单线追踪、缩放等 25 项通过。标准 Issue 两种定位各 10 项通过 | 密集全图仍有交叉。T-AS.IA 首次布局由约 264 毫秒增至 308 毫秒，切入全屏从 502 毫秒降至 426 毫秒。耗时为本机样本，保留人工阅读检查 |
| [MCP 和协作](../06-implementation/protocol-acp-b6-0.5.0.md) | 六组首查按对象、版本和对应审计记录核对。连接或审计失败时可独立识别并恢复。A2A 回查原任务不再次投递，双窗口过期操作被拒绝。ACP 与 A2A 均使用合成任务 | 原独立客户端超时仍可复现。未测模型完整首答、真实代理或跨平台访问 |
| [审批](../03-import-etl/import-approval-idempotency-and-retention-contract.md)与[桌面](../../apps/macos/SAPDWiki/README.md) | 核实旧审批读回、未批预览重做、目标错配拒绝和另库恢复。临时 Mac 使用独立标识与用户目录。验证工作区重启、旧项目兼容、评分表按目录保存及重开、用户库替换拒写、运行目录切换失败恢复 | 未替换安装版，未制作发布 DMG。Windows 暂缓 |

含评分表修订的九套工程回归共 90 条命令通过。服务使用随机回环端口、内存用户库和临时工作区。默认检查跳过试用项目写入，另用一次性工作区执行 `--maturity-trial`，核对试用、导出、禁止生成正式报告和删除副本。浏览器验收使用获准的临时 Chrome 配置。U01 至 U40 各有至少一项实际页面操作，逐项未测分支见本机 `artifacts/050/batch6-20261227/acceptance/a/matrix.md`。早期回执与补验按文件版本分列，不把网页覆盖推及安装版。

Mac 临时应用分版复验。第二版完成 7 次启停，含兼容切换和原端口被占用的提示。第三版复测自定目录的 JSON 导出、重启下载、错件拒绝和图谱回访。第四版同一启动程序使用新版成熟度模块。185 行保留预填的“适用”，只填一行。全表校验提示 184 行缺少评分，勾选“仅导入已填写的行”后，预览显示有效 1、跳过 184、错误 0。确认后仅写入一项，重启同一项目核对 185 条记录一致。该场景同时在网页端复验。

## 0.5.0 第五批开发与复验

本批从 GitHub 提交 `e280fa8` 分出。四组开发使用 GPT-6.3 Astra xhigh，独立端到端测试使用 GPT-6.2 Sol max。完整回归沿用下节的隔离启动方式。测试目录用新建的空用户库，迁移检查指定本轮独有的 `--work-dir`。九套共 90 条命令通过。另跑的专项测试与全套有交集，计数分别报告。

| 专项 | 可观察的通过条件与结果 | 仍须区分的边界 |
|---|---|---|
| [成熟度](../08-maturity/050-persistence.md) | 检查列表能到全部 185 个评估点。首次保存后继续修改再换步，成功和校验失败均沿用原 ID，再存后只有修订 2 的一个项目。双窗口删除后核对记录，取消时保留草稿。Issue 与评分两份草稿依次取消，不丢失列表历史。最终合并前端的 7 条浏览器路径通过 | 旧资料迁入、重启、恢复和交换文件用隔离库。未迁入真实项目 |
| [macOS](../../apps/macos/SAPDWiki/README.md) | 最终临时宿主用独立应用标识，360 项窗口、重启、回访及图谱交互检查通过。文件和评分表复测 95 项通过。实测标准 8.1.1.10 原行、两个键盘焦点、图谱缩放与服务返回 | 文件选择通过 WebKit 委托注入取消或测试文件。未由用户手动选取，密集图仍需人工判断。未验签名安装、正式后端及 Windows 实机 |
| [协议和协作](../06-implementation/protocol-acp-b5-0.5.0.md) | 两代服务和两代 SDK 客户端、已安装桥接共六组通过。异常重启保留两项结果未知的投递，刷新不重发。两窗口竞争写入返回 409 后读取原任务 | 现有独立程序收到消息后仍约 120 秒超时。仅用合成数据，未测付费代理或真实模型首答 |
| [发布预检](../06-implementation/data-publication-rehearsal-0.5.0.md) | 独立数据回归 81 项通过。未裁剪的重导结果保持 2,535 条环境关系。候选 39 个变化，恢复后 537 文件逐字节一致。两平台目录拒绝重复目标及来源重叠，保留既有文件 | 两种结构使用占位后端。原演练库预检仍阻断。三份历史工作簿未匹配，不处理实际发布或用户库 |
| 本机正式数据 | 538 文件中更新 24 个。81 项历史回归、8 个独立导出入口、打包版本一致性及 15 阶段 Web 验收。5173 已核对 223 个标准定位和 534 条引用 | 用户库与原始表未改。安装包升级和回退仍需实机验收 |

集成后补跑 `node tests/maturity_store_frontend.mjs`，以及下列六个 Python 测试模块共 67 项。图例、当前对象、环境主数据、原生界面、Issue 导航、搜索状态另行复测。测试资料保存在本机 `artifacts/050/batch5-20261227/`，不随仓库发布。

```sh
PYTHONPATH=src .venv-local-mcp-web/bin/python -B -m unittest \
  tests.test_maturity_store tests.test_maturity_upgrade tests.test_macos_desktop_workspace \
  tests.test_content_offline_bundle_t5 tests.test_prepare_windows_electron_runtime tests.test_verify_windows_runtime
```

## 0.5.0 第四批开发与复验

以 `3ba131d` 为基线。完整套件需要先在独立副本启动本机测试服务，指定空闲端口、临时 MCP 根和导出目录。两端使用同一运行标识。健康检查须核对运行标识及 `memory://isolated-web-dev`，避免探测或写入用户正在查看的 5173。以下变量由测试执行者指定。

```sh
node scripts/run_project_test_suite.mjs --suite full --url "$URL" --runtime-label "$LABEL" --ephemeral-user-state
```

| 专项 | 本轮实测 | 未覆盖或失败 |
|---|---|---|
| [本地保存](../08-maturity/050-persistence.md) | 显式挂载、旧项目迁入、评分重开、锁定、报告、备份与另库恢复。9 次服务及 5 次命令行拒绝均无路径泄露 | 真实客户资料、断电及安装升级 |
| [桌面窗口](../../apps/macos/SAPDWiki/README.md) | 独立 Swift 宿主加载真实前端，144 项窗口、缩放和键盘断言及 45 项原生对话框断言通过 | 超出当前屏幕的尺寸只测布局计算。未安装 DMG 或 Windows 包 |
| [协议与协作](../06-implementation/protocol-acp-b4-0.5.0.md) | 合成数据和图像，双 SDK 与已装桥接，ACP 与 A2A 回环重接。独立验收 877 项断言通过 | 同包独立列举命令两代均超时。未调用付费代理。协议计时不含模型作答 |
| [数据候选](../06-implementation/data-publication-rehearsal-0.5.0.md) | 26 项措施、46 对岗位、4,893 行标准、AP 与 DT、环境投影，三类导出和 537 文件恢复 | 三份历史原件未匹配。正式库、受保护包、环境关联与服务释义未变 |


已通过九套共 90 条工程命令。专项测试独立执行。桌面试用流程还覆盖取消、确认和 App 与服务同时重启。退出后副本从列表移除，历史修订仍保存在测试库。正式库不参与测试。导出故障复验逐条核对 15 个命令的输入数据库、迁移表及预置输出文件。

## 0.5.0 R5.2 共享界面与能力关系图谱

使用真实知识接口和隔离用户数据。浏览器检查覆盖 1100×760、1280×720、1440×900、1728×1080。工程检查通过后，仍须单独核验安装包与桌面运行时。

| 页面 | 回归要点 |
|---|---|
| 返回与对象 | 搜索结果、条款详情和服务详情往返核对对象 ID、筛选、焦点与滚动。七个作用域保留各自颜色。首个模块或措施分别核对类型、名称和可见性，其余关系保持锚点和数量。 |
| AP / DT | 8 阶段、7 过程。搜索“外包”“采购成品软件”“采购云上应用服务”分别命中 8、4、2 阶段。无结果清除旧详情。核对每个过程的场景数 8、5、5、4、2、2、5，策略可独立定位。 |
| 标准与环境 | 检查八类标准、分组目录、次级字段命中、原字段定位、冻结列和详情返回。环境保留双视图，1100 像素宽度可展开对象树并选择子类。 |
| 能力图谱 | 每窗 91 个关注点、32 个 L2、13 个上层目录。逐图核对节点身份和边端点，测量节点、文字、角标和非相邻连线。分别记录碰撞、穿越及线线交叉。检查聚焦还原、服务回访、拖动、标准 19、23、27、34、44 项展开和收起。 |
| 成熟度 | 分段切换、模板建项与取消、空白定位、显式首项恢复、单维保存和重启、只读与试用、检查与结果、四段门禁、客户报告和研判稿隔离。 |

`tests/test_native_ui_entry.py` 校验离线资源、图谱按需加载顺序及缺文件拒绝。治理上限按实际文件逐项计量。新增四份样式和两个图谱组件，纳入共享外壳脚本。阶段键和环境树只在既有高优先级选择器范围内覆盖旧样式，同步删除其他层的冲突声明。新增样式的强制声明分别为生命周期 25、环境 1、共享对象和图谱 0，原有四份样式合计减少 26。

## 0.5.0 R4.2 字典、标准与回访

沿用 R3.1 的共享外壳。Web 使用项目真实知识包。需写入的测试只在临时用户库与隔离成熟度工作区执行。

| 入口 | 验收方式 |
|---|---|
| [安全能力清单](http://127.0.0.1:5173/#/knowledge/capabilities) | 查询 T-AS.AD-02 只计 1 项，父级仍可见。收起后按回车能重新定位。查询 T-AS.AD 在四个直接命中间循环。从映射页返回，核对原行、展开、滚动、搜索词和详情。 |
| [作用域](http://127.0.0.1:5173/#/knowledge/scopes)与[技术服务](http://127.0.0.1:5173/#/knowledge/technical-services) | 当前知识包的 I-US 作用域关联 14 项服务，本域分组有 8 项。切到 I-AP 后显示 37 项并关闭旧详情。Esc 关闭时焦点回到触发行。 |
| 业务表格与标准 | 对环境、模块、措施、职能复验换组、窄窗和详情返回。管理工作和流程的原行仍能回访。等保三级 8.1.2.1 宽屏可展开全文，窄窗保留正文。DT-01 横向滚动时固定编号及表头。 |
| 评分与历史记录 | 只读示例无自动选中，无改分写入。Issue 用原字段坐标复验作用域、流程、工作和能力清单，核对标记刷新后的可见性与焦点。错误对象不得借同名或相近位置通过。 |

自动回归入口为 `scripts/audit_issue_navigation_regression.mjs`、`scripts/audit_frontend_p1_4_reference_tables_contract.mjs`、`scripts/audit_frontend_p2_product_workspace_contract.mjs` 和 `tests/test_native_ui_entry.py`。本机实测记录在 `artifacts/050/r42/`。桌面安装包另行验收。

## 0.5.0 R3.1 共享前端

从第三批 `8993986` 进入正式组件。另起临时回环服务，使用真实知识包、隔离用户态和独立成熟度工作区。新建、删除、批量重试、恢复和故障注入均避开 5173。

| 路径 | 复验要求 |
|---|---|
| 全局界面与内容 | 在 1440×900、1280×720、1100×760 逐页核对工作概览、表格、地图、指南、目录、详情与抽屉。检查键盘和减弱动态。业务正文保留，隐藏文件名、导入定位和追溯面板等非业务元数据 |
| 搜索与跨页返回 | 顶栏、⌘K 和首页均可进入搜索。冷启和已加载后分别确认命中行展开、滚进视窗、重绘稳定。标准筛选不因旧行已过滤而报警，失效的真实引用须给出重新选择提示 |
| Issue 与收藏 | `node scripts/audit_service_annotation_compatibility.mjs --baseline` 对照旧服务批注，浏览器验证折叠项、冷启动和延迟加载。校验 503 后草稿、重试、完整或部分提交。两个 HTTP 处理器删除收藏时均按原键区分字面百分号与路径分隔符 |
| 成熟度 | 项目原件只读，试用独立。检查目录 276 初值、260 下限、520 上限及可用宽度，检查未修改翻页无写入、项目重启、评分与报告。评分依据与业务证据仍可用 |

2026-12-26 三档窗口各覆盖 38 个页面，共通过 490 项检查，留存 166 张实拍。旧版四个服务锚点在分片延迟 700 毫秒后均能回访。CSF Tiers 实际无编号行写入前查询版本，延迟 2.6 秒时保留草稿，重试仅保存一次。成熟度三档初值均为 276，最窄窗口随主评分区余量限至 454。随后补齐标准明细加载及重试中的主动打断，定向复验，最终源代码通过 66 条项目检查。

新入口和离线资源用 `tests/test_native_ui_entry.py` 核验，收藏用 `tests/mcp_integration/test_favorite_identity_050.py` 复核。测试结果和截图存放于本机 `artifacts/050/ui/`。已安装应用、正式用户库迁移和外部客户端联调需单独验收。

## 0.5.0 第三批隔离验证

以第二批 `1989f84b` 为起点。重跑时为服务指定空的临时目录、回环地址和内存用户态。稳定预览、真实用户库与正式包均不用作可写测试目标。

| 范围 | 复验入口 | 验收条件 |
|---|---|---|
| A [存储与原件](../08-maturity/050-storage-rehearsal.md) | `tests/test_maturity_upgrade.py`、`scripts/audit_maturity_p2_regressions.mjs`，再从网页建项、重启、下载和回退 | 核实原快照、判据、输入与结果。原件没有足够依据时只读，不计入可用结论。写盘中断可续办，备份损坏拒绝回退 |
| B 真实页面设计 | `node scripts/audit_native_ui_b_050.mjs <R3.1 交互稿目录>`，另用浏览器逐页操作 | 案例覆盖工作概览、服务、标准、能力和成熟度。1440×900、1280×720、1100×760 分别实测工具栏高度、四列表格、提示清理、跨页返回和减弱动态。目录和实拍独立留存。无非空 L4 样本 |
| C [MCP 和协作](../06-implementation/protocol-acp-acceptance-0.5.0.md) | 两个独立解释器和本机回环服务。验收先核实际版本，再测协议、中文和图片边界、任务恢复 | 401 项协议检查、164 项边界检查、221 项协作检查通过。真实客户端、真实代理及其首答时延未测 |
| D [修复与恢复](../06-implementation/data-repair-rehearsal-0.5.0.md) | `scripts/rehearse_data_repair_050.py`、`tests/test_data_repair_050.py`、`scripts/audit_frontend_p1_4_reference_tables_contract.mjs` | 46 对双向一致。原 4,670 项定位不变，新 223 项逐条核对。恢复 537 个文件逐字节一致。26 项来源已经确认，旧库缺少文件标识、哈希和逐项引用时三个完整导出必须拒绝 |

2026-12-26 在独立集成副本上运行提交检查 65 条通过。合并回归启用旧数据和新候选只读检查，共 124 项通过，无跳过。A 组 7 次网页验收覆盖过期指纹和原件找回，测试目录重名引发的首次失败已修正并重跑。B 组三档窗口 268 项检查通过，复核 71 个实际输入与 66 张实拍。三类整包导出拒绝写入按安全边界通过，发布资格仍受 OI-207 阻断。

本机验收资料位于 `artifacts/050/`。共享页面的原件读取和岗位关联属于现有业务合同。第三批 R3.1 的浏览器实测使用本地只读交互稿，不能用于关闭已安装应用或正式数据的验收项。

## 0.5.0 第二批提交复验

第二批 [`1989f84`](https://github.com/kim1st0913/SAPD_Wiki/commit/1989f84b9d0003882dc7f2d79d37c26ef7175fd5) 包含下列 0.4.3 开发期成果。提交前在独立检出目录使用临时回环端口和内存用户态执行 `node scripts/run_project_test_suite.mjs --suite pre-commit --url <隔离服务地址>`，通过 65 条命令。

- 源码检出后仍需在本机配置依赖、只读知识库和前端数据副本、受保护基线的恢复报告、对照工作簿及业务设计。异地检出可用 `SAPD_MATURITY_BUSINESS_SPEC` 指向既有 V2.1 规范。这些输入均不作为新增源文件提交。
- 成熟度需分别验证旧记录只读打开及原件下载、已锁定项目原子更正失败保护、跨页过期修改、保存失败后继续输入和一次点击重试。最终报告以同一项目和同一修订为准。重试测试模拟两次失败后使用真实隔离服务保存，重新打开核对修订及输入内容。
- 本轮未对稳定用户库执行迁移，未重打安装包。网页自动验收不涵盖原生窗口、真实客户端与应用升级。

## 0.4.3 开发期的第二批验证与环境

给用户看效果的 Web 入口固定为 [5173](http://127.0.0.1:5173/)，在主工作区用 `python3 scripts/dev_server_guard.py --port 5173 --status` 检查。它保留项目用户库和本机 MCP 配置。写入样本、模拟错误、批量回归使用独立回环端口、临时用户态、空评估目录和独立导出目录。禁止在 5173 中造数。桌面安装要单独验收。

当次主工作区给 5173 配置了独立的成熟度试用目录。该目录不属于正式用户库。恢复本次体验时先确认 5173 无占用，使用 `SAPD_MATURITY_WORKSPACE_DIR="$PWD/artifacts/043-next/preview-5173" python3 scripts/dev_server_guard.py --port 5173 --start`。仅使用默认启动参数时，成熟度沿用原有浏览器存储路径。

| 范围 | 本轮证据 | 尚未覆盖 |
|---|---|---|
| [成熟度](../08-maturity/043-isolated-workspace-acceptance.md) | 新建、绑定、导入取消和确认、评分、报告、归档、试用、进程重开。旧项目先验证原修订、判据和知识版本，再确认续评 | 生产迁移、真实 Office 编辑、全部文件故障和桌面持久化 |
| [界面](../../DESIGN.md) | 53 个地址、14 个侧栏入口、44 组尺寸和缩放，含失败保稿、原格焦点、导航快切和延迟加载。入口、业务交互和视口分别统计 | 实机触摸和桌面容器。回到标准单元格后可手动再展开来源 |
| [协议候选](../../tests/protocol_043/README.md) | 两代 SDK 同库五工具对照、合成 ACP 子进程、A2A 回环、双 HTTP 入口及人工留稿 | 真正的第三方客户端、真实代理和跨机通信 |
| [数据核查](../06-implementation/data-quality-audit-0.4.3.md) | 沿用历史裁定，核对来源、投影和发布预检。普通审计用于生成明细，严格审计仍因已知缺口退出 1 | 修复、审批、正式重导和恢复演练 |

`pre-commit` 增加合成数据反例、独立工作区和旧版续评回归。执行成熟度 HTTP 验证时，默认读取隔离项目与摘要。只有在可丢弃的测试工作区才给 `scripts/frontend_smoke_check.mjs` 加 `--maturity-trial`。该选项要求临时用户数据库和非 5173 回环端口。脚本创建固定示例的试用副本，核对计算、表格导出及冲突后丢弃。专用目录内保留测试修订，使用结束后按该目录整体回收。

## 流程总览

以下为完整工程 / 发布流程；局部修复只执行与变更相关的环节。发布范围内的必需门禁仍须完成。

1. 范围确认：确认本轮是否涉及代码、前端、数据、用户库、导出或打包。工作区脏时，只 stage / 提交明确相关文件。
2. 静态检查：先跑语法、脚本入口和交付契约静态审计。
3. 数据边界：确认 GitHub 不同步数据、正式 JSON 包边界、受保护字典 / 标准 / 生命周期基线未破坏。
4. 业务数据契约：按变更范围执行能力、环境、LC-AP / LC-DT、字典引用、搜索索引等专项审计。
5. 5173 运行态：固定只验 `http://127.0.0.1:5173/`；先确认服务，再跑内容 smoke 和页面 smoke。
6. 用户写入链路：用户库 schema、批注、Issue、数据篮和导出只在临时库或明确测试库上验证，不污染真实用户库。
7. 打包前闸门：DMG 与 5173 一致性契约、Runtime helper、base DB、空用户库模板和本轮授权变体规则必须通过。
8. DMG 构建：发布链路必须强制重建 backend，并只生成当前发布合同明确授权的变体。
9. DMG 产物验收：逐个校验本轮授权的 DMG、codesign、Info.plist、包内空用户库、Runtime `--check-only` 和核心页面 smoke；仅在双变体范围内比较授权差异。
10. 人工 UAT：只验证自动化不能覆盖的桌面窗口、授权弹窗、系统设置、文件保存位置、菜单和真实用户操作。

## 自动测试套件

| 套件 | 可独立执行 | 主要命令 |
|---|---:|---|
| `static` | 是 | Python / Node 语法检查、测试 runner 和 smoke 脚本检查 |
| `boundaries` | 是 | `check_github_data_boundary.py`、`audit_json_package_boundary.py`、受保护基线审计 |
| `data` | 是 | 字典引用、搜索索引质量、能力映射、LC-DT 策略矩阵、模块 / 措施目录审计 |
| `frontend` | 是 | 前端治理、按需加载、路由刷新、滚动 owner、搜索状态、全局搜索锚点审计 |
| `runtime` | 是 | 5173 服务状态、内容 smoke、搜索 / 能力 / 环境 / 生命周期 / 标准页 smoke |
| `mcp` | 是 | MCP Core、策略签名、控制面 v2、匿名回环 HTTP、双入口来源、Sidecar 和设置页合同 |
| `user` | 是 | 用户库治理、批注锚点、批注完整性、迁移临时库、数据篮 / 导出 API smoke |
| `delivery` | 是 | DMG / 5173 一致性、报告 manifest / 导出鉴权、离线前端包和产物验收行为回归，不构建 DMG |
| `core-regressions` | 是 | 内容候选、内容发布、导入审批生命周期及 Electron 桌面壳层回归；包含在 `full` / `release-full` |
| `dmg-build` | 是，但需显式授权 | `SAPD_WIKI_REBUILD_BACKEND=1 apps/macos/SAPDWiki/script/package_dmg.sh` |
| `artifact-validation` | 是，但需先完成本轮 DMG 构建 | 使用同一 `SAPD_WIKI_BUILD_STAMP` 验证本轮授权的 DMG、挂载内容、签名、版本 / 平台 / 架构、当前源码 backend、严格空用户库、Runtime 构建标记、关键文件 hash 和 `--check-only` |

独立复验已有构建产物时，必须显式复用构建时间戳：

```bash
# 双变体（默认）
node scripts/run_project_test_suite.mjs --suite artifact-validation --include-dmg-build --build-stamp YYYYMMDD-HHMMSSZ

# 仅验证当前发布合同授权的一个变体，示例为 no-license
node scripts/run_project_test_suite.mjs --suite artifact-validation --variant no-license --include-dmg-build --build-stamp YYYYMMDD-HHMMSSZ
```

也可通过 `SAPD_WIKI_BUILD_STAMP` 传入。只有同时包含 `dmg-build` 的链路才自动生成新时间戳。单独选择 `artifact-validation` 时，`--include-dmg-build` 只启用实包验收，不会构建。单变体执行同一套逐包检查，双包代码和 Runtime 一致性比较只用于双变体验收。单跑 staging 审计仍不能替代 DMG 实包验收。

查询可用套件：

```bash
node scripts/run_project_test_suite.mjs --list
```

只预览命令，不执行：

```bash
node scripts/run_project_test_suite.mjs --suite pre-dmg --dry-run
```

## 用例矩阵

| 用例 | 环节 | 触发条件 | 验收点 | 自动命令 / 人工动作 |
|---|---|---|---|---|
| TC-001 | 工作区边界 | 任意提交 / 打包前 | 只提交相关文件；不混入 JSON、SQLite、原始资料、导出包 | `git status -sb`；必要时定向 `git diff --check -- <files>` |
| TC-002 | 语法入口 | 任意代码改动 | Python / Node 入口无语法错误 | `node scripts/run_project_test_suite.mjs --suite static` |
| TC-003 | GitHub 同步边界 | 同步 GitHub 前 | 原始资料、SQLite、正式生成 JSON、导出包不进入 GitHub | `python3 scripts/check_github_data_boundary.py` |
| TC-004 | JSON 包边界 | 数据包、前端投影或打包前 | 正式 JSON 包无禁止字段 / 越界内容 | `python3 scripts/audit_json_package_boundary.py` |
| TC-005 | 受保护基线 | 字典、标准、LC、数据库或导出链路变化 | 字典 / 标准 / 生命周期基线不被清空或回退 | `python3 scripts/audit_dictionary_standard_baseline_integrity.py` |
| TC-006 | 字典引用 | 能力、环境、LC、维护包变化 | `type/id/code/title` 以权威字典为准，不跨粒度兜底 | `node scripts/audit_dictionary_reference_consistency.mjs` |
| TC-007 | 能力映射 | 安全能力页、能力数据或标准映射变化 | 关注点粒度关系、管理视角、技术视角、标准映射与源契约一致 | `python3 scripts/audit_capability_mapping_integrity.py` |
| TC-008 | 环境映射 | 信息化环境页或环境数据变化 | 不从服务级聚合反推模块 / 措施，不继承 H 列空值 | 环境专项审计 + 5173 环境页 smoke |
| TC-009 | LC-DT 矩阵 | LC-DT 表格、搜索、生命周期包变化 | 单行策略矩阵等于源表行级粒度，不按阶段全集扩展 | `python3 scripts/audit_lcdt_policy_projection_contract.py` |
| TC-010 | 前端加载 | `dataClient`、ViewModel、投影、缓存变化 | L0 / L1 / L2 / 关注点当前对象一致，不误用默认关注点 | `node scripts/audit_capability_viewmodel_contract.mjs` |
| TC-011 | 全局搜索 | 搜索索引、页面定位、路由变化 | `route + object_type + target_ref` 决定目标页面和锚点；按搜索专项用例矩阵验证 golden query、反例和字段边界 | `node scripts/audit_global_search_index_contract.mjs` + `python3 scripts/audit_search_index_quality_probes.py` |
| TC-012 | 搜索历史 | 搜索框、局部搜索或工作台搜索变化 | 不同业务域搜索历史隔离，删除 / 清空只影响当前域 | `node scripts/audit_search_state_isolation.mjs` |
| TC-013 | 滚动与按钮 | 工作台、表格、三栏布局、底部操作区变化 | 页面外层高度明确，面板是本地滚动 owner，按钮可触达 | `node scripts/audit_frontend_scroll_contract.mjs` |
| TC-014 | 5173 服务 | 前端 / 后端 / 数据改动后 | 5173 只允许默认 `stable` Runtime，首页和工作区投影正常；fixture、dev、ephemeral、自定义数据路径和显式测试 MCP Runtime 必须使用非 5173 端口，且被拒绝的 restart 不得停止现有 stable 服务 | `python3 scripts/dev_server_guard.py --status` + `PYTHONPATH=src python3 -m unittest tests.mcp_integration.test_reserved_preview_port` |
| TC-015 | 5173 内容 smoke | 打包前、数据改动后 | 核心数据包和 API `dataState` 为 `ready`；持久用户态不得调用成熟度报告写端点，报告拒绝门禁仅在 `USER_STATE_EPHEMERAL` / 临时 Runtime 验证 | `node scripts/frontend_content_smoke_check.mjs --url http://127.0.0.1:5173` + `frontend_smoke_check.mjs --page maturity` |
| TC-016 | 页面 smoke | 页面代码或路由变化 | 搜索、能力、环境、LC、标准页除页面壳和 health 外，必须验证各自真实业务 API / 数据资源；只有 shell + health 的假服务必须失败 | `node scripts/run_project_test_suite.mjs --suite runtime --url http://127.0.0.1:5173` |
| TC-017 | 批注锚点 | 批注、选区、高亮、页面锚点变化 | 批注能绑定稳定锚点，不泄露调试字段 | `node scripts/audit_user_annotation_contract.mjs` |
| TC-018 | 用户库 schema | 用户库、导出、打包 Runtime 变化 | 新用户库为 `user_schema_0.3`；真实用户库不被静默覆盖 | `node scripts/audit_user_db_governance_contract.mjs` |
| TC-019 | 用户写入 API | 数据篮、导出、工作台用户态变化 | 临时 Runtime 上创建、预览、导出、下载、删除闭环通过 | `node scripts/smoke_user_data_basket_api.mjs` |
| TC-020 | 打包一致性 | 任意 DMG 前 | DMG 与 5173 同源构建输入；允许差异进入白名单 | `node scripts/audit_mac_dmg_browser_parity_contract.mjs` |
| TC-021 | backend 构建输入 | 后端源码或 helper 变化 | helper 变化会触发 PyInstaller backend 重建；产物验收前后源码 hash 必须仍等于 backend source stamp | `node scripts/audit_mac_dmg_browser_parity_contract.mjs` + `artifact-validation:dmg` |
| TC-022 | DMG 构建 | 发布完整链路 | 禁止 external backend fallback，强制重建当前源码 backend，只生成当前发布合同授权的变体；双变体使用同一 build stamp 且只构建一次 backend | 双变体用 `release-full`；单变体按当前打包手册执行 |
| TC-023 | DMG 校验 | DMG 生成后 | 只接受本轮授权变体且版本、架构和 build stamp 匹配的 DMG；每个均通过校验并可只读挂载；Runtime manifest 版本 / 平台与 App Mach-O 架构一致 | `artifact-validation:dmg` |
| TC-024 | App 签名 | DMG 生成后 | DMG 挂载后的 `.app` 通过 codesign 验证 | `artifact-validation:dmg` 内执行 `codesign --verify --deep --strict` |
| TC-025 | 授权变体 | DMG 生成后 | 每个授权变体的 `SAPDWikiLicenseMode` 与发布合同一致；只有双变体范围才要求比较授权差异 | `plutil` 查 `SAPDWikiLicenseMode` + 人工打开验证 |
| TC-026 | 包内用户库 | DMG 生成后 | 包内 `sapd_wiki_user.sqlite3` 只含权威 `user_schema_0.3` 表和初始化元数据；全部业务表为空，不允许额外私有表 | `artifact-validation:dmg` 内执行只读 SQLite 全 schema / 全表检查 |
| TC-027 | Runtime 健康 | DMG Runtime 复制到临时目录后 | 每个 Runtime 构建标记合法；双变体范围还须彼此一致；不在启动时重算签名后的全树；`--check-only` 通过；API smoke 能访问核心路径 | 对本轮授权变体执行产物校验 + 临时 Runtime backend check |
| TC-028 | 首次启动体验 | 人工 UAT | 用户选择父级保存位置后创建 `SAPDWiki/import`、分类 `SAPDWiki/export` 和内部 `SAPDWiki/Runtime`；设置页可查看并在 Finder 中打开 | 打开 DMG 内 App，按首次启动流程验证 |
| TC-029 | 授权体验 | 人工 UAT | 本轮授权变体的授权行为与合同一致；双变体范围分别验证授权版激活和无授权版无窗口 | 人工打开本轮授权变体 |
| TC-030 | 导出体验 | 人工 UAT | 评估报告、评分表、模板、Issue 和诊断包写入设置的导出根目录及对应分类子目录，前端显示真实完成路径 | 在 DMG App 中逐类执行导出 |
| TC-031 | MCP Web 闭环 | 控制面、Sidecar 或 Web 生命周期变化 | 保护稳定端口，只停止自有进程。验证有效握手登记、错误与断开零登记、服务和连接与审计各自失败恢复、重复写入键零副作用 | `node scripts/run_project_test_suite.mjs --suite mcp` |
| TC-032 | 报告与导出回归 | manifest、用户状态或 Issue 导出变化 | 多线程及多进程报告索引不丢记录；JSON 或 schema / project / artifact 语义损坏均不覆盖；保存先鉴权且单次读取快照；普通下载不要求 Token | `delivery:user-state-regressions` |
| TC-033 | 成熟度本地交互 | 成熟度首页、持久化、滚动或删除弹窗变化 | 受控 demo 不进入首页摘要；跨项目 debounce 不丢内容；失败后成功可恢复；删除弹窗隔离全局 Shell、约束焦点并在关闭后恢复 | `frontend:maturity-p2-regressions` |
| TC-034 | 前端打包树一致性 | frontend-dist 或打包投影变化 | manifest 同时记录完整源码树和打包运行树摘要；任一组件漂移均使 strict current source 失败 | `delivery:bundle-artifact-regressions` + `audit_mac_dmg_browser_parity_contract.mjs --strict-current-source` |
| TC-035 | 多来源证据 | 来源导出、组合或 Workbench evidence 变化 | `source_file_id + source_hash + sheet + row + column + cell + raw_value` 全链路去重；不同文件相同可见单元格不得合并 | `data:multi-source-reference` |
| TC-036 | 数据库迁移与连接资源 | migration 或数据库连接初始化 helper 变化 | 单个 migration 的 DDL、DML 与记录原子提交，失败不残留部分结构；连接 setup 失败必须关闭已分配句柄 | `data:database-resource-safety` |
| TC-037 | 完整矩阵覆盖 | 内容候选 / 发布、导入审批或 Electron 变化，及完整回归 | `full` / `release-full` 各执行一次内容候选、内容发布、导入审批与 Electron 测试，不得漏测或重复执行；内容 / 导入 SQLite `ResourceWarning` 按错误处理 | `core-regressions:content-import` + `core-regressions:electron` |
| TC-038 | runner 资源收尾 | 测试命令启动后台后代进程 | 直接子进程成功、失败或被中断后，POSIX 进程组均被收尾，不残留端口、锁或 Sidecar | `tests.test_delivery_release_control.DeliveryReleaseControlTests.test_runner_cleans_descendants_after_direct_child_exit` |
| TC-039 | 审批和发布 | 暂存、重导、依赖或审批变化 | 未决人工冲突、跨表越界及预览漂移均阻断。验证审批回滚、导出失败保留旧包和内容候选版本核对 | `core-regressions:content-import` |
| TC-040 | 工作区回访 | 批注、草稿、清单或导航变化 | RASP 第二项到 SDO-23，记录后回到同一行，再回清单检查焦点。部分失败只重试失败项。两套服务验证旧库副本与恢复 | `frontend:issue-return`、`user:note-context` 及隔离浏览器 |
| TC-041 | 来源与分支 | 选择、来源或版本逻辑变化 | 同名对象按分支、表行与 ID 核对。目标缺失 404，冲突引用 400。版本未知、读失败、静默刷新和恢复分别验证 | `frontend:navigation-return`、`mcp:integration` 及隔离浏览器 |

当前结果见 [0.4.3 四组验收](../06-implementation/four-group-acceptance-0.4.3.md)。浏览器用例、离线包内服务脚本和安装态逐项留证。

## 搜索专项用例

搜索测试不是只验证页面能打开。全局搜索必须验证业务域覆盖、点击定位、反例排除、字段边界、分页计数和结果高亮；局部搜索必须验证业务对象队列、上一条 / 下一条和历史隔离。

| 用例 | 搜索范围 | 样例词 | 反例 | 验收点 | 自动命令 |
|---|---|---|---|---|---|
| SC-001 | 全局搜索 / 能力 | `RASP` | `数据中心` 不应漏入能力路由 | 命中 `安全能力`，路由为 `/capability-mapping`，结果携带 `route` + `target_ref` 或 `object_id` | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-002 | 全局搜索 / 环境 | `数据中心` | `ISSUE清单` 不应漏入环境路由 | 命中 `信息化环境`，路由为 `/environment-mapping`，点击可定位环境对象或对象关系节点 | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-003 | 全局搜索 / LC-AP | `Ansible` | `人工智能` 不应漏入 LC-AP 路由 | 命中 `生命周期`，路由为 `/development-security`，结果定位所属开发安全阶段 | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-004 | 全局搜索 / LC-DT | `数据脱敏` | `Ansible` 不应漏入 LC-DT 路由 | 命中 `/data-security`，覆盖服务 / 模块 / 措施和策略矩阵行级目标 | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-005 | 全局搜索 / 知识库 | `WAF` | `ISSUE清单` 不应漏入知识库路由 | 命中 `/knowledge/`，结果对象为服务、模块、措施或知识库路由，并可定位具体行 | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-006 | 全局搜索 / 标准 | `人工智能` | `数据中心` 不应漏入标准路由 | 命中 `标准 / 框架`，路由为 `/standards/`，对象粒度为 `standard_control` | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-007 | 全局搜索 / 工作台 | `ISSUE清单` | `人工智能` 不应漏入工作台路由 | 命中 `/workbench/`，对象类型为 `route` | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-008 | 全局搜索 / 大结果集 | `管理`、`组织` | 无 | `facets.total` 使用全量计数，结果窗口只返回当前页；`组织` 的 offset `100` 和 `460` 均可访问 | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-009 | 全局搜索 / 弱命中裁剪 | `密码`、`数据脱敏`、`应用页面水印` | `密码` 不提升弱上下文命中；`应用页面水印` 不串到 `数据内容水印` | 结果只保留目标对象标题或强相关命中，不靠关系上下文误召回 | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-010 | 全局搜索 / 空结果 | `zzzz` | 无 | 返回空结果窗口，`facets.total=0`，不出现假空态数据 | `python3 scripts/audit_search_index_quality_probes.py` |
| SC-011 | 全局搜索 / 能力关系定位 | `M-PM.PR-00` | 不能只打开关系图谱 | 字典结果进 `/knowledge/technical-services` 并展开服务行；能力关系结果进 `/capability-mapping` 技术视角并定位 chip | `node scripts/audit_global_search_index_contract.mjs` |
| SC-012 | 全局搜索 / 标准行定位 | `纵深` 或 `SEA-03` | 不能停在标准页首页 | 标准结果携带 `standard_control:<framework>:<table>:<row>`，点击后补入并定位具体标准行 | `node scripts/audit_global_search_index_contract.mjs` |
| SC-013 | 局部搜索 / LC-AP | `外包`、`部署` | 无 | `外包` 命中多个阶段；`部署` 按字段级 occurrence 计数，不只按阶段行计数 | `node scripts/frontend_content_smoke_check.mjs --skip-api` |
| SC-014 | 局部搜索 / LC-DT | `PR.07` | 无 | 命中策略矩阵行，`target_ref` 可定位到矩阵行或行内服务 / 模块 chip | `node scripts/frontend_content_smoke_check.mjs --skip-api` |
| SC-015 | 局部搜索 / 能力页 | `持续` | 无 | 上一条 / 下一条基于业务对象队列，选中能力行同步右侧详情，不靠当前 DOM 文本 | `node scripts/frontend_content_smoke_check.mjs --skip-api` |
| SC-016 | 搜索状态 / 历史隔离 | `capability`、`environment`、`lc-ap`、`lc-dt`、`knowledge`、`standards`、`workbench-issues` | 删除一个域历史不影响其他域 | 全局搜索与页面搜索状态隔离；各业务域搜索历史独立；IME 输入和焦点恢复不破坏查询 | `node scripts/audit_search_state_isolation.mjs` |

## DMG 打包完整验收

打包前先跑：

```bash
node scripts/run_project_test_suite.mjs --suite pre-dmg --url http://127.0.0.1:5173
```

当前发布合同授权双变体时，构建双 DMG：

```bash
SAPD_WIKI_REBUILD_BACKEND=1 SAPD_WIKI_ALLOW_EXTERNAL_BACKEND=0 SAPD_WIKI_DMG_VARIANT=all SAPD_WIKI_BUILD_STAMP=<本轮时间戳> apps/macos/SAPDWiki/script/package_dmg.sh
```

单变体发布不得使用 `release-full` 或上述 `VARIANT=all` 命令，应按 `docs/09-delivery/desktop-packaging-runbook.md` 传入明确变体，并执行同范围产物验收。

构建后必须记录本轮每个授权变体：

- DMG 变体、路径、大小、SHA-256；
- `Info.plist` 中 `CFBundleShortVersionString`、`SAPDWikiDisplayVersion`、`SAPDWikiLicenseMode`；
- 包内用户库只含权威 `user_schema_0.3` schema 和初始化元数据，全部业务表为空且无额外表；
- 每个 DMG 必须与本轮 `SAPD_WIKI_BUILD_STAMP`、版本和当前架构精确匹配，并通过 `hdiutil verify`；
- 挂载后的 App 必须通过 `codesign --verify --deep --strict`，并核对 `CFBundleShortVersionString`、`SAPDWikiDisplayVersion`、`SAPDWikiLicenseMode`；
- 挂载后的 Runtime manifest 必须匹配本轮版本 / 平台，App executable 必须支持目标架构；
- 挂载后的 Runtime 必须匹配本轮当前源码 backend，验收前后 source stamp 均匹配，复制到临时目录后通过 `--check-only`；
- 每个 Runtime 的构建指纹标记必须合法；双变体范围还必须彼此一致。App executable、当前源码 backend、前端树、基础库和内容资产库继续分别核对 hash，不对签名后的 Runtime 执行启动全树重算；
- 当前授权变体的人工 UAT；双变体范围还需验证授权差异。

验收失败时不得发布 DMG。5173 通过不能替代 DMG Runtime 通过；DMG 可打开也不能替代数据 / 用户库 / 授权模式验收。

## 失败处理

- 静态检查失败：先修脚本 / 语法，不进入数据或打包。
- 数据边界失败：停止提交和打包，先确认是否误改正式数据或生成包。
- 业务数据审计失败：如果是源数据 / ETL / 字典 / 标准 / SQLite / 正式 JSON 问题，按 `open-issues.md` 门槛建单；小范围代码回归直接修。
- 5173 smoke 失败：不进入 DMG 构建。
- DMG 契约失败：不打包；先修构建输入、backend hash、用户库模板或文档冲突。
- DMG 产物失败：不发布；保留路径、日志、失败命令和 SHA，必要时重打。
- 人工 UAT 失败：若自动验证未覆盖，补审计脚本或用例，再修复。

## 维护规则

- 新增长期测试必须优先接入 `scripts/run_project_test_suite.mjs`，再写入本文用例矩阵。
- 单次小问题验证不新增长期用例，也不单独更新 `progress.md`；在本次完成反馈中记录即可。
- 涉及发布、数据边界、用户库、搜索锚点、导出或 DMG 的回归，必须补长期用例或复用现有用例。
- 本文由 `docs/07-governance/governance-index.md` 和 `docs/README.md` 索引；若未来接入 CI，可把本文件作为 CI 分层依据。
