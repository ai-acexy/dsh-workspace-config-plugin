<p align="center">
  <img src="assets/logo.png" width="128" alt="A helper in a blue whale hat holding an orange MCP toolbox">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center">Give each <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a> project its own model, reasoning level and MCP servers.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin"><img src="https://img.shields.io/npm/v/@acexy/dsh-workspace-config-plugin.svg" height="20" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin"><img src="https://img.shields.io/npm/dm/@acexy/dsh-workspace-config-plugin.svg" height="20" alt="Monthly npm downloads"></a>
  <a href="https://github.com/ai-acexy/dsh-workspace-config-plugin/actions/workflows/package-check.yml"><img src="https://github.com/ai-acexy/dsh-workspace-config-plugin/actions/workflows/package-check.yml/badge.svg" height="20" alt="Project checks"></a>
  <a href="https://dshsea.com/r/ai-acexy/dsh-workspace-config-plugin"><img src="https://dshsea.com/badge.svg" height="20" alt="View this plugin on DSH Sea"></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README_zh.md">简体中文</a> &nbsp; | &nbsp;
  <a href="INSTALL.md">Installation guide</a> ·
  <a href="#configure-project-mcp-servers">MCP examples</a> ·
  <a href="#manage-workspace-mcp-permissions">Permissions</a>
</p>

<p align="center">
  <img src="asserts/workspace-mcp-en.jpg" width="750" alt="Workspace MCP with files, search and time connected and a draft mentioning @search to find the upload limit">
  <br>
  <sub>DSH Web, default theme · Click a server name to mention it in a draft. Example servers shown.</sub>
</p>

| Pick a tool by clicking the tool count | Retry a single server · Dark mode |
| :---: | :---: |
| ![The search server expanded to show search_code and find_references](asserts/workspace-tools-en.jpg) | ![A timeout and a startup failure have retry buttons while the third server stays connected](asserts/workspace-retry-en.jpg) |

## Why use it?

Use a reasoning model and code search in a codebase, then switch to a lighter model and a reference library in a documentation project. Web and Desktop read each project's choices from `.dsh/cordis.patch.yml` in its root. Anything you leave out inherits DSH defaults.

| What gets in the way | What the plugin does |
| --- | --- |
| Choosing the same model for every new chat | Change the model or reasoning level once. New chats in that project inherit the choice. Existing chats keep theirs. |
| A server only belongs in one project | Add, replace or disable individual MCP servers for that project. Each Agent connects separately. Other workspaces keep their settings. |
| An unfamiliar project wants to start programs | Review programs above the message box. Allow them once, remember your decision or keep chatting and decide later. |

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

### Save a project model

Open a project and change the model or reasoning level in a chat. The plugin creates `.dsh/cordis.patch.yml` in the project root if needed and updates only the `model` field.

Start a new chat in the same project to see the saved choice. Existing chats keep their selections. Opening a project or resuming a chat alone leaves the file untouched.

If the workspace model or reasoning level is unavailable, a warning appears above the message box. Check which model is selected before sending.

### Configure project MCP servers

The plugin reads `.dsh/cordis.patch.yml` from the project root. Define each local server under `mcp.<name>`, with `mcp` and `model` at the top level. Keep DSH's global or profile `- insert:` patch lists out of this file.

You can copy `command`, `args`, `env` and timeout fields from `config.servers.<name>` in [DSH's official stdio configuration](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-manager/README.md). `command` accepts a program name, an absolute path or a path relative to the project root. The plugin runs each server there. Omit `cwd`. `transport: stdio` is optional.

**Read project files with npx**

This runs the [Filesystem server](https://github.com/modelcontextprotocol/servers/blob/main/src/filesystem/README.md) in read-only mode. Replace `./src` with an existing directory. The two-minute startup budget allows time for the first download.

```yaml
mcp:
  files:
    command: npx
    args: ["-y", "@modelcontextprotocol/server-filesystem", "--read-only", "./src"]
    startupTimeoutMs: 120000
```

To use an existing npm cache, add `env: { NPM_CONFIG_CACHE: "/path/to/npm-cache" }` under `files`. Use the path from `npm config get cache`.

<details>
<summary>More examples · uvx, a local Node.js server and disabling a global server</summary>

**Convert time zones with uvx**

If you have `uvx` installed, this starts the [Time server](https://github.com/modelcontextprotocol/servers/blob/main/src/time/README.md) with Shanghai as its local time zone.

```yaml
mcp:
  time:
    command: uvx
    args: ["mcp-server-time", "--local-timezone=Asia/Shanghai"]
```

**Run a local Node.js server and disable a global server**

This example assumes your project has a stdio MCP server at `tools/search.mjs` that reads `SEARCH_ROOT`. Use your own entry file and environment variable names.

```yaml
mcp:
  search:
    command: node
    args: ["tools/search.mjs"]
    env:
      SEARCH_ROOT: "./src"
  reports: false
```

This adds or replaces `search` in the project. Setting `reports: false` disables `reports` only here. Remove that line to inherit it again.

</details>

Put all servers under a single `mcp:` key. A project entry replaces the entire global entry of the same name. Unlisted servers keep their global settings.

Save the file and run `/workspace reload` in chat. Then run `/workspace` to check the model source and server status.

<details>
<summary>If reload fails or a server uses unexpected settings</summary>

If the project file cannot be read or parsed, reload reports an error and stops the previous project connections. Any existing blocks on global servers stay in place. Fix the file and run `/workspace reload` again. If the workspace is paused, click **Enable** again after fixing the file. An empty file or `{}` restores the defaults.

If a project replacement cannot start because its program is missing or disallowed, check the service row. **Using global** means the same-named server still follows DSH’s global settings and permissions. **Blocked** means the project server is unavailable and no global fallback is active. To explicitly block a global server in this project, set its entry to `false`.

Avoid double underscores (`__`) in server names. DSH uses them to separate server and tool names. If a name is ambiguous, the plugin skips that entry. A warning identifies any server that still follows global settings despite a request to disable it.

</details>

### Manage workspace MCP permissions

When you first open a project, **Workspace MCP** above the message box lists the servers waiting to start. Check the project directory and expand each entry to review additions, replacements, executable paths, arguments and environment variable names. You can chat before approving anything. Project programs stay stopped. A setting like `reports: false` takes effect immediately because it starts no program.

| Choice | Effect |
| --- | --- |
| **Not now** | Collapse the list. Open it again whenever you want to review it. |
| **This time** | Allow the list for this chat’s current Agent, including retries. If DSH recreates the Agent, you’ll need to approve the list again. |
| **Always allow** | Remember the list for this workspace across chats and restarts. Web and Desktop keep separate approvals. |

Approval covers the entire launch list. Changes to programs, arguments or environment values require a new review. Model changes and YAML formatting alone keep your approval. Choose **Disable** to revoke it.

### Use tools in chat

Expand **Workspace MCP** above the message box. Click a connected server to mention it, or click its tool count to pick a tool. You can also type `@search` and press `Tab` on the server row to choose a tool. The mention goes into your draft. The model decides whether to call the tool.

![Choosing search_code or find_references after typing @search and pressing Tab](asserts/workspace-mention-en.jpg)

| Action | Scope |
| --- | --- |
| **Retry** / **Retry all** | Reconnect one or all failed servers in this chat. Healthy connections stay open. |
| `/workspace reload` | Reread the file and rebuild all project connections in this chat, including healthy ones. |
| **Disable** / **Enable** | Disabling revokes workspace approval, restores global MCP servers and pauses model saving. After enabling, approve the list again to start project servers. |

For model-only projects, the switch appears next to **Workspace settings**. Web and Desktop remember the switch independently across restarts.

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
