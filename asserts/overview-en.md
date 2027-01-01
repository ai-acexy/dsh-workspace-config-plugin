Use `search` to find an implementation in a codebase and `files` to read a guide in a documentation project. Each workspace remembers its own choices and inherits the global settings for other servers.

![Three connected workspace MCP servers and a draft mentioning search in the default theme](workspace-mcp-en.jpg)

## Remember the model for new chats

Change the model or reasoning level in a local project. The plugin saves your choice in `.dsh/cordis.patch.yml` in the project root. New chats in that project use it. Existing chats keep their selections.

## Connect project servers

Define servers under `mcp` in the project file, save it and run `/workspace reload` in chat. Review the directory, programs and arguments before the first launch. Only approve programs you trust. They run with DSH's permissions on this computer.

Expand **Workspace MCP** and click a server name to mention it in your draft. Click its tool count to pick a specific tool.

![Both tools under search expanded](workspace-tools-en.jpg)

You can also type `@search`, highlight the server and press `Tab`. Selecting a tool inserts a reference. The model decides whether to call it.

![Choosing search_code or find_references from the keyboard menu](workspace-mention-en.jpg)

## Troubleshoot a connection

Click **Retry** on the failed row to keep other connections open. **Disable** revokes workspace approval, restores global servers and pauses model saving.

![Retry controls for a timeout and a startup failure in dark mode](workspace-retry-en.jpg)

Run `/workspace` for status. The screenshots show example servers. Your list depends on your project.

[Project configuration examples](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/README.md#configure-project-mcp-servers) · [Installation and troubleshooting](https://github.com/ai-acexy/dsh-workspace-config-plugin/blob/main/INSTALL.md)
