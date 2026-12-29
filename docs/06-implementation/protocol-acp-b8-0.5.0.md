# 第八批独立列举、SDK 回退和任务重试

2026-12-29，起点 `a0ecdf0`，macOS 隔离复验。使用合成数据、临时 HOME 和新建的 IPv4 回环监听。正式五工具入口、第三方程序、个人配置及依赖未变动。

## 独立列举

[本机命令](../../scripts/list_isolated_mcp.py)增加 `--client standalone`。从主项目根目录运行。隔离开发副本中的 `.sdk2/bin/python` 指向同一候选环境。

```sh
OLD="$PWD/.venv-local-mcp-web/bin/python"
NEW="$PWD/artifacts/050/sdk2/bin/python"
"$OLD" -IB scripts/list_isolated_mcp.py --client standalone --profile legacy --full
"$NEW" -IB scripts/list_isolated_mcp.py --client standalone --profile candidate --verify-five --full
"$OLD" -IB scripts/list_isolated_mcp.py --client standalone --profile rehearsal --candidate "$NEW" --verify-five
```

独立入口使用当前解释器已安装的 Python MCP 客户端，旧版使用 `ClientSession`，候选使用 `Client` 的自动协商。由 SDK 管理请求编号、响应回调及关闭流程，列举只请求工具目录。无需 Node、第三方客户端内部模块、外部 URL 或凭据。要复验原来的 stdio 桥接，可继续使用[第七批命令](protocol-acp-b7-0.5.0.md)。两种路径显式选择，不会失败后静默换路。

- 省略查询选项只列举五项只读工具。`--first-query` 另核对首条合成命中与审计。`--verify-five` 核对五项业务结果、对应审计、知识与策略及身份和授权四个版本。`--full` 同时返回当前客户端解码的完整目录及已调用的结果。
- 命令成功时标准输出为一份 JSON。默认每项请求最多等待 12 秒。客户端异步退出另设 5 秒期限。短超时、错误响应、退出失败或审计核对失败都以非零状态退出，标准输出不产生成功回执。所有计时均为本机协议阶段，未含模型生成或人工复核。
- 两端均为 2.3.0 时协商到 2026-07-28，发现流程不产生旧式初始化。旧端独立客户端协商到 2025-11-25，有一次初始化。stdio 桥另有一次探测。三种路径分别检查相符的连接数量。
- 回退演练固定旧客户端，依次重建旧、候选、旧版服务。三轮目录、业务数据和四个版本相同，15 个调用关联号各自独立。候选解释器故意错配时仍重查旧版，整体失败。候选客户端与候选服务的组合需单独按第二条命令验证。未切换正式服务，正式升级仍须有目标客户端、安装态与回退验收。

### 一次五工具实测

单位为毫秒。服务就绪含启动与合成库准备，导入含客户端依赖加载。总耗时计至核对回执完毕，不含命令行解析和最后打印。完整结果另有 `tool_roundtrip_ms`，按工具名记录每次调用往返。

| 服务与客户端 | 服务就绪 | 导入 | 连接协商 | 列举 | 首条往返 | 客户端关闭 | 服务关闭及读取审计 | 回执核对 | 总耗时 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.28.1 | 1166.909 | 425.332 | 50.647 | 13.254 | 29.942 | 2.632 | 369.739 | 0.639 | 2165.177 |
| 2.3.0 | 1174.573 | 1004.860 | 117.344 | 14.008 | 88.647 | 0.471 | 278.527 | 0.198 | 2774.508 |

### 原装独立命令仍失败

已安装的 mcp-remote 0.1.38 的 `dist/client.js` 在连接后替换了传输层消息处理函数。日志可见应答，原请求仍等到超时。[原装程序诊断](../../tests/protocol_043/native_list_b4.py)在旧版和候选服务上分别于 0.282 秒、0.269 秒收到五项，应答未完成列举。随后两个工具请求分别于 60.280 秒、60.267 秒超时，资源请求也超时，进程仍在 120.309 秒、120.273 秒以 0 退出。诊断程序在 3 秒限时和完整等待两种情况下均返回 1。安装包的客户端、代理和共享模块文件校验值未变。

## 协作恢复

**ACP 过期重试仅创建新预览。** 在隔离实验 API 中，对过期且未投递的原任务发送 `POST /api/v1/agent-jobs/{id}/retry`。正文只接受 `request_id`、`expected_revision` 和原 `manifest_sha256`。允许原任务仍在待确认或排队中，也允许领取时因过期失败。若核对来源期间刚好到期，系统按核对结束时的同一时点判定过期并拒绝消费审批。审批和任务的到期时间必须完全相同。已取消、已预留投递、发送结果不明、来源或执行方变化、审批记录冲突时拒绝。原任务转为 `expired`，新任务以 201 返回 `awaiting_approval`。通过 `retry_job_id` 和 `retry_of_job_id` 交叉定位，须重新批准新摘要。相同请求重试只返回同一回执。该动作限实验 API，未新增浏览器按钮。

**A2A 补证回执丢失后仅查询原任务。** 实验对端新增 `--a2a-scenario supplement_drop`。用户批准 E1 补证后，对端接受材料但断开回复。首次核对仍看到旧补证请求时，原任务保留只读核对能力，继续禁止发送。再次核对或重开同一存活对端后可取回结果，再由用户复核。同一任务只发送原任务及明确批准的补证各一次。重复请求和重开宿主均未增加投递。若始终没有对端任务号，连续重开且状态未变时，台账不再增加重复的修订和事件。

## 复验

```sh
for PYTHON in "$OLD" "$NEW"; do
  "$PYTHON" -IB tests/protocol_043/test_list_b5.py
  "$PYTHON" -IB tests/protocol_043/test_five_b7.py
  "$PYTHON" -IB tests/protocol_043/test_standalone_b8.py
done
"$OLD" -IB tests/protocol_043/test_jobs_b8.py
PYTHONPATH=src "$OLD" -B -m unittest discover -s tests/agent_jobs
PYTHONPATH=src "$OLD" -B -m unittest tests.mcp_integration.test_isolated_agent_lab
```

两版各通过 22 项协议边界测试。协作与 HTTP 共 56 项通过。完整工具和首查各六组组合通过。未执行真实模型调用、真实代理接入或跨平台安装态验收。
