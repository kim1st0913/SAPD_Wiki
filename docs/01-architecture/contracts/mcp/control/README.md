# MCP 控制面合同索引

> 状态：`当前版本见 loopback-http-v2`

当前 Web / App 控制面只使用 `sapd-mcp-control-v2`，服务于本机 MCP 的状态展示、启动、停止、重试和诊断检查。它通过既有主 Web `X-SAPD-Session-Token` 保护控制 API；该会话保护不扩展为 MCP 传输认证。

当前事实源：[`../loopback-http-v2/README.md`](../loopback-http-v2/README.md)。

`v1/` 下的 JSON 合同包含已退役的证书、OAuth、客户端和审计字段，仅作历史追溯，不得作为运行时或前端接口输入。
