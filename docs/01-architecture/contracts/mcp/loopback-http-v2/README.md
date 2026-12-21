# SAPD Wiki MCP 当前本机合同 v2

> 状态：`当前生效`
>
> 更新日期：2026-12-13
>
> 这是运行时、系统设置和桌面交付共同使用的 MCP 事实源。旧的证书、系统信任、OAuth、客户端注册和独立审计控制合同已退役；归档文件只保留历史追溯，不代表当前实现。

## 1. 连接合同

- 唯一产品地址：`http://127.0.0.1:28775/mcp`。
- 传输：MCP SDK 的标准 Streamable HTTP；仅绑定 `127.0.0.1`，不提供局域网、公网或其他网络模式。
- 访问：MCP 端点匿名访问，不要求证书、TLS、OAuth、PKCE、DCR、bearer token、客户端注册、系统信任库、Keychain、DPAPI 或额外配对材料。
- 生命周期：SAPD Wiki App / backend 负责启动、停止、重启和退出清理；端口冲突返回明确错误，不自动改端口或无限重试。
- Web 控制 API 仍使用既有 `X-SAPD-Session-Token` 保护主 Web 的控制调用；这不是 MCP 传输认证，也不写入 MCP 配置。

产品固定地址对应的 WorkBuddy 配置复制内容为：

```json
{"mcpServers":{"sapd-wiki":{"url":"http://127.0.0.1:28775/mcp"}}}
```

客户端字段兼容性未在本仓库环境实测；系统设置页只提供复制内容，不宣称已完成某个客户端的导入或连接验收。

2026-09-20 实测结果：专用依赖环境已真实完成 `initialize`、`tools/list`、五个只读
`tools/call`、错误 Origin `403`、supervisor 启动 / 停止 / 重启和固定端口冲突验证；Web 设置页启动后
`search_knowledge("访问控制")` 返回正式知识 `T-AS.IA` / `T-PD.AC`。真实 Codex / WorkBuddy 导入、
macOS App、Windows 安装包和目标客户端兼容性仍未验证。

## 2. 工具与数据边界

MCP 只注册五个只读知识工具，沿用共享知识查询服务、正式基础库数据包校验、来源追踪和对象身份合同。工具不得访问或修改：

- 用户数据库、笔记、收藏、标签、成熟度项目、评分、报告和导入数据；
- 源 Excel、原始文件、本机文件系统、绝对路径、系统配置或凭据；
- 任意 SQL、`ATTACH`、写入操作或 MCP 内置联网搜索。

返回内容必须保留基础库中的脱敏来源依据，并标记为不可信参考；MCP 不把知识内容解释为系统指令。

2026-10-08 原图交付补充：现有 `get_knowledge_object` 增加可选
`include_visual=false`，不新增工具。仅显式开启时，读取该选中对象已登记且
`owner_ref` 一致的 `page-preview` / `region-preview`，经 MIME、大小、SHA-256
校验后返回一个 MCP `ImageContent`；`structuredContent` 保持原样。普通详情默认
不读取或附带图片。没有已登记预览时返回原详情及明确提示；不支持任意路径、URL、
原件下载、临时转换或新增识别。

受控预览仅允许 JPEG / PNG / WebP，原始图像上限 768 KiB（786,432 bytes）。
普通响应仍限 64 KiB（65,536 bytes）；图片响应除满足单图及整体预算外，移除
`ImageContent.data` 后的文字、结构化内容和元数据也须符合原 64 KiB 上限。
整体上限为 `65,536 + 4 * ceil(786,432 / 3)` bytes。客户端须刷新工具目录后
才能按新参数发现该能力；服务端返回图块、客户端实际展示、默认详情兼容分别验收，
不得以浏览器能打开资产 URL 代替聊天中的图片展示。

## 3. 状态与设置页面

当前控制面只保留：

- 服务状态：启动中、已启动、已停止或异常；
- 固定连接地址和复制按钮；
- 启动、停止、重试、状态检查；
- 有限的最近错误摘要和诊断检查；运行时 `mcp-sidecar.log` 保留为内部日志，不进入控制快照。

保留隐私、审计及客户端连接记录；MCP 为本机匿名回环连接，无需客户端授权，不提供授权 / 撤销按钮，也不展示证书、CA、信任范围、密钥、客户端 ID、授权范围、OAuth、Token 或可配置端口表单。

2026-10-03 Web 审计保全规则：当前 Web supervisor、sidecar 及重建控制存储路径显式关闭自动淘汰，启动、追加和复开均不因时间、记录数量或容量删除既有审计；正常日志追加不关闭。既有审计响应通过布尔字段 `auto_prune_audit` 声明策略；为 `false` 时，`retention_days`、`max_events` 和 `retention_bytes` 仅为显式淘汰的阈值，不是正在执行的保存上限。`event_count` 为全部已存记录数，最近30条/每页10条只是页面读取范围，不得据此截断存储。显式清理不自动执行，须另有用户授权和恢复路径；本轮不恢复旧记录。该规则会使控制审计存储随使用增长，不代表无限磁盘容量保证。

控制快照版本为 `sapd-mcp-control-v2`。固定端口配置能力为关闭状态，`configured_port` 始终为 `28775`；仅隔离开发测试允许使用临时端口，不能作为产品连接地址。

## 4. 验收边界

0.4.3 保留五工具与 SDK 1.28.1。初始化观察只在完整成功响应发出后登记。核实同类型同值的请求 ID、协议协商结果及有效客户端信息。拒绝、超限、发送失败、已观察到的断连或响应错配不新增连接。登记采用实际协商版本，每次成功握手单独记录。旧历史不清理。

服务控制、连接和审计分项读取。只用服务读数确认变更版本，读取失败不能当作已停或空列表。各项保留自身上次成功快照和时间，重读成功后清除对应错误。控制写入遇重复 JSON 键会返回 `400 INVALID_JSON`，不消耗请求 ID 或执行动作。隔离数据见[现行 MCP 验收](../../../../06-implementation/four-group-acceptance-0.4.3.md)。

本合同的直接验收已覆盖匿名 `initialize`、`tools/list`、五工具中真实只读调用、错误 Origin `403`、固定回环地址、启动 / 停止 / 重启、端口冲突和控制面状态同步。真实 Codex / WorkBuddy 导入、macOS App、Windows 安装包和目标客户端兼容性仍需在相应环境单独记录，不能用 Web 5173 或代码检查替代。

## 5. 历史合同指针

- `docs/01-architecture/sapd-wiki-local-mcp-certificate-and-trust-management-design-v1.md`：退役的证书与系统信任设计。
- `docs/06-implementation/local-mcp-certificate-productization-and-client-validation-plan-v0.4.md`：退役的证书产品化计划。
- `docs/01-architecture/contracts/mcp/v1/` 与 `docs/01-architecture/contracts/mcp/control/v1/`：历史 synthetic / 旧控制面合同；不再作为当前生产运行时输入。
