# SAPD Wiki 文档导航

> 状态：`active / primary documentation index`
>
> 更新日期：2026-12-26

从场景进入，不按目录逐个阅读。历史文件只用于追溯，不能覆盖当前合同和代码。

## 先看什么

日常恢复只读：

1. [`CURRENT_STATE.md`](../CURRENT_STATE.md)
2. [`task_plan.md`](../task_plan.md)
3. 本轮直接相关的 1—3 份专题文档

需要最近执行证据时再看 [`progress.md`](../progress.md)；需要长期决策时看
[`findings.md`](../findings.md)。

文档状态、归档和新增规则见
[`DOCUMENT_GOVERNANCE.md`](DOCUMENT_GOVERNANCE.md)。

## 按场景进入

### 项目现状和路线

- [`CURRENT_STATE.md`](../CURRENT_STATE.md)：当前实现、风险和恢复入口
- [`task_plan.md`](../task_plan.md)：未完成主线和下一步
- [`00-overview/project-vision.md`](00-overview/project-vision.md)：当前产品定位、业务版图和产品原则
- [`00-overview/project-roadmap.md`](00-overview/project-roadmap.md)：面向用户的路线说明
- [0.5.0 开发安排](../task_plan.md)　成熟度迁移演练、真实页面设计、协议隔离测试和数据副本修复
- 0.5.0 第三批　[成熟度存储演练](08-maturity/050-storage-rehearsal.md)、[界面与跨组验证](07-governance/project-test-workflow-and-case-matrix.md)、[协议与协作](06-implementation/protocol-acp-acceptance-0.5.0.md)、[数据修复与回退](06-implementation/data-repair-rehearsal-0.5.0.md)
- [0.4.3 四线实施方案](06-implementation/four-track-plan-0.4.3.md)　成熟度、MCP 与数据结构、Dashboard V7 独立原型、非成熟度业务与动线
- [0.4.3 首批开发与隔离验收](06-implementation/four-group-acceptance-0.4.3.md)　现行 MCP、知识审批、工作区与 Issue、跨模块定位的改动、复验入口和未决事项
- 0.4.3 第二批　[成熟度工作区与 40 项用例](08-maturity/043-isolated-workspace-acceptance.md)、[全应用界面](../DESIGN.md)、[协议与协作样机](../tests/protocol_043/README.md)、[数据历史裁定与缺口](06-implementation/data-quality-audit-0.4.3.md)。跨组结果见[测试矩阵](07-governance/project-test-workflow-and-case-matrix.md)。
- [`06-implementation/open-issues.md`](06-implementation/open-issues.md)　仍未关闭的问题

### 架构、API 和 MCP

- [新版 MCP 与 Agent 协作实施方案](06-implementation/protocol-acp-rollout-0.4.3.md)　SDK 2.x、ACP、A2A、客户端验证、工作包及回退。含[可运行的合成验收样例](../tests/protocol_043/README.md)，当前为实施草案。
- [`01-architecture/architecture.md`](01-architecture/architecture.md)
- [`01-architecture/api-field-contract.md`](01-architecture/api-field-contract.md)
- [`01-architecture/sapd-wiki-local-mcp-requirements-and-prd-v0.5.md`](01-architecture/sapd-wiki-local-mcp-requirements-and-prd-v0.5.md)
- [`01-architecture/sapd-wiki-local-mcp-certificate-and-trust-management-design-v1.md`](01-architecture/sapd-wiki-local-mcp-certificate-and-trust-management-design-v1.md)
- [`01-architecture/contracts/mcp/`](01-architecture/contracts/mcp/)
- [`01-architecture/sapd-wiki-mcp-current-detailed-design-2026-10-16.md`](01-architecture/sapd-wiki-mcp-current-detailed-design-2026-10-16.md)：当前 MCP 详细设计与实现快照（评审稿，供外部方案对比，不替代现行合同）
- [`06-implementation/sapd-wiki-mcp-implementation-plan-v1.2-2026-10-17.md`](06-implementation/sapd-wiki-mcp-implementation-plan-v1.2-2026-10-17.md)：MCP 实施方案与分阶段计划（待实施授权，包含写集、定向验收、回退和外部评审）

### 数据、导入和 ETL

- [`02-data-model/data-model.md`](02-data-model/data-model.md)
- [`03-import-etl/README.md`](03-import-etl/README.md)
- [`03-import-etl/import-rules.md`](03-import-etl/import-rules.md)
- [`03-import-etl/mapping-rules.md`](03-import-etl/mapping-rules.md)
- [`03-import-etl/import-approval-idempotency-and-retention-contract.md`](03-import-etl/import-approval-idempotency-and-retention-contract.md)
- [`03-import-etl/completed-sheet-business-confirmation.md`](03-import-etl/completed-sheet-business-confirmation.md)
- [`03-import-etl/github-local-data-initialization.md`](03-import-etl/github-local-data-initialization.md)
- [`07-governance/data-governance.md`](07-governance/data-governance.md)

### 前端和用户状态

- [`04-frontend/frontend-information-architecture.md`](04-frontend/frontend-information-architecture.md)
- [`04-user-guide/user-guide.md`](04-user-guide/user-guide.md)
- [`06-implementation/frontend-global-design-baseline-2026-05-30.md`](06-implementation/frontend-global-design-baseline-2026-05-30.md)
- [`06-implementation/local-data-layout.md`](06-implementation/local-data-layout.md)
- [`06-implementation/user-database-governance-and-stable-key-design.md`](06-implementation/user-database-governance-and-stable-key-design.md)
- [`frontend/design-handoff/implementation-specs/`](../frontend/design-handoff/implementation-specs/)

页面代码只能直接采用 `implementation-specs/` 中标记为 active /
implementation-source 的规格。Stitch 输出、截图和旧 brief 只是参考。

### 安全运行

> R2.1 边界说明（2026-09-17）：安全运行七页已从主版本运行时移入独立审阅 Demo。下列合同与规格链接保留作历史/迁移参考；可运行的独立副本及其归档材料位于 [`demos/security-operations-r2/`](../demos/security-operations-r2/)，主版本当前不提供 `/security-operations` 运行时入口。

- [`demos/security-operations-r2/archive/docs/06-implementation/security-operations-knowledge-prd-v1.md`](../demos/security-operations-r2/archive/docs/06-implementation/security-operations-knowledge-prd-v1.md)：产品范围、来源权威、内容版本和验收口径（归档）
- [`demos/security-operations-r2/archive/docs/02-data-model/security-operations-knowledge-data-and-mcp-contract-v1.md`](../demos/security-operations-r2/archive/docs/02-data-model/security-operations-knowledge-data-and-mcp-contract-v1.md)：对象、能力关系、威胁、指标、调研题、页面 API 与 MCP 增量合同（归档）
- [`demos/security-operations-r2/archive/docs/06-implementation/security-operations-knowledge-overall-design-v2.md`](../demos/security-operations-r2/archive/docs/06-implementation/security-operations-knowledge-overall-design-v2.md)：以 01-000 保护对象为唯一主轴的七页 candidate-only 图谱总体设计、来源关系、交互和验收矩阵（归档）
- [`demos/security-operations-r2/archive/implementation-specs/security-operations-knowledge-page-design-v1.md`](../demos/security-operations-r2/archive/implementation-specs/security-operations-knowledge-page-design-v1.md)：一级 `/security-operations` 与七个二级页面的前端实施规格（归档）
- [`demos/security-operations-r2/archive/docs/06-implementation/security-operations-knowledge-execution-plan-v1.md`](../demos/security-operations-r2/archive/docs/06-implementation/security-operations-knowledge-execution-plan-v1.md)：主控工作包、依赖门、写集与验收矩阵（归档）

当前索引仅保留上述 candidate-only 合同和归档材料作历史迁移参考；可运行副本是独立 Demo，主版本没有安全运行页面或其 API 入口。总体思路与 01-010 正文仍属于候选来源，未形成正式 apply / MCP 激活或发布验收。

### 成熟度

- [`08-maturity/requirements.md`](08-maturity/requirements.md)
- [`08-maturity/maturity-domain-model.md`](08-maturity/maturity-domain-model.md)
- [`08-maturity/maturity-data-model.md`](08-maturity/maturity-data-model.md)
- [`08-maturity/maturity-template-mapping.md`](08-maturity/maturity-template-mapping.md)
- [`08-maturity/assessment-rubric-dictionary-mapping-audit-2026-07-17.md`](08-maturity/assessment-rubric-dictionary-mapping-audit-2026-07-17.md)
- [`08-maturity/assessment-rubric-source-appendix-2026-07-17.md`](08-maturity/assessment-rubric-source-appendix-2026-07-17.md)

当前 OI-197 的 15 项业务裁定未完成前，不得把候选 Rubric 写入正式字典或评分规则。

### 测试和治理

- [`07-governance/governance-index.md`](07-governance/governance-index.md)
- [`07-governance/project-test-workflow-and-case-matrix.md`](07-governance/project-test-workflow-and-case-matrix.md)
- [`scripts/README.md`](../scripts/README.md)
- [`06-implementation/open-issues.md`](06-implementation/open-issues.md)

### macOS / Windows 打包和发布

- [`09-delivery/packaging-directory-map.md`](09-delivery/packaging-directory-map.md)
- [`09-delivery/desktop-packaging-runbook.md`](09-delivery/desktop-packaging-runbook.md)
- [`09-delivery/mac-dmg-browser-parity-contract.md`](09-delivery/mac-dmg-browser-parity-contract.md)
- [`09-delivery/release-acceptance-matrix-0.1.md`](09-delivery/release-acceptance-matrix-0.1.md)

Windows 仅在需要时构建后端，由本机脚本组装 x64 ZIP。macOS 在正式 Mac 主工作区生成 DMG。两端都需用当次产物验收。

## 历史材料

- [Windows 旧版安装器迁移记录](05-archive/delivery-retired-2026-12/windows-github-installer-migration-plan-2026-07-27.md)　仅供追溯

历史和退役材料统一从 [`05-archive/README.md`](05-archive/README.md) 进入。

以下内容不得作为当前执行依据：

- 已删除分支和旧 worktree 流程；
- Windows 旧版 NSIS、私有整包 Runner 和自动发布流程。
- ZIP alpha 试发流程；
- 已停用的固定执行线 / task ID 台账；
- 已完成阶段计划、旧截图和被替代设计稿。

## 新增文档前

优先更新现有入口。只有跨模块合同、数据 / 安全 / 发布边界、长期操作手册或用户
独立交付物才新增文档。

新文档必须包含：

- 状态；
- 目标读者；
- 权威来源；
- 验收或维护方式；
- 完成、替代或退役后的归档条件。
