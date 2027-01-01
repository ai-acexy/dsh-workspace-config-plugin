在代码项目里用 `search` 查找实现，在文档项目里用 `files` 阅读资料。切换工作区时，各项目沿用自己的选择，未指定的服务继续使用 DSH 全局设置。

![默认主题下，三项工作区 MCP 服务均已连接，草稿中已引用 search](workspace-mcp-zh.jpg)

## 让新对话记住模型

在本地项目里切换模型或推理等级，插件会将选择保存到项目根目录的 `.dsh/cordis.patch.yml`。同一项目的新对话会使用它，已有对话保留各自的选择。

## 连接项目服务

在项目文件的 `mcp` 下声明服务，保存后在对话中执行 `/workspace reload`。首次启动前请核对目录、程序和参数。只允许可信项目运行程序，它们拥有 DSH 的本机权限。

展开 **工作区 MCP**，点服务名把它加入草稿。点工具数量可挑选具体工具。

![展开 search 的两个工具](workspace-tools-zh.jpg)

也可以输入 `@search`，选中该服务后按 `Tab`。选择工具会插入引用，是否调用由模型决定。

![通过键盘选择 search_code 或 find_references](workspace-mention-zh.jpg)

## 处理连接问题

点故障行右侧的 **重试**，其他连接会保留。**停用** 会撤销该工作区的授权、恢复全局服务并暂停保存模型。

![深色外观下，超时和启动失败的服务可以分别重试](workspace-retry-zh.jpg)

输入 `/workspace` 查看状态。截图使用示例服务，实际列表取决于你的项目。

[项目配置示例](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/README_zh.md#配置项目-mcp) · [安装与排错](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/INSTALL_zh.md)
