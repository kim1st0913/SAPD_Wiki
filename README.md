# SAPD Wiki

SAPD Wiki 是一个本地优先、可追溯的安全架构知识系统。它将 Excel、DOCX、PPT、
Draw.io 和 Markdown 等资料转化为结构化知识，并通过关系工作台、桌面应用和只读
MCP 接口提供统一查询。

> 公开仓库只包含代码、合同、文档和脱敏样例，不包含正式数据、用户数据或安装包。

## 主要能力

- 安全能力、关注点、技术与管理视角关系浏览
- 信息化环境、对象、作用域、服务、模块与措施映射
- LC-AP 安全开发生命周期和 LC-DT 数据生命周期工作台
- 知识字典、标准 / 框架、来源证据和全文检索
- 成熟度评估、批注、待复核、数据篮和本地工作区
- 基于[本机 HTTP v2](docs/01-architecture/contracts/mcp/loopback-http-v2/README.md)的五个只读 MCP 知识工具

## 设计原则

```text
来源登记 → 解析与映射 → 质量检查 → 业务审批
        → 候选知识库 → 受控发布 → Web / App / MCP
```

- 后端负责 ETL、关系、评分、校验和数据投影。
- 前端只通过 `dataClient` / `/api/v1/*` 使用契约化数据。
- 基础知识、内容资产、用户状态和成熟度数据相互隔离。
- 知识更新必须可追溯、可审查、可验证、可回退。

## 当前状态

当前开发版本为 **0.5.0**。Web 测试入口为 [127.0.0.1:5173](http://127.0.0.1:5173/)，桌面交付范围见[打包手册](docs/09-delivery/desktop-packaging-runbook.md)。

0.4.2 已冻结。0.4.3 的现行 MCP、知识审批、用户工作区与跨模块回访已完成[首批开发和隔离验收](docs/06-implementation/four-group-acceptance-0.4.3.md)。第三批已推送 [8993986](https://github.com/kim1st0913/SAPD_Wiki/commit/899398688aa214e73f5846ac77c77b914f5118c5)。第四批 [3ba131d](https://github.com/kim1st0913/SAPD_Wiki/commit/3ba131d45c58cec7173cf1cb452f0c9aecf433b4) 包含 R3.1 共享前端和 R4.2 字典、表格与跨页回访优化，覆盖工作概览、知识库、成熟度、工作台与设置。Web 用于本机测试。正式用户库迁移和桌面安装包单独验收。

第五批 [e280fa8](https://github.com/kim1st0913/SAPD_Wiki/commit/e280fa8be2dc04e6cec18ff26d297d9c1423f2b9) 包含 R5.2 共享界面、成熟度本地工作区和第四批桌面、协议及数据演练工具。[数据发布预检](docs/06-implementation/data-publication-rehearsal-0.5.0.md)在副本中核对业务变化及恢复范围。后续经确认更新了本机知识库，原有用户项目和已安装应用保持不变。

第六批 [78f914f](https://github.com/kim1st0913/SAPD_Wiki/commit/78f914ffa797e7cfb1e319ffc8b673f70e704009) 已推送第五批开发和配套检查。第七批 [e1681e1](https://github.com/kim1st0913/SAPD_Wiki/commit/e1681e1b0dfcc77591e22826dfe24898b549056b) 已推送第六批成果。第七批开发保留在本机，见[当前计划](task_plan.md)和[使用指南](docs/04-user-guide/user-guide.md)。

详细状态见 [CURRENT_STATE.md](CURRENT_STATE.md) 和 [task_plan.md](task_plan.md)。

## 本地预览

```bash
python3 scripts/dev_server_guard.py --port 5173 --start
```

访问 <http://127.0.0.1:5173/>。工程检查入口：

```bash
node scripts/run_project_test_suite.mjs --suite quick
node scripts/run_project_test_suite.mjs --suite runtime --url http://127.0.0.1:5173
```

## 数据边界

不要向公开仓库提交源资料、SQLite、用户库、恢复包、DMG、Setup、凭据或其他构建
产物。安装包只携带受控基础数据和空用户库模板。

## 文档

- [项目愿景](docs/00-overview/project-vision.md)
- [当前架构](docs/01-architecture/architecture.md)
- [文档导航](docs/README.md)
- [桌面打包流程](docs/09-delivery/desktop-packaging-runbook.md)
- [数据初始化](docs/03-import-etl/github-local-data-initialization.md)
