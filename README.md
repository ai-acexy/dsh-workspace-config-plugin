<p align="center">
  <img src="https://raw.githubusercontent.com/ai-acexy/dsh-workspace-config-plugin/main/assets/logo.png" width="144" alt="DSH Workspace Config Plugin">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center"><strong>English</strong> · <a href="https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/README_zh.md">简体中文</a></p>

Choose a default model and add, replace or disable MCP servers for each **DSH Web** project. Workspace overrides leave your global configuration unchanged.

## How it works

1. **Read the project configuration.** When DSH attaches a chat to a workspace, the plugin reads `.dsh/cordis.patch.yml` from the project root. Without that file, DSH uses its global settings.
2. **Approve the workspace.** The first time a project selects a model or starts an MCP program, review the provider, executable paths and arguments in the terminal running DSH. Enter the confirmation code there. Approval carries over to new chats and Web restarts while the configuration matches. Disabling servers alone needs no approval.
3. **Select the model.** New chats use the workspace default when set. Chats with a manual selection or a previous request keep their model. Start a new chat to use a changed default.
4. **Apply MCP settings by name.** A matching entry replaces the entire global server definition. A new name adds a server. Unlisted servers stay available. Each Agent connects to its own project servers without affecting other workspaces.

Suppose the global default is Flash and three servers are enabled. Project A uses the example below. Project B has no workspace configuration.

| Setting | Project A | Project B |
| --- | --- | --- |
| Default model for new chats | Pro | Flash |
| `search` | Project-specific read-only search | Global search |
| `reports` | Disabled | Global reports |
| `git` | Global server | Global server |

## Install

Use DSH `0.4.0-rc.1` with a local Web workspace and the `standard` preset. Make sure `dsh` and `pnpm` are on your PATH. Install once per Web profile.

```sh
dsh plugin --profile web add @acexy/dsh-workspace-config-plugin
dsh web
```

Open the project root in DSH Web. On first approval or after configuration changes, wait for `/workspace-config` to show `ready` before sending the first message. Otherwise, DSH may use the global defaults.

## Configuration

Create `.dsh/cordis.patch.yml` in the project root using DSH's patch format. Include either section or both, at most once each.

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

### Default model

| Field | Description |
| --- | --- |
| `provider` | Required. ID of a provider configured in DSH. |
| `model` | Required. Model ID available from that provider. |
| `reasoningEffort` | Optional. A reasoning level supported by the model. Omit to use the provider default. |

### MCP servers

Each key under `mcp-manager.config.servers` names a server. Replace `project-search-mcp` with the name of an installed executable.

| Field | Description |
| --- | --- |
| `transport` | Required. Only `stdio` is supported. |
| `command` | Required executable name. Disabled entries still require a name but never run. |
| `args` | Array of string arguments. Defaults to an empty array. |
| `enabled` | Defaults to `true`. Set to `false` to disable the named server in this workspace. |
| `startupTimeoutMs` | Startup timeout. Default 10000 ms, maximum 30000 ms. |
| `toolCallTimeoutMs` | Tool call timeout. Default and maximum 60000 ms. |
| `closeTimeoutMs` | Shutdown timeout. Default and maximum 5000 ms. |

Programs run from the project root. By default, the plugin searches `$DSH_HOME/bin`, `/opt/homebrew/bin`, `/usr/local/bin` and `/usr/bin` in order. Symlinks, launchers such as `npx`, HTTP servers and custom environment variables are unsupported.

## Chat commands

| Command | Action |
| --- | --- |
| `/workspace-config` | Check the model source and MCP status. |
| `/workspace-config enable` | Retry approval or reconnect failed servers. |
| `/workspace-config revoke` | Revoke trust for the entire workspace and restore global MCP settings. Existing chats keep their models. |

[Apache-2.0](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/LICENSE)
