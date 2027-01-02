<p align="center">
  <img src="assets/logo.png" width="128" alt="A helper in a blue whale hat holding an orange MCP toolbox">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center">Manage MCP servers per <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a> workspace. Start them on demand and keep unrelated tools out of context.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin"><img src="https://img.shields.io/npm/v/@acexy/dsh-workspace-config-plugin.svg" height="20" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin"><img src="https://img.shields.io/npm/dm/@acexy/dsh-workspace-config-plugin.svg" height="20" alt="Monthly npm downloads"></a>
  <a href="https://github.com/ai-acexy/dsh-workspace-config-plugin/actions/workflows/package-check.yml"><img src="https://github.com/ai-acexy/dsh-workspace-config-plugin/actions/workflows/package-check.yml/badge.svg" height="20" alt="Project checks"></a>
  <a href="https://dshsea.com/r/ai-acexy/dsh-workspace-config-plugin"><img src="https://dshsea.com/badge.svg" height="20" alt="View this plugin on DSH Sea"></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README_zh.md">简体中文</a> &nbsp; | &nbsp;
  <a href="INSTALL.md">Installation guide</a> ·
  <a href="#configure-project-mcp-servers">Configure MCP</a> ·
  <a href="#manage-workspace-mcp-permissions">Permissions</a>
</p>

<p align="center">
  <img src="assets/overview/workspace-mcp-en.jpg" width="750" alt="Workspace MCP with files, search and time connected and a draft mentioning @search to find the upload limit">
  <br>
  <sub>DSH Web, default theme · Click a server name to mention it in a draft. Example servers shown.</sub>
</p>

| Pick a tool by clicking the tool count | Retry a single server · Dark mode |
| :---: | :---: |
| ![The search server expanded to show search_code and find_references](assets/overview/workspace-tools-en.jpg) | ![A timeout and a startup failure have retry buttons while the third server stays connected](assets/overview/workspace-retry-en.jpg) |

## Why use it?

Your backend needs database access. Your frontend only needs to read source files. When every MCP server is configured globally, even a frontend chat can receive database tool definitions and server instructions.

**Keep shared servers global and configure specialized servers per workspace.** Each project's `.dsh/cordis.patch.yml` controls which servers it inherits, replaces, disables or adds.

| Goal | How it works |
| --- | --- |
| Keep unrelated tools out of context | Set `mysql: false` in the frontend project to exclude database tool definitions and server instructions from its model context. Other projects keep access. |
| Install MCP servers on demand | Configure `npx` or `uvx` in the projects that need a server. The launcher can fetch and run the package without a global installation. |
| Choose when servers start | Select **Not now**, then reopen **Workspace MCP** to approve the launch when you need the tools. Each Agent connects to project servers independently. |

The plugin also [remembers your model and reasoning level](#save-a-project-model) for new chats in the project.

## Interface languages

The **Workspace MCP** panel supports eight languages. Server status, approval prompts and buttons follow **Settings → General → Language** in DSH.

简体中文 · English · 日本語 · Español · Français · Deutsch · Русский · Português

The plugin overview and guides are available in Simplified Chinese and English. DSH shows the English overview for other interface languages.

## Install

Use a local workspace with the `standard` preset. Web and Desktop need separate installations. Pick one method for the app you use.

| Your setup | Installation guide |
| --- | --- |
| DSH Web launched with `npx` | [Install and start Web](INSTALL.md#web) · [Troubleshoot pnpm and npx](INSTALL.md#troubleshooting) |
| DSH desktop app | [Use the CLI bundled with Desktop](INSTALL.md#desktop) |
| Web or Desktop is already open | [Install from the Plugins menu (screenshots)](INSTALL.md#plugins-menu) |

Type `/workspace` in the message box. **Workspace settings** in the suggestions confirms the plugin loaded. [Verify installation](INSTALL.md#verify-installation) · [List and uninstall](INSTALL.md#list-and-uninstall)

> **Use only with trusted projects.** Projects can automatically select a configured model provider. Approved MCP programs run with DSH permissions and may access local files and the network.

## Usage

### Configure project MCP servers

**1. Configure multiple servers and their environment variables**

Create or edit `.dsh/cordis.patch.yml` in the project root. Put all servers under one top-level `mcp` key alongside `model`. Give each server its own `command` and optionally `args` and `env`.

This example configures three servers and hides the global database server with `mysql: false`. **Keep only the entries you need.** Replace `./src` with an existing directory. Omit the entire `search` block unless your project provides `tools/search.mjs`. The `time` entry requires `uvx`.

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

**Each server gets its own `env` values.** All values must be strings. Quote numbers and booleans too. The plugin passes `${VAR}` literally without expanding system variables. Keep secrets out of the project file.

| Server | Effect in this workspace |
| --- | --- |
| `files` | Start the [read-only Filesystem server](https://github.com/modelcontextprotocol/servers/blob/main/src/filesystem/README.md) with `npx`. The [npm fetch retry setting](https://docs.npmjs.com/cli/v11/using-npm/config/#fetch-retries) applies only to this launch. |
| `search` | The local script reads `SEARCH_ROOT`, `LOG_LEVEL` and `MAX_RESULTS` from `process.env`. Use the names your script expects. |
| `time` | Start the [Time server](https://github.com/modelcontextprotocol/servers/blob/main/src/time/README.md) with `uvx` and set its local time zone to Shanghai. It needs no extra environment variables. |
| `mysql: false` | Hide global `mysql` in this project without a launch approval. Remove the line and reload to inherit it again. |

Unlisted servers keep their global settings. An approved project server replaces a global server of the same name in full. Their arguments and environment settings are never merged.

When `mysql` shows **Disabled**, the plugin stops offering its tools, server instructions and resource listing to the model in this workspace. Calls to that server are blocked. Previous chat history stays intact. If the panel shows **Using global**, check `/workspace` before relying on the block.

**2. Reload and start servers when needed**

1. Save the file and run `/workspace reload` in the current chat. Check the **Workspace MCP** list above the message box before approving the first launch.
2. Review the directory, programs and arguments. Choose **This time** to start the listed project servers or **Not now** to defer the launch. With **Always allow**, an unchanged list starts automatically on subsequent visits.
3. Run `/workspace` to check status. Once connected, type `@files`, `@search` or `@time` to mention a server, or press `Tab` on its row to pick a tool.

> **Want fewer background processes?** Setting a server to `false` only controls access in this workspace. DSH still manages the global process. Move a specialized server's launch configuration out of the global settings and into the projects that need it. Approval starts the listed project servers before the first tool call.

<details>
<summary>Move a global DSH server into a project and configure its launch options</summary>

Find `config.servers.<name>` in [DSH's stdio configuration](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-manager/README.md). Copy the fields you need under `mcp.<name>` in the project file. Omit the outer `- insert:` and `config.servers` layers. Workspace servers use local stdio. HTTP endpoints are unsupported.

| Field | Value |
| --- | --- |
| `command` | Required. A program name, an absolute path or a path relative to the project root. Servers run from the project root. Omit `cwd`. |
| `args` | An array of strings, one per argument. |
| `env` | An optional map of strings. Keep secrets out of the project file. |
| `startupTimeoutMs` | Defaults to 60000 milliseconds. The example allows two minutes for the first download and startup. |

To reuse an npm cache, add `NPM_CONFIG_CACHE` alongside `NPM_CONFIG_FETCH_RETRIES` in the existing `files.env` mapping. Set it to the path from `npm config get cache`.

</details>

<details>
<summary>If reload fails or a server uses unexpected settings</summary>

If the project file cannot be read or parsed, reload reports an error and stops the previous project connections. Any existing blocks on global servers stay in place. Fix the file and run `/workspace reload` again. If the workspace is paused, click **Enable** again after fixing the file. An empty file or `{}` restores the defaults.

If a project replacement cannot start because its program is missing or disallowed, check the service row. **Using global** means the same-named server still follows DSH’s global settings and permissions. **Blocked** means the project server is unavailable and no global fallback is active. To explicitly block a global server in this project, set its entry to `false`.

Avoid double underscores (`__`) in server names. DSH uses them to separate server and tool names. If a name is ambiguous, the plugin skips that entry. A warning identifies any server that still follows global settings despite a request to disable it.

</details>

### Manage workspace MCP permissions

When you first open a project, **Workspace MCP** above the message box lists the servers waiting to start. Check the project directory and expand each entry to review additions, replacements, executable paths, arguments and environment variable names. You can chat before approving anything. Project programs stay stopped. A setting like `mysql: false` takes effect immediately because it starts no program.

| Choice | Effect |
| --- | --- |
| **Not now** | Collapse the list. Open it again whenever you want to review it. |
| **This time** | Allow the list for this chat’s current Agent, including retries. If DSH recreates the Agent, you’ll need to approve the list again. |
| **Always allow** | Remember the list for this workspace across chats and restarts. Web and Desktop keep separate approvals. |

Approval covers the entire launch list. The panel shows environment variable names only. Check their values in the project file before approving. Changes to programs, arguments or environment values require a new review. Model changes and YAML formatting alone keep your approval. Choose **Disable** to revoke it.

### Use tools in chat

Expand **Workspace MCP** above the message box. Click a connected server to mention it, or click its tool count to pick a tool. For the `search` server shown here, type `@search` and press `Tab` on its row to choose a tool. The mention goes into your draft. The model decides whether to call the tool.

The plugin checks the reference again when you send the message. If the server disconnects or the tool disappears, remove the old mention and use `@` to select an available tool.

![Choosing search_code or find_references after typing @search and pressing Tab](assets/overview/workspace-mention-en.jpg)

| Action | Scope |
| --- | --- |
| **Retry** / **Retry all** | Reconnect one or all failed servers in this chat. Healthy connections stay open. |
| `/workspace reload` | Reread the file and rebuild all project connections in this chat, including healthy ones. |
| **Disable** / **Enable** | Disabling revokes workspace approval, restores global MCP servers and pauses model saving. After enabling, approve the list again to start project servers. |

For model-only projects, the switch appears next to **Workspace settings**. Web and Desktop remember the switch independently across restarts.

### Save a project model

Open a project and change the model or reasoning level in a chat. The plugin creates `.dsh/cordis.patch.yml` in the project root if needed and updates only the `model` field.

Start a new chat in the same project to see the saved choice. Existing chats keep their selections. Opening a project or resuming a chat alone leaves the file untouched.

If the workspace model or reasoning level is unavailable, a warning appears above the message box. Check which model is selected before sending.

## More options

<details>
<summary>Set a model manually or turn off automatic saving</summary>

Use a provider and model ID configured in DSH. The `reasoningEffort` field is optional.

```yaml
model:
  provider: YOUR_PROVIDER
  id: YOUR_MODEL
  reasoningEffort: high
```

To keep project settings read-only, add the following to your **DSH profile patch** for Web or Desktop. Keep it out of the project file.

```yaml
- id: workspace-config
  config:
    syncModel: false
```

</details>

<details>
<summary>MCP programs, environment variables and timeouts</summary>

Pass each argument as a separate string in `args`. Set `env` to a map of strings. The plugin passes these values to the process without expanding templates. The panel shows arguments and variable names. Check the values in the project file before approving. Keep secrets out of the file.

For program names, the plugin checks `$DSH_HOME/bin`, the DSH process's `PATH`, then common system directories. Setting `env.PATH` replaces this search. Launchers such as `npx` and `uvx` can download and run packages whose contents may change.

Timeouts use positive whole milliseconds. The defaults are 60000 for startup (`startupTimeoutMs`), 60000 for each tool call (`toolCallTimeoutMs`) and 5000 for shutdown (`closeTimeoutMs`).

</details>

[Installation and troubleshooting](INSTALL.md) · [npm](https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin) · [Apache License 2.0](LICENSE)
