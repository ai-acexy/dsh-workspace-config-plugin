<p align="center">
  <img src="https://raw.githubusercontent.com/ai-acexy/dsh-workspace-config-plugin/main/assets/logo.png" width="144" alt="DSH Workspace Config Plugin">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center"><strong>English</strong> · <a href="https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/README_zh.md">简体中文</a></p>

Remember a default model and add, replace or disable MCP servers for each **DSH Web** project.

> **Version 0.4.1 changes the project file format and applies settings without a confirmation prompt.** Review each project before upgrading. Use it only with trusted projects. A project can select the model provider, run programs with Host privileges and download and execute code through `npx`.

## How it works

1. **Read the project configuration.** When DSH attaches a chat to a workspace, the plugin reads `.dsh/cordis.patch.yml` from the project root. Without that file, DSH uses its global settings.
2. **Apply settings automatically.** Initial setup, detected changes and Web restarts require no terminal confirmation.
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

Use DSH `0.4.0-rc.1` with a local Web workspace and the `standard` preset. Check `node -v` first. DSH requires Node.js `^24.22.3 || >=26.13.1`.

Choose one method. Install once per Web profile, then use only the startup command. See [Upgrade](#upgrade) or [Uninstall](#uninstall) to manage an existing installation.

### With npx

DSH uses pnpm to install plugins. The first command makes both `pnpm` and `dsh` available for that invocation without a global install. Use `npx` again to start Web.

```sh
# Install once
npx -y -p pnpm -p @deepseek-ai/dsh@0.4.0-rc.1 dsh plugin --profile web add @acexy/dsh-workspace-config-plugin

# Start DSH Web
npx -y @deepseek-ai/dsh@0.4.0-rc.1 web
```

### With dsh and pnpm on PATH

```sh
# Install once
dsh plugin --profile web add @acexy/dsh-workspace-config-plugin

# Start DSH Web
dsh web
```

### First chat

Open the project root in DSH Web. If the first request depends on a specific model or service, check `/workspace-config` first.

## Configuration

Project settings live in `.dsh/cordis.patch.yml` at the project root. To save a model, select it in Web. To configure servers, add `mcp` to the file. Omit `model` or `mcp` to inherit the corresponding global settings.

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

The plugin reads its own YAML format. Legacy `- id:` and `- insert:` lists are unsupported. The plugin leaves these files untouched and reports the error in `/workspace-config`.

### Default model

Changing the model or reasoning level in Web saves the choice to the current project's `.dsh/cordis.patch.yml` by default. The plugin creates a missing directory or file and adds or updates only `model`. Selecting the default reasoning level removes the previous `reasoningEffort`. Existing chats keep their selections. New chats inherit the saved choice. Opening a project or resuming a chat alone does not write the file.

If the file is tracked, the change appears in your working tree. On invalid YAML or a detected write conflict, the plugin leaves the file intact and reports the failure in `/workspace-config`. DSH Web also saves its own global default. Workspaces without a model override still inherit that default.

| Field | Description |
| --- | --- |
| `model.provider` | Required. ID of a provider configured in DSH. |
| `model.id` | Required. Model ID available from that provider. |
| `model.reasoningEffort` | Optional. A reasoning level supported by the model. Omit to use the provider default. |

For read-only project configuration, disable model saving in the DSH **Web Profile** patch. Keep this setting out of the project file. This setting controls only the plugin's writes to project files.

```yaml
- id: workspace-config
  config:
    syncModel: false
```

### MCP servers

Each key under `mcp` names a stdio server. Replace `project-search-mcp` with an installed executable. Set `reports: false` to disable the global `reports` server for this project. Remove that line to inherit it again.

| Field | Description |
| --- | --- |
| `command` | Required executable name. |
| `args` | Array of string arguments. Defaults to an empty array. |
| `env` | String map sent to this service. Launchers and installation scripts may also read these values. Keep secrets out of version control. |
| `startupTimeoutMs` | Per-server startup timeout. Default 60000 ms, maximum 300000 ms. |
| `toolCallTimeoutMs` | Tool call timeout. Default and maximum 60000 ms. |
| `closeTimeoutMs` | Shutdown timeout. Default and maximum 5000 ms. |

Programs run in the project root. The default search order is `$DSH_HOME/bin`, `/opt/homebrew/bin`, `/usr/local/bin` and `/usr/bin`. For `npx`, the directory containing the running Node executable is checked second. Common npm package names and `github:owner/repo` arguments are supported. HTTP transport, arbitrary shell commands and reserved variables such as `PATH` and `NODE_OPTIONS` are unsupported.

Each Agent starts up to four project servers at a time. For a slow server, set `startupTimeoutMs: 120000` in that server's configuration to allow two minutes. Queued servers get their own timeout when they start. The first message may wait for startup and cleanup to finish.

If project servers time out, fail to start or disconnect, **DSH Workspace Config** lists the affected servers above the input, even in an empty chat. Use **Retry** beside one server or **Retry all failed** for the group. **Details** explains the retry scope. Dismissing the notice leaves connections unchanged.

Retries preserve healthy connections and the selected model. An unavailable replacement keeps the same-named global server hidden. Check `/workspace-config` for individual server states, timings and skipped settings. If the configuration or executable changed, use `/workspace-config reload` to apply the new settings. Duplicate server names, malformed YAML and invalid fields invalidate the entire project configuration.

## Chat commands

| Command | Action |
| --- | --- |
| `/workspace-config` | Check the model source and MCP status. |
| `/workspace-config retry` | Retry only failed or disconnected project MCP servers in this chat. |
| `/workspace-config retry shared` | Retry one affected server. Replace `shared` with its configured name. |
| `/workspace-config reload` | Re-read the patch and rebuild all project MCP connections in this chat, including healthy ones. A paused workspace stays paused. |
| `/workspace-config enable` | Resume automatic activation for a paused workspace. |
| `/workspace-config revoke` | Pause automatic activation for this workspace across restarts and restore global MCP settings. Existing chats keep their models. |

## Upgrade

Check that the [latest release](https://github.com/ai-acexy/dsh-workspace-config-plugin/releases/latest) supports your DSH version. Run one of the following commands, then restart DSH Web.

**With npx**

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@0.4.0-rc.1 dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
```

**With dsh and pnpm on PATH**

```sh
dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
```

## Uninstall

Removing the plugin affects all workspaces in this Web profile and leaves each project's `.dsh/cordis.patch.yml` intact.

Run one of the following commands, then restart DSH Web.

**With npx**

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@0.4.0-rc.1 dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

**With dsh and pnpm on PATH**

```sh
dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

[Apache-2.0](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/LICENSE)
