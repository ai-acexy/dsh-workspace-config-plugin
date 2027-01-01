<p align="center">
  <img src="assets/logo.png" width="128" alt="蓝鲸帽小助手抱着橙色 MCP 工具箱">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center">让 <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a> 记住每个项目的模型、推理等级和 MCP 服务。</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin"><img src="https://img.shields.io/npm/v/@acexy/dsh-workspace-config-plugin.svg" height="20" alt="npm 版本"></a>
  <a href="https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin"><img src="https://img.shields.io/npm/dm/@acexy/dsh-workspace-config-plugin.svg" height="20" alt="npm 月下载量"></a>
  <a href="https://github.com/ai-acexy/dsh-workspace-config-plugin/actions/workflows/package-check.yml"><img src="https://github.com/ai-acexy/dsh-workspace-config-plugin/actions/workflows/package-check.yml/badge.svg" height="20" alt="项目检查"></a>
  <a href="https://dshsea.com/r/ai-acexy/dsh-workspace-config-plugin"><img src="https://dshsea.com/badge.svg" height="20" alt="在 DSH Sea 查看插件"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong> &nbsp; | &nbsp;
  <a href="INSTALL_zh.md">安装指南</a> ·
  <a href="#配置项目-mcp">配置示例</a> ·
  <a href="#管理工作区-mcp-授权">授权与管理</a>
</p>

<p align="center">
  <img src="asserts/workspace-mcp-zh.jpg" width="750" alt="工作区 MCP 的 files、search、time 均已连接，草稿中用 @search 查找上传大小限制">
  <br>
  <sub>DSH Web 默认主题实拍 · 点击服务名，把 @search 插入草稿。图中使用示例服务。</sub>
</p>

| 点击工具数量，选择具体工具 | 单独重试失败的服务 · 深色模式 |
| :---: | :---: |
| ![展开 search 的两个工具 search_code 和 find_references](asserts/workspace-tools-zh.jpg) | ![超时和启动失败的服务旁有重试按钮，其他服务保持连接](asserts/workspace-retry-zh.jpg) |

## 解决什么问题

写代码时，你可能需要高推理等级和代码搜索。切到文档项目时，只想用轻量模型和资料检索。插件把选择保存在项目根目录的 `.dsh/cordis.patch.yml`，Web 和 Desktop 都能读取。没配置的部分沿用 DSH 全局设置。

| 使用场景 | 插件的处理方式 |
| --- | --- |
| 每次新建对话都要重新选模型 | 在对话里切换一次模型或推理等级，同项目的新对话自动沿用，已有对话保持原样。 |
| 某个 MCP 服务只适合一个项目 | 按项目新增、替换或禁用服务。每个 Agent 单独连接项目服务，其他工作区不受影响。 |
| 打开陌生项目，想先确认会运行什么 | 在输入框上方核对启动清单，决定暂不加载、仅本次或始终允许。可以先聊天，稍后再授权。 |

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

### 记住项目模型

打开项目，在对话里切换模型或推理等级。插件将选择写入项目根目录的 `.dsh/cordis.patch.yml`。文件不存在时自动创建，已有文件只更新 `model` 字段。

在同一项目新建对话即可看到保存的设置。已有对话保留原来的选择。仅打开项目或恢复对话不会写入文件。

如果项目模型或推理等级不可用，输入框上方会显示警告。发送前请确认当前选中的模型。

### 配置项目 MCP

插件读取项目根目录的 `.dsh/cordis.patch.yml`。直接在 `mcp.<服务名>` 下配置本地服务，`model` 和 `mcp` 同级。请勿在项目文件中粘贴 DSH 全局或 Profile 补丁的 `- insert:` 列表。

可从 [DSH 官方 stdio 配置](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-manager/README.zh.md)的 `config.servers.<服务名>` 复制 `command`、`args`、`env` 和超时字段。`command` 支持程序名、绝对路径或相对项目根目录的路径。服务在项目根目录运行，省略 `cwd`，`transport: stdio` 可选。

**用 npx 只读访问项目文件**

下面用 [Filesystem 服务](https://github.com/modelcontextprotocol/servers/blob/main/src/filesystem/README.md)读取源码。将 `./src` 换成项目中已有的目录。启动超时设为两分钟，给首次下载留出时间。

```yaml
mcp:
  files:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-filesystem", "--read-only", "./src"]
    startupTimeoutMs: 120000
```

要复用 npm 缓存，可在 `files` 下添加 `env: { NPM_CONFIG_CACHE: "/path/to/npm-cache" }`，路径换成 `npm config get cache` 的输出。

<details>
<summary>更多示例 · uvx 时区转换、本地 Node.js 服务和禁用全局服务</summary>

**用 uvx 转换时区**

本机已安装 `uvx` 时，可启动 [Time 服务](https://github.com/modelcontextprotocol/servers/blob/main/src/time/README.md)，将本地时区设为上海。

```yaml
mcp:
  time:
    command: uvx
    args: ["mcp-server-time", "--local-timezone=Asia/Shanghai"]
```

**运行项目内的 Node.js 服务，禁用一个全局服务**

假设项目已有一个通过 `SEARCH_ROOT` 指定搜索目录的 stdio MCP 服务 `tools/search.mjs`。请按实际服务替换入口文件和环境变量名。

```yaml
mcp:
  search:
    command: node
    args: ["tools/search.mjs"]
    env:
      SEARCH_ROOT: "./src"
  reports: false
```

这里的 `search` 在本项目中生效。`reports: false` 只在本项目禁用 `reports`，删除该行即可恢复继承。

</details>

多个服务写在同一个 `mcp:` 下。项目中的同名服务会整项替换全局服务，未列出的服务沿用全局设置。

保存后，在对话中输入 `/workspace reload`，再用 `/workspace` 查看模型来源和服务状态。

<details>
<summary>重载出错或服务状态不符合预期</summary>

如果项目文件读取或解析失败，重载会报错并关闭原有项目连接，已生效的全局服务屏蔽会保留。修复文件后再次执行 `/workspace reload` 即可。如果工作区已停用，修复后可直接再点 **启用**。清空文件或写入 `{}` 后重载会恢复默认设置。

如果同名项目程序缺失或不符合启动策略，请查看服务行。**沿用全局**表示同名服务仍遵循 DSH 的全局设置和权限。**已阻止**表示项目服务不可用，也没有回退到全局服务。要明确禁用某个全局服务，请在项目中将该项设为 `false`。

服务名请避开双下划线（`__`），DSH 用它分隔服务名与工具名。名称有歧义时，插件会跳过该项。如果请求禁用的服务仍沿用全局设置，面板会提示具体服务名。

</details>

### 管理工作区 MCP 授权

首次打开项目时，输入框上方的 **工作区 MCP** 会列出待启动的服务。核对项目目录，展开每项查看是新增还是替换、实际程序、参数和环境变量名。确认前不会启动项目程序，仍可正常聊天。`reports: false` 这类配置无需启动程序，直接生效。

| 选择 | 效果 |
| --- | --- |
| **暂不加载** | 收起清单。需要时再次展开即可授权。 |
| **仅本次** | 只允许当前对话的 Agent 在本次运行期间使用这份清单。重试无需再确认，Agent 重建后需重新授权。 |
| **始终允许** | 在当前工作区记住这份清单，其他对话和重启后均可复用。Web 和 Desktop 分别授权。 |

授权针对整份启动清单。程序、参数或环境变量值等发生变化后，需要重新确认。只改模型或 YAML 排版不会触发重新授权。要撤销授权，点击 **停用**。

### 在对话里使用工具

展开输入框上方的 **工作区 MCP**，点击已连接的服务名即可引用服务，点击工具数量可选择具体工具。也可以输入 `@search`，在服务行按 `Tab` 选择工具。引用会插入草稿，是否调用由模型决定。

![输入 @search 并按 Tab，选择 search_code 或 find_references](asserts/workspace-mention-zh.jpg)

| 操作 | 作用范围 |
| --- | --- |
| **重试** / **重试全部** | 重连当前对话中一个或全部失败的服务，保留正常连接。 |
| `/workspace reload` | 重新读取配置，重建当前对话的全部项目连接，包括正常连接。 |
| **停用** / **启用** | 停用时撤销本工作区授权，恢复全局 MCP，暂停保存模型。重新启用后需再次授权才能启动项目服务。 |

只配置了模型时，开关在 **工作区配置** 旁。Web 和 Desktop 分别记住开关状态，重启后仍保留。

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
