<p align="center">
  <img src="assets/logo.png" width="144" alt="DSH Workspace Config Plugin">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

为 **DSH Web** 的每个项目指定默认模型，按需新增、替换或禁用 MCP 服务。插件只影响当前工作区，不改写全局配置。

## 工作原理

1. **读取项目配置**。对话绑定到工作区后，插件读取项目根目录下的 `.dsh/cordis.patch.yml`。没有这个文件时，沿用 DSH 全局设置。
2. **确认工作区信任**。首次指定模型或启动 MCP 程序时，在启动 DSH 的终端核对模型提供商、程序路径和参数，输入确认码。相同配置在新对话和 Web 重启后可复用授权。仅禁用服务无需确认。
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

在 DSH Web 中打开项目根目录。首次授权或配置变更后，请确认 `/workspace-config` 显示 `ready` 再发送首条消息，以免使用全局默认配置。

## 配置项

在项目根目录创建 `.dsh/cordis.patch.yml`，沿用 DSH 的补丁格式。模型和 MCP 两段配置可以单独使用，也可同时使用，各写一次。

```yaml
- id: agent-default-model
  config:
    provider: deepseek-official
    model: deepseek-v4-pro
    reasoningEffort: high

- id: mcp-manager
  config:
    servers:
      search:
        transport: stdio
        command: project-search-mcp
        args: ["--read-only"]
      reports:
        transport: stdio
        command: reports-mcp
        enabled: false
```

### 默认模型

| 字段 | 说明 |
| --- | --- |
| `provider` | 必填，DSH 已配置的提供商 ID |
| `model` | 必填，该提供商可用的模型 ID |
| `reasoningEffort` | 可选，模型支持的推理强度，省略时使用提供商默认值 |

### MCP 服务

在 `mcp-manager.config.servers` 下以服务名为键。将示例中的 `project-search-mcp` 替换为本机已安装的程序名。

| 字段 | 说明 |
| --- | --- |
| `transport` | 必填，仅支持 `stdio` |
| `command` | 必填，可执行程序名。禁用时仍需填写，但不会执行 |
| `args` | 启动参数，字符串数组，默认为空 |
| `enabled` | 默认 `true`，设为 `false` 可在当前工作区禁用同名服务 |
| `startupTimeoutMs` | 启动超时，默认 10000 毫秒，上限 30000 毫秒 |
| `toolCallTimeoutMs` | 工具调用超时，默认及上限均为 60000 毫秒 |
| `closeTimeoutMs` | 关闭超时，默认及上限均为 5000 毫秒 |

程序以项目根目录为工作目录。插件默认依次在 `$DSH_HOME/bin`、`/opt/homebrew/bin`、`/usr/local/bin` 和 `/usr/bin` 查找程序。暂不支持符号链接、`npx` 等启动器、HTTP 服务和自定义环境变量。

## 对话命令

| 命令 | 作用 |
| --- | --- |
| `/workspace-config` | 查看模型来源和 MCP 状态 |
| `/workspace-config enable` | 重新申请授权或重连异常服务 |
| `/workspace-config revoke` | 撤销整个工作区的信任，恢复全局 MCP 设置。已有对话保留原模型 |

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

卸载会影响当前 Web Profile 下的所有工作区，项目里的 `.dsh/cordis.patch.yml` 会保留。如需撤销已保存的授权，请在卸载前进入各个已信任的工作区，分别执行 `/workspace-config revoke`。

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
