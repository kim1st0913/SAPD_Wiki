# CURRENT_STATE · SAPD Wiki

> 状态：`active` · 0.4.3 开发中 · 0.4.2 已冻结
>
> 更新日期：2026-12-21

范围与执行顺序见 [task_plan.md](task_plan.md)，最近验证见 [progress.md](progress.md)。设计和实现依据从 [文档索引](docs/README.md) 进入，未解决问题见 [Open Issues](docs/06-implementation/open-issues.md)。

## 当前安排

- 前置核对完成。评估时的源码集合指纹为 `e86f3fb90ce0`，基于 `f3973d7` 和当时工作树。它早于本轮提交准备和 Windows 检查修正。本地详单在 `artifacts/preflight-20261212/`，系统交接在 `artifacts/session-handoff-20261212/`。
- 基于 GitHub main `590421b` 的四组改动已集成到本地工作树。[四组开发与验收记录](docs/06-implementation/four-group-acceptance-0.4.3.md)覆盖现行 MCP、知识审批、工作区与 Issue、跨模块定位。正式用户库未升级，发布与新提交另行安排。
- 成熟度专项 A1–A8 及 D1–D5 已裁定。40 项用例是下一批验收目标。OI-202 优先保护已录入评分、导入预览、草稿报告和历史只读，现有项目不原位换模。
- 新协议专项使用 `codex/sapd-protocol-acp-20261212` 独立工作树。主控已整理[新版 MCP 与 Agent 协作实施方案](docs/06-implementation/protocol-acp-rollout-0.4.3.md)及隔离验收样例，本轮暂不发起 AGY 复审。现行版本已修正失败初始化误登记，隔离回归通过。保留现有单入口和依赖，OI-200 维持退役。
- 已确认全应用含 Dashboard 的 Apple Shell 与莫兰迪配色设计。先在独立 Web 测试环境验收实际交互，再验证桌面安装态。原型验收不能替代产品验收。OI-138 继续暂停。
- 首批按清单快进提交后，再开展成熟度、全应用界面、协议与 Agent 隔离样机、数据质量核查。OI-199、OI-203 至 OI-205 的剩余条件见问题登记。正式依赖、用户库及受保护数据保持原样。
- 正式页面继续走 dataClient 和版本化 API，对象身份以显式选中 ID 或后端同粒度响应为准。共享组件和界面延续 [DESIGN.md](DESIGN.md) 与[前端约束](frontend/capability-browser/AGENTS.md)。
- OI-201 安全运行 R2.1 维持独立本地 Demo，主版本不提供业务入口。恢复迁移另行决策。

## 运行与数据

- Web 稳定预览保留 5173，开发或临时用户态只能用独立端口。当前本机 MCP 采用 [loopback HTTP v2](docs/01-architecture/contracts/mcp/loopback-http-v2/README.md)，正式端点为 `http://127.0.0.1:28775/mcp`。旧证书与旧端口记录仅供追溯。
- 保留 5 个只读知识工具。默认关系与按需业务投影并存，生命周期派生、正式关联和展示投影分开。10 月的首答时效与方法覆盖只部分通过，30 秒与 180 秒目标尚未形成稳定验收。已修正方法单元字段的输出声明，仍需验证真实首答的采用情况。
- 12 月 12 日双库文件指纹与 10 月 26 日记录一致。基础库 `9633c30bda62`，内容资产库 `64824deda937`。前端数据 533 个文件，集合指纹 `305b168bf43d`。完整指纹在本地版本清单。历史 Batch 1 数字不作为现行库的基准。
- Phase 2 Batch 1 已切换能力、维护和共享查询投影。环境 Batch 2 仍待单独决定。保护合并单元格关系、来源、字典、标准及生命周期基准。
- 成熟度 V2.1 工作流使用 V1.6 静态运行资源，含 32 个 L2 能力、158 个等级行、632 个四维判据。只保留进行中与已完成两个固定测试项目，用户自建项目独立。V3 是提案，未迁移评分规则与历史结果。
- 成熟度隔离复现了零成功误记、旧复核进入新报告和旧草稿覆盖手调。下一步按 OI-202 验证只读历史、编辑态有效分、预览确认和写前修订核对。普通项目进行中按四态合计，模板工作区排除。
- 沿用 9 月 20 日决定。关注点不提供下级评估设置，L2 保留一处适用性与现状、目标两侧统一设置及清空。检查覆盖可编辑与只读两态。

## 发布与保护边界

- 0.4.2 以既有源码检查点和两份已存桌面包冻结，指纹见[打包手册](docs/09-delivery/desktop-packaging-runbook.md)。Web、macOS 和 Windows 开发版本均为 0.4.3，桌面端尚未重新打包。验收依据见[测试矩阵](docs/07-governance/project-test-workflow-and-case-matrix.md)。
- Windows 工作流手动触发，只生成后端。完整 no-license ZIP 由本地入口组装。历史 ZIP、macOS DMG、浏览器验收均不能替代新版本的实包验收。Windows 10/11 覆盖升级、macOS 原生行为和安装验证仍需按版本完成。
- 提交范围排除正式库、原始业务资料、用户报告、生成底图、私人交接与本地试验记录、系统配置及交付物。用户态测试使用临时数据。现有 V7 三文件会通过前端打包筛选，正式分发前需核对成品内容。
- 此前完整状态快照按本地资料保留于 `docs/05-archive/current-state-history/local/`，任务与日志快照保留于 `docs/05-archive/progress-history/local/`。归档中的旧操作顺序不再执行。
