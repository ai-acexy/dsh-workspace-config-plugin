# 安装 DSH Workspace Config Plugin

[English](INSTALL.md) · **简体中文**　/　[返回项目首页](README_zh.md)

**[Web（npx）](#web) · [Desktop](#desktop) · [插件菜单图解](#插件菜单) · [验证安装](#验证安装) · [常见问题](#常见问题)**

选一种方式即可。已经打开 DSH 的话，可以直接走[插件菜单](#插件菜单)。Web 和 Desktop 各自安装、启用和授权，打开同一项目时共用 `.dsh/cordis.patch.yml`。

使用本地工作区和 `standard` 预设。本文界面来自 DSH `0.4.0-rc.2`。只安装来源可信的插件，插件能以你的权限在本机运行。

## Web

适用于用 `npx` 启动 [DSH Web](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/apps/cli/README.md) 的用户。需要 Node.js 和 npm。DSH `0.4.0-rc.2` 要求 Node.js `^24.22.3 || >=26.13.1`。以下命令会临时提供 `pnpm` 和 `dsh`，插件保存在 `web` Profile 中。

### 1. 安装或更新

如果 Web 正在运行，先在启动它的终端按 `Ctrl+C` 停止。

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
```

### 2. 启动 Web

**macOS 和 Linux** 推荐用下面这条命令。以后重启 Web 时也保留 `-p pnpm`，插件菜单查询版本和安装插件都需要它。`env -u npm_config_package` 可防止项目里的 `npx` 服务继承外层包列表。

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest env -u npm_config_package dsh web
```

**Windows** 可在 PowerShell 中启动 Web。

```powershell
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh web
```

打开 Web 后[验证安装](#验证安装)。如果遇到 `spawn pnpm ENOENT`、MCP 启动失败或版本偏旧，见[常见问题](#常见问题)。

<details>
<summary>已安装 dsh 和 pnpm 时的短命令</summary>

```sh
dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
dsh web
```

</details>

## Desktop

1. 打开一次 Desktop，随后完全退出应用。若只想通过界面安装，保持应用打开，转到[插件菜单](#插件菜单)。
2. 找到 [Desktop 自带的命令行工具](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/apps/desktop/README.md)。将下方示例路径替换为实际安装路径，保留 `--profile desktop`。Desktop 自带运行时和 pnpm。
3. 执行对应平台的命令，然后重新打开应用并[验证安装](#验证安装)。

**macOS 和 Linux**

macOS 可在 Finder 中右键应用，选择“显示包内容”，从 `Contents/Resources/runtime/cli/bin/dsh` 找到它。Linux 从安装目录下的 `resources/runtime/cli/bin/dsh` 找到它。

```sh
DESKTOP_DSH="/path/to/resources/runtime/cli/bin/dsh"
"$DESKTOP_DSH" plugin --profile desktop add @acexy/dsh-workspace-config-plugin@latest
```

**Windows PowerShell**

```powershell
$DesktopDsh = "C:\path\to\resources\runtime\cli\bin\dsh.cmd"
& $DesktopDsh plugin --profile desktop add @acexy/dsh-workspace-config-plugin@latest
```

## 插件菜单

在要使用插件的 Web 或 Desktop 里操作。下面以 DSH Web 为例。窄屏下，**添加插件** 可能只显示为右上角的 **＋**。若 Web 找不到 `pnpm`，先按 [Web 的启动方式](#web)重启。

| 1. 在左侧栏选择 **插件** | 2. 点击右上角 **添加插件** |
| :---: | :---: |
| ![侧栏里选中的插件入口](asserts/install/sidebar-zh.jpg) | ![刷新旁边的添加插件按钮](asserts/install/add-zh.jpg) |

**3. 在“包名或地址”中粘贴以下内容**

只填包名和版本标签，无需复制终端命令。

```text
@acexy/dsh-workspace-config-plugin@latest
```

![添加插件窗口，已填入完整的 npm 包名，安装源为默认安装源](asserts/install/package-zh.jpg)

**4. 安装并启用**

确认包名、[安装源和信任提示](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/packages/client/ui-plugin-manager/README.zh.md)，点击 **安装**。安装完成后选择 **立即启用**。若已关闭窗口，可在 **插件 → 已安装** 中找到 **工作区配置**（部分版本显示完整包名）并启用。若 DSH 提示需要重启，按提示重启当前应用。

## 验证安装

打开本地工作区，在消息框输入 `/workspace`。候选中出现 **Workspace settings** 就表示插件已加载。无需提前创建配置文件。要查看完整状态，在已有消息的对话里执行该命令。

还没配置 MCP 时，面板可能不会出现。试试在同一项目中切换一次模型，再新建对话检查选择是否保留，或按[项目 MCP 示例](README_zh.md#配置项目-mcp)添加一个服务。

## 常见问题

### 显示 `spawn pnpm ENOENT` 或“无法检查更新”

`npx -p pnpm` 只在当次调用中提供 `pnpm`。安装时用过它，启动 Web 时也要加上。停止 Web，用[上面的启动命令](#web)重启，再回到插件页刷新。仅更新检查失败时，已加载的插件仍可使用。

### MCP 启动时报 `sh: github:owner/repo: No such file or directory`

如果项目服务也用 `npx`，它可能通过 `npm_config_package` 继承外层 `npx -p` 指定的包。[npm 的命令解析规则](https://docs.npmjs.com/cli/v11/commands/npm-exec/)可能使它把仓库地址当成程序名。macOS 和 Linux 使用前面的 `env -u npm_config_package` 启动方式，然后在 **工作区 MCP** 中重试该服务。无需重装插件。

<details>
<summary>Bash 和 Zsh 用户可以复用启动参数</summary>

```sh
dsh_workspace_with_pnpm() {
  npx -y -p pnpm -p @deepseek-ai/dsh@latest \
    env -u npm_config_package dsh "$@"
}

dsh_workspace_with_pnpm web
```

</details>

### `@latest` 仍然装到旧版本

检查 [npm 上的发布日期](https://www.npmjs.com/package/@acexy/dsh-workspace-config-plugin)。pnpm 11 默认启用 [24 小时等待期](https://pnpm.io/settings/dependency-resolution#minimumreleaseage)。新版本刚发布时，等满 24 小时再试。直接指定刚发布的版本可能写入 `minimumReleaseAgeExclude` 例外。

### 已安装但没有 `/workspace`

确认安装和启用的是正在使用的 Profile，并检查插件页的兼容性提示。DSH 版本须在插件声明的 [`engines.dsh` 范围](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/packages/preset/agent-preset/skills/dsh-doc/references/dsh-version.md)内。版本不匹配时，安装兼容版本并重启对应应用。npm 暂无匹配版本时，可从兼容源码生成[本地安装包](#本地安装包)。

## 查看与卸载

卸载会保留项目里的配置文件。即使用本地包安装，卸载时也用包名。

**Web** 先按 `Ctrl+C` 停止。第一条命令列出插件，第二条仅在需要卸载时运行。

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web list
```

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

**Desktop** 完全退出后，在设置了上述路径的终端中执行对应命令，再重新打开应用。

```sh
"$DESKTOP_DSH" plugin --profile desktop remove @acexy/dsh-workspace-config-plugin
```

```powershell
& $DesktopDsh plugin --profile desktop remove @acexy/dsh-workspace-config-plugin
```

## 本地安装包

<details>
<summary>从源码生成 Web 和 Desktop 通用的 .tgz 文件</summary>

在插件仓库根目录执行以下命令。最后一条会输出安装包文件名。

```sh
npm ci
npm run build
npm pack --ignore-scripts --silent
```

在安装命令中把 `add` 后的 `@acexy/dsh-workspace-config-plugin@latest` 替换为生成的 `.tgz` 文件的绝对路径。使用插件菜单时，直接将该路径填入 **包名或地址**。

</details>

[回到项目使用说明](README_zh.md#使用) · [DSH 官方插件管理说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.2/packages/client/ui-plugin-manager/README.zh.md)
