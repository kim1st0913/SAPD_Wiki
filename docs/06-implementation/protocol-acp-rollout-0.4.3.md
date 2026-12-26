# SAPD Wiki · 新版 MCP 与 Agent 协作实施方案

> 状态 `draft` · 0.4.3 · 方案基线 `590421b` · 2026-12-21
>
> 本文保留方案和验收边界。首批 `a9f0df82` 之后的[候选代码、复验方法和限制](../../tests/protocol_043/README.md)已在独立环境运行。正式依赖、服务入口和客户端配置保持原样。正式行为见[本机 HTTP v2 合同](../01-architecture/contracts/mcp/loopback-http-v2/README.md)。

## 1　先做什么

**实施进展**　现行 SDK 1.28.1 的连接登记修复见[首批验收](four-group-acceptance-0.4.3.md)。SDK 2.3.0 候选与现行服务已做五工具同库对照。ACP 使用合成子进程，A2A 使用回环替身。仅在临时用户态、显式启用 `SAPD_AGENT_JOB_LAB=1` 的独立回环服务下开放 `/agent-lab/`。真实代理、外发、第三方客户端和交付包仍待另验。下文基线表保留制定方案时的情况。

**先在 1.28.1 修复连接误登记，冻结五工具基线。同时开发隔离的 SDK 2.3.0 适配器，保留一个地址、一组工具、一套查询服务。** Agent 协作走单独的受控任务接口。优先试验本机 ACP 会话，确有跨系统委派需求后再启用 A2A。协议版本、SDK 主版本和 SAPD 本机合同版本分别管理。

| 现在能动手的工作 | 交付与限制 | 接入条件 |
|---|---|---|
| 主控 ① 现行 MCP | M0、M1。固定服务、客户端与样例，修正连接记录，性能优化另作单变量对照 | 现行 SDK 上 `fixed-v1` 全通过，服务、连接、审计三类失败可分辨 |
| 新协议专项 | M2、M3。候选依赖、传输和五工具适配，独立目录与解释器 | M1 的测试和接口已定即可并行做样机，替换前须与 M1 合并并通过双版本验证 |
| Agent 协作 | G0 任务合同与合成样例先行，G1 和 G2 分别适配 ACP 与 A2A | 无需等待新版 MCP。G0 稳定后两种适配器可分开开发，真实执行分别启用 |
| 全局 UI | 先给出任务状态、取消、授权和结果草稿的交互用例 | 原型和正式产品分开验收。正式界面沿用全局 UI 确认节点 |

当前主控的四组开发仍按[主线计划](../../task_plan.md)分工。协议专项不在主控的 `transport.py` 或 `mcp_tools.py` 上直接抢改。先把 M1 的验收与工具合同固定下来，候选工作树合入同一基线后由一名集成人接线。

### 方案依据

| 已检查的层次 | 本轮证据 | 尚未证明 |
|---|---|---|
| 当前产品代码，合成库 | 17 项定向测试通过。两项初次受沙箱端口绑定限制，在临时回环端口复验通过。另有 16 项基线断言符合当前行为 | 基线断言含已知缺陷，不能当作修复通过 |
| 连接登记 | 非法初始化被拒绝，观察接口仍被调一次。旧版修复目标 16 项中只有该项未过 | 未断言真实用户库中已有错误记录，无清理操作 |
| SDK 2.3.0 隔离 ASGI 回放 | 以当前五工具的真实合成响应为固定输入，两种协议的目录、五项正文和结构化结果摘要与输入一致。新请求可无初始化直接调用 | 新 SDK 尚未在正式代码中执行同一查询。回放没有覆盖 SAPD 中间件、真实底库和客户端呈图 |
| 迁移风险 | 独立样例中默认高层工具接受额外字段。新版正文缺版本头或搭配旧版本头时，底层回放均返回 200，必须补分派前校验 | 当前 1.28.1 跑候选目标有 21/34 项不满足，含连带失败。这一数字不用于评价 2.3.0 |
| Agent 任务 | 模拟 ACP 子进程 2 项、模拟 A2A HTTP 4 项通过，含权限等待时取消、迟到结果和回执丢失 | 真实 AI、真实外发、操作系统隔离、进程重启后恢复及第三方互操作仍待验 |

逐项结果与研究证据指纹（本机 `spikes/protocol-acp-043/verification.json`） · 验收运行说明（本机 `spikes/protocol-acp-043/README.md`）

## 2　目标架构与业务闭环

```text
外部知识客户端 ── 本机唯一 /mcp ── 传输校验 ── 五工具适配器 ── 只读查询及受控来源
                                                               ↑
SAPD 工作台 ── dataClient ── 受会话保护的 /api/v1/agent-jobs ── 证据选择与版本核对
                                  │
                          任务记录、授权与结果校验
                             ├─ ACP 客户端 ── 本机受限子进程
                             └─ A2A 客户端 ── 已批准的远端服务
                                  ↓
                         待复核草稿 ── 人工决定是否采用
```

**示例任务为基于选中条目起草分析，并请第二个 Agent 复核引用。** 用户在标准表选中一行，工作台展示该行、所属框架、来源和知识版本。应用用明确 ID 读取一次证据，生成 E1、E2 等本次任务别名。用户看到将交给指定目标的内容后确认。ACP 先生成带别名的草稿。需要外部复核时，另建关联子任务，展示新的目的地与将发出的最少片段，单独授权。A2A 只收到获准的片段。回传意见按别名回到原位置，版本漂移或无依据的段落标记待核，禁止自动替换原文。

- MCP 单独即可满足现有知识查询。ACP 适合客户端主导的多轮会话，A2A 适合对方持有任务、可能在断线后继续的委派。一次任务只选一种适配器，禁止失败后自动跨目标重投。IBM 的同名 ACP 已并入 A2A，见 [IBM 说明](https://research.ibm.com/projects/agent-communication-protocol)。
- 产品地址仍为 `http://127.0.0.1:28775/mcp`，只在回环可用。业务编排复用后端只读服务，前端只走 dataClient。MCP 不接收执行、写库、文件或委派工具。已退役的 OI-200、第二端口和旧证书方案保持退役。
- 关闭协作功能后，查询、批注、成熟度和本地报告仍能独立运行。离线时只提供本机可用功能。涉及外部模型或网络的“本地代理”也适用外发审批。

## 3　MCP 与 SDK 改造顺序

### M0　冻结与对照

基线为 `mcp==1.28.1`，保留既有客户端可用版本，包括 `2025-06-18` 和 `2025-11-25`。目标协议 `2026-07-28`，第一轮对照固定 `mcp==2.3.0` 及 `mcp-types==2.3.0`。版本选择服务于可复现的迁移实验，发布时另核兼容性。参考 [版本与兼容](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning)、[SDK 迁移说明](https://py.sdk.modelcontextprotocol.io/migration/)、[旧客户端支持](https://py.sdk.modelcontextprotocol.io/run/legacy-clients/)和 [2.3.0 发布包](https://pypi.org/project/mcp/2.3.0/)。

1. 在两个解释器中分别构建当前及候选服务，使用同一合成库和同一份静态投影，禁止串用 site-packages。固定脚本、Python、SDK、数据指纹、工具描述和请求序列。临时端口只用于隔离测试。当前服务保持运行。
2. 五工具按 `search_knowledge`、`get_knowledge_object`、`get_related_knowledge`、`get_source_evidence`、`get_knowledge_version` 冻结顺序、输入输出模式、默认值、只读声明与样例。请求 ID 和关联 ID 分开校验。游标分别在各自进程续取，核对按序合并的行和结束状态，禁止跨版本混用游标。
3. 纳入同名多分支、关系方向与全量汇总、生命周期、材料方法单元、过期引用、无命中、图片开关和超限。先比较原始字段及顺序，若只允许某个动态字段变化，逐字段列在对照表。不得用“工具数一致”代替结果一致。

### M1　现行服务先修连接记录

| 代码位置 | 具体修改 | 验收 |
|---|---|---|
| [transport.py](../../src/sapd_wiki/local_mcp/transport.py) 中的 `TransportContractMiddleware.__call__`、`_record_initialize` | 解析请求时只保存待核候选。在 `limited_send` 收齐响应并确认成功发送后，检查 HTTP 成功、JSON-RPC 2.0、请求与响应 ID 同类型同值、没有 error、初始化结果含有效协商版本，全部满足才登记。记录返回的协议版本，丢弃无效候选 | 缺参数、拒绝、超限、超时、断开、ID 错配均零登记。成功一次只登记一次。失败诊断不改变原协议结果 |
| [control_store.py](../../src/sapd_wiki/local_mcp/control_store.py) 的 `save_observed_connection` 与 [审计](../../src/sapd_wiki/local_mcp/audit.py) | 现有表以观察记录为单位。保留历史，按请求生命周期防止同一响应重复写。不同请求的同名客户端不合并为“唯一用户”。工具调用与连接事件分开 | 重发、重试和两次独立初始化分别核对。严禁按自报名称授予权限。缺 clientInfo 的直调不创建客户端记录 |
| [控制服务](../../src/sapd_wiki/local_mcp/control_service.py)、[app.js](../../frontend/capability-browser/app.js) 的 `loadMcpControlPanel`、[设置](../../frontend/capability-browser/components/SystemSettings.js) | 主服务、连接、审计分别保存状态、错误、最后成功时间及快照。服务端由 ① 负责，设置消费由 ④ 负责 | 模拟各自失败和恢复。加载失败不显示空集、已停止或自动清理。存量记录不删除 |

### M2　迁移 SDK，保持业务输出

| 落点 | 工程任务 |
|---|---|
| [pyproject.toml](../../pyproject.toml)、[Windows 锁](../../requirements/windows-build-py311-x64.lock) | 在候选构建中单独解析 SDK 2.3.0 和 mcp-types，核对 `httpx2`、`jsonschema`、Pydantic、Starlette、AnyIO 与 Python 3.11 Windows x64 的 wheel 和哈希。代码直接使用的包须明确声明。保留旧构建清单供回退。 |
| [mcp_tools.py](../../src/sapd_wiki/local_mcp/mcp_tools.py) | 先提取共用五工具清单及其执行函数，复用 `_invoke`、输入归一、判据、来源与图片校验。候选首选低层 `mcp.server.Server`，显式提供 `on_list_tools`、`on_call_tool` 和 `get_tool_input_schema`。候选使用 `mcp_types` 模型。删除对 `_tool_manager._tools` 的依赖。 |
| 拟新增 `local_mcp/tool_contract.py` 与 `local_mcp/sdk2_adapter.py` | 固定每个工具的公开模式，用同一份模式做列举和调用前校验。顶层闭合，路径、枚举、互斥 ID、长度和额外字段沿用现有规则。JSON Schema 校验后仍执行现行业务检查。分别构造正文、结构化结果及图片块，禁止为省字节删字段。 |
| [base_query_service.py](../../src/sapd_wiki/local_mcp/base_query_service.py) 中业务投影的 `JSONRPCResponse` 预算 | 抽出独立的响应计量函数，按实际别名、序列化器、请求 ID 和封装计算大小。查询层可预估和分页，传输层最终复核。新旧 SDK 输出类型分离。 |
| [transport.py](../../src/sapd_wiki/local_mcp/transport.py)、[sidecar.py](../../src/sapd_wiki/local_mcp/sidecar.py)、[auth.py](../../src/sapd_wiki/local_mcp/auth.py) | 由 `build_transport_app` 组装，`Sidecar.build` 保持服务注入点。传输选项移至 `streamable_http_app`，明确无状态、JSON 响应、32 KiB 请求和回环主机。生产入口避免顶层导入退役 provider 和 v1 私有模块。历史调用隔离到旧环境测试。 |
| [打包器](../../scripts/package_backend_pyinstaller.py)、[Windows 策略](../../.github/windows-build-policy.json) | 检查 `ensure_runtime_dependencies`、旧版本安装提示、PyInstaller 模块与元数据收集、锁文件策略哈希及流水线。更新旧 FastMCP 测试导入和源码断言，改用实际 HTTP 结果。每平台启动、停止、端口占用、退出及还原分别验。 |

低层回放可保留原有目录，默认高层装饰器在本轮最小样例接受了多余参数。选择低层接口的代价是自行维护输入和输出校验。若未来高层接口能通过相同的闭合、异常和序列化测试，可再评估。不得把回放脚本中匹配固定参数的逻辑移入产品。

### M3　单入口分派与错误合同

先检查回环 Host 与 Origin、请求体和头大小。读入有界请求后，识别新版协议头、`Mcp-Method` 或 `Mcp-Name`、新版专用元数据和 `server/discover`。发现新版标记就检查其一致性，冲突时禁止退回旧处理器。保留无版本头的合法旧 `initialize`。应用的旧版日期白名单检查要移到分派之后，避免截断新版规范错误。普通 trace 或非协议 `_meta` 单独出现不作为新版判断条件。

```http
POST /mcp HTTP/1.1
Host: 127.0.0.1:28775
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
Mcp-Method: tools/call
Mcp-Name: get_knowledge_version

{"jsonrpc":"2.0","id":"r1","method":"tools/call","params":{"name":"get_knowledge_version","arguments":{},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
```

| 输入 | 预期 |
|---|---|
| 旧初始化 → initialized 通知 → 列举 → 调用 | 以协商版本继续。旧客户端可以省略初次握手的协议头。保留现有配置与响应形状 |
| 新版先发现或直接调用 | 两条都可达。发现返回 `supportedVersions`，随后按每个请求检查版本及能力。客户端名称可缺省 |
| 新版正文配旧头、版本头缺失、方法或名称不符 | HTTP 400，JSON-RPC `-32020`，不进入工具分派。按规范解码比较，方法和工具名称值区分大小写 |
| 新版必需的能力元数据缺失 | HTTP 400，`-32602` |
| 头与正文一致但请求版本未知 | HTTP 400，`-32022`，带 `requested` 和 `supported`。同一客户端按共同支持版本再试 |
| RPC 方法未知或工具入参错误 | 前者 HTTP 404、`-32601`。后者保留现行工具错误语义，未声明字段不能到达查询层 |
| 非法 Origin、主机错误、请求超限 | 维持现行拒绝行为，分别验证 403、421、413。每个失败请求零成功登记 |

按[新版 HTTP 规范](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)和[通用元数据](https://modelcontextprotocol.io/specification/2026-07-28/basic)分开处理错误。固定检查 8 KiB 头、32 KiB 请求、并发 4 和排队加执行 30 秒。现有 `replay_receive` 重放完请求即合成断连，候选须区分重放结束与真实断开，验证取消后释放并发名额、无第二个响应、慢查询不会长期占住入口。首版不开放订阅和长连接推送。

**图片决策**　保留正式入口当前行为，候选验证以单张 1 MiB 为上限、去图后 65,536 B、总包 1,463,640 B 为拟采用值。文档现为 768 KiB，当前实现见 [visual_limits.py](../../src/sapd_wiki/local_mcp/visual_limits.py)。分别验证 786,432、786,433、1,012,167、1,048,576、1,048,577 B，证实文字可辨、真实客户端可见、所有权与摘要匹配。未通过时不调高合同，另制受控小预览并复验。禁止缩减表格含义、自动取原件或一次返回多图。

## 4　Agent 协作落地

### G0　同一任务服务，两个协议适配器

在 `src/sapd_wiki/agent_jobs/` 新建以下模块。任务 API 走现有 Web 会话保护，独立于匿名 MCP。第一轮用临时数据库，正式持久化需按用户数据治理规则另验。

| 拟新增文件 | 函数及责任 |
|---|---|
| `api.py`、`models.py` | `dispatch`、`validate_request`。校验会话所有者、操作、白名单字段、类型及长度，拒绝任意 URI、可执行路径、脚本、凭据和本地路径 |
| `service.py`、`store.py` | `prepare`、`approve_and_enqueue`、`claim`、`request_cancel`、`reconcile`、`review`。持久化后再投递，按版本原子更新，重启先恢复状态 |
| `evidence.py`、`policy.py` | `resolve_exact_refs`、`build_manifest`、`authorize_dispatch`、`check_result`。绑定选中对象、来源、版本、许可范围与目的地，拦截未授权外发 |
| `acp_client.py`、`a2a_client.py` | 统一对上提供 `start(job)`、`cancel(handle)`、`reconcile(handle)`。适配器不得写知识库、用户笔记或最终报告。无可靠恢复能力时返回未知 |
| `runner.py` | 服务端单独启动受控执行器，初始每个目标最多一个活动任务。使用租约和递增代次防止旧执行器覆盖新结果。退出时撤销未发出的调度并记录在途任务 |

[api_server.py](../../src/sapd_wiki/api_server.py) 的 `SapdWikiRequestHandler.do_GET/do_POST` 与 [run_local_server.py](../../scripts/run_local_server.py) 的 `LocalHandler.do_GET/do_POST` 共同调用上述 `dispatch`。参照 [control_api.py](../../src/sapd_wiki/local_mcp/control_api.py) 的会话验证和闭合输入做法，单独定义响应白名单。两入口均验证 `X-SAPD-Session-Token`，该值不传给子进程或远端。[dataClient.js](../../frontend/capability-browser/dataClient.js) 新增 prepare/get/approve/cancel/review 方法。前端只传目标档案 ID，不能自选命令或 URL。

#### 首版 REST 合同

以下路径相对 `/api/v1/agent-jobs`。所有变更提交 `request_id`，已有任务同时提交 `expected_revision`。请求体上限拟定 32 KiB，超限提示缩小范围，不截断证据。任务建立仅保存待确认内容。

| 方法与路径 | 请求要点 | 成功与失败 |
|---|---|---|
| POST 根路径 | `operation` 限 `draft` 或 `review`，另传 `target_profile_id`、`knowledge_version`、`refs`，可选 `parent_job_id` | 201 返回预览、目标、版本、有效期和摘要。引用不唯一或版本变更返回 409，失效引用 404 |
| GET `/{id}` | 可选 `after_seq`，按事件序号增量读 | 200 返回状态、revision、可执行动作、脱敏进度与结果草稿。跨所有者返回 404 |
| POST `/{id}/approve` | 回传本次 `manifest_sha256`，有效授权只供该任务投递一次 | 202 入队。服务器重算摘要、核对目标及期限，变化则 409 并重新预览。拒绝或未授权返回 403 |
| POST `/{id}/input` | 绑定本次中断 ID。只接受允许的补充字段或已完成的带外授权引用 | 新增外发内容重新预览。禁止发送密码和原始 token |
| POST `/{id}/cancel` | 按版本申请取消 | 202 表示已请求。未投递任务可当场取消；在途任务等待对方确认。已终结则返回现态，不改写历史 |
| POST `/{id}/review` | `decision` 取 `accept_draft` 或 `reject`，携带结果摘要 | 仅允许匹配当前结果的人工选择。采纳仍为草稿，发布、导出或写笔记沿用原业务权限 |

创建示例使用合成引用。真实请求中的版本取自当前后端，不能以产品版本号代替。

```json
{
  "request_id": "r-001",
  "operation": "draft",
  "target_profile_id": "local-reviewed-writer",
  "knowledge_version": "base-fixture",
  "refs": [{"canonical_ref": "fixture://objects/public-a", "source_ref": "fixture://source/1"}]
}
```

**事务与数据**　建议独立的本机任务存储，首版沿用单机运行条件。以下为拟建字段，现有正式库不扩列。

| 表 | 最小键与内容 | 约束 |
|---|---|---|
| `agent_jobs` | job_id、owner_id、parent_job_id、operation、target_profile_id、state、revision、lease_epoch、lease_until、manifest_sha256、knowledge_version、expires_at、result_sha256 | job_id 主键。按 owner 和 revision 做条件更新。owner 来自服务端本机工作区身份，不接受客户端传入。无法取得稳定身份时只开会话内临时任务 |
| `agent_requests` | owner_id、request_id、action、payload_sha256、job_id、receipt | 前两列组合唯一。同键同内容返回原回执，同键异内容返回 409。幂等检查先于修订冲突判断 |
| `agent_dispatch` | job_id、attempt、adapter、message_id、session_id、remote_task_id、context_id、delivery_state、lease_epoch | job_id + attempt 唯一。发送前落盘，超时且无回执进入 unknown，禁止自动重发 |
| `agent_events` | job_id、seq、state、reason_code、created_at | job_id + seq 唯一。状态和事件同事务，不记录正文、推理、令牌、私有路径或原始日志 |
| `agent_evidence`、`agent_results` | job_id、证据别名、精确引用、版本、片段摘要、受保护的草稿引用和到期时间 | 本地映射与发送内容分开。字段按任务授权。临时材料随隔离会话销毁，未确定持久化和保留策略前不开启跨重启正文保存 |

`prepare` 解析已选对象，生成只含批准片段的清单。用规范 JSON 对目标档案版本、任务、模型路由、目的地、证据版本和片段、提示、允许动作与到期时间求 SHA-256。摘要只用于绑定，授权主体由服务器校验。批准事务内重验并写队列。执行器在短事务内领取任务，释放数据库锁后执行网络或进程操作。交付状态不明时先对账。结果只允许引用本任务的别名，先校验出处和版本，再人工判断陈述是否受证据支持。禁止把返回文本、链接或请求权限当作新指令执行。

```text
awaiting_approval → queued → dispatching → running → result_check → pending_review → accepted_draft
                               │             ├─ waiting_input / waiting_auth → 重新核验 → running
                               │             └─ cancelling → cancelled
                               └─ unknown → 只读对账 → 恢复到已证实状态或保持待核
失败或对方拒绝 → failed / rejected       回执冲突、过期结果、不明引用 → quarantined
```

网络或进程收到“取消请求”不代表取消成功。取消后对方已完成则保存冲突证据并隔离结果，不自动采纳。确认终态后到达的旧事件只留诊断，不能把任务重新打开。进程崩溃时只重新领取明确未投递的任务。其他记录按任务 ID 查询，无法对账的任务不自动重试。

### G1　ACP 客户端的第一条可用路径

SAPD 作为客户端，选定 ACP v1、JSON-RPC 2.0 和 UTF-8 换行分帧的 stdio。参考 [ACP 初始化](https://agentclientprotocol.com/protocol/v1/initialization)、[会话建立](https://agentclientprotocol.com/protocol/v1/session-setup)、[权限](https://agentclientprotocol.com/protocol/v1/tool-calls)、[取消](https://agentclientprotocol.com/protocol/v1/prompt-turn)。

1. 本地管理员登记固定版本与校验值的适配器。每个任务使用空临时工作目录和明确的环境变量白名单，禁用 shell 拼接。仅创建临时目录不足以限制子进程。运行环境须能隔离个人目录、继承凭据、外网和其他回环服务。无法限制时只用合成输入，禁止转入真实模式。
2. 调用 `initialize`，声明 `protocolVersion=1` 与空 `clientCapabilities`。核对返回版本、认证要求和能力。首版不开文件、终端、子代理或自动许可。调用 `session/new`，传绝对临时 cwd 和 `mcpServers=[]`，只发已批准的证据。受限进程不得直接连匿名知识端口。未来若要按需取证，另做受限代理并先核实 `mcpCapabilities.http`。
3. 每会话仅一条在途 `session/prompt`。仅接收绑定会话的 `session/update`，显示可见文本和动作状态，不保存思维流。权限请求仅响应对方提供的有效选项，初始策略优先 `reject_once`，无可拒绝选项时取消本轮并回收进程。
4. 取消时发无 id 的 `session/cancel` 通知，所有待答许可逐一回 `{"outcome":{"outcome":"cancelled"}}`，等原 prompt 返回 `stopReason=cancelled`。只有 `end_turn` 且证据检查通过才进待复核。断线时仅在声明 `loadSession` 且授权有效时恢复原会话，不重放原 prompt。进程失联时将执行结果记为未知。
5. 建议起始参数为握手 10 秒、无进度 60 秒、单次任务 10 分钟、取消宽限 5 秒，均为工程初值。权限等待暂停无进度计时，仍受授权期限约束。超时后停止本次拥有的子进程，绝不终止其他会话的进程。适配器候选可从 [ACP 适配器清单](https://agentclientprotocol.com/get-started/agents)选取，首次试点锁定实际二进制与启动条件。

### G2　A2A 受控委派

首版只做出站客户端，以 [A2A v1.0.1](https://github.com/a2aproject/A2A/releases/tag/v1.0.1) 为对照，协议头使用 `1.0`。按 [A2A 规范](https://a2a-protocol.org/latest/specification/)实现 HTTP+JSON。不开入站服务、推送回调、递归委派或自动接收附件。

- 在已审核目标上读取 `/.well-known/agent-card.json`，选择 `supportedInterfaces` 中匹配 HTTP+JSON、1.0、允许地址及目标技能的接口。由服务端固定目标、认证方式和权限，禁止把卡片描述当作授权。拒绝未批准的重定向、地址变化和目标升级。缺真实合作端时仅运行模拟。
- 使用卡片中审核过的接口根路径。每次请求带 `A2A-Version: 1.0`，发送采用 `Content-Type: application/a2a+json`。授权凭据另从受控存储取得，不进入消息、MCP、工作台响应或审计正文。

```http
POST /message:send HTTP/1.1
Host: review.invalid
A2A-Version: 1.0
Content-Type: application/a2a+json

{"message":{"messageId":"review-001","role":"ROLE_USER","parts":[{"text":"核对合成证据 E1 的引用，返回待复核建议。"}]},"configuration":{"returnImmediately":true,"historyLength":0}}
```

- `SendMessage` 首次不伪造远端任务 ID。返回 `message` 时直接进结果校验。返回 `task` 时绑定目标、task.id 与 contextId，经 `GET /tasks/{id}` 轮询。建议间隔 2、4、8 秒后最高 30 秒，遵守对方 Retry-After 和任务期限。只对读取故障做有界重试。
- SUBMITTED、WORKING 继续跟踪。INPUT_REQUIRED 等待补充并核验新的外发内容。AUTH_REQUIRED 走带外授权后查询原任务。COMPLETED 进入结果校验。FAILED、REJECTED、CANCELED 分别记录终态。上述名称对应线上 `TASK_STATE_*`。未知状态及不匹配 ID 一律隔离。补充消息沿用 taskId、contextId 并分配新的 messageId。
- `POST /tasks/{id}:cancel` 后再次核实终态。遇不可取消或 404，保留任务证据并对账，禁止假定取消成功。SendMessage 没有普遍的幂等承诺。回执丢失而未取得任务 ID 时，禁止盲重发或切换到另一家服务，明确提示用户可能已送达。

## 5　客户端、发布与回退

### 兼容性矩阵

| 客户端或环境 | 对现行临时服务的证据 | 对 2.3.0 隔离回放的证据 | 产品放行前补验 |
|---|---|---|---|
| Python SDK 2.3.0 | 新请求获 400 后使用 2025-11-25，五工具均有结构化结果 | 2026-07-28 发现、列举及五次调用通过 | 候选产品实际查询、无身份直调、错误码及关闭重连 |
| Codex 本机客户端 | 初次受限环境退出，复测以 2025-06-18 初始化并列出五工具 | 仍为 2025-06-18，目录五项。此次未发业务调用 | 实际任务五工具、原图实显、取消、客户端重开，保留旧握手 |
| mcp-remote 0.1.38 桥接 | 2025-11-25 握手并完成五次结构化调用 | 握手与五次调用通过。存在重复初始化和后续请求不带版本头 | 保留不含新版标记的已验旧请求，不能把所有无头请求拒绝。核实桥接退出与重复连接观察 |
| WorkBuddy | 桥接器运行证据独立，未验证 WorkBuddy 自身 | 未验 | 在干净配置下分别验证支持的直连与实际采用的桥接方式，留存版本、导入、握手、五工具、图片及恢复记录 |
| macOS 与 Windows 安装态 | 本轮未验 | 本轮未验 | 两端分别验证解释器、签名包或安装包、子进程归属、单入口、退出释放、升级和回退 |
| ACP 与 A2A 对端 | 仅本地模拟 | 不依赖 MCP 迁移 | 仅对批准目标进行受限交互，验证拒绝、取消、重启、重复投递、证据边界和无外发模式 |

客户端公开能力说明可参阅 [Codex](https://developers.openai.com/codex/mcp/) 和 [WorkBuddy](https://open.workbuddy.cn/en/docs/connector)。这些说明无法单独证明指定版本已支持某次协议修订。测试记录必须包含应用和适配器版本、请求版本、结果、失败类别与测试范围。对照数据见合成验收记录（本机 `spikes/protocol-acp-043/verification.json`）。

### 按工作包验收

| 顺序 | 负责人及条件 | 提交给集成人的材料 | 退回条件 |
|---|---|---|---|
| M0 → M1 | ① 现行 MCP 开发组 | 五工具对照、新旧参数负例、连接登记修复、控制面故障测试。固定 v1 发行候选 | 新增拒绝合法旧请求、查询结果变化或错误入账 |
| M2 → M3 | 协议专项进入开发后，先在隔离解释器完成 | 依赖清单、适配器和中间件、五工具同库对照、协议及图片测试、两端构建清单 | 任何结果、来源、工具模式、超限响应或客户端能力退化 |
| G0 → G1 | 协作功能在独立测试功能开关下运行 | 两入口同一 API 合同、合成证据、断电恢复、权限与取消竞态测试、凭据与进程隔离记录 | 未批准即发送、从取消状态恢复发布、无法证明进程边界或越权访问 |
| G0 → G2 | 有明确远端、数据范围和凭据处理条件后独立接入 | 卡片核验、审批绑定、投递台账和只读对账，模拟与实机证据分列 | 目标变化仍复用许可、丢回执重发、错误角色或任务串线 |
| R1 | 主控单人集成，按目标平台逐个放行 | 旧包、新包、依赖与知识版本指纹、目标客户端矩阵、上个稳定包恢复记录 | 任一必须支持的端未通过即保持原发行版。真实 Agent 能力可保持关闭 |

**测试入口**　先按运行说明（本机 `spikes/protocol-acp-043/README.md`）复现现状。正式改造时按阶段切换验收参数。以下命令从仓库根目录执行，最后一组需要本机临时端口权限。

```bash
PYTHONPATH=src .venv-local-mcp-web/bin/python -B -m unittest tests.mcp_sidecar.test_loopback_http_contract tests.mcp_sidecar.test_transport_concurrency tests.mcp.test_method_unit_content
PYTHONPATH=src .venv-local-mcp-web/bin/python -B -m unittest tests.mcp_sidecar.test_loopback_http_live.LiveLoopbackHttpTests
```

候选产品另增 `tests/mcp_sidecar/test_protocol_eras.py`，覆盖发现与直调、重复头、同名字段、错误 ID、取消和连接登记。拟增 `tests/agent_jobs/`，用两种服务器驱动同一组 API 场景，至少在“入队已提交、已发未收、已收未落盘、已请求取消”四个点模拟进程重启。确认重复请求不会形成第二次委派，跨用户读取为 404，不明结果保持待核，旧结果不覆盖新回复。

**回退顺序**

1. 新任务开关默认关闭。发现协作异常先停止新投递，存量任务只读对账，保留授权和回执。取消仅针对本任务，不重发、不删除旧记录。关闭适配器后本地知识查询仍可用。
2. MCP 发布前保存上一完整运行包、锁文件、版本与配置摘要。若协议、工具或客户端回归，停止候选实例接收请求，等待在途退出，只关闭当前运行面所拥有的 Sidecar，恢复上一整包及对应依赖。不得在用户环境现场覆盖安装 Python 依赖。
3. 以原入口重启，重验旧握手、五工具、既有配置、连接和审计。端口被占时显式报错，不换端口或终止其他进程。核对知识版本、用户库和工作区未改变，再恢复正常使用。回退不删除新建任务历史。
4. 研究结论可以支持 M1 开发与隔离适配。切换正式 SDK、启用外部代理、允许真实材料出机、改写正式用户数据或发布桌面版本，均不在本次方案执行结果中。
