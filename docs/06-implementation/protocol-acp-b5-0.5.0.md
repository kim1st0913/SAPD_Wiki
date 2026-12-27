# 第五批本机客户端列举与协作恢复

2026-12-27，基线 `e280fa8`。本批新增一条通过本机已装桥接程序列举五项工具的路径，并让协作页支持同一临时任务库重开。旧版 SDK 1.28.1 和候选 2.3.0 分开运行。正式服务、端口、依赖、客户端安装与全局配置均保持原样。全部测试只用合成库、临时 HOME 和本机随机回环端口。

## 列举工具

[本地列举入口](../../scripts/list_isolated_mcp.py)自行启动并关闭指定版本的隔离服务。以工作树根目录为起点，使用现有解释器和已安装的包目录。桥接程序使用 Node，包清单为 0.1.38，握手自报 0.1.37。沿用[进程内网络限制](../../tests/protocol_043/loopback_only.cjs)。

```sh
OLD="$PWD/.venv-local-mcp-web/bin/python"
NEW="$PWD/.sdk2/bin/python"
BRIDGE="$HOME/.npm/_npx/bf406861e00d25a6/node_modules/mcp-remote"
"$NEW" -IB scripts/list_isolated_mcp.py --profile candidate --bridge "$BRIDGE" --full
"$OLD" -IB scripts/list_isolated_mcp.py --profile legacy --bridge "$BRIDGE" --full
```

省略 `--full` 时仅输出服务版本、桥接身份、协商版本、名称与耗时。加上该选项可在 `result` 中读取完整目录。两版经 `dist/proxy.js` 使用 stdio 发送初始化、就绪通知、工具目录请求，均协商至 2025-11-25。两次完整结果按 JSON 对象比较相等。当前入口不接受用户端点、任意库路径或凭据。

仅当真实应答的 JSON-RPC 版本、整数请求编号和结果匹配，且目录完整、五项顺序与名称正确、输入为对象、均明确只读、桥接正常结束且合成服务清理通过，才向标准输出写成功记录。重复键、额外响应、错误帧、未完成的目录与超时均使进程非零退出。默认每次协议请求等待 12 秒。实测加 `--timeout 0.01` 后非零退出，标准输出为空。SDK 2 客户端序列化时可能补上 `ttlMs`、`cacheScope` 和 `resultType`。本轮曾发现按旧字段校验会误拒新版结果，已纳入默认字段并要求结果为 complete。

**原独立命令仍失败。** [第四批定位](protocol-acp-b4-0.5.0.md)的 `dist/client.js` 会覆盖传输回调。[本次独立诊断](../../tests/protocol_043/native_list_b4.py)保留了客户端自己的两段期限。以下为从启动到对应事件的秒数。

| 服务 | 日志出现五项应答 | 工具请求超时 | 资源请求超时 | 进程结束 | 客户端退出码 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 候选 | 0.264 | 60.253 | 120.254 | 120.259 | 0 |
| 回退 | 0.262 | 60.257 | 120.259 | 120.264 | 0 |

两次都没有完成工具请求。诊断程序退出码为 1，未将 `Received message` 或退出码 0 当作成功。没有修改、重放或代答第三方请求。

## 首条有效查询

[客户端矩阵](../../tests/protocol_043/clients_050.py)每版服务依次运行两种 Python 客户端和已装 stdio 桥。六组均验证五工具、同一知识版本、不同关联号、图片字节与归属、超限降级及额外参数拒绝。两版在 SIGINT 和 SIGTERM 后均已释放监听并清理合成库。服务启动至就绪另测为候选 1,052.314 毫秒、回退 548.659 毫秒，含新进程和预览库构造。

以下为一次完整实测，单位为毫秒。首条查询为 `search_knowledge` 查询合成词 `common`，首个引用必须为 `fixture://objects/public-a`。Python 从导入 SDK 开始计时，桥接从准备 Node 命令开始，Node 启动计入连接与协商。首条返回包括读取和解码，结果随后按对象检查。总计按原始时间点另算。

| 服务 | 客户端 | 协商版本 | 导入 | 连接与协商 | 列举 | 首条查询 | 客户端至首条返回 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 候选 | SDK 2.3.0 | 2026-07-28 | 753.821 | 95.474 | 12.343 | 77.139 | 938.777 |
| 候选 | SDK 1.28.1 | 2025-11-25 | 313.472 | 37.312 | 7.190 | 10.637 | 368.610 |
| 候选 | stdio 桥 | 2025-11-25 | — | 344.210 | 6.815 | 4.454 | 355.479 |
| 回退 | SDK 2.3.0 | 2025-11-25 | 777.346 | 118.778 | 8.456 | 97.309 | 1,001.889 |
| 回退 | SDK 1.28.1 | 2025-11-25 | 274.917 | 33.998 | 8.675 | 21.076 | 338.666 |
| 回退 | stdio 桥 | 2025-11-25 | — | 316.384 | 16.116 | 21.669 | 354.170 |

服务已就绪，后测客户端可能复用服务端已生成的模式。结果只反映本机单次协议往返，不能据此判断产品首答速度或模型生成耗时。

## 协作浏览器与恢复

[独立启动器](../../scripts/agent_lab/serve.py)只挂载实验页、本机临时会话和任务接口。用下列命令记住同一个私有临时目录，按启动首行的 `url` 打开。重启时重复最后一条命令，使用新地址。省略 `--root` 时正常关闭会清除任务。指定时由操作者在全部进程停止后清理此次创建的临时目录。

```sh
LAB="$(mktemp -d)"
HOME="$LAB" TMPDIR="$LAB" "$OLD" -IB scripts/agent_lab/serve.py \
  --root "$LAB/journal" --acp-scenario permission --a2a-scenario input
```

- 刷新只读取所属任务列表，点击原任务后才显示对应执行方、编号、修订和内容。两个页面打开同一任务，一方已操作，另一方提交旧修订会收到 409。页面随即按原编号读取最新状态，读取失败则清除旧操作。回执丢失后沿用原请求编号重试，收到历史回执时另读最新状态。
- 原任务的目标、证据、期限、父稿或台账失效时，详情停用相应授权操作并提示原因。后端继续在提交时验证。A2A 只允许补充已列出的证据，ACP 测试询权只允许单次拒绝。跨协议复核须另建并批准，结果仍需人工保留。
- [真实 HTTP 子进程测试](../../tests/agent_jobs/test_lab_b5.py)验证旧会话失效、竞争宿主被拒、同库异常退出重开。已发送但无最终回执的两类任务均为 unknown，新的 A2A 对端无法承接旧批准。此前已批准、尚未领取的 ACP 任务仅领取一次。原对端仍存活的重接沿用[第四批测试](../../tests/agent_jobs/test_resume_b4.py)。
- 独立浏览器验收反馈已覆盖双窗冲突、刷新选择、ACP 拒绝、A2A 补充、跨协议复核和留稿。两个等待输入的任务在宿主被强制结束后重开，均只可刷新，五条投递记录未增加。未使用用户数据库、真实业务材料、付费代理或已登录桌面客户端。未验安装态、断电或跨设备恢复。

## 针对性复验

```sh
"$OLD" -IB tests/protocol_043/test_list_b5.py
"$NEW" -IB tests/protocol_043/test_list_b5.py
"$OLD" -IB tests/protocol_043/clients_050.py --candidate "$NEW" --bridge "$BRIDGE"
node tests/agent_jobs/lab_resume_b4.mjs
PYTHONPATH=src "$OLD" -B -m unittest tests.agent_jobs.test_lab_b5 \
  tests.agent_jobs.test_resume_b4 tests.agent_jobs.test_jobs tests.agent_jobs.test_recovery_050 \
  tests.mcp_integration.test_isolated_agent_lab

# 单列第三方原命令诊断，当前安装版本预期约 120 秒后返回非零。
"$OLD" -IB tests/protocol_043/native_list_b4.py --candidate "$NEW" --bridge "$BRIDGE"
```

两个解释器分别通过相同的 6 项列举边界用例。协作及两套 HTTP 处理器合计 37 项通过，Node 离线 DOM 两段用例通过。停用时退出独立进程即可，无需回滚正式配置。
