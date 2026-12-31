<p align="center">
  <img src="assets/logo.png" width="112" alt="">
</p>

<h1 align="center">DSH Workspace Config Plugin</h1>

<p align="center">在 <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a> 里，为每个项目设置独立的模型、推理等级和 MCP 服务。</p>
<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>

<p align="center">
  <img src="https://raw.githubusercontent.com/ai-acexy/dsh-workspace-config-plugin/main/assets/workspace-mcp-zh.jpg" width="434" alt="工作区 MCP 的三个服务均已连接，对话框中已插入 @search 和文件上传查询草稿">
  <br>
  <sub>点击工作区 MCP 面板里的服务名，即可在对话框中引用该服务。</sub>
</p>

## 主要功能

写代码时用推理模型和代码搜索，写文档时用轻量模型和资料检索。Web 和 Desktop 都会为新对话选用项目模型，首次启动项目 MCP 前会请你确认。未配置的部分沿用 DSH 全局设置。

- **自动记住模型**，在对话里切换模型或推理等级即可保存到项目。
- **按项目配置 MCP**，可新增、替换或禁用指定服务。每个 Agent 独立连接项目服务。
- **在对话里管理服务**，核对启动清单、授权、重试，用 `@` 引用服务或工具。
- **一键停用项目配置**，让整个工作区恢复全局 MCP，保留各对话已选的模型。

## 安装

使用 DSH 本地工作区和 `standard` 预设。Web 和 Desktop 需分别安装插件，两端共用项目配置。

> [!IMPORTANT]
> **只在可信项目中使用。** 项目可以自动选择已配置的模型提供商。获准的 MCP 程序以 DSH 的权限运行，可能访问本机文件和网络。

### Web（npx）

使用 DSH 支持的 Node.js 运行 `npx`，无需全局安装 `dsh` 或 `pnpm`。插件保存在 Web Profile 中。

**安装或更新插件**

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
```

如果 `@latest` 仍装到旧包，请等新包发布满 24 小时后重试。提前指定新包可能让 pnpm 写入 `minimumReleaseAgeExclude` 例外。

**启动 Web**

如果 Web 已在运行，先按 `Ctrl+C` 停止。在 macOS 和 Linux 上，以下命令能让 Web 找到 `pnpm`，同时[避免 MCP 服务继承外层 npx 的包列表](#用-npx-启动-web-时的常见问题)。

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest env -u npm_config_package dsh web
```

**卸载插件**

先按 `Ctrl+C` 停止 Web。即使通过本地安装包安装，卸载时也使用包名。项目配置文件会保留。

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

<details>
<summary>查看 Web 已安装的插件</summary>

安装后列表中应有 `@acexy/dsh-workspace-config-plugin`，卸载后该项消失。要确认插件已加载，请看[验证安装](#验证安装)。

```sh
npx -y -p pnpm -p @deepseek-ai/dsh@latest dsh plugin --profile web list
```

</details>

<details>
<summary>已安装 dsh 和 pnpm 时使用短命令</summary>

安装并启动 Web

```sh
dsh plugin --profile web add @acexy/dsh-workspace-config-plugin@latest
dsh web
```

停止 Web 后卸载

```sh
dsh plugin --profile web remove @acexy/dsh-workspace-config-plugin
```

</details>

### Desktop

先打开一次 Desktop，然后完全退出应用。将 `DESKTOP_DSH` 设为**桌面应用自带的命令行工具**的实际路径。安装后重新打开应用。

```sh
DESKTOP_DSH="/path/to/resources/runtime/cli/bin/dsh"
"$DESKTOP_DSH" plugin --profile desktop add @acexy/dsh-workspace-config-plugin@latest
```

<details>
<summary>卸载 Desktop 插件</summary>

完全退出 Desktop，在设置了 `DESKTOP_DSH` 的终端中执行以下命令，然后重新打开应用。

```sh
"$DESKTOP_DSH" plugin --profile desktop remove @acexy/dsh-workspace-config-plugin
```

</details>

### 验证安装

在 Web 或 Desktop 的本地工作区输入 `/workspace`，命令候选中出现 **Workspace settings** 就说明插件已加载。无需先创建项目配置文件。要查看完整状态报告，请在已有消息的对话中执行该命令。

<details>
<summary>提示“不兼容”或“无法检查更新”怎么办？</summary>

- **与当前 DSH 版本不兼容**意味着插件未加载。DSH 版本需落在插件声明的 [`engines.dsh` 范围](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/preset/agent-preset/skills/dsh-doc/references/dsh-version.md)内。请安装兼容的插件并重启对应的应用。若 npm 暂无匹配的包，可用兼容的源码构建[本地安装包](#本地安装包)。
- 若提示**无法检查更新**，或 MCP 服务启动时报 `sh: github:…: No such file or directory`，请参阅[用 npx 启动 Web 时的常见问题](#用-npx-启动-web-时的常见问题)。

</details>

### 本地安装包

<details>
<summary>从源码生成 Web 和 Desktop 通用的 .tgz 文件</summary>

在插件仓库根目录运行以下命令，最后一条命令会输出安装包文件名。

```sh
npm ci
npm run build
npm pack --ignore-scripts --silent
```

在 Web 或 Desktop 的安装命令中，将 `add` 后的包名和 `@latest` 一起替换为生成的 `.tgz` 文件的绝对路径。

</details>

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

组合使用时，把各项写在**同一个** `mcp:` 下。若全局已有 `search`，项目会整项替换它，否则会新增服务。`reports: false` 只在本项目禁用 `reports`，删除该行即可恢复继承。未列出的服务沿用全局设置。

保存后，在对话中输入 `/workspace reload`，再用 `/workspace` 查看模型来源和服务状态。

如果项目文件读取或解析失败，重载会报错并关闭原有项目连接，已生效的全局服务屏蔽会保留。修复文件后再次执行 `/workspace reload` 即可。如果工作区已停用，修复后可直接再点 **启用**。清空文件或写入 `{}` 后重载会恢复默认设置。

如果同名项目程序缺失或不符合启动策略，请查看服务行。**沿用全局**表示同名服务仍遵循 DSH 的全局设置和权限。**已阻止**表示项目服务不可用，也没有回退到全局服务。要明确禁用某个全局服务，请在项目中将该项设为 `false`。

服务名请避开双下划线（`__`），DSH 用它分隔服务名与工具名。名称有歧义时，插件会跳过该项。如果请求禁用的服务仍沿用全局设置，面板会提示具体服务名。

### 管理工作区 MCP 授权

首次打开项目时，输入框上方的 **工作区 MCP** 会列出待启动的服务。核对项目目录，展开每项查看是新增还是替换、实际程序、参数和环境变量名。确认前不会启动项目程序，仍可正常聊天。示例中的 `reports: false` 无需启动程序，直接生效。

| 选择 | 效果 |
| --- | --- |
| **暂不加载** | 收起清单。需要时再次展开即可授权。 |
| **仅本次** | 只允许当前对话的 Agent 在本次运行期间使用这份清单。重试无需再确认，Agent 重建后需重新授权。 |
| **始终允许** | 在当前工作区记住这份清单，其他对话和重启后均可复用。Web 和 Desktop 分别授权。 |

授权针对整份启动清单。程序、参数或环境变量值等发生变化后，需要重新确认。只改模型或 YAML 排版不会触发重新授权。要撤销授权，点击 **停用**。

### 在对话里使用工具

展开输入框上方的 **工作区 MCP**，点击已连接的服务名即可引用服务，点击工具数量可选择具体工具。也可以输入 `@search`，在服务行按 `Tab` 选择工具。引用会插入草稿，是否调用由模型决定。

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

## 用 npx 启动 Web 时的常见问题

### 插件正在运行，但详情页显示“无法检查更新”

若详情中出现 `spawn pnpm ENOENT`，说明 Web 在查询版本时找不到 `pnpm`。`-p pnpm` 只为当次 `npx` 调用提供 pnpm。即使安装插件时已加上该选项，启动 Web 时也需要保留。更新检查失败本身不影响 MCP 服务启动。

### MCP 服务启动时报 `sh: github:owner/repo: No such file or directory`

如果 MCP 服务也由 `npx` 启动，内层 `npx` 可能通过 `npm_config_package` 继承外层 `npx -p` 指定的包列表。此时，[npx 会把第一个位置参数当作命令](https://docs.npmjs.com/cli/v11/commands/npm-exec/)，Shell 就会尝试执行名为 `github:owner/repo` 的文件。

### 同时解决这两个问题

按 `Ctrl+C` 停止 Web，再用[安装章节中的启动命令](#webnpx)重启。在 macOS 和 Linux 上，也可以在 Bash 或 Zsh 中定义以下函数，复用相同的启动参数。`env -u npm_config_package` 只清除 DSH 及其子进程继承的包列表，仍保留 `PATH` 中的 `pnpm`。

```sh
dsh() {
  npx -y -p pnpm -p @deepseek-ai/dsh@latest \
    env -u npm_config_package dsh "$@"
}

dsh web
```

重启后，在插件详情页重试更新检查。若之前是 MCP 启动失败，在工作区 MCP 面板重试对应服务即可。无需重新安装插件。

[Apache License](LICENSE)
