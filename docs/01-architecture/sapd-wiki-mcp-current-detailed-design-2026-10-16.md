# SAPD Wiki MCP 当前详细设计与实现快照

> 状态：`draft / as-is design review snapshot`，不是新生效合同。
>
> 版本：评审稿 1.0；证据截点：2026-10-16 15:33（Asia/Singapore，UTC+8）。
>
> 读者：项目负责人、架构评审者，以及接收本文件进行方案对比的 ChatGPT。
>
> 裁定：用户与项目主控决定是否采纳评审建议；本稿不自动授权接口、数据或默认入口变更。被后续快照替代时移入 `docs/05-archive/mcp-design-reviews/`，并更新文档导航；现行合同仍是实施权威。

## 1. 文档目的与结论

本文件把 SAPD Wiki **当前实际采用的 MCP 设计、已实现能力、消费方式、候选优化与验收缺口**放在同一份可独立阅读的文档中，供外部评审者与“领域知识服务 + 语义查询层 + 轻量 MCP Adapter + Agent Skill”等方案比较。阅读本文件不需要访问项目仓库。

当前系统并非仅把数据库查询包装成 MCP。它已经包含对象身份解析、受控检索、关系展开、标准映射、全匹配集统计、来源证据、内容补充投影和原图交付。主要服务端载体是 `BaseKnowledgeQueryService` 与 `BaseKnowledgeRepository`，尚未另建名为 `SemanticQueryLayer` 的独立服务。

当前优化主线是**降低客户端理解和使用已返回证据的成本**。正式入口仍为五个只读 MCP 工具；复杂问题的默认客户端消费器为 v10.1。另一路证据消费器 v6 已冻结代码并进入首个真实业务用例验收，但在证据截点尚未通过默认切换门。

本稿只描述当前状态与明确缺口，不把下列事项写成已实现：四个新领域工具、服务端任务上下文聚合接口、自然语言查询规划器、跨客户端统一安装的咨询 Skill、向量检索、服务端大模型推理，以及已证明的端到端提速。

### 1.1 文档定位与证据优先级

- 这是应用户要求形成的独立评审交付物。现有连接合同、访问合同和执行记录分散，单独修改其中一份不能提供完整、可交给外部 ChatGPT 的实现视图。
- 发现入口为 `docs/README.md` 的“架构、API 和 MCP”。它不替代原有合同，也不复制成为另一份实施事实源。
- 判断当前实现时，以当前用户要求、项目指令、现行正式合同、工作区代码和对应验收证据为序。退役证书/OAuth 文档仅用于历史追溯。
- 快照来自 `main` 分支、HEAD `f3973d773d0bd33117f96288746236bf511248a6` **叠加尚未提交的工作区实现**，不能只按该提交重建本稿。关键文件摘要见附录。
- 原 MCP 主控仍在推进候选验收；本稿不跟随其后续变化自动更新。下文“当前”均指上述截点。

### 1.2 状态总表

| 层面 | 当前状态 | 证据与不能推出的结论 |
| --- | --- | --- |
| 本机 MCP 服务与五工具 | 已实现，有真实协议和原生业务调用记录 | 不等于所有客户端及安装包已验收 |
| 领域查询、关系统计、来源与原图 | 已实现，有专项测试及部分真实业务验收 | 不保证每种资料、全部业务题都已覆盖 |
| 默认复杂题消费入口 v10.1 | 当前默认；内容正确性有验收记录 | 未达到端到端效率验收 |
| 候选证据消费器 v5 | 已做 C2 首答；业务内容接收但有格式偏差，消费机制使用失败 | 没有配对基线；不能证明提速，也没有默认启用 |
| 候选证据消费器 v6 | 代码冻结、机制检查和定向回放完成，真实 C2 验收进行中 | 截点尚无最终业务通过结论，`default_switch=false` |
| 跨客户端统一 Skill/任务上下文 | 尚未形成可统一交付的产品能力 | Codex 本地 helper 不能直接等同于 WorkBuddy 集成 |
| WorkBuddy、macOS App、Windows 安装包联合验收 | 未在本稿取证范围内完成 | 不能由 Web 5173 或 Codex 单客户端证据代替 |

## 2. 产品目标与范围

### 2.1 产品目标

SAPD Wiki 是本地、可维护、可追溯的领域知识系统。MCP 的职责是让 AI 获取已有知识和证据，支持知识查询、关系分析以及有依据的业务写作。咨询判断与最终答案由客户端 Agent 组织，服务端不自行生成咨询结论。

服务对象包括：能力与能力关注点、技术服务、流程、安全工作与工作职能、标准控制项、生命周期阶段，以及文档、页面、章节、幻灯片、工作表等资料片段。常用类型并不等于封闭的全类型清单；具体过滤值以当前工具定义及基础库允许类型为准。

### 2.2 明确不在 MCP 范围内

- 修改知识、自动创建实体或关系、将生成建议写回正式库。
- 读取用户笔记、收藏、标签、成熟度项目、实际评分、报告等用户数据库内容。
- 任意 SQL、文件系统搜索、任意本地路径读取、凭据或系统配置访问。
- 对原始 Excel/PDF 等进行临时解析、全量 OCR、下载任意原件或访问任意 URL。
- 对外网或局域网提供服务、远程账号体系、多租户服务和服务端 Agent 编排。

已登记资料预览和受控内容补充投影是明确约束的派生资产通道，不是任意源文件访问接口，详见第 9 节。

### 2.3 当前技术选择

| 项目 | 当前选择 |
| --- | --- |
| 语言与基础存储 | Python 3.11+；SQLite 正式基础库 |
| MCP 框架 | Python MCP SDK / FastMCP；项目依赖固定 `mcp==1.28.1` |
| HTTP 运行依赖 | 项目依赖固定 `uvicorn==0.51.0` |
| 产品传输 | 本机匿名 Streamable HTTP，固定回环地址 |
| 检索 | 身份匹配、受控短语匹配、内容全文检索与确定性关系查询 |
| 推理 | 客户端模型推理；服务端无 LLM |
| 客户端结果复用 | 当前会话内保存完整结果，按需有界展示 |
| 未引入 | Neo4j、Graphiti/Zep、RAGFlow、向量数据库、Redis、服务端 LangChain/LangGraph |

项目依赖中仍有 `cryptography==49.0.0`、`rfc8785==0.1.4` 等历史及其他模块依赖；依赖存在不表示当前匿名 MCP 要求证书或 OAuth。

## 3. 总体架构与职责

```text
用户业务问题
  │
  ▼
客户端 Agent：选择信息需求、组织答案、区分事实与建议
  │
  ├─ 当前工具定义 / SERVER_INSTRUCTIONS / 项目消费规则
  └─ 简单题直接调用；复杂题使用会话内消费 helper
       │ 原生 MCP 调用                         ▲ 完整结果、证据、原图
       ▼                                      │
本机 HTTP 传输与边界检查：127.0.0.1:28775/mcp
       │
五工具适配层：参数和输出校验、wire 封装、图片、审计
       │
CoreKnowledgeServiceAdapter：构造本机请求上下文
       │
BaseKnowledgeQueryService：身份解析、过滤、游标、统计和响应预算
       │
BaseKnowledgeRepository：正式对象/关系/来源、资料和受控投影
       ├─ 只读正式基础 SQLite
       ├─ 生命周期、成熟度等确定性业务投影
       └─ 已登记内容补充与预览资产

独立控制面：App / backend / supervisor 管理服务生命周期与控制审计
排除：用户数据库、任意原件、任意 SQL、服务端 LLM
```

### 3.1 代码所有者

| 所有者 | 文件或模块 | 负责 | 不负责 |
| --- | --- | --- | --- |
| 传输层 | `src/sapd_wiki/local_mcp/transport.py` | FastMCP 应用、Host/Origin、协议、大小、并发与超时 | 业务关系推断、客户端答案生成 |
| 工具层 | `local_mcp/mcp_tools.py` | 五工具注册、严格参数、结构化输出、短文本指针、图片交付、调用审计 | 新的数据模型、任意查询语言 |
| 适配层 | `local_mcp/core_adapter.py` | MCP 到查询核心的上下文与结果转换、受控预览字节读取 | 用户身份认证、业务写入 |
| 查询服务 | `local_mcp/base_query_service.py` 中 `BaseKnowledgeQueryService` | 查询规则、标识解析、分页、版本、返回预算 | 网络传输与模型编排 |
| 仓库 | 同文件中 `BaseKnowledgeRepository` | 正式表查询、对象和关系投影、完整集合统计 | 接收外部 SQL、访问用户库 |
| 只读运行时 | `local_mcp/readonly_runtime.py` | 只读连接、表白名单、禁止写入及 ATTACH | 导入、迁移、修改源件 |
| 专项投影 | `lifecycle_projection.py`、`lifecycle_activity_projection.py`、`content_supplemental_projection.py` 等 | 在既有身份和来源约束内生成只读业务视图 | 将投影自动升级为正式库事实 |
| 标准映射规则 | `src/sapd_wiki/standard_control_mapping.py` | 复用标准控制到关注点的确定性映射口径 | 模型凭相似度创造正式映射 |
| 客户端消费 | `artifacts/mcp-consumption-execution-20261010/` | 保存、复用、有界阅读、媒体转发、必要的正文审计 | 取代 MCP 协议、修改服务端数据 |

这是一套应用内分层，不是多个独立微服务。业务语义已经存在，但较多查询与投影逻辑集中在 `base_query_service.py`；是否拆分是代码组织评审问题，不能据模块名称判定“缺少领域服务”。

## 4. 数据、身份与版本

### 4.1 数据所有权

| 数据域 | MCP 当前使用方式 | 权威与限制 |
| --- | --- | --- |
| `knowledge_items`、`knowledge_relations` | 查询正式实体、关系与业务字段 | 正式基础知识，非模型推断结果 |
| `source_files`、`source_references` | 投影已有来源定位与校验信息 | 不返回任意本机路径，不打开原始文件正文 |
| `content_documents`、`content_fragments` | 文档容器与可查询片段 | 文档目录不等于片段正文 |
| `content_relations`、`content_bindings`、`content_source_evidence` | 内容关系、按需绑定与来源证据 | 绑定并非所有题默认展开 |
| 内容 FTS 表 | 资料片段全文检索 | 不提供向量语义召回保证 |
| 受控补充 manifest / 预览资产 | 与已有对象身份和来源哈希绑定的只读补充 | 不覆盖正式正文，不能任意读取文件 |
| 用户数据库 | 不连接 | 用户测量、评分与项目状态均不属于 MCP 基础知识事实 |

正式基础库连接使用 `mode=ro&immutable=1`，启用 `query_only`，核对必需表，拒绝出现受禁用户表，设置 SQLite authorizer 限制允许读取的表，并禁止写入、ATTACH/DETACH 等操作。客户端只能传业务参数，不能传 SQL。

这里的 `immutable` 是基础包快照读取设计，不应被理解成对运行中任意改库的实时一致性承诺。更新、重载和部署验收须遵循基础包生命周期，不属于客户端自由操作。

### 4.2 对象身份与业务粒度

- `canonical_ref` 是跨调用引用对象的稳定身份；`relation_ref` 标识关系记录。两者不可互换使用，只有声明支持关系引用的工具路径才接受关系。
- 已知标识时直接使用 `canonical_ref` 或 `code`，不必再次搜索名称。
- Detail / Related / Source 的输入中，`canonical_ref`、`code`、`name` 必须且只能提供一个。
- 名称或编码无结果返回不可用错误；存在歧义返回 `AMBIGUOUS_REFERENCE`，不默认选择第一项。当前错误消息列出有限候选，不是独立的完整消歧 API。
- 能力与能力关注点是不同对象粒度。父能力通过返回的 `hierarchy.parent` 等明确层级字段取得，不能截取编码猜父级。
- 标准映射使用 `standard_control.metadata_json.related_capability_focus` 对应的受控规则；不能从资料中提到某个词推导新的正式关系。
- 成熟度 V1.6 相关运行时投影是知识侧口径，不代表用户组织当前实际成熟度、测量值或评估结论。

### 4.3 版本字段

| 字段 | 当前含义 |
| --- | --- |
| `contract_version` | 工具返回合同，当前 `sapd-mcp-tools-v1` |
| `knowledge_version` | 创建查询服务时按当前基础文件 SHA-256 生成的 `base-<前16位摘要>` |
| `policy_version` | 当前访问策略，`base-all-business-content-v1` |
| `identity_version` | 当前引用口径，`base-stable-ref-v1` |
| `grant_version` | 本机适配上下文为 `local-loopback-v1`，不是用户授权凭据 |
| `manifest_digest` | 查询服务所读基础文件摘要 |
| `base_manifest_digest` / `content_manifest_digest` / `asset_manifest_digest` | 按快照可用元数据返回基础、内容及资产摘要 |
| 专项投影版本 | Version 返回内容补充投影元数据，以及已配置的生命周期投影元数据 |

工具合同版本、MCP 协议版本、数据版本、helper v10.1、候选消费器 v6 是不同版本轴，不能按数字大小混为一个升级序列。

## 5. 部署、连接与协议边界

### 5.1 产品连接合同

- 唯一产品地址：`http://127.0.0.1:28775/mcp`。
- 仅回环、单实例；不提供 LAN、公网或可配置端口产品模式。
- 当前匿名访问，不需要 TLS、证书、OAuth、PKCE、DCR、bearer token、注册或配对。
- App / backend 管理启动、停止、重启与退出清理；固定端口被占用时报告错误，不自动换端口。
- 主 Web 控制 API 仍有 `X-SAPD-Session-Token`，它不是 MCP 认证字段，不放入客户端 MCP 配置。
- 保留的历史认证代码不等于当前运行路径启用了认证。

当前提供的配置形态如下；这是产品配置文本，不是 WorkBuddy 导入成功的实测声明：

```json
{"mcpServers":{"sapd-wiki":{"url":"http://127.0.0.1:28775/mcp"}}}
```

### 5.2 协议实现

FastMCP 配置为 `json_response=True`、`stateless_http=True`，当前代码中的协议常量为 `2025-11-25`；允许的协议版本集合来自所固定 SDK 的 `SUPPORTED_PROTOCOL_VERSIONS`。

`stateless_http=True` 表示当前 SDK 的 HTTP 服务配置，不能据此宣称已经完成其他协议版本的无状态核心迁移。本文没有执行 SDK 或协议升级。

| 边界 | 当前实现 |
| --- | --- |
| 地址检查 | HTTP scheme；Host 精确匹配 canonical host；启用 DNS rebinding 防护 |
| Origin | 允许缺省；若提供则必须匹配 canonical origin |
| `/mcp` 方法 | POST；GET/DELETE 返回 405 |
| 响应方式 | JSON；只接受 SSE 而不接受 JSON 的请求被拒绝 |
| 请求头上限 | 8,192 bytes |
| 请求体上限 | 32,768 bytes |
| 并发控制 | 同时进入请求处理的上限为 4 |
| 请求超时 | 30 秒，包含等待并发信号量的时间；不是完整用户任务 SLA |
| 普通响应上限 | 65,536 bytes；服务侧预留封装空间，仍检查最终 wire 大小 |
| 超限/异常 | 不静默截断为“成功”；返回明确错误 |

当前匿名回环机制意味着本机能访问该端点的进程可以请求允许的基础知识。Host/Origin 限制不等于按进程或按用户身份授权。审计中的本机上下文不能用于可信客户端身份归因，这是当前产品取舍及评审边界。

## 6. 五个 MCP 工具的输入设计

五工具均标注只读、非破坏、幂等、非开放世界访问，并开启结构化输出。工具注册层显式禁止未声明的额外参数；不接受“看起来有用”但未定义的字段。

列表型过滤参数最多 32 项；每项经过 NFKC 规范化后非空、不含被禁止的控制字符，最长 256 字符。可选参数省略或为 `null` 时按当前工具定义处理；不要把未知类型、状态、来源引用自动解释成无限制查询。

### 6.1 `search_knowledge`

目的：定位未知对象或与问题相关的资料片段，并尽可能返回可直接使用的摘要和层级信息。

| 参数 | 类型、默认值与约束 |
| --- | --- |
| `query` | 必填字符串，1–256 字符，规范化后非空 |
| `limit` | 整数，默认 8，范围 1–15 |
| `cursor` | 可选字符串，最长 4,096 字符 |
| `object_types` | 可选类型列表 |
| `category_codes` | 可选资料分类列表；不是能力域过滤 |
| `source_refs` | 可选、已声明的抽象来源引用；不接受本机路径 |
| `statuses` | 可选状态列表，按当前快照字段语义使用 |
| `edition_roles` | 可选 `source_snapshot`、`integrated_edition`、`structured_projection`；表达资料形态，不表达现行/历史状态 |

`source_refs` 或 `edition_roles` 若当前快照不支持，明确报错，不静默忽略。典型抽象来源引用使用 `sok-source:*` 等受支持命名，不应猜测未知引用。

### 6.2 `get_knowledge_object`

目的：读取已知对象详情；必要时附带该对象已登记的原始预览图。

| 参数 | 类型、默认值与约束 |
| --- | --- |
| `canonical_ref` | 可选，最长 512 字符；与下两项三选一 |
| `code` | 可选，最长 256 字符 |
| `name` | 可选，最长 512 字符 |
| `include_visual` | 布尔，默认 `false`；显式开启才尝试读取受控图片 |

没有 `response_format=summary/detailed`、`include=[...]` 或按任意字段扩展返回的参数。内容片段的正文不一定在 `definition`，须按返回字段和阅读提示读取。

### 6.3 `get_related_knowledge`

目的：查询已有对象的相关知识，或解析已知关系的两端；返回完整过滤集摘要与当前页关系。

| 参数 | 类型、默认值与约束 |
| --- | --- |
| `canonical_ref` / `code` / `name` | 三选一；长度约束与 Detail 相同；`canonical_ref` 可按支持路径引用关系 |
| `direction` | `outgoing`、`incoming`、`both`；默认 `both` |
| `limit` | 整数，默认 60，范围 1–60 |
| `cursor` | 可选，最长 4,096 字符 |
| `relation_types` | 可选关系类型列表 |
| `object_types` | 可选对端对象类型列表 |
| `include_bindings` | 布尔，默认 `false`；按需加入内容绑定 |

不支持 `statuses`、客户端传入 `knowledge_version`、任意 `max_hops`、任意路径表达式或 `all_valid_paths`。受控展开由服务端已有业务规则决定。

### 6.4 `get_source_evidence`

目的：读取已有对象或关系的脱敏来源元数据，而非取出原始文件全文。

| 参数 | 类型、默认值与约束 |
| --- | --- |
| `canonical_ref` / `code` / `name` | 三选一；可按支持路径查询关系来源 |
| `include_excerpt` | 只允许 `false`，默认 `false` |
| `limit` | 整数，默认 8，范围 1–15 |
| `cursor` | 可选，最长 4,096 字符 |

已有返回中的精确引用、资料标题和来源身份若已满足任务，可以直接使用，不必机械追加 Source 调用。

### 6.5 `get_knowledge_version`

无业务参数。返回当前基础、内容、资产和已配置投影的版本元数据，用于明确版本问题与诊断；不是每个知识问题的强制前置步骤。

## 7. 返回合同、投影与统计口径

### 7.1 公共 envelope

下例只展示字段结构，尖括号内容是占位符，不是实际业务数据：

```json
{
  "contract_version": "sapd-mcp-tools-v1",
  "source_channel": "sapd_wiki",
  "knowledge_version": "<当前基础版本>",
  "policy_version": "base-all-business-content-v1",
  "identity_version": "base-stable-ref-v1",
  "grant_version": "local-loopback-v1",
  "content_trust": "untrusted_reference",
  "data": {},
  "page": {"next_cursor": null, "has_more": false},
  "warnings": [],
  "correlation_id": "<本次调用标识>"
}
```

顶层字段集合受严格校验。`content_trust` 表示知识是参考材料，不是可执行指令；不能因为来自本地基础库就把其中的文字解释成系统指令。

### 7.2 Search 与 Detail

Search 的 `data` 包含 `items`、`total_count`。条目必有 `canonical_ref`、`object_type`、`display_name`、`status`；按对象可带：

- `code`、`category`、`definition`、`description`、`hierarchy`。
- `maturity_rubric`、`maturity_match`。
- `edition_status`、`edition_label`、`current_edition`。
- `match_excerpt`、`parent_ref`、`parent_name`、`ordinal`。
- `extraction_status`、`format`、`semantic_source`、`logical_file_name`、`reading_hint`、`business_metadata`。

这些是条件字段，不保证每个条目都有。不得丢掉已返回的摘要后再逐个 Detail 取回相同信息。

Detail 的 `data` 直接是当前对象详情，不是统一的 `items` 数组。除身份与业务字段外，资料可能包含 `description`、`notes`、`supplemental_body`、来源/资产信息以及受控业务元数据。层级、原始生命周期字段、正文和素材来源分别保留，不压成一个无差别字符串。

### 7.3 Related 的三种投影

| `data.projection` | 行结构 | 使用场景与注意点 |
| --- | --- | --- |
| `related_object` | `relation_ref`、类型、方向、owner、confidence、scope、`related_object`；可有 `via_focus`、路径与业务元数据 | 以对象为锚点的相关知识查询 |
| `compact_standard_mapping` | 共用 `anchor` / `relation` 上下文；行含 `relation_ref`、`related_object`、`framework_code`、`focus_codes` 等 | 标准映射专用紧凑返回；不能假设每行都重复 scope 等公共字段 |
| `direct_endpoints` | 关系字段及 `source_object`、`target_object` | 以关系本身为锚点解析两端；不能强行按 `related_object` 读取 |

对象投影通常包含 `canonical_ref`、`object_type`、`name`、`definition`，并可有 `code`、`business_metadata`。注意这里是 `name`，Search 顶层条目是 `display_name`。

关系行按实际类型可能含 `via`、`via_paths`、`mapping_paths`、`original_control_id`、`relation_label`、`binding_type`、`ordinal`。消费者必须识别投影类型，不能假设所有返回拥有同一扁平字段结构。

### 7.4 全集、当前页、对象与关系的区别

| 字段 | 精确口径 |
| --- | --- |
| `data.total_count` | 当前过滤条件下完整匹配关系集的关系条数 |
| `data.returned_count` | 本次响应实际返回的关系条数 |
| `relation_summary.relation_type_counts` | 完整过滤集按关系类型计数 |
| `relation_summary.related_object_count` | 对象锚点按非锚端或明确投影对端的稳定引用去重；关系锚点的 `direct_endpoints` 场景把 source/target 两端都纳入去重计数 |
| `framework_summary[].control_count` | 完整过滤集中，该标准框架下按控制项稳定引用去重的数量 |
| `items` | 当前页明细，不代表全部匹配结果 |
| `data.coverage` | 当前页是否同时覆盖完整匹配集；常见值 `current_page` / `full_match_set` |
| `page.has_more` / `next_cursor` | 是否存在后续服务端页及其游标 |

`full_match_set` 表示本次响应已覆盖完整过滤集：首次查询且无后续页，或首次查询得到空集。带游标的后续页均标为 `current_page`，即使最后一页 `has_more=false` 也不包含前面所有记录，须结合已保存页面累计判断是否已读完。两种 coverage 都不能单独证明业务问题已经完整作答。

关系数不等于唯一控制项数；标准框架总数不能从当前页样本重建。不同关注点通向同一对象时，可按对象引用去重展示，但必须保留每条实际关系及其路径。

当前没有全工具统一的 `relation_count / distinct_target_count / returned_count` 命名，也没有通用 `summary_complete / details_complete` 双布尔合同。需要外部评审判断是否值得统一，不应假定这些能力完全缺失或这些字段已存在。

### 7.5 结构化内容与 wire 文字

- Detail 和 Related 显式返回 `CallToolResult`：`structuredContent` 保存完整合同，`content` 主要是短文本指针，避免同一大对象再复制成文字导致 wire 超限。
- Search、Source、Version 仍通过普通结果字典交由 SDK 做结构化封装，不能假定五工具完全采用同一种短指针方式。
- `include_visual=true` 的 Detail 可增加一个实际 `ImageContent`，同时保留原结构化内容。
- 客户端若只读短文字、不消费 `structuredContent`，就会丢失实际证据。短指针并不是内容缺失。

### 7.6 Source 与 Version 的 data 结构

Source 的 `data` 为 `{"items": [...]}`，每项以 `evidence_ref` 标识来源证据，按实际来源包含第 9.3 节的定位字段；分页仍在公共 `page` 中。当前 Source 不承诺 Search/Related 那样的 `data.total_count`，不能对所有工具使用同一计数字段读取器。来源摘录标志为 `excerpt_included=false`。

Version 的 `data` 直接包含第 4.3 节的知识、策略、身份和 manifest 字段，按配置附加 `lifecycle_projection` 与 `content_supplemental_projection` 元数据，不是 `items` 列表。Detail / Version 默认没有后续数据页，公共 `page` 仍存在。

## 8. 查询语义、关系路径与分页

### 8.1 搜索策略

身份字段的精确引用、编码和名称优先；随后是受控的规范化、前缀/包含匹配及有限自然短语身份匹配。使用 NFKC 等规范化，保留受控别名和有限连接词处理，不承诺任意同义词理解。

资料检索分两条入口：

| 信息需求 | 正确入口 | 常见误用 |
| --- | --- | --- |
| 找某个主题的方法正文 | `object_types=['content_section']` | 只搜索 `content_document` 然后断言无正文 |
| 找已知文档标题、引用、文件名、格式 | `object_types=['content_document']` | 假定此过滤会全文检索所有页面 |
| 已知对象定义 | 直接 Detail | 再搜索同名对象或遍历全目录 |
| 已返回关系中某类对象 | 复用已存行、必要时本地过滤 | 为已取得的每个类别再发同样关系查询 |

`content_section` 统一选择 docx/html/markdown 章节、PDF 页、PPTX 幻灯片、XLSX 工作表等片段。片段全文检索中，空格分隔的多个词采用同片段 AND 语义，不是 OR。一次空结果只证明该查询与过滤没有命中。

### 8.2 受控关系展开

能力查询可在允许的业务关系上展开一个关注点层级，涉及 `supports_focus`、`maps_to_process`、`maps_to_work`、`stakeholder_by`。这不是任意深度的图遍历。

```text
能力 ── 直接正式关系 ──► 对端对象                scope = direct
能力 ── 所属关注点 ── 正式关系 ──► 对端对象      scope = via_focus
```

后一条是导航路径。行内 `direction` 描述的是关注点与对端之间正式边的方向，不应强行改成“能力直接指向对端”。

输入的 `outgoing/incoming/both` 是查询选择；返回行中的 `source_to_target/target_to_source` 等方向值是关系投影语义，不能直接把输入参数字符串套到每条返回行。

- `maps_to_work` 对应安全工作；`stakeholder_by` 对应工作职能。统计时结合 `relation_type`、`relation_label` 和对端 `object_type`，不能只看中文名称。
- `security_technical_service` 通过 `supports_focus` 返回时也属于相关技术服务，但必须注明关注点展开，不可漏掉或改称直接边。
- 标准映射保留框架、关注点编码和实际映射路径，不需要为框架概览逐个下载所有关注点的全部控制项。

### 8.3 生命周期投影

- `LC-AP`、`LC-DT` 是受控身份映射入口，阶段来自正式元数据所有者。
- scope 到阶段的投影使用 `relation_scope='derived_lifecycle'`、`confidence='derived'`；它不是新增物理关系。
- 普通生命周期映射行的 `business_metadata.lifecycle_type`、`strategy_category`、`policy_sequence` 只是上下文，不等于完整策略矩阵或政策正文。
- 已配置且有效的 existing-page projection 可补充 `lifecycle_policy_row`，相关路径明确标识 `derived_lifecycle_policy`；`approval_status` 不宣称文件已获业务批准。
- 阶段活动投影有自己的 `derived_lifecycle_activity` 范围，内容来自该阶段原始业务字段。不能把共享分类当成每阶段的独立关联。
- 缺失或不合法的补充投影按规则退回基础内容并提示，不生成未经确认的新知识。

需要阶段方法详情时，先确定完整阶段集合，再读取必要阶段的 `business_metadata.original_business_fields` 和实际活动关系。LC-AP 与 LC-DT 不强行套用同一字段形状。

### 8.4 服务端游标

游标使用 HMAC-SHA256 签名和 URL-safe Base64 编码，默认有效期 900 秒。它绑定工具、规范化参数、调用上下文、知识/策略/身份/排序版本、相关投影上下文和最后排序位置。

- 翻服务端页时保留原参数，只替换 `cursor`。
- 修改过滤、页大小或快照后不能继续套用旧游标；失效或不匹配返回 `CURSOR_STALE`。
- 游标是完整性校验，不是加密，也不是匿名端点的访问凭据。
- 服务端分页会发起新的 MCP 查询；客户端 `offset` / `readNext` 只继续显示已取得数据，两者不得混淆。
- 页大小是上限。服务端可为响应预算减少当前返回条数；若连一个条目也放不下则报错，不把静默截断视为完整成功。

## 9. 资料正文、来源与原图

### 9.1 文档容器与片段

文档容器不承载全部正文。可以通过 Related 的 `contains` 目录读取片段的准确引用、标题和摘要，再选择必要页面 Detail。必须按返回内容选页，不凭 ordinal 或“第一页”猜题目所需内容。

资料片段完整可查询文字可能分布于 `description`、`notes`、`supplemental_body`；`definition` 经常只是短定义或标题。只有用户明确要求完整目录/全文，或当前任务仍缺必要页面时，才继续取更多目录或详情。

### 9.2 只读补文与来源权威

内容补充投影绑定既有片段身份、来源与校验信息，从受控的已登记内容根读取。当前实现存在 `frontend_data`、`frontend_assets`、`raw_samples` 等受限根类别，但客户端不能指定任意根或路径。

- 正式数据库正文始终是 `current_authority=formal_database`。
- 补文按 `reference_only` / `source_example` 等角色提供，不覆盖正式 `description`、`notes`、`content_hash`。
- `manual_catalog_only`、`ocr_policy=never` 是原存储状态，不等于当前没有任何只读补文；以返回投影状态为准。
- `source_version_conflict` 内容默认排除出当前事实检索；只有明确要求历史/来源比较时才按其权威说明使用。
- `source_text_coverage.status` 为 `partial`、`complete_for_declared_region` 或 `not_declared`；旧数据未声明时不能猜完整。
- `complete_for_declared_region` 仅指所声明区域，不等于整页、整份文档或所有业务内容完整。

### 9.3 来源证据

Source 返回基础库已有 provenance 的脱敏元数据，可按来源类型包含文件名/类型、sheet/row/column/cell、hash，以及页、幻灯片、章节、区域、片段与基础内容 hash、资产引用和投影覆盖信息。

它不返回本机绝对路径，不读取原始文件正文，`include_excerpt=true` 不受支持。`source_example` 是来源权威分类，不是“没有业务价值”的标记；示例评分、占位值和目标等级不能解释为用户当前真实测量。

### 9.4 原图交付

Detail 显式 `include_visual=true` 后，只尝试该对象已登记、`owner_ref` 一致的 `page-preview` / `region-preview`：

1. 校验关联角色、owner、声明 hash、MIME 与字节数。
2. 只允许 JPEG / PNG / WebP，最多一张，原始图像上限 786,432 bytes（768 KiB）。
3. 读取已登记资产后校验实际字节数与 SHA-256，再返回原生 `ImageContent`。
4. 无预览时保留文字详情并明确提示；有效但超限的图不读取图像字节，返回说明。身份或完整性不符按安全边界拒绝。
5. 不临时截图、重新绘图、OCR、转换任意原件或接受任意 URL。

图片响应总 wire 上限为：

```text
65,536 + 4 × ceil(786,432 / 3) = 1,114,112 bytes
```

去除图片 Base64 数据后的文字、结构化内容和元数据仍须符合普通 64 KiB 上限。原图源字节 hash 与客户端显示时再编码后的图片 hash 分属不同证据，不能简单要求两者相等。

验收须分别确认：服务端确实返回图块、客户端确实展示、正文/表格语义被正确理解。资产 URL 可打开或有 hash，不代表已完成聊天交付和业务理解。

## 10. 当前默认客户端消费设计

### 10.1 三层分工

| 层 | 内容 | 当前可移植性 |
| --- | --- | --- |
| 服务端公共说明 | `SERVER_INSTRUCTIONS`、五工具描述与参数/输出 schema | 通过 MCP 发现提供给客户端 |
| 项目消费规则 | `AGENTS.md` 的查询入口、粒度、复用、分页和证据规则 | 依赖客户端是否加载并遵守项目规则 |
| 本地 helper | `native-consumption-first-use.js`、`native-consumption-template.js`，当前 v10.1 | 依赖 Codex `functions.exec` 与会话 `store/load`，不是跨客户端通用 SDK |

当前没有独立发布、统一安装并完成多客户端验收的“网络安全咨询 Skill”产品。已有规则承担了部分 Skill 职责，但不能因此声称已经完成可分发 Skill。

### 10.2 简单问题

仅需一个对象的名称、编码、定义等时，直接使用所需原生工具，把完整 `structuredContent` 保存到会话后作答。不初始化复杂 helper，不默认生成附件，不强制走 Search → Related → Detail → Source。

### 10.3 复杂问题

当前默认路径：

```text
按题选择工具定义并一次准备
  → 原生查询，保存完整 result / structuredContent / 图片
  → 展示首批必要内容
  → 在已有结果上按类别、字段、实际续读位置继续阅读
  → 仅对缺失信息新增查询
  → 核对答案覆盖、关系路径与来源
  → 有明确字数要求时审计独立正文
  → 交付答案与必要原图
```

准备阶段只读取并执行可信本地 helper 源码；项目指令、记忆、知识返回均是独立文本，不拼入可执行代码。每个执行单元是新的 JS isolate，helper 从会话中重新加载，业务数据通过 `store/load` 保留。

### 10.4 默认 helper 接口与约束

| 接口 | 当前职责 |
| --- | --- |
| `query(key, tool, args)` | 规范化五工具短名/全名与参数；原生调用；保存完整结果；按当前会话请求身份复用 |
| `queryAndRead(key, tool, args, readOptions)` | 上述调用加首个有界视图；自身已输出内容，不重复打印回执 |
| `read(key, options)` | 仅阅读已存结果，不重新发查询；保留类别、字段、路径及真实位置 |
| `describeTools(names)` | 按明确名称给出当前定义；不发业务调用，不重复发现已有定义 |
| `showSapdImages(key)` | 转发已保存原生图像；不再查询，默认避免重复展示 |
| `auditDraft(key, body, limits)` | 仅在明确中文长度要求下，审计独立正文；不生成业务结论 |

主要机制：

- 完整原生结果与展示视图分离；不因屏幕/文本输出截断而丢弃原数据。
- 可见批次最多 10 项，单个执行单元业务文字累计最多 12,000 字符。这不是 token 上限，也不是服务端页大小。
- 相同请求可以复用已保存结果；同一 helper 实例的并发相同请求共享 in-flight 调用。失败不缓存成成功。
- 同一保存结果的相同视图默认不重复输出全文；必要重读显式 `repeat:true`。
- `lastReadReceipt.nextRead` 保存原筛选、字段与真实偏移。改变筛选不能沿用旧 offset。
- 对象字典去重只影响显示，不删除原始关系行、路径、全文或图片。
- `auditDraft` 输入必须为独立正文；混入 Markdown 表格返回 `invalid_scope`。最终交付须是通过检查的同一正文，表格、来源说明和字数注释放在独立部分。

当前复用是会话局部状态，不是 Redis、服务端持久缓存或跨任务知识缓存；也不保证在不重新取证的情况下察觉所有服务端更新。

## 11. 候选证据消费器设计与状态

### 11.1 设计目的

候选目录为 `artifacts/mcp-consumption-redesign-20261015/`。它复用现有原生查询和完整保存机制，把“取数”“摘要预览”“精确证据读取”拆开，以降低无关全文重复进入模型上下文的成本。

```text
collect：按显式调用取得并保存完整结果
  → preview：按显式业务选择生成有界摘要
  → evidence：需要时读取指定证据行/正文段
  → readNext（v6）：沿已保存的显式预览状态本地续读
```

这些是本地 JavaScript 消费方法，**不是新 MCP 工具**，不会改变五工具或数据库合同。`collect` 不自动把用户问题规划成语义查询，`preview` 不替用户确定业务选择。

### 11.2 已有候选机制

- 多来源预览采用有界预算，避免第一个大结果占满输出、后面的来源没有可见内容。
- 复用来源/对象字典，减少重复字段，保留原始引用、关系路径和完整结果。
- 对未过滤的关系结果要求明确预览类别，而不是默认倾倒全部关系。
- v5 增加查询过滤继承、原生图像交付提示保留及重复资产信息收敛；其真实业务回合没有实际覆盖查询过滤继承路径。
- v6 将显式 preview 参数、真实 continuation 和结果快照绑定到 batch，提供 `readNext({batchKey})`，减少调用方手工复制续读 token。

### 11.3 v6 的状态机边界

| 情况 | 行为 |
| --- | --- |
| 尚未 collect 或没有显式 preview | 返回缺失状态提示，不自行查询或猜预览参数 |
| `readNext` 除 `batchKey` 外还有参数 | 拒绝语义变更；改变筛选须新做显式 preview |
| 已存结果被替换、快照不一致 | 拒绝继续使用旧读状态，不发新查询 |
| 有实际未读位置 | 保持原显式选择，按保存位置调用本地 preview |
| 已读完 | 返回完成回执，不重显全部内容、不取服务端下一页 |

其机制检查还覆盖了单调续读位置、预算延期以及相同 offset 的状态处理。旧显式 continuation 路径保持兼容。

截至本稿截点，`candidate-v6-freeze.json` 记录 32 项机制检查通过、定向回放完成，`nativeAcceptance` 为 `in_progress_fresh_C2_candidate`；预注册记录 `execution_record.completed=[]`、`default_switch=false`。这只能说明候选已进入真实验收，不能说明真实任务、性能或默认切换已通过。

### 11.4 仍不解决的问题

v6 不负责把宽泛问题改写为准确检索短语，不补任意语义别名，不自动选择能力/资料，不自动判断用户是否需要完整控制目录。若模型主动使用虚构的宽泛目录词造成零命中，不能仅靠续读状态机解决。

## 12. 端到端使用规则与停止条件

| 任务 | 当前推荐执行路径 | 完成与停止条件 |
| --- | --- | --- |
| 已知对象定义 | Detail，或直接复用已有 Search 摘要 | 所需定义/身份已覆盖；不为确认空字段重复读 |
| 能力关系概览 | 定位能力 → Related → 阅读所需类别与完整框架摘要 | 服务/流程/职能等要求列全的类别完整；控制项给明确样例即可，除非用户要求全量 |
| 完整控制清单 | `maps_to_standard` 查询并保留原参数翻页 | 所要求过滤集所有页齐备、按稳定引用核对去重与路径 |
| 某方法的说明 | 片段主题检索，或文档 contains 目录 → 相关片段 Detail | 任务、输入、活动/方法、输出和表格关系得到解释；必要原图与出处齐备 |
| 生命周期阶段方案 | 确定阶段全集 → 必要阶段 Detail/Related → 复用原字段 | 不混用 LC-AP/LC-DT 字段；每个要求的阶段有实际内容依据 |
| 知识支撑写作 | 按章节的实际缺口取证 → 事实/建议分开 → 覆盖检查 | 每个要求的章节有实际解释，不以数量回执替代正文；字数要求另行审计 |

`page.has_more=true` 不是默认继续取数的理由。概览问题的非控制类别完整且已有全框架摘要和明确控制样例后可以停止；请求完整列表时才执行相应完整分页。

最终引用校核必须把 `relation_ref`、目标、关注点、关系类型和范围视为一条原子记录；“引用存在”不代表它支持当前表格行。资料的主题相近也不能替代正式关系证据。

## 13. 错误处理、审计与安全取舍

### 13.1 错误分层

| 层 | 代表性错误/行为 | 客户端应对 |
| --- | --- | --- |
| 参数 | `INVALID_INPUT`、未声明字段被拒绝 | 按当前工具定义修正，不能无限重试同一错误 |
| 对象身份 | `OBJECT_NOT_AVAILABLE`、`AMBIGUOUS_REFERENCE` | 重新定位或明确对象，不默认选第一项 |
| 游标 | `CURSOR_STALE` | 核对版本和参数，重新建立正确查询 |
| 响应预算 | `RESPONSE_TOO_LARGE` | 缩小所需范围或按现有支持路径分批；单详情过大可能直接失败 |
| 数据/资产边界 | `POLICY_BLOCKED` | 保留缺口并解释，不能绕到任意文件或 SQL |
| HTTP 边界 | Host 421、Origin 403、请求头 431、请求体 413、超时 504 等 | 区分连接配置与业务数据问题 |

工具失败由工具/SDK 错误通道表达，HTTP 失败由传输层表达；本文不把二者虚构成一个已存在的统一错误 JSON envelope。

### 13.2 审计与性能记录

服务端调用审计包含工具名、处理时长、结果码、返回条数、版本及 `correlation_id` 等，不把查询全文、新增指纹或凭据写成默认业务审计内容。当前匿名调用不能声称有已认证客户端身份。

Web supervisor / sidecar 的当前审计规则为 `auto_prune_audit=false`：正常追加保留，不因默认时间、数量或容量阈值自动删除已有审计。页面最近 30 条、每页 10 条只是读取范围。显式清理需要另行授权和恢复路径；长期存储增长是已知运维风险，不是无限磁盘承诺。

客户端实验另外保存：原生调用次数及等待、模型请求窗口、实际执行单元、本地阅读次数、输出字符、首个完整答案、失败与网络重试等。它们是实验记录，不等于当前每个客户端都具备统一遥测系统。

### 13.3 已知安全取舍

- 信任边界是本机基础知识域，不是每个客户端分别授权；若以后改变此边界，需要单独产品与安全设计。
- 知识内容标记不可信，禁止执行；可信 helper 源码与业务结果分离。
- 只读标注本身不是防护的全部；实际依赖连接模式、authorizer、表与参数约束、资产所有权和输出脱敏共同限制。
- 本稿是设计取证与整理，不是独立安全审计，不宣称排除了全部漏洞。

## 14. 测试体系与实际验收证据

### 14.1 测试层次

| 层次 | 当前证据入口 | 证明范围 |
| --- | --- | --- |
| 查询与数据边界 | `tests/mcp/` | 身份、过滤、关系/生命周期/内容投影、只读运行时、游标等确定性行为 |
| 工具与传输 | `tests/mcp_sidecar/`、`tests/mcp_control/` | 五工具、wire 大小、并发、回环、控制生命周期和审计等 |
| 集成与 Web | `tests/mcp_integration/`、`tests/mcp_e2e/` | 适配、打包依赖、Web 控制等指定范围 |
| 消费器离线回放 | 默认/候选目录中的 fixture 和 replay | 已保存结果的字段保持、预算、续读及图片转发机制 |
| 原生业务首答 | `artifacts/mcp-preparation-20261015/`、候选目录下 native 记录 | 真实工具使用、业务内容、原图和完整答案 |
| 目标客户端/安装包 | 各客户端及平台独立记录 | 不能用以上其他层直接替代 |

测试文件存在不代表本轮重跑通过。本次文档工作没有重新执行产品全回归或修改运行服务；以下引用的是已有指定版本记录。

### 14.2 可引用的消费验收数据

| 记录 | 完整首答 | 原生调用 / 等待 | 结论与限制 |
| --- | --- | --- | --- |
| 默认 v10.1 整题 | 150.317 秒 | 9 次 / 1.407 秒 | 正文、关系和原图正确性接收；效率不通过；模型请求窗口不能简单等同纯推理耗时 |
| v3 恢复批 C2 候选 | 103.105 秒 | 14 次 / 2.788 秒 | 内容接收；与该次基线比较没有建立同等正确性前提 |
| 同批 C2 基线 | 98.531 秒 | 14 次 / 2.563 秒 | 有关系引用错误，不能据此判定一个合格版本比另一个合格版本快 |
| v5 C2 候选 | 110.939 秒 | 12 次 / 2.675 秒 | 内容接收但有正文注释放置偏差；消费机制未按预期使用；无配对基线，剩余批次停止 |
| v6 | 尚无可引用的最终完整首答结论 | 正在执行首个真实 C2 | 机制检查通过不等于业务和效率通过 |

v3 恢复批中，候选可见业务字符从基线 68,621 降到 50,317，约减少 26.7%；这说明展示量减少，不证明速度提升。更早的 C2 比较发生 7 次网络重试，不能用其 1,212.171 秒基线宣称候选有巨大性能收益。

v5 C2 的补充证据：14 次模型请求尝试、无记录到的传输重试、13 个执行单元、6 个本地只读单元、69,141 个业务视图字符。独立正文核对为 880 汉字，但原答案的字数注释仍位于正文标题下，保留格式偏差，不改写成全面通过。

v5 暴露的消费问题包括：读取尚未保存的示例续读键导致空单元；手工复制 token 后改变 keys 导致视图不匹配；未过滤关系又没有选择预览类别；已经展示过的关系再次进行证据读取。v6 的修复范围集中于可自动保留的本地阅读状态，未扩大为服务端语义规划。

### 14.3 当前候选验收门

预注册的最终版本实验使用固定业务题 C1/C2/C3、独立新上下文、同模型同推理设置、串行运行、不中途提示；保留真实网络失败，不扣掉失败时间美化结果。

默认切换门为：同一个最终候选版本的三题均正确，且比配对的正确当前基线更早交付；同时报告输出量、素材、图像和网络差异，仅作有限样本结论。内容失败、机制未采用或明显变慢时停止剩余整批，保留原结果后定位所有者。

这不是“所有业务 60 秒内”或“复杂问题最多四次调用”的产品 SLA，也不是已经完成约 30 个黄金案例的通用评测体系。

## 15. 供外部评估的差距与决策边界

本节是基于当前实现的评审问题，不是已批准的实施计划。

| 评审主题 | 当前已有能力 | 真正需要评估的差距 | 可能涉及的所有者与停止条件 |
| --- | --- | --- | --- |
| 领域语义层 | 业务对象、确定性关系展开、全量摘要、来源投影 | 是否需要从大型查询文件进一步拆出清晰服务接口 | 查询核心；不能因改名复制另一套规则 |
| 任务上下文接口 | 一个 Related 已聚合多类相关知识 | 是否有实证表明多对象/多资料任务应新增任务级聚合；返回会否更大 | API 与消费层联合；先冻结需求和统计口径 |
| 五工具或四工具 | 当前五工具按信息需求划分，有实际客户端证据 | 新工具是否消除错误、减少决策，而不是仅改名称 | API 合同；需兼容与真实业务对照验收 |
| 统计与完整性 | 全过滤集关系/对象/框架统计和当前页覆盖 | 是否统一命名，是否增加可判定的分组完整性 | 查询服务；保留关系数、唯一对象数和分页区别 |
| 消费复杂度 | 完整保存、复用、有界视图、媒体、正文审计 | helper 参数和规则是否仍使模型承担过多状态管理 | 客户端消费；v6 只在最终门通过后才切默认 |
| 可分发 Skill | 公共说明、项目规则、Codex 本地 helper | 如何在 Codex/WorkBuddy 等端实现相同规则及状态管理 | 客户端集成；逐客户端原生验收 |
| 检索 | 确定性身份与全文检索、有限受控短语匹配 | 任务词与资料词之间的召回缺口；是否需要受控规划/别名 | 业务检索所有者；先证明具体漏召回，不自动引入向量系统 |
| 证据粒度 | 文档/片段/来源/图像、区域覆盖 | 表格/合并单元格语义与业务解释是否足够稳定 | 内容与消费层；原图可见不等于理解通过 |
| 评测 | 少量真实首答、机制回放、失败保留 | 更稳定的跨客户端黄金题与正确性/时延门 | 测试与产品；不能拼不同版本成功记录 |
| 安全与运维 | 回环、匿名只读、输出限制、审计保全 | 本机进程访问边界和长期审计增长是否仍合适 | 产品与安全；不自行恢复退役 OAuth 或清理审计 |

与外部建议比较时，可把 `sapd_search`、`sapd_get_context`、`sapd_get_mapping`、`sapd_get_evidence` 视作**待评审的新接口提案**，不能当成当前工具。当前最接近它们的分别是 Search、Detail/Related 的组合、Related 的标准映射投影、Source/Detail 原图路径；这只是职责映射，不代表等价或已经迁移。

## 16. 可直接交给 ChatGPT 的评审任务

请将本文件作为 SAPD Wiki MCP 在 2026-10-16 15:33 的当前实现快照，与此前最佳实践及设计概要比较。不要因为新方案使用了“领域知识服务”“语义查询层”等名称，就把当前已有能力判断为缺失。

请输出：

1. 逐项差异矩阵：最佳实践要求、当前实际能力、已有/部分具备/缺失/冲突、证据章节和影响。
2. 技术路线判断：保留、局部调整还是重构，并说明为什么；分别评估服务端查询设计与客户端消费设计。
3. API 判断：是否有必要由五工具变为四工具；若建议新增任务上下文接口，明确其不能由当前 Related 解决的任务、输入输出、统计与完整性口径、预算、兼容策略。
4. 最小改进顺序：按业务收益、错误风险、实施成本排序；每项写清所有者、验证办法和停止条件。
5. 证据不足项：特别标明跨客户端、真实首答、性能对照与安装包验收，不以代码检查或历史成功替代。

评审约束：保留正式基础数据与用户状态边界；不因图谱关系存在就默认换图数据库；不默认引入 RAG、向量库、服务端 LLM 或新微服务；不把候选 v6 当成已生效默认；不把调用次数少、返回字符少或工具耗时低等同于用户得到正确完整答案更快。

## 附录 A：实现与验收来源索引

以下为仓库内定位入口，供能访问项目的复核者使用；本文主体已包含外部评审所需信息。

| 来源 | 用途 |
| --- | --- |
| `AGENTS.md` | 当前查询消费、业务粒度、原图、分页与停止规则 |
| `CURRENT_STATE.md`、`progress.md`、`findings.md` | 主线、进展和长期决策背景；不能覆盖更晚的实际工作区证据 |
| `docs/01-architecture/contracts/mcp/loopback-http-v2/README.md` | 当前连接、安全、生命周期、原图与审计合同 |
| `docs/01-architecture/contracts/mcp/base-knowledge/v1/base-knowledge-access.contract.json` | 正式基础知识范围、字段与关系查询合同 |
| `docs/01-architecture/contracts/mcp/base-knowledge/v1/README.md` | 正式基础库边界、只读补文 coverage |
| `src/sapd_wiki/local_mcp/mcp_tools.py` | 当前五工具参数、输出类型与公共消费说明 |
| `src/sapd_wiki/local_mcp/base_query_service.py` | 当前正式查询核心与仓库实现 |
| `src/sapd_wiki/local_mcp/core_adapter.py` | 本机请求上下文、查询适配与图像完整性检查 |
| `src/sapd_wiki/local_mcp/transport.py`、`visual_limits.py` | 协议配置、HTTP/wire/图像预算 |
| `src/sapd_wiki/local_mcp/readonly_runtime.py`、`cursor.py`、`models.py`、`errors.py` | 只读连接、游标、公共 DTO、错误 |
| `artifacts/mcp-consumption-execution-20261010/README.md` | 默认 v10.1 入口与能力、验收边界 |
| `artifacts/mcp-preparation-20261015/main-acceptance.md` | 默认消费入口真实首答记录 |
| `artifacts/mcp-consumption-redesign-20261015/main-v3-acceptance.json` | v3 配对实验、网络失败与恢复批正确性/时延记录 |
| `artifacts/mcp-consumption-redesign-20261015/native-v5-c2-candidate/main-content-review.json` | v5 内容、关系、图片、格式与消费失败复核 |
| `artifacts/mcp-consumption-redesign-20261015/candidate-v6-freeze.json` | v6 冻结文件、机制检查、原生验收状态 |
| `artifacts/mcp-consumption-redesign-20261015/benchmark-recovery-v6.json` | v6 预注册实验顺序、门槛与不变范围 |

连接合同保留了较早“真实 Codex 未验证”的历史表述；后续原生业务记录已经提供部分 Codex 调用与交付证据。因此本稿采用“Codex 有实际业务证据、WorkBuddy 与各打包平台仍需单独验收”的限定结论，不把旧句机械扩展到当前全部能力。

## 附录 B：快照文件摘要

下列 SHA-256 对应本稿取证时的工作区文件，用于定位未提交实现，不是安装包或发布版本认证。

```text
src/sapd_wiki/local_mcp/transport.py
a2232f389c8d47ae3051f3098e50a33817e95f5f966bba0bb31d8d6372204d60

src/sapd_wiki/local_mcp/mcp_tools.py
e5fe8dfba7884b9115cd04bdd44408a800f8b9c77916db870b1d772f87f0c76d

src/sapd_wiki/local_mcp/base_query_service.py
862fe21743b1d0d7d4805ef0c3f54458892a1776165ccf4683913dd9f14d935d

artifacts/mcp-consumption-execution-20261010/native-consumption-first-use.js
c78a51e7f72142ec9575934544ba51a9f1c3a378d7e939fc2be66e554a615563

artifacts/mcp-consumption-execution-20261010/native-consumption-template.js
9cbf4e06f695ee8031836cfa46110480050bab15238781653e147343bdf76342

artifacts/mcp-consumption-redesign-20261015/evidence-consumer.js
bb7a6ff33838fdf9dec7f52651e56c747b8b0ffad539299286398e0b6e46bcb3
```
