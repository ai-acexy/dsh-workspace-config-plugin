在后端项目里启用数据库工具，在前端项目里只读源码。按工作区配置 MCP 服务，可以减少无关工具定义和服务说明占用的模型上下文。

![默认主题下，三项工作区 MCP 服务均已连接，草稿中已引用 search](workspace-mcp-zh.jpg)

## 配置工作区 MCP

在项目根目录创建或编辑 `.dsh/cordis.patch.yml`。已有 `mcp` 时，将下面两项合并到它下面。将 `./src` 换成实际目录。

```yaml
mcp:
  mysql: false
  files:
    command: npx
    args:
      - "-y"
      - "@modelcontextprotocol/server-filesystem"
      - "--read-only"
      - "./src"
    startupTimeoutMs: 120000
```

- `mysql: false` 在本项目屏蔽同名全局服务。未列出的全局服务继续继承。
- `files` 通过 `npx` 按需获取服务包，只读访问源码目录。若有同名全局服务，授权后会用这份配置替换它。

保存后在对话中执行 `/workspace reload`。展开 **工作区 MCP**，核对目录、程序和参数。选择 **仅本次** 启动清单里的项目服务，或点 **暂不加载**，需要时再授权。只批准可信程序，它们拥有 DSH 的本机权限。

## 在对话里使用工具

点已连接的服务名把它加入草稿，点工具数量可挑选具体工具。

![展开 search 的两个工具](workspace-tools-zh.jpg)

上例连接后可输入 `@files`。如果配置了截图中的 `search`，输入 `@search`，选中该服务后按 `Tab`。选择工具会插入引用，是否调用由模型决定。

![通过键盘选择 search_code 或 find_references](workspace-mention-zh.jpg)

## 处理连接问题

点故障行右侧的 **重试**，其他连接会保留。**停用** 会撤销该工作区的授权、恢复全局服务并暂停保存模型。

![深色外观下，超时和启动失败的服务可以分别重试](workspace-retry-zh.jpg)

输入 `/workspace` 查看状态。截图使用示例服务，实际列表取决于你的项目。

## 让新对话记住模型

在本地项目里切换模型或推理等级，插件会将选择保存到项目根目录的 `.dsh/cordis.patch.yml`。同一项目的新对话会使用它，已有对话保留各自的选择。

## 界面语言

**工作区 MCP** 面板支持 8 种语言，可在 **设置 → 通用设置 → 语言** 中切换。

简体中文 · English · 日本語 · Español · Français · Deutsch · Русский · Português

本概述提供简体中文和英文，其他界面语言默认显示英文概述。

[项目配置示例](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/README_zh.md#配置项目-mcp) · [安装与排错](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/INSTALL_zh.md)
