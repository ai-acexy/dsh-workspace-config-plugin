Use database tools in the backend project and read source files in the frontend project. Managing MCP servers per workspace keeps unrelated tool definitions and server instructions out of the model's context.

![Three connected workspace MCP servers and a draft mentioning search in the default theme](workspace-mcp-en.jpg)

## Configure workspace MCP servers

Add the following to `.dsh/cordis.patch.yml` in the project root. Merge the entries under any existing `mcp` key. Replace `./src` with an existing directory.

```yaml
mcp:
  mysql: false
  files:
    command: npx
    args:
      - "-y"
      - "@modelcontextprotocol/server-filesystem"
      - "--read-only"
      - "./src"
    startupTimeoutMs: 120000
```

- `mysql: false` hides the global server with that name in this project. Unlisted global servers remain available.
- `files` uses `npx` to fetch the package on demand for read-only access to source files. Once approved, it replaces any global server with the same name in this workspace.

Save and run `/workspace reload` in chat. Open **Workspace MCP** to review the directory, programs and arguments. Choose **This time** to start the listed servers or **Not now** to defer approval. Only approve programs you trust. They run with DSH's permissions.

## Use tools in chat

Click a connected server to mention it in your draft. Click its tool count to pick a specific tool.

![Both tools under search expanded](workspace-tools-en.jpg)

Type `@files` for the example above. If you have the `search` server shown here, type `@search`, highlight it and press `Tab`. Selecting a tool inserts a reference. The model decides whether to call it.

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
