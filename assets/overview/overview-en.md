Use database tools in the backend project and read source files in the frontend project. Managing MCP servers per workspace keeps unrelated tool definitions and server instructions out of the model's context.

![Three connected workspace MCP servers and a draft mentioning search in the default theme](workspace-mcp-en.jpg)

## Configure workspace MCP servers

Put all servers under a single `mcp` key in `.dsh/cordis.patch.yml` in the project root. Set `env` separately for each server.

Replace `./src` with an existing directory. The `search` entry requires your own `tools/search.mjs` script, and `time` requires `uvx`. Omit any server whose prerequisites are missing.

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

- `files` starts a read-only file server with `npx`. Only this launch uses the `NPM_CONFIG_FETCH_RETRIES` setting for npm downloads.
- `search` can read its own `SEARCH_ROOT`, `LOG_LEVEL` and `MAX_RESULTS`. All `env` values must be strings. The plugin passes `${VAR}` literally. Keep secrets out of the project file.
- `time` uses the Shanghai time zone. Once approved, each project server replaces any global server of the same name in full.
- `mysql: false` hides the global `mysql` server in this project. Other unlisted servers remain available.

Save and run `/workspace reload` in chat. Open **Workspace MCP** to review the directory, programs and arguments. Choose **This time** to start the listed servers or **Not now** to defer approval. Only approve programs you trust. They run with DSH's permissions.

## Use tools in chat

Click a connected server to mention it in your draft. Click its tool count to pick a specific tool.

![Both tools under search expanded](workspace-tools-en.jpg)

You can also type `@search`, highlight the server and press `Tab`. Selecting a tool inserts a reference. The model decides whether to call it.

![Choosing search_code or find_references from the keyboard menu](workspace-mention-en.jpg)

## Troubleshoot a connection

Click **Retry** on the failed row to keep other connections open. **Disable** revokes workspace approval, restores global servers and pauses model saving.

![Retry controls for a timeout and a startup failure in dark mode](workspace-retry-en.jpg)

Run `/workspace` for status. The screenshots show example servers. Your list depends on your project.

## Remember the model for new chats

Change the model or reasoning level in a local project. The plugin saves your choice in `.dsh/cordis.patch.yml` in the project root. New chats in that project use it. Existing chats keep their selections.

## Interface languages

The **Workspace MCP** panel supports eight languages. Choose one in **Settings → General → Language**.

简体中文 · English · 日本語 · Español · Français · Deutsch · Русский · Português

This overview is available in Simplified Chinese and English. DSH shows English for other interface languages.

[Project configuration examples](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/README.md#configure-project-mcp-servers) · [Installation and troubleshooting](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/INSTALL.md)
