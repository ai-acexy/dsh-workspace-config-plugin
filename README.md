<p align="center">
  <img src="https://raw.githubusercontent.com/ai-acexy/dsh-workspace-config-plugin/main/assets/logo.png" width="112" alt="">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center">Give each <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a> project its own model, reasoning level and MCP servers.</p>
<p align="center"><strong>English</strong> · <a href="https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/README_zh.md">简体中文</a></p>

<p align="center">
  <img src="https://raw.githubusercontent.com/ai-acexy/dsh-workspace-config-plugin/main/assets/workspace-mcp-en.jpg" width="434" alt="Workspace MCP with all three servers connected and a draft asking @search to find the file upload handler">
  <br>
  <sub>Click a server name in Workspace MCP to mention it in your draft.</sub>
</p>

## Features

Use a reasoning model and code search in one project, and a lightweight model and document search in another. Web and Desktop use the project model for new chats and ask before starting project MCP servers for the first time. Everything else inherits DSH defaults.

- **Remember your model.** Change the model or reasoning level in a chat to save it for that project.
- **Customize MCP by project.** Add, replace or disable individual servers and inherit the rest. Each Agent has its own connections to project servers.
- **Manage tools from chat.** Review and approve servers, retry failed connections and mention a server or tool with `@`.
- **Pause workspace settings.** Restore global MCP servers across the workspace while keeping each chat's selected model.

## Install

Use the `standard` preset in a local DeepSeek Harness (DSH) workspace. Install the plugin separately in Web and Desktop. Both read the same project file.

> [!IMPORTANT]
> **Use only with trusted projects.** A project can automatically select a configured model provider. Approved MCP programs run with DSH permissions and may access local files and the network.

### Web with npx

Use a Node.js release supported by DSH. With `npx`, you can run both `dsh` and `pnpm` without a global install. The plugin stays in your Web profile.

**Install or update the plugin**

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
```

If `@latest` picks an older build, retry after pnpm’s default 24-hour waiting period. Pinning a new build can add a `minimumReleaseAgeExclude` exception.

**Start Web**

Stop any running Web session with `Ctrl+C` first. On macOS and Linux, this command lets Web find `pnpm` and [keeps MCP servers from inheriting the package list](#troubleshooting-web-with-npx).

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest env -u npm_config_package dsh web
```

**Uninstall the plugin**

Stop Web with `Ctrl+C`. Use the package name even if you installed from a local file. Project settings stay in place.

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

<details>
<summary>List installed Web plugins</summary>

The list includes `@acexy/dsh-workspace-config-plugin` after installation. The entry disappears after removal. To confirm the plugin loaded, [verify the installation](#verify-the-installation).

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web list
```

</details>

<details>
<summary>Short commands if you already have dsh and pnpm</summary>

Install and start Web

```sh
dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
dsh web
```

Stop Web before uninstalling

```sh
dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

</details>

### Desktop

Open Desktop once, then quit it completely. Set `DESKTOP_DSH` to the path of the **CLI bundled with Desktop**. Reopen the app after installation.

```sh
DESKTOP_DSH="/path/to/resources/runtime/cli/bin/dsh"
"$DESKTOP_DSH" plugin --profile desktop add @acexy/dsh-workspace-config-plugin@latest
```

<details>
<summary>Uninstall the Desktop plugin</summary>

Quit Desktop completely. Run this in the terminal where you set `DESKTOP_DSH`, then reopen the app.

```sh
"$DESKTOP_DSH" plugin --profile desktop remove @acexy/dsh-workspace-config-plugin
```

</details>

### Verify the installation

Open a local workspace in Web or Desktop and type `/workspace` in the message box. Look for **Workspace settings** in the command suggestions. This confirms the plugin loaded, even without a project configuration file. To see the full status report, run the command in a chat that already has messages.

<details>
<summary>Troubleshoot compatibility and update errors</summary>

- DSH blocks an **incompatible plugin** from loading. Your DSH version must fall within the plugin's [`engines.dsh` range](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/preset/agent-preset/skills/dsh-doc/references/dsh-version.md). Install a compatible plugin and restart Web or Desktop. If npm has no matching release yet, build a [local package](#local-package) from compatible source.
- If **checking for updates fails** or an MCP server reports `sh: github:…: No such file or directory`, see [Troubleshooting Web with npx](#troubleshooting-web-with-npx).

</details>

### Local package

<details>
<summary>Build a .tgz file for Web and Desktop from source</summary>

Run these commands in the root of this repository. The last command prints the package filename.

```sh
npm ci
npm run build
npm pack --ignore-scripts --silent
```

In either install command, replace the package name and `@latest` after `add` with the absolute path to the generated `.tgz` file.

</details>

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

To combine examples, put all entries under **one** `mcp:` key. The example adds `search` or replaces its entire global entry if one exists. Setting `reports: false` disables `reports` only in this project. Remove that line to inherit it again. Unlisted servers keep their global settings.

Save the file and run `/workspace reload` in chat. Then run `/workspace` to check the model source and server status.

If the project file cannot be read or parsed, reload reports an error and stops the previous project connections. Any existing blocks on global servers stay in place. Fix the file and run `/workspace reload` again. If the workspace is paused, click **Enable** again after fixing the file. An empty file or `{}` restores the defaults.

If a project replacement cannot start because its program is missing or disallowed, check the service row. **Using global** means the same-named server still follows DSH’s global settings and permissions. **Blocked** means the project server is unavailable and no global fallback is active. To explicitly block a global server in this project, set its entry to `false`.

Avoid double underscores (`__`) in server names. DSH uses them to separate server and tool names. If a name is ambiguous, the plugin skips that entry. A warning identifies any server that still follows global settings despite a request to disable it.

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

## Troubleshooting Web with npx

### The plugin is running but Web cannot check for updates

If the plugin details show `spawn pnpm ENOENT`, Web could not find `pnpm` to check the registry. The `-p pnpm` option makes pnpm available only for that invocation of `npx`. Include it when starting Web, even if you already used it to install the plugin. A failed update check alone does not prevent MCP servers from starting.

### An MCP server fails with `sh: github:owner/repo: No such file or directory`

If the server also uses `npx`, it can inherit the outer `npx -p` package list through `npm_config_package`. With that list set, [npx treats the first positional argument as a command](https://docs.npmjs.com/cli/v11/commands/npm-exec/). The shell then tries to run a file named `github:owner/repo`.

### Restart Web with both fixes

Stop Web with `Ctrl+C` and use the [Web launch command](#web-with-npx). On macOS and Linux, you can also define this function in Bash or Zsh to reuse the same options. `env -u npm_config_package` clears the inherited package list for DSH and its child processes while keeping `pnpm` on `PATH`.

```sh
dsh() {
  npx -y -p pnpm -p @deepseek-ai/dsh@latest \
    env -u npm_config_package dsh "$@"
}

dsh web
```

Retry the update check on the plugin details page. For an MCP startup error, retry the affected server in the Workspace MCP panel. You do not need to reinstall the plugin.

[Apache License](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/LICENSE)
