# 0.4.3 协议与 Agent 隔离验证

这里有两个可以单独运行的程序。MCP 候选用 SDK 2.3.0 在一个临时地址处理两代协议。Agent 样机从本机合成库取证，提供预览、批准、取消、恢复和人工留稿。导入模块不会启动监听。没有修改默认 Sidecar 入口、正式依赖、产品端口或用户库。

## 配置隔离解释器

以下命令从仓库根目录运行。第一套环境使用项目现有的 SDK 1.28.1 和 `rfc8785`。若使用独立工作树，把 `OLD` 指向已有主仓虚拟环境的解释器。第二套环境仅适配 CPython 3.14、macOS arm64。锁文件包括研究包固定的 SDK 和测试客户端，以及项目锁定的三个合成库依赖。首次安装需要取得相应 wheel。可用本地已核验的 wheel 目录和 pip 的 `--no-index --find-links` 做离线安装。

```sh
OLD="$PWD/.venv-local-mcp-web/bin/python"
NEW="$PWD/.venv-sdk2/bin/python"
python3.14 -m venv .venv-sdk2
"$NEW" -IB -m pip --isolated install --only-binary=:all: --require-hashes --no-compile \
  -r tests/protocol_043/sdk2-macos-arm64.lock -r tests/protocol_043/fixture-deps.lock
"$NEW" -IB -m pip check
```

不要把候选包安装进旧环境。Windows x64 的 wheel、锁文件、PyInstaller、签名和安装恢复尚未验证。本目录的锁文件不能用于发行。

## 直接运行

在独立终端按需运行。停止时按 Ctrl-C。每个进程仅使用新建的临时合成数据和随机 IPv4 回环端口。需要本机监听权限。

```sh
PYTHONPATH=src "$NEW" -B -m sapd_wiki.local_mcp.sdk2_demo
PYTHONPATH=src "$OLD" -B -m sapd_wiki.agent_jobs.demo
```

MCP 的首行 JSON 给出 `url`。支持四个旧握手日期以及 `2026-07-28` 的发现和直调。同一套函数执行五工具。内置查询池最多四个线程，每次调用使用本线程独立的只读连接，进程内共享游标密钥。旧客户端可省略初次版本头。新协议头和正文冲突、重复路由头或 JSON 键在执行前被拒。旧握手沿用成功发送后再观察的规则。单次请求取消只作用于本次调用，不会按 RPC id 中断其它客户端。

Agent 首行 JSON 含 `origin`、临时 `session_token`、`knowledge_version`、`refs` 和 `targets`。仅在本机使用临时会话，不把它复制进日志、MCP 请求或 Agent 消息。Web 宿主可显式调用 `build_isolated_agent_api(root, expected_host=host, session_token=token)`。使用新建的私有临时目录，在 GET 和 POST 入口分别调用 `handle_agent_request(handler, api)`，返回 True 表示已响应。关闭时先 `api.close()`，再清理临时目录。`api=None` 时跳过此路由。

## 任务接口

路径前缀为 `/api/v1/agent-jobs`。均需精确 Host 和 `X-SAPD-Session-Token`。POST 另需相同 Origin 和 `Content-Type: application/json`。最大正文 32 KiB，禁止重复键、未声明字段、任意命令、模型、路径和 URL。每次修改带新的 `request_id`，对已有任务还需最近读取的 `expected_revision`。同一请求号与内容返回原回执，异参或过期修订返回 409。通过临时目录隔离不同宿主，禁止并发接管同一目录。

| 请求 | 业务字段与处理 |
| --- | --- |
| POST 根路径 | `operation=draft`、`target_profile_id=acp-local` 或 `a2a-loopback`、启动信息的 `knowledge_version` 和 `refs`。返回 201，停在 `awaiting_approval`。复核子任务使用 `operation=review` 和 `parent_job_id`，父稿须待复核，另行批准 |
| GET /{id} | 回执的 `data` 包含状态、修订、可执行动作、预览、来源、待决项及结果。可用 `?after_seq=N` 增量读取事件，每页最多 50 项 |
| POST /{id}/approve | 回传预览的 `manifest_sha256`。核对身份、接收方、任务、版本、内容、动作、期限后返回 202 并入队。执行前重验，批准仅消费一次 |
| POST /{id}/input | 绑定 `attempt_id`、`pending_id`、`pending_digest` 及获准选项。ACP 特殊演练仅允许 `reject_once` 和实际拒绝选项 ID。A2A 补充只允许 `provide` 及预览中已有的 `input_id`。模拟不接受凭据或自报认证回执 |
| POST /{id}/cancel | 未投递可直接取消。在途返回 202 后继续读取，等待对方确认。取消后抵达的成果进入 `quarantined` |
| POST /{id}/review | 待人审时提交 `result_sha256` 和 `decision=accept_draft` 或 `reject`。采纳结果为 `accepted_draft`，不会写知识、笔记、评估及正式报告 |

合成引用仅允许 `canonical_ref` 和可选的 `source_ref`。当前可完整回查的是 `fixture://objects/public-a`，证据为 `base:evidence:evidence-a`。本地保存精确引用、来源位置和摘要。发给替身的预览只含任务要求和 E1 等别名片段，复核还包含已展示的父稿。引用校验只证明别名归属，陈述是否成立由人判断。

## 取消、断连与恢复

- 使用 `--acp-scenario permission` 可停在拒绝选项，`hold` 等待取消，`late` 在取消后送达结果，`drop` 模拟提示送出后进程退出，`bad_ref` 模拟引用不属于本次任务。默认采用固定摘要的 ACP v1 stdio 子进程、空工作目录、最少环境和空 MCP 列表。普通询权自动选择对端提供的单次拒绝项。macOS 若允许子进程自行启用 Seatbelt，它会请求禁止文件、网络和再启动进程。在已受外层沙箱限制的环境可能无法叠加，仍仅允许运行固定合成程序。无真实代理模式。
- `--a2a-scenario` 可用 `normal`、`direct`、`input`、`auth`、`hold`、`late`、`drop`、`bad_card`、`bad_context`、`bad_state`、`attachment` 等。只接受内置模拟对端。核对卡片摘要、接口、协议版本和技能，拒绝重定向、外部附件和任务串线。仅对 GET 有界重试。合成轮询间隔缩短为 0.05 至 0.4 秒。等待认证时只能取消，不能用 API 传入真实凭据。
- 默认退出即随临时目录移除记录。重启试验可显式指定 `--root` 为绝对路径的空私有临时目录，权限 0700。由调用者在试验完成、进程退出后清理该目录。每次启动创建新的浏览器会话。已批准未领取的任务须再次核对目标和内容。已领取而无回执的任务保持 `unknown`，禁止重投。已有 A2A 任务号时，只有原配对的模拟对端仍在运行才可按原任务号只读核实。独立重开 CLI 会生成新卡片，不向新端口追发。保留同一对端跨重启的用例见 `tests/agent_jobs/test_jobs.py`。ACP 替身不声明会话加载能力，断开后不再提交提示。
- 回退时关闭临时服务、恢复原启动命令即可。无需修改正式配置、删除审计、切换系统依赖或重启正式服务。

## 复验

```sh
PYTHONPATH=src "$OLD" -B -m unittest tests.mcp_sidecar.test_loopback_http_contract \
  tests.mcp_sidecar.test_initialize_observation tests.mcp_sidecar.test_transport_concurrency \
  tests.mcp.test_method_unit_content tests.mcp_sidecar.test_transport
"$NEW" -IB tests/protocol_043/protocol_eras.py -v
"$OLD" -IB tests/protocol_043/compare.py --candidate "$NEW"
PYTHONPATH=src "$OLD" -B -m unittest tests.agent_jobs.test_jobs \
  tests.mcp_sidecar.test_loopback_http_live.LiveLoopbackHttpTests
```

前三组使用内存 HTTP 或临时合成库，末组使用真实回环监听和子进程。对照脚本在同一个合成库加入生命周期、方法单元和来源，旧环境与候选环境各自执行业务查询，独立沿游标取完各页。比较目录、Schema、注解、正文、结构化内容、分页和次序。只替换业务结果中的关联号和不透明游标，不比较不同协议的外层元数据。

已验证候选实际实现采用单图 1 MiB、去图正文 65,536 字节和总包 1,463,640 字节，覆盖 786,431、786,432、786,433、1,012,167、1,048,575、1,048,576、1,048,577 字节。图片使用合成 PNG 和受控测试读口。正式合同仍记 768 KiB，未裁定上调，未验证真实图中文字可读性、第三方客户端实显或安装包。更多条件见[隔离实施方案](../../docs/06-implementation/protocol-acp-rollout-0.4.3.md)及[现行回环合同](../../docs/01-architecture/contracts/mcp/loopback-http-v2/README.md)。
