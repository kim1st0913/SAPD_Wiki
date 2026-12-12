# MCP 基础知识库访问合同 v1

本合同落实业务决策：基础知识库是已经完成入库治理、允许 AI 使用的知识域。MCP 可以通过固定只读工具访问其中全部业务知识内容，不再以 `public_summary` 或来源敏感级别作为二次筛选条件。

合同同时保持以下硬边界：

- MCP 依赖图不连接用户数据库；
- 不打开源文件，不执行文件系统搜索；
- 不返回本机路径、内部数据库 ID、凭据、调试字段或用户内容；
- 不接受客户端 SQL，只执行仓库层预定义的参数化只读查询；
- 来源证据只从基础库已有 provenance 表投影，不包含原始文件正文。

`docs/01-architecture/contracts/mcp/v1/**` 保留为 M0-T synthetic 公开摘要验证合同，不再代表正式基础库的业务访问范围。

## 内容补充投影元数据

`content_supplemental_projection` 只复用已有内容片段的稳定引用，不改变正式正文、数据库或关系。Detail、Related 端点和 Source evidence 均可返回受控的 `source_text_coverage`：

- `status` 只能是 `partial`、`complete_for_declared_region` 或 `not_declared`；
- `scope` 必须与已有 `source_location` 相同；
- `limitations` 只能使用有限的受控标记，不接受本机路径或自由文本；
- 旧 manifest 未声明时按 `not_declared` 处理，不能推断为完整；
- coverage 仅作为元数据返回，不进入搜索正文或索引。

## 原图视觉读取预算

普通 MCP 回复仍受 65,536 B 限额约束。显式请求的单张原图预览可返回至多 1 MiB；传输层为该图像的 Base64 编码另行计算 wire 上限，同时保持去除图像数据后的文本和元数据在普通回复限额内。

## Related 业务视图

`get_related_knowledge` 的 `view` 省略时保持 `relations` 旧输出和关系行分页。显式 `view="business"` 时，服务端先对完整筛选集按关联对象、查询锚点和知识版本归并，再按业务对象分页；`data.returned_count` 计对象，`data.returned_path_count` 计本页关系路径，完整范围统计仍见 `relation_summary`、`framework_summary` 与 `business_summary`。原生 `content` 直接返回“类别 / 对象 / 对应关注点及关联含义”三列表格，`structuredContent` 保存紧凑对象记录和共享定义，回复仍受既有 64 KiB 限额约束。
