<p align="center">
  <img src="assets/logo.png" width="144" alt="DSH Workspace Config Plugin">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

为 **DSH Web** 的每个项目记住默认模型，按需新增、替换或禁用 MCP 服务。

> **0.4.1 更改了项目配置格式，并默认自动应用配置，无需终端确认。** 升级前请检查项目配置。只在信任的项目中使用。项目可选择模型提供商、以 Host 权限启动程序，并通过 `npx` 下载和执行代码。

## 工作原理

1. **读取项目配置**。对话绑定到工作区后，插件读取项目根目录下的 `.dsh/cordis.patch.yml`。没有这个文件时，沿用 DSH 全局设置。
2. **自动应用**。首次加载、重新检查到配置变化或 Web 重启时，无需终端确认。
3. **选择对话模型**。新对话优先使用项目默认模型。手动选择过模型或已发送过请求的对话保留原模型。修改项目默认模型后，新建对话即可使用新设置。
4. **按名称应用 MCP 配置**。同名服务整项替换，新名称添加服务，未列出的服务继续继承。每个 Agent 独立连接项目服务，其他工作区不受影响。

例如，全局默认使用 Flash，并启用了 `search`、`reports` 和 `git`。项目 A 使用下方示例配置，项目 B 没有项目配置。

| 配置项 | 项目 A | 项目 B |
| --- | --- | --- |
| 新对话默认模型 | Pro | Flash |
| `search` | 项目专用的只读搜索服务 | 全局搜索服务 |
| `reports` | 禁用 | 全局报表服务 |
| `git` | 继承全局服务 | 继承全局服务 |

## 安装

适用于 DSH `0.4.0-rc.1` 的本地 Web 工作区和 `standard` 预设。先用 `node -v` 检查版本，DSH 要求 Node.js `^24.22.3 || >=26.13.1`。

以下两种方式任选其一。每个 Web Profile 只需安装一次，之后只需执行启动命令。已安装的用户可直接查看[升级](#升级)或[卸载](#卸载)。

### 使用 npx

DSH 安装插件时会调用 pnpm。第一条命令通过 `npx` 临时提供 `pnpm` 和 `dsh`，无需全局安装。以后启动 Web 时也要使用 `npx`。

```sh
# Install once
npx -y -p pnpm -p @deepseek-ai/dsh@0.4.0-rc.1 dsh plugin --profile web add @acexy/dsh-workspace-config-plugin

# Start DSH Web
npx -y @deepseek-ai/dsh@0.4.0-rc.1 web
```

### 终端已能运行 dsh 和 pnpm

```sh
# Install once
dsh plugin --profile web add @acexy/dsh-workspace-config-plugin

# Start DSH Web
dsh web
```

### 首次对话

在 DSH Web 中打开项目根目录。对首条请求有特定要求时，先用 `/workspace-config` 检查模型来源和服务状态。

## 配置项

项目配置保存在根目录的 `.dsh/cordis.patch.yml`。只想设置模型时，在 Web 中切换模型即可。需要配置 MCP 时，在文件中添加 `mcp`。省略 `model` 或 `mcp` 时，对应设置继承全局默认值。

```yaml
model:
  provider: deepseek-official
  id: deepseek-v4-pro
  reasoningEffort: high

mcp:
  search:
    command: project-search-mcp
    args: ["--read-only"]
    env:
      SEARCH_MODE: "local"
  reports: false
```

项目文件使用插件自己的 YAML 格式。旧版 `- id:` 和 `- insert:` 列表无法加载，插件会保留原文件并在 `/workspace-config` 中说明原因。

### 默认模型

在 Web 中切换模型或推理等级后，插件默认将选择保存到当前项目的 `.dsh/cordis.patch.yml`。目录或文件不存在时自动创建，已有配置只新增或更新 `model`。选择默认推理等级后会移除原来的 `reasoningEffort`。其他会话保留原选择，新的对话继承保存的设置。打开项目和恢复会话本身不会写文件。

如果项目文件受版本控制，保存会产生可见的工作区改动。文件有语法错误或保存期间发生冲突时，插件保留原文件，可通过 `/workspace-config` 查看保存失败提示。DSH Web 自身也会保存全局默认模型，未设置项目模型的工作区仍会继承它。

| 字段 | 说明 |
| --- | --- |
| `model.provider` | 必填，DSH 已配置的提供商 ID |
| `model.id` | 必填，该提供商可用的模型 ID |
| `model.reasoningEffort` | 可选，模型支持的推理强度，省略时使用提供商默认值 |

如需只读取项目配置，在 **Web Profile** 的 DSH 补丁中关闭自动保存。请勿将下方配置写入项目文件。此开关仅控制插件写入项目文件。

```yaml
- id: workspace-config
  config:
    syncModel: false
```

### MCP 服务

在 `mcp` 下用服务名作为键。服务通过 stdio 启动，将 `project-search-mcp` 换成本机的程序名即可。写 `reports: false` 可在当前项目禁用全局 `reports` 服务，删除这一行即可恢复继承。

| 字段 | 说明 |
| --- | --- |
| `command` | 必填，可执行程序名 |
| `args` | 启动参数，字符串数组，默认为空 |
| `env` | 传给该服务的字符串映射。启动器及安装脚本也可能读取这些值。不要提交敏感值。 |
| `startupTimeoutMs` | 单个服务的启动超时，默认 60000 毫秒，上限 300000 毫秒 |
| `toolCallTimeoutMs` | 工具调用超时，默认及上限均为 60000 毫秒 |
| `closeTimeoutMs` | 关闭超时，默认及上限均为 5000 毫秒 |

程序以项目根目录为工作目录。默认依次查找 `$DSH_HOME/bin`、`/opt/homebrew/bin`、`/usr/local/bin` 和 `/usr/bin`。查找 `npx` 时还会在第一项之后检查当前 Node 所在目录。支持常见的 npm 包名与 `github:owner/repo` 参数。HTTP 传输、任意 Shell 命令及 `PATH`、`NODE_OPTIONS` 等保留变量不受支持。

每个 Agent 最多同时启动 4 个项目服务。启动较慢的服务可以单独设置 `startupTimeoutMs: 120000`，允许等待两分钟。排队中的服务从实际启动时开始计时。首条消息可能需要等待服务启动和清理完成。

项目服务启动超时、启动失败或断开后，**DSH Workspace Config** 会在输入框上方列出异常服务，空白对话也能看到。点击服务旁的**重试**可单独重新连接，也可选择**重试全部异常服务**。点击**查看详情**了解重试范围。关闭提示不会更改连接状态。

重试保留正常连接和当前模型，异常的项目服务会继续屏蔽同名全局服务。使用 `/workspace-config` 查看各服务状态、耗时和跳过配置的原因。若配置或可执行文件已变化，可用 `/workspace-config reload` 重新加载。重复服务名、无效 YAML 或错误字段会导致整份项目配置校验失败。

## 对话命令

| 命令 | 作用 |
| --- | --- |
| `/workspace-config` | 查看模型来源和 MCP 状态 |
| `/workspace-config retry` | 仅重试当前对话中启动失败、超时或已断开的项目 MCP 服务 |
| `/workspace-config retry shared` | 仅重试指定的异常服务，将 `shared` 换成配置中的服务名 |
| `/workspace-config reload` | 重新读取配置，重建当前对话的全部项目 MCP 连接，包括正常连接。已停用的工作区保持停用 |
| `/workspace-config enable` | 恢复已停用工作区的自动应用 |
| `/workspace-config revoke` | 暂停整个工作区的自动应用，恢复全局 MCP。已有对话保留原模型，重启后仍暂停。 |

## 升级

先确认[最新版本](https://github.com/ai-acexy/dsh-workspace-config-plugin/releases/latest)支持当前的 DSH 版本。任选下方一条命令执行，然后重启 DSH Web。

**使用 npx**

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@0.4.0-rc.1 dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
```

**终端已能运行 dsh 和 pnpm**

```sh
dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
```

## 卸载

卸载会影响当前 Web Profile 下的所有工作区，项目里的 `.dsh/cordis.patch.yml` 会保留。

任选下方一条命令执行，然后重启 DSH Web。

**使用 npx**

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@0.4.0-rc.1 dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

**终端已能运行 dsh 和 pnpm**

```sh
dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

[Apache-2.0](LICENSE)
