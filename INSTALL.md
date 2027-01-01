# Install DSH Workspace Config Plugin

**English** · [简体中文](INSTALL_zh.md)　/　[Project overview](README.md)

**[Web with npx](#web) · [Desktop](#desktop) · [Plugins menu](#plugins-menu) · [Verify installation](#verify-installation) · [Troubleshooting](#troubleshooting)**

Choose one method. If DSH is already open, skip to the [Plugins menu](#plugins-menu). Web and Desktop each need their own installation, activation and approvals. Both read `.dsh/cordis.patch.yml` from the same project.

Use the `standard` preset in a local workspace. The screenshots show DSH `0.4.0-rc.2`. Install only plugins you trust. They run with your permissions on this computer.

## Web

If you launch [DSH Web](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/apps/cli/README.md) with `npx`, you need Node.js and npm. DSH `0.4.0-rc.2` requires Node.js `^24.22.3 || >=26.13.1`. These commands provide `pnpm` and `dsh` for each invocation. The plugin stays in your `web` profile.

### 1. Install or update

If Web is running, stop it with `Ctrl+C` in the terminal where you started it.

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
```

### 2. Start Web

**macOS and Linux** users can use this command every time they start Web. Keep `-p pnpm` so the Plugins menu can install plugins and check for updates. The `env -u npm_config_package` option prevents nested `npx` servers from inheriting the outer package list.

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest env -u npm_config_package dsh web
```

**Windows** users can start Web in PowerShell.

```powershell
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh web
```

Open Web and [verify installation](#verify-installation). See [troubleshooting](#troubleshooting) for `spawn pnpm ENOENT`, MCP startup errors or a stale version.

<details>
<summary>Short commands if dsh and pnpm are already installed</summary>

```sh
dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
dsh web
```

</details>

## Desktop

1. Open Desktop once, then quit the application completely. To install through the UI instead, leave it open and use the [Plugins menu](#plugins-menu).
2. Locate the [CLI bundled with Desktop](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/apps/desktop/README.md). Replace the example path below with the actual path on your computer. Keep `--profile desktop`. Desktop includes its own runtime and pnpm.
3. Run the command for your platform, reopen the app and [verify installation](#verify-installation).

**macOS and Linux**

On macOS, right-click the app in Finder and choose **Show Package Contents**. Look for `Contents/Resources/runtime/cli/bin/dsh`. On Linux, look for `resources/runtime/cli/bin/dsh` under the installation directory.

```sh
DESKTOP_DSH="/path/to/resources/runtime/cli/bin/dsh"
"$DESKTOP_DSH" plugin --profile desktop add @acexy/dsh-workspace-config-plugin@latest
```

**Windows PowerShell**

```powershell
$DesktopDsh = "C:\path\to\resources\runtime\cli\bin\dsh.cmd"
& $DesktopDsh plugin --profile desktop add @acexy/dsh-workspace-config-plugin@latest
```

## Plugins menu

Open the Web or Desktop instance where you want to use the plugin. The screenshots show Web. On narrow screens, **Add plugin** may appear as a **+** button at the top right. If Web cannot find `pnpm`, [restart it with pnpm](#web) first.

| 1. Choose **Plugins** in the sidebar | 2. Click **Add plugin** at the top right |
| :---: | :---: |
| ![Plugins selected in the sidebar](asserts/install/sidebar-en.jpg) | ![Add plugin next to Refresh](asserts/install/add-en.jpg) |

**3. Enter the package name**

Paste just this line into **Package name or address**. Leave out the terminal command.

```text
@acexy/dsh-workspace-config-plugin@latest
```

![Add plugin with the full npm package name and the default registry selected](asserts/install/package-en.jpg)

**4. Install and enable**

Review the package name, [registry and trust notice](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/packages/client/ui-plugin-manager/README.md), then click **Install**. Choose **Enable now** when installation finishes. If you closed the dialog, enable **Workspace Config** under **Plugins → Installed**. Some versions display the full package name. Restart the current app if prompted.

## Verify installation

Open a local workspace and type `/workspace` in the message box. **Workspace settings** in the suggestions confirms the plugin loaded, even without a project configuration file. For the full status report, run the command in a chat that already has messages.

The MCP panel may be absent until you configure a server. Change the model and start a new chat in the same project to check that the choice persists, or add a server using the [project MCP examples](README.md#configure-project-mcp-servers).

## Troubleshooting

### `spawn pnpm ENOENT` or a failed update check

`npx -p pnpm` provides `pnpm` only for that invocation. Include it when starting Web, even if you used it during installation. Stop Web, use the [launch command above](#web), then refresh the Plugins page. A failed update check alone does not stop a loaded plugin from working.

### An MCP server fails with `sh: github:owner/repo: No such file or directory`

A server launched with `npx` can inherit the outer `npx -p` package list through `npm_config_package`. Under [npm's command resolution rules](https://docs.npmjs.com/cli/v11/commands/npm-exec/), this can make the shell treat the repository address as an executable. On macOS and Linux, start Web with `env -u npm_config_package` as shown above and retry that server in **Workspace MCP**. No reinstall is needed.

<details>
<summary>Reuse the launch options in Bash or Zsh</summary>

```sh
dsh_workspace_with_pnpm() {
  npx -y -p pnpm -p @deepseek-ai/dsh@latest \
    env -u npm_config_package dsh "$@"
}

dsh_workspace_with_pnpm web
```

</details>

### `@latest` picks an older version

Check the [publication date on npm](https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin). By default, pnpm 11 applies a [24-hour waiting period](https://pnpm.io/settings/dependency-resolution#minimumreleaseage). If the release is recent, try again after that window. Pinning a brand-new version can add a `minimumReleaseAgeExclude` exception.

### The plugin is installed but `/workspace` is missing

Check that you installed and enabled it in the profile you are using. Look for a compatibility warning in Plugins. Your DSH version must match the plugin's [`engines.dsh` range](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/packages/preset/agent-preset/skills/dsh-doc/references/dsh-version.md). Install a compatible version and restart the app. If npm has no matching version yet, build a [local package](#local-package) from compatible source.

## List and uninstall

Uninstalling preserves project configuration files. Use the package name even if you installed from a local archive.

**Web** users should stop Web with `Ctrl+C`. The first command lists plugins. Run the second only to uninstall.

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web list
```

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

**Desktop** users should quit the app completely, run the appropriate command in the terminal where they set the path above, then reopen the app.

```sh
"$DESKTOP_DSH" plugin --profile desktop remove @acexy/dsh-workspace-config-plugin
```

```powershell
& $DesktopDsh plugin --profile desktop remove @acexy/dsh-workspace-config-plugin
```

## Local package

<details>
<summary>Build a .tgz archive for Web and Desktop from source</summary>

Run these commands from the plugin repository root. The last command prints the archive filename.

```sh
npm ci
npm run build
npm pack --ignore-scripts --silent
```

Replace `@acexy/dsh-workspace-config-plugin@latest` after `add` with the absolute path to the generated `.tgz` file. In the Plugins menu, paste the path into **Package name or address**.

</details>

[Back to usage](README.md#usage) · [DSH plugin manager documentation](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/packages/client/ui-plugin-manager/README.md)
