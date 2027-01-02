<p align="center">
  <img src="assets/logo.png" width="128" alt="蓝鲸帽小助手抱着橙色 MCP 工具箱">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center">在 <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a> 中按工作区管理 MCP 服务，按需启动，减少无关工具占用的模型上下文。</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin"><img src="https://img.shields.io/npm/v/@acexy/dsh-workspace-config-plugin.svg" height="20" alt="npm 版本"></a>
  <a href="https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin"><img src="https://img.shields.io/npm/dm/@acexy/dsh-workspace-config-plugin.svg" height="20" alt="npm 月下载量"></a>
  <a href="https://github.com/ai-acexy/dsh-workspace-config-plugin/actions/workflows/package-check.yml"><img src="https://github.com/ai-acexy/dsh-workspace-config-plugin/actions/workflows/package-check.yml/badge.svg" height="20" alt="项目检查"></a>
  <a href="https://dshsea.com/r/ai-acexy/dsh-workspace-config-plugin"><img src="https://dshsea.com/badge.svg" height="20" alt="在 DSH Sea 查看插件"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong> &nbsp; | &nbsp;
  <a href="INSTALL_zh.md">安装指南</a> ·
  <a href="#配置项目-mcp">工作区 MCP 配置</a> ·
  <a href="#管理工作区-mcp-授权">授权与管理</a>
</p>

<p align="center">
  <img src="assets/overview/workspace-mcp-zh.jpg" width="750" alt="工作区 MCP 的 files、search、time 均已连接，草稿中用 @search 查找上传大小限制">
  <br>
  <sub>DSH Web 默认主题实拍 · 点击服务名，把 @search 插入草稿。图中使用示例服务。</sub>
</p>

| 点击工具数量，选择具体工具 | 单独重试失败的服务 · 深色模式 |
| :---: | :---: |
| ![展开 search 的两个工具 search_code 和 find_references](assets/overview/workspace-tools-zh.jpg) | ![超时和启动失败的服务旁有重试按钮，其他服务保持连接](assets/overview/workspace-retry-zh.jpg) |

## 解决什么问题

后端项目需要查数据库，前端项目只需要读源码。如果把所有 MCP 服务都配到全局，写前端时，模型也可能收到数据库工具的定义和使用说明。

**通用服务留在全局，专用服务按工作区配置。** 每个项目用一份 `.dsh/cordis.patch.yml` 决定继承、替换、禁用或新增哪些服务。

| 需求 | 怎么做 |
| --- | --- |
| 减少无关的上下文注入 | 在前端项目设置 `mysql: false`。屏蔽生效后，DSH 会从该项目的工具清单和系统提示中移除数据库工具定义和服务说明。 |
| 按需安装 MCP 服务 | 在需要的项目里配置 `npx` 或 `uvx`。启动器可以按需下载并运行服务包，省去全局安装。 |
| 按需启动 MCP 服务 | 先选 **暂不加载**，用到时再展开 **工作区 MCP** 授权。每个 Agent 独立连接项目服务。 |

如果还想让新对话沿用项目的模型和推理等级，插件也会[记住你的选择](#记住项目模型)。

## 界面语言

**工作区 MCP** 面板支持 8 种语言。服务状态、授权提示和操作按钮会跟随 DSH 的 **设置 → 通用设置 → 语言** 切换。

简体中文 · English · 日本語 · Español · Français · Deutsch · Русский · Português

插件概述和使用文档提供简体中文、英文两版。选择其他界面语言时，DSH 显示英文概述。

## 安装

插件适用于使用 `standard` 预设的本地工作区。Web 和 Desktop 需要分别安装。

| 你正在使用 | 安装入口 |
| --- | --- |
| 用 `npx` 启动 DSH Web | [Web 安装与启动](INSTALL_zh.md#web) · [pnpm 和 npx 排错](INSTALL_zh.md#常见问题) |
| DSH 桌面应用 | [用 Desktop 自带的命令行安装](INSTALL_zh.md#desktop) |
| 已经打开的 Web 或 Desktop | [通过插件菜单安装（图解）](INSTALL_zh.md#插件菜单) |

在消息框输入 `/workspace`，看到 **Workspace settings** 即表示插件已加载。[验证安装](INSTALL_zh.md#验证安装) · [查看与卸载](INSTALL_zh.md#查看与卸载)

> **只在可信项目中使用。** 项目可以自动选择已配置的模型提供商。获准的 MCP 程序以 DSH 的权限运行，可能访问本机文件和网络。

## 使用

### 配置项目 MCP

**1. 在同一个 `mcp` 下配置多个服务和环境变量**

在项目根目录创建或编辑 `.dsh/cordis.patch.yml`。所有服务共用一个顶层 `mcp`，与 `model` 同级。每个服务单独填写 `command`，按需添加 `args` 和 `env`。

下面配置了三个服务，另用 `mysql: false` 屏蔽全局数据库服务。**只保留需要的条目**，将 `./src` 换成实际目录。项目没有 `tools/search.mjs` 时，删去 `search` 块。本机没有 `uvx` 时，删去 `time` 块。

```yaml
mcp:
  files:
    command: npx
    args:
      - "-y"
      - "@modelcontextprotocol/server-filesystem"
      - "--read-only"
      - "./src"
    env:
      NPM_CONFIG_FETCH_RETRIES: "3"
    startupTimeoutMs: 120000

  search:
    command: node
    args: ["tools/search.mjs"]
    env:
      SEARCH_ROOT: "./src"
      LOG_LEVEL: "info"
      MAX_RESULTS: "100"

  time:
    command: uvx
    args:
      - "mcp-server-time"
      - "--local-timezone=Asia/Shanghai"

  mysql: false
```

**每个服务独立接收自己的 `env`。** 所有值都必须是字符串，数字和布尔值也要加引号。插件按原样传递 `${VAR}`，不会替换成系统变量的值。请勿把密钥写入项目文件。

| 服务 | 在当前工作区的效果 |
| --- | --- |
| `files` | 用 `npx` 启动[只读文件服务](https://github.com/modelcontextprotocol/servers/blob/main/src/filesystem/README.md)。只有它的启动进程使用这里设置的 [npm 下载重试次数](https://docs.npmjs.com/cli/v11/using-npm/config/#fetch-retries)。 |
| `search` | 本地脚本通过 `process.env` 读取 `SEARCH_ROOT`、`LOG_LEVEL` 和 `MAX_RESULTS`。变量名由脚本决定。 |
| `time` | 用 `uvx` 启动[时区转换服务](https://github.com/modelcontextprotocol/servers/blob/main/src/time/README.md)，本地时区设为上海。无需额外注入变量。 |
| `mysql: false` | 仅在本项目屏蔽全局 `mysql`，无需授权。删除该行并重载即可恢复继承。 |

未列出的服务沿用全局设置。项目服务与全局服务同名时，授权启动后整项替换，参数和环境变量不会合并。

当 `mysql` 显示为**已禁用**时，插件不再向当前工作区的新请求提供它的工具、服务说明或资源清单条目，并阻止调用。已有对话历史会保留。如果面板显示**沿用全局**，请执行 `/workspace` 核实禁用是否生效。

**2. 重载并按需启动**

1. 保存文件，在当前对话执行 `/workspace reload`。首次授权前，检查输入框上方的 **工作区 MCP** 清单。
2. 核对目录、程序和参数。选择 **仅本次** 启动清单中的项目服务，或选 **暂不加载**，需要时再授权。已选 **始终允许** 且清单未变时，后续会自动启动。
3. 执行 `/workspace` 查看状态。连接成功后，输入 `@files`、`@search` 或 `@time` 引用相应服务，或在服务行按 `Tab` 选择工具。

> **想减少后台进程？** `false` 只控制本工作区对全局服务的访问，全局进程仍由 DSH 管理。若某个服务只在个别项目使用，可将它的启动配置从全局移到这些项目里。清单一经授权，项目服务就会启动，无需先调用工具。

<details>
<summary>从 DSH 全局配置迁移服务，填写启动参数和超时</summary>

从 [DSH 的 stdio 配置](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-manager/README.zh.md)中，找到 `config.servers.<服务名>`，将需要的字段复制到项目的 `mcp.<服务名>` 下。省略全局补丁的 `- insert:` 和 `config.servers` 外层结构。工作区支持本地 stdio 服务，暂不支持 HTTP 地址。

| 字段 | 写法 |
| --- | --- |
| `command` | 必填。程序名、绝对路径或相对项目根目录的路径。服务在项目根目录运行，省略 `cwd`。 |
| `args` | 字符串数组，每个参数单独一项。 |
| `env` | 可选的字符串键值对。请勿在项目文件中保存密钥。 |
| `startupTimeoutMs` | 启动超时，默认 60000 毫秒。示例给首次下载和启动预留两分钟。 |

要指定 npm 缓存，在现有 `files.env` 下与 `NPM_CONFIG_FETCH_RETRIES` 同级添加 `NPM_CONFIG_CACHE`，值填 `npm config get cache` 输出的路径。

</details>

<details>
<summary>重载出错或服务状态不符合预期</summary>

如果项目文件读取或解析失败，重载会报错并关闭原有项目连接，已生效的全局服务屏蔽会保留。修复文件后再次执行 `/workspace reload` 即可。如果工作区已停用，修复后可直接再点 **启用**。清空文件或写入 `{}` 后重载会恢复默认设置。

如果同名项目程序缺失或不符合启动策略，请查看服务行。**沿用全局**表示同名服务仍遵循 DSH 的全局设置和权限。**已阻止**表示项目服务不可用，也没有回退到全局服务。要明确禁用某个全局服务，请在项目中将该项设为 `false`。

服务名请避开双下划线（`__`），DSH 用它分隔服务名与工具名。名称有歧义时，插件会跳过该项。如果请求禁用的服务仍沿用全局设置，面板会提示具体服务名。

</details>

### 管理工作区 MCP 授权

首次打开项目时，输入框上方的 **工作区 MCP** 会列出待启动的服务。核对项目目录，展开每项查看是新增还是替换、实际程序、参数和环境变量名。确认前不会启动项目程序，仍可正常聊天。`mysql: false` 这类配置无需启动程序，直接生效。

| 选择 | 效果 |
| --- | --- |
| **暂不加载** | 收起清单。需要时再次展开即可授权。 |
| **仅本次** | 只允许当前对话的 Agent 在本次运行期间使用这份清单。重试无需再确认，Agent 重建后需重新授权。 |
| **始终允许** | 在当前工作区记住这份清单，其他对话和重启后均可复用。Web 和 Desktop 分别授权。 |

授权针对整份启动清单。面板只显示环境变量名，授权前请在项目文件中核对变量值。程序、参数或环境变量值等发生变化后，需要重新确认。只改模型或 YAML 排版不会触发重新授权。要撤销授权，点击 **停用**。

### 在对话里使用工具

展开输入框上方的 **工作区 MCP**，点击已连接的服务名即可引用服务，点击工具数量可选择具体工具。以截图中的 `search` 服务为例，输入 `@search`，在服务行按 `Tab` 选择工具。引用会插入草稿，是否调用由模型决定。

发送时插件会再次核对引用。如果服务断开或工具已移除，请删除旧引用，用 `@` 重新选择可用工具。

![输入 @search 并按 Tab，选择 search_code 或 find_references](assets/overview/workspace-mention-zh.jpg)

| 操作 | 作用范围 |
| --- | --- |
| **重试** / **重试全部** | 重连当前对话中一个或全部失败的服务，保留正常连接。 |
| `/workspace reload` | 重新读取配置，重建当前对话的全部项目连接，包括正常连接。 |
| **停用** / **启用** | 停用时撤销本工作区授权，恢复全局 MCP，暂停保存模型。重新启用后需再次授权才能启动项目服务。 |

只配置了模型时，开关在 **工作区配置** 旁。Web 和 Desktop 分别记住开关状态，重启后仍保留。

### 记住项目模型

打开项目，在对话里切换模型或推理等级。插件将选择写入项目根目录的 `.dsh/cordis.patch.yml`。文件不存在时自动创建，已有文件只更新 `model` 字段。

在同一项目新建对话即可看到保存的设置。已有对话保留原来的选择。仅打开项目或恢复对话不会写入文件。

如果项目模型或推理等级不可用，输入框上方会显示警告。发送前请确认当前选中的模型。

## 更多选项

<details>
<summary>手动设置模型或关闭自动保存</summary>

手动编辑项目文件时，填写 DSH 中已配置的提供商和模型 ID。`reasoningEffort` 可省略。

```yaml
model:
  provider: YOUR_PROVIDER
  id: YOUR_MODEL
  reasoningEffort: high
```

如需只读取项目配置，将以下内容加入 Web 或 Desktop 的 **DSH Profile 补丁**。请勿写入项目文件。

```yaml
- id: workspace-config
  config:
    syncModel: false
```

</details>

<details>
<summary>MCP 程序、环境变量和超时</summary>

`args` 中每个参数单独写成一个字符串，`env` 使用字符串键值对。插件按原值传递，不展开模板。授权面板显示参数和环境变量名，请在项目文件中核对变量值。请勿在文件里保存密钥。

使用程序名时，插件依次查找 `$DSH_HOME/bin`、DSH 进程的 `PATH` 和常见系统目录。指定 `env.PATH` 后仅按该路径查找。`npx`、`uvx` 等启动器可能下载并执行软件包，包的内容可能变化。

超时使用正整数，单位为毫秒。启动超时 `startupTimeoutMs` 和工具调用超时 `toolCallTimeoutMs` 默认均为 60000，关闭超时 `closeTimeoutMs` 默认为 5000。

</details>

[安装与排错](INSTALL_zh.md) · [npm](https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin) · [Apache 2.0 许可证](LICENSE)
