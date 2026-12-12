# SAPD Wiki Windows Electron 客户端

这是 Windows Electron 客户端源码。当前唯一正式打包入口是仓库内的
`scripts/package_windows_local.py`。只有用户明确要求打包时才运行；入口读取当前源码和
正式本地只读数据，每次重新合包。Windows backend 优先复用输入匹配的本地缓存，或同一源码的
云 Artifact / 在途 Run；缺失时只在这次明确的打包调用内前台触发一次兼容的代码构建。真实用户
数据、正式数据库和完整 ZIP 不上传 GitHub。

## 交付链路

```text
用户明确要求“打包最新版”
  -> `scripts/package_windows_local.py` 读取当前源码与版本
  -> 复用匹配 backend 输入的本地缓存或同源云产物
  -> 缺失时本次最多一次前台代码构建
  -> 每次在本地合入正式只读数据并创建空用户库模板
  -> Windows x64 no-license 扁平 ZIP，并检查数据 / ZIP 完整性
  -> 本次成品另做隔离 HTTP health 验收，等待 Windows 10/11 实机 UAT
```

正式仓库入口为 `scripts/package_windows_local.py`；旧的
`package_latest_windows.py`、私有整包编排和旧 Delivery Data 路线只作为历史记录，不是当前
入口。完整当前流程见
`docs/09-delivery/desktop-packaging-runbook.md`。

历史上的私有 Delivery Data、NSIS、Synthetic E2E、Policy Approval 和 Public Policy hash
门槛不属于当前日常操作步骤；当前入口不调用私有整包流程、不启动 schedule / watcher，也不以
独立 hash、SHA 或签名作为 ZIP 通过门槛。相关远端记录只作历史背景。

## 本地命令的用途

本目录仍保留 Electron 单元测试和诊断命令：

```bash
cd apps/electron
npm install
npm test
```

`npm run package:win` 和 `npm run package:win:dir` 只用于维护者诊断旧的 Electron 组装
边界，不是当前入口；日常 Windows 打包统一运行 `scripts/package_windows_local.py`，不要求
用户手填 backend SHA 或下载路径。

不得把下载的 ZIP、`.build/`、`dist/`、SQLite、Delivery Data 或安装器提交到公开 Git。

## 安装、数据目录与设置

免安装 ZIP 根目录扁平，直接覆盖纯程序目录使用。完全退出应用后，将 ZIP 内全部文件覆盖
建议的程序目录 `D:\SAPDWiki-App`。首次启动会要求选择数据父目录；如果选择 `D:\Work`，应用会创建：

```text
D:\Work\SAPDWiki\
├── import\
├── export\
└── Runtime\
```

用户库位于 `Runtime/data/user/sapd_wiki_user.sqlite3`，日志位于 `Runtime/logs/`。App 菜单的“系统设置”可以分别更改工作目录、导入目录和导出目录，修改后重启生效。路径偏好保存在 `%LOCALAPPDATA%\SAPD Wiki\settings.json`；应用不会自动移动或覆盖旧目录中的数据。

## 卸载

当前交付物是免安装 ZIP，不创建新的安装器或卸载器。移除程序时只删除建议的
`D:\SAPDWiki-App`；用户已选数据目录和既有 `D:\SAPD WIKI\SAPDWiki\Runtime` 必须保留，不能卸载或删除。

当前完整流程见 `docs/09-delivery/desktop-packaging-runbook.md`。

## Changelog

Windows 用户可读版本记录维护在 `apps/electron/CHANGELOG.md`。本地 ZIP 说明文件会记录
版本、生成时本地时区、覆盖目录和数据保留边界；不创建独立的私有 Internal Prerelease 资产。

## 当前边界

### 当前 MCP 合同

桌面包中的 MCP 只使用本机固定地址 `http://127.0.0.1:28775/mcp`，通过 MCP SDK 提供匿名标准
Streamable HTTP 和五个只读知识工具。App / backend 负责启停和退出清理；端口占用明确失败，不自动
改端口。当前运行时不依赖 TLS、证书、系统信任、Keychain、DPAPI、OAuth、PKCE、DCR、Token 或客户端
注册。系统设置页提供状态、启停 / 检查、固定地址复制和以下 WorkBuddy JSON：

```json
{"mcpServers":{"sapd-wiki":{"url":"http://127.0.0.1:28775/mcp"}}}
```

专用依赖环境已真实验证 `initialize`、`tools/list`、五个只读 `tools/call`、错误 Origin `403`、supervisor
启停 / 重启和固定端口冲突；Web 设置页启动后 `search_knowledge("访问控制")` 返回正式知识 `T-AS.IA` /
`T-PD.AC`。真实 Codex / WorkBuddy 导入、Windows 实机、macOS App 和安装包 UAT 仍需单独验证；不能用
Web 5173 或静态检查替代这些验收。既有主 Web `X-SAPD-Session-Token` 只保护 Web 控制 / 用户写入
接口，不是 MCP 传输认证。旧证书或凭据文件不因升级自动删除，但不再进入当前 v2 运行时。

- Windows 只生成一个 x64 `no-license` ZIP，不生成 `latest` 别名、多个成品或新安装器。
- 正式路径为 `apps/electron/releases/<version>/SAPD-Wiki-<version>-no-license-win-x64-<YYYYMMDD-HHMMSS>.zip`；时间戳使用本地时区，ZIP 根目录保持扁平。
- 当前源码、正式本地数据和空用户库模板每次重新合包；backend 只按输入匹配规则复用。
- ZIP 不携带真实用户数据库、`data/exports/` 或恢复包，也不上传 GitHub；独立 hash / SHA / 签名不是本地通过门槛。
- 本轮已验证 `apps/electron/releases/0.4.2/SAPD-Wiki-0.4.2-no-license-win-x64-20260918-180800.zip`，大小 `455722240` bytes；531 个正式 data 文件、9 个必需 JSON、三 DB、空 user 业务表、中文说明、当前 no-license `app.asar` 和 ZIP 完整性均通过。
- 本次成品另在独立临时副本完成一次 Python HTTP health（200 / `data.status=ok`）并停止 server；未新增 GitHub Run。Windows 10/11 PE 启动、写入、退出、升级和数据保留 UAT 仍待完成，Mac 或 5173 证据不能替代它们。
