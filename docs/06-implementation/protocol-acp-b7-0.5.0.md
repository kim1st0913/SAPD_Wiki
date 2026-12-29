# 第七批本机五工具核验、SDK 回退与任务续办

基线为 `e1681e1`。2026 年 12 月 29 日在 macOS 隔离副本复验。仅使用本机已装程序、临时 HOME、合成材料和随机回环端口。正式入口、依赖、客户端安装文件和个人配置均未变动。

## 可用的桥接入口

从主项目根目录运行[兼容命令](../../scripts/list_isolated_mcp.py)。`NEW` 指向主项目已有的 SDK 2 虚拟环境。本次隔离副本用 `.sdk2` 链接指向同一环境。可预先把 `BRIDGE` 设为本机已有的 mcp-remote 0.1.38 包目录。未指定时，下面的命令仅在本机 npm 缓存中定位唯一的该版本包。程序直接使用它的 `dist/proxy.js`，只连接自己启动的隔离服务。目录检查、[首查检查](protocol-acp-b6-0.5.0.md)仍可单独运行。

```sh
OLD="$PWD/.venv-local-mcp-web/bin/python"
NEW="$PWD/artifacts/050/sdk2/bin/python"
if [ -z "${BRIDGE:-}" ]; then
  BRIDGE=$("$OLD" -IB - <<'PYTHON'
import json
from pathlib import Path
files = (Path.home() / ".npm" / "_npx").glob("*/node_modules/mcp-remote/package.json")
packages = [f.parent for f in files if json.loads(f.read_text())["version"] == "0.1.38"]
if len(packages) != 1:
    raise SystemExit("请设置 BRIDGE 为已有的 mcp-remote 0.1.38 包目录")
print(packages[0])
PYTHON
  )
fi
"$OLD" -IB scripts/list_isolated_mcp.py --profile legacy --bridge "$BRIDGE" --verify-five
"$NEW" -IB scripts/list_isolated_mcp.py --profile candidate --bridge "$BRIDGE" --verify-five --full
```

`--verify-five` 在同一桥接会话中列举目录并调用全部五项工具。程序匹配每条 JSON-RPC 应答的请求编号，按五工具契约核齐结构化结果的 11 个字段，拒绝缺项和额外字段，检查信任标志、来源、分页及版本。另从本次临时控制库按发生顺序核对两次初始化及五条成功审计。桥会先发起一次探测，因此初始化记录数不能用来推算用户数。每条工具记录须与实际返回的工具、关联号、返回量及四个版本相符，且没有用户身份或查询指纹。四个版本为 `knowledge_version`、`policy_version`、`identity_version`、`grant_version`。合成库还固定核对其策略、身份和授权版本，防止应答与审计同时偏离。单独运行 `--first-query` 保留原有回执字段。

| 工具 | 对合成结果的检查 | 预期审计返回量 |
| --- | --- | ---: |
| search_knowledge | `common` 命中 3 条，首屏仅 1 条，为 STD-A，带续页标记 | 1 |
| get_knowledge_object | 同一对象的名称、编号和完整定义相符 | 1 |
| get_related_knowledge | 原锚点、两条关系及对应的 B 和 C 均相符，覆盖完整 | 2 |
| get_source_evidence | 原对象的来源编号、来源摘要及 Controls 工作表 C2 相符，不含摘录 | 1 |
| get_knowledge_version | 知识版本和基础库清单摘要相符 | 1 |

`--full` 另在 `result` 和 `tool_results` 保存目录及全部工具结果。桥接程序和临时服务均正常结束、所有检查通过后，命令才向标准输出写一份 JSON。两版均实测 `--timeout 0.01` 非零退出，标准输出为空。不要从标准错误里的连接日志判断成功。

## 原装独立客户端仍失败

[诊断程序](../../tests/protocol_043/native_list_b4.py)直接启动原装 `dist/client.js`。用 `--deadline 3` 可以提前停止未完成的诊断。省略该参数可等足客户端内置的两轮期限。诊断程序会记录时间线，两次实测均以 1 退出。短期限产生的是诊断超时，不能据此宣称已等到原生命令的内部超时。

```sh
"$OLD" -IB tests/protocol_043/native_list_b4.py --candidate "$NEW" --bridge "$BRIDGE" --deadline 3
"$OLD" -IB tests/protocol_043/native_list_b4.py --candidate "$NEW" --bridge "$BRIDGE"
```

在完整实测中，旧版与候选的五工具回复分别于 0.474 秒和 0.332 秒出现在接收日志。原生命令分别在 60.461 秒和 60.323 秒报工具请求超时，随后又报资源请求超时，在 120.474 秒和 120.335 秒均以 0 退出。两份记录的 `list_cli_completed` 均为 false。[已定位的接收回调问题](protocol-acp-b4-0.5.0.md)仍在。上面的桥接入口自行发出真实请求，未代答或修改第三方应答。

## SDK 2 切换前的演练和回退条件

```sh
"$OLD" -IB scripts/list_isolated_mcp.py --profile rehearsal --candidate "$NEW" --bridge "$BRIDGE" --verify-five --full
"$OLD" -IB tests/protocol_043/clients_050.py --candidate "$NEW" --bridge "$BRIDGE" --first-query
"$OLD" -IB tests/protocol_043/clients_050.py --candidate "$NEW" --bridge "$BRIDGE"
```

演练依次启用旧版 1.28.1、候选 2.3.0、旧版 1.28.1。每轮使用新的进程、监听和数据库。首轮失败不启动候选。候选失败仍要启动旧版复查，整体保持失败。回退轮失败、目录或业务数据变化、审计缺失或复用关联号均阻止通过。把 `--candidate` 故意指向 `"$OLD"` 实测触发版本拒绝，旧版复查成功，整体非零退出且标准输出为空。

| 本次演练 | 服务就绪毫秒 | 客户端开始至首条命中校验毫秒 | 客户端开始至五项返回毫秒 |
| --- | ---: | ---: | ---: |
| 旧版基线 | 920.609 | 825.748 | 880.263 |
| 候选 | 2802.435 | 807.053 | 866.552 |
| 旧版回退 | 1151.525 | 573.106 | 625.857 |

三轮完整工具目录一致，五项业务数据摘要相同，15 个关联号独立。摘要仅比较五份 `data`。各轮 `versions` 单独逐项比对，版本有差异时即使业务摘要相同也会失败。每次产生的游标和关联号单独校验。计时为单轮协议测量，不含模型调用、停机后审计核对或人工复核。两种 Python 客户端和已装桥分别对两版服务做六组首查及六组完整工具测试，均通过，包括图像字节、超限降级、非法参数拒绝和退出清理。

正式切换仍须另外授权。候选必须通过上述演练和客户端矩阵，并在目标安装环境确认实际接入方式、连接与审计、首答验收及恢复旧版的能力。若目标必须直接使用原装独立客户端，该接入方式仍受阻。实际部署出现契约漂移、审计不完整或目标客户端故障时，应停止候选、恢复既有版本及配置，复验五项业务和审计后再开放。此次只演练隔离进程切换，未切换正式运行时，也未验证安装态或跨平台回退。

## 重接后续办

```sh
LAB="$(mktemp -d)"
HOME="$LAB" TMPDIR="$LAB" "$OLD" -IB scripts/agent_lab/serve.py \
  --root "$LAB/journal" --acp-scenario permission --a2a-scenario read_drop_input
```

打开启动回执中的临时地址，选择 A2A，预览并批准。对端收到任务后中断前三次读取。点击「核对原任务」后应显示待补充的 E1。此时只有一次原任务发送。用户明确确认后才发送一次补证，仍是原任务，原投递台账只有一条。返回结果须人工复核。指定目录会保留测试记录，停机后可清理本次临时目录。

- 同一对端仍存活时，重开宿主会刷新待确认编号。旧编号请求返回 409，越界补证返回 403。独立启动器整进程退出时会同时关闭对端，新对端不能承接原授权。
- A2A 在核验执行方及每次重试间隙后，重新比对授权、接收方、任务号、上下文与投递记录。执行方变化后不再发下一次 GET。补证前再次检查本次批准的证据编号。
- ACP 等待用户作权限决定时暂停 60 秒无进度计时。选择提交前复查原会话和授权，发送后重新计时。虚拟时钟验证等待 45、60、65、599 秒仍可续办，达到 600 秒授权期限、用户取消或进程停止时终止。恢复后再次无进度满 60 秒也终止。没有接入真实代理或用户凭据。

```sh
"$OLD" -IB tests/protocol_043/test_list_b5.py
"$OLD" -IB tests/protocol_043/test_five_b7.py
"$NEW" -IB tests/protocol_043/test_list_b5.py
"$NEW" -IB tests/protocol_043/test_five_b7.py
PYTHONPATH=src "$OLD" -B -m unittest discover -s tests/agent_jobs
PYTHONPATH=src "$OLD" -B -m unittest tests.mcp_integration.test_isolated_agent_lab
```

两个解释器各通过 18 项边界测试。协作与 HTTP 共 49 项通过，包含[断联后的新决定和授权变化](../../tests/agent_jobs/test_continuation_b7.py)。本次协议复验未调用真实订阅模型。
