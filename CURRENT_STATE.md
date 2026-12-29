# CURRENT_STATE · SAPD Wiki

> 状态：`active` · 0.5.0 开发中 · 0.4.2 已冻结
>
> 更新日期：2026-12-29

范围与执行顺序见 [task_plan.md](task_plan.md)，最近验证见 [progress.md](progress.md)。设计和实现依据从 [文档索引](docs/README.md) 进入，未解决问题见 [Open Issues](docs/06-implementation/open-issues.md)。

## 当前安排

- 第八批已推送 [a0ecdf0](https://github.com/kim1st0913/SAPD_Wiki/commit/a0ecdf0bda94c5d045fc6b11a7a121bab12556be)，收录第七批 44 个开发文件。提交前 66 条检查和 [GitHub Data Boundary](https://github.com/kim1st0913/SAPD_Wiki/actions/runs/52498347017) 通过。第八批开发已合入本机，未追加提交或发布。工程回归 91 条、打包前 82 条和产物核验 2 条均通过，三套检查有重合。0.5.0 保留 no-license 单版，安装与测试使用独立目录。Windows 暂缓。
- 全屏关窗改为退出全屏后再隐藏。独立宿主实测原生关闭动作返回原桌面，重开时保留草稿。⌘W 菜单映射和状态测试通过。桌面空间在复验期间发生切换，未能确认前台全屏 ⌘W 的完整效果。原应用标识的 Finder 启动、实际 Dock 重开、外接屏热插拔和实际网页进程崩溃未验。
- OI-207 和 OI-206 已关闭。32 项技术措施中已补登的 26 项共 534 条来源，以及 46 对岗位职能映射，在 Web、Mac 新装及升级后均与 12 月 27 日批准的版本一致。后续版本按[自动验收步骤](docs/06-implementation/data-publication-rehearsal-0.5.0.md)检查。运行目录或版本不一致时先排查装配和部署。160 项服务释义仍归专项，未写入本次数据。

- 第七批已推送 GitHub main [e1681e1](https://github.com/kim1st0913/SAPD_Wiki/commit/e1681e1b0dfcc77591e22826dfe24898b549056b)，收录第六批开发和图谱节点简化等 81 个文件。提交前 66 条检查和 [GitHub Data Boundary](https://github.com/kim1st0913/SAPD_Wiki/actions/runs/52133801473) 通过。第七批四组成果已纳入第八批提交。
- 第七批九套共 90 条工程检查通过。成熟度修复保存与出具报告的先后顺序，图谱四档首屏超界由 81 个视图减至 26 个。两代 SDK 完成五工具调用和回退，原装独立命令仍超时，真实模型首答未测。Mac 单版候选在独立目录通过新装、从 0.4.2 升级、重启、中断恢复和备份回退。

- 第六批已推送 GitHub main [78f914f](https://github.com/kim1st0913/SAPD_Wiki/commit/78f914ffa797e7cfb1e319ffc8b673f70e704009)，收录第五批开发、数据核查工具和文档共 58 个文件。提交前 66 条检查与 [GitHub 数据边界检查](https://github.com/kim1st0913/SAPD_Wiki/actions/runs/52108872765)通过。正式数据、用户库及安装包留在本机。
- 0.5.0 第六批开发从该提交并行分出，已纳入第七批提交。九套共 90 条工程检查通过，Web 与临时 Mac 应用均已复验单行评分导入和重开。测试入口固定为 5173。160 项安全技术服务释义由独立研究会话完成候选稿，尚未写入知识库。Windows 暂缓。

- 2026-12-27 已按用户三项确认切换本机查询库和页面数据至 `base-805df1d3765c540d`。AP 主活动 43 项归并为 36 项，DT-04、DT-05 分别保留 15、14 项服务，26 项措施补齐 534 条来源。先前 18 文件更新保留。5173 核对 538 文件及对应接口，安装版未变。见[当前版本与恢复](docs/06-implementation/data-publication-rehearsal-0.5.0.md)。

- 第五批已推送 GitHub main [e280fa8](https://github.com/kim1st0913/SAPD_Wiki/commit/e280fa8be2dc04e6cec18ff26d297d9c1423f2b9)，包含第四批开发和 R5.2 共 106 个文件。提交前 66 条检查、GitHub Data Boundary 和远端提交核对通过。随后四组开发已随第六批提交。

- 第五批开发沿用 R5.2。成熟度检查列表可定位全部 185 个评估点，离页和修订冲突时先保护本页输入。macOS 临时应用已核对精确回访、原生文件选择、下载和图谱焦点。未迁入真实项目，未替换安装版。
- 第六批[客户端与协作](docs/06-implementation/protocol-acp-b6-0.5.0.md)完成六组首查及审计核对。图谱、跨页回访和临时 Mac 的补验见[第六批验收矩阵](docs/07-governance/project-test-workflow-and-case-matrix.md)。
- 第五批[客户端兼容测试](docs/06-implementation/protocol-acp-b5-0.5.0.md)使用已装桥接和合成服务。独立列举原命令仍超时。协作页可在本机临时任务库核对中断任务，正式五工具入口和依赖不变。
- [独立导出](docs/06-implementation/data-publication-rehearsal-0.5.0.md)限于核准版本及字段。原演练库仍被拒绝。三份历史原件尚未找回，保留历史文件标识和审批范围。后续在目标安装环境核对数据版本、旧项目和报告恢复，保留真实用户目录。

- 第四批 [3ba131d](https://github.com/kim1st0913/SAPD_Wiki/commit/3ba131d45c58cec7173cf1cb452f0c9aecf433b4) 已推送，远端 main 与本地提交一致。包含 R3.1 和 R4.2 共 88 个文件，提交前 66 条检查及 GitHub 数据边界检查通过。第四批开发从此提交分出，验收使用隔离存储。后续替换以第五批三项确认为准。

- 0.5.0 已按用户确认的 R5.2 更新共享前端。[5173 Web 测试版](http://127.0.0.1:5173/)使用正式接口。可查看[数据生命周期](http://127.0.0.1:5173/#/data-security)、[能力关系图谱入口](http://127.0.0.1:5173/#/capability-mapping)、[标准](http://127.0.0.1:5173/#/standards/mlps-level-3)和[成熟度](http://127.0.0.1:5173/#/workbench/maturity)。R5.2 已随第五批提交。本机数据已切换，安装版另验。
- 第二批已推送 GitHub main [`1989f84`](https://github.com/kim1st0913/SAPD_Wiki/commit/1989f84b9d0003882dc7f2d79d37c26ef7175fd5) 并核对远端。第三批按[分工和验收范围](task_plan.md)从同一提交分出并已推送 [8993986](https://github.com/kim1st0913/SAPD_Wiki/commit/899398688aa214e73f5846ac77c77b914f5118c5)。65 条项目检查和 124 项合并回归通过，详见[验收矩阵](docs/07-governance/project-test-workflow-and-case-matrix.md)。写入演练仅用隔离副本，协议实验使用本机合成对端。

- 前置核对完成。评估时的源码集合指纹为 `e86f3fb90ce0`，基于 `f3973d7` 和当时工作树。它早于本轮提交准备和 Windows 检查修正。本地详单在 `artifacts/preflight-20261212/`，系统交接在 `artifacts/session-handoff-20261212/`。
- 首批已推送 GitHub main [`a9f0df82`](https://github.com/kim1st0913/SAPD_Wiki/commit/a9f0df82a16289f7b84c8ea4234420084a57670c)。[首批验收](docs/06-implementation/four-group-acceptance-0.4.3.md)涵盖现行 MCP、审批、工作区和跨模块回访。第二批将已验收的 0.4.3 阶段成果纳入 0.5.0。
- A 成熟度按 A1–A8 和 D1–D5 接入[本地工作区](docs/08-maturity/050-persistence.md)。本机常规服务和 macOS 新版默认使用独立工作区，5173 保留浏览器兼容模式。旧项目须在原环境查看，不自动迁入。隔离环境已验迁入、重启、锁定、报告与另库恢复。真实用户项目未迁入。
- C [隔离联调](docs/06-implementation/protocol-acp-b4-0.5.0.md)覆盖 SDK 1.28.1 和 2.3.0、合成图像、ACP 及 A2A 中断重接。两代 SDK 客户端和本机 mcp-remote 桥接通过。[独立 SDK 列举](docs/06-implementation/protocol-acp-b8-0.5.0.md)通过，原装 mcp-remote-client 收到回包后仍超时。正式默认入口不变，未调用付费代理。OI-200 维持退役。
- B R3.1 和 R4.2 保留 Apple Shell、字典和表格回访。Web 三档窗口均实测 38 个页面。[macOS 临时 App](apps/macos/SAPDWiki/README.md)已验证窗口、键盘、缩放与原生弹窗。安装态和 Windows 待验。R5.2 恢复 OI-138，四档 Web 几何验证通过，本批已用临时 App 复测。四个标准窗口 544 幅首屏无裁切。960×700 有 3 幅密图须选择全图。
- D [数据核对](docs/06-implementation/data-publication-rehearsal-0.5.0.md)已保留 46 对岗位关联、223 个标准定位及全部 2,535 条环境关系。旧版 39 文件联合候选仅供历史比对。
- 正式页面继续走 dataClient 和版本化 API，对象身份以显式选中 ID 或后端同粒度响应为准。共享组件和界面延续 [DESIGN.md](DESIGN.md) 与[前端约束](frontend/capability-browser/AGENTS.md)。
- OI-201 安全运行 R2.1 维持独立本地 Demo，主版本不提供业务入口。恢复迁移另行决策。

## 运行与数据

- 给用户查看新版的 Web 入口固定为 [5173](http://127.0.0.1:5173/)。自动回归、合成数据和协作样机用独立端口。当前本机 MCP 采用 [loopback HTTP v2](docs/01-architecture/contracts/mcp/loopback-http-v2/README.md)，正式端点为 `http://127.0.0.1:28775/mcp`。旧证书与旧端口记录仅供追溯。
- 保留 5 个只读知识工具。默认关系与按需业务投影并存，生命周期派生、正式关联和展示投影分开。10 月的首答时效与方法覆盖只部分通过，30 秒与 180 秒目标尚未形成稳定验收。已修正方法单元字段的输出声明，仍需验证真实首答的采用情况。
- 12 月 27 日实际查询库 `805df1d3765c`，父源 `188f20efed31`，资产库 `64824deda937`，前端 534 个文件。12 月 12 日的查询库 `9633c30bda62` 留作回退基线。
- Phase 2 Batch 1 已切换能力、维护和共享查询投影。环境 Batch 2 仍待单独决定。保护合并单元格关系、来源、字典、标准及生命周期基准。
- 成熟度 V2.1 工作流使用 V1.6 静态运行资源，含 32 个 L2 能力、158 个等级行、632 个四维判据。只保留进行中与已完成两个固定测试项目，用户自建项目独立。V3 是提案，未迁移评分规则与历史结果。
- OI-202 在隔离环境核对零成功零写入、当前可见评分、单维保存、导入预览、修订冲突与历史只读。首页按四种进行中状态统计自建评估，排除模板和固定示例。
- 沿用 9 月 20 日决定。关注点不提供下级评估设置，L2 保留一处适用性与现状、目标两侧统一设置及清空。检查覆盖可编辑与只读两态。

## 发布与保护边界

- 0.4.2 以既有源码检查点和两份已存桌面包冻结，指纹见[打包手册](docs/09-delivery/desktop-packaging-runbook.md)。Web、macOS 和 Windows 开发版本均为 0.5.0，已构建临时签名的 macOS ARM64 no-license 候选，未替换安装版。Windows 暂缓。验收依据见[测试矩阵](docs/07-governance/project-test-workflow-and-case-matrix.md)。
- Windows 工作流手动触发，只生成后端。完整 no-license ZIP 由本地入口组装。历史 ZIP、macOS DMG、浏览器验收均不能替代新版本的实包验收。Windows 10/11 覆盖升级、macOS 原生行为和安装验证仍需按版本完成。
- 提交范围排除正式库、原始业务资料、用户报告、生成底图、私人交接与本地试验记录、系统配置及交付物。用户态测试使用临时数据。macOS 排除 V7 演示页及配套脚本和样式，另核对最终镜像的实际内容。
- 此前完整状态快照按本地资料保留于 `docs/05-archive/current-state-history/local/`，任务与日志快照保留于 `docs/05-archive/progress-history/local/`。归档中的旧操作顺序不再执行。
