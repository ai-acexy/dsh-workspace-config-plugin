window.__ModuleLoader__.load({
  id: '@acexy/dsh-workspace-config-plugin',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const namespace = 'workspace-config'
    return {
      inject: ['slots', 'locale', 'sessions', 'remote', 'inputTriggers', 'conversation', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(namespace, {
          en: {
            inspectionFailed: 'Settings failed to load. See /workspace.',
            saveFailed: 'Model not saved. See /workspace.',
            group: 'Workspace MCP', ready: 'Connected', queued: 'Queued', starting: 'Starting',
            disabled: 'Disabled', blocked: 'Blocked', tools: '{count} tools', tool: '{count} tool', insert: 'Mention',
            unavailable: 'MCP reference unavailable. Reselect with @.',
            timeout: 'Timeout', failed: 'Startup failed', disconnected: 'Disconnected',
            retry: 'Retry', all: 'Retry all', retrying: 'Retrying…',
            scope: 'Only failed connections in this chat.',
            settings: 'Workspace settings', paused: 'Paused', enabled: 'Active',
            degraded: 'Partial', suspended: 'Suspended',
            enable: 'Enable', disable: 'Disable',
            disableHint: 'Revoke workspace approval and restore global MCP. Keep current models.',
            enableHint: 'Enable settings. Review MCP before starting.',
            pending: 'Review', add: 'Add', replace: 'Replace',
            later: 'Not now', once: 'This chat', always: 'Always allow',
            warning: 'Run these programs with DSH permissions?', dynamic: 'Packages may be downloaded and can change.',
            remember: 'Remember this list for this workspace.',
            error: 'Action failed. See /workspace.',
          },
          zh: {
            inspectionFailed: '配置加载失败，见 /workspace',
            saveFailed: '模型未保存，见 /workspace',
            group: '工作区 MCP', ready: '已连接', queued: '排队中', starting: '启动中',
            disabled: '已禁用', blocked: '已阻止', tools: '{count} 个工具', insert: '引用',
            unavailable: '引用失效，请用 @ 重选。',
            timeout: '超时', failed: '启动失败', disconnected: '已断开',
            retry: '重试', all: '重试全部', retrying: '重试中…',
            scope: '仅重试当前对话的异常连接。',
            settings: '工作区配置', paused: '已停用', enabled: '已启用',
            degraded: '部分可用', suspended: '已暂停',
            enable: '启用', disable: '停用',
            disableHint: '撤销本工作区授权，恢复全局 MCP，保留已选模型。',
            enableHint: '启用工作区配置，启动 MCP 前需授权。',
            pending: '待授权', add: '新增', replace: '替换',
            later: '暂不加载', once: '仅本次', always: '始终允许',
            warning: '允许以下程序以 DSH 权限运行？', dynamic: '可能下载并运行软件包，内容可能变化。',
            remember: '本工作区记住这份清单。',
            error: '操作失败，见 /workspace',
          },
          ja: {
            inspectionFailed: '設定の読み込みに失敗。詳細は /workspace',
            saveFailed: 'モデルの保存に失敗。詳細は /workspace',
            group: 'プロジェクト MCP', ready: '接続済み', queued: '待機中', starting: '起動中',
            disabled: '無効', blocked: 'ブロック中', tools: 'ツール {count} 件', insert: '参照',
            unavailable: '参照が無効です。@ で再選択してください。',
            timeout: 'タイムアウト', failed: '起動失敗', disconnected: '切断',
            retry: '再試行', all: 'すべて再試行', retrying: '再試行中…',
            scope: 'このチャットの失敗した接続のみ再試行します。',
            settings: 'プロジェクト設定', paused: '無効', enabled: '有効',
            degraded: '一部利用可', suspended: '一時停止中',
            enable: '有効化', disable: '無効化',
            disableHint: '許可を取り消し、全チャットでグローバル MCP に戻します。モデルは維持します。',
            enableHint: '有効化後、MCP の起動には許可が必要です。',
            pending: '要確認', add: '追加', replace: '置換',
            later: '後で', once: '今回のみ', always: '常に許可',
            warning: 'DSH の権限で実行しますか？', dynamic: 'パッケージは取得時に変わる場合があります。',
            remember: 'このワークスペースで一覧を記憶します。',
            error: '操作に失敗。詳細は /workspace',
          },
          es: {
            inspectionFailed: 'Error al cargar ajustes. Ver /workspace.',
            saveFailed: 'Modelo sin guardar. Ver /workspace.',
            group: 'MCP del proyecto', ready: 'Conectado', queued: 'En cola', starting: 'Iniciando',
            disabled: 'Desactivado', blocked: 'Bloqueado', tools: '{count} herramientas', tool: '{count} herramienta', insert: 'Mencionar',
            unavailable: 'Referencia no válida. Elige otra con @.',
            timeout: 'Tiempo agotado', failed: 'Inicio fallido', disconnected: 'Desconectado',
            retry: 'Reintentar', all: 'Reintentar todo', retrying: 'Reintentando…',
            scope: 'Solo las conexiones fallidas de este chat.',
            settings: 'Ajustes del proyecto', paused: 'Inactivos', enabled: 'Activos',
            degraded: 'Parciales', suspended: 'En pausa',
            enable: 'Activar', disable: 'Desactivar',
            disableHint: 'Revocar el permiso del proyecto y restaurar el MCP global sin cambiar los modelos.',
            enableHint: 'Activar y revisar MCP antes de iniciarlo.',
            pending: 'Revisar', add: 'Añadir', replace: 'Sustituir',
            later: 'Ahora no', once: 'Este chat', always: 'Permitir siempre',
            warning: '¿Ejecutar con los permisos de DSH?', dynamic: 'Los paquetes pueden descargarse y cambiar.',
            remember: 'Recordar esta lista en este proyecto.',
            error: 'Error en la acción. Ver /workspace.',
          },
          fr: {
            inspectionFailed: 'Réglages non chargés. Voir /workspace.',
            saveFailed: 'Modèle non enregistré. Voir /workspace.',
            group: 'MCP du projet', ready: 'Connecté', queued: 'En attente', starting: 'Démarrage',
            disabled: 'Désactivé', blocked: 'Bloqué', tools: '{count} outils', tool: '{count} outil', insert: 'Mentionner',
            unavailable: 'Référence invalide. Choisissez à nouveau avec @.',
            timeout: 'Délai dépassé', failed: 'Échec au démarrage', disconnected: 'Déconnecté',
            retry: 'Réessayer', all: 'Tout réessayer', retrying: 'Nouvel essai…',
            scope: 'Uniquement les connexions en échec dans ce chat.',
            settings: 'Réglages du projet', paused: 'Inactifs', enabled: 'Actifs',
            degraded: 'Partiels', suspended: 'Suspendus',
            enable: 'Activer', disable: 'Désactiver',
            disableHint: 'Révoquer l’autorisation du projet et rétablir le MCP global sans changer les modèles.',
            enableHint: 'Activer et valider MCP avant le démarrage.',
            pending: 'À valider', add: 'Ajout', replace: 'Remplacement',
            later: 'Plus tard', once: 'Ce chat', always: 'Toujours autoriser',
            warning: 'Exécuter avec les droits de DSH ?', dynamic: 'Les paquets téléchargés peuvent changer.',
            remember: 'Mémoriser cette liste pour ce projet.',
            error: 'Échec de l’action. Voir /workspace.',
          },
          de: {
            inspectionFailed: 'Laden fehlgeschlagen. Siehe /workspace.',
            saveFailed: 'Modell nicht gespeichert. Siehe /workspace.',
            group: 'Projekt-MCP', ready: 'Verbunden', queued: 'Wartet', starting: 'Startet',
            disabled: 'Deaktiviert', blocked: 'Blockiert', tools: '{count} Tools', tool: '{count} Tool', insert: 'Erwähnen',
            unavailable: 'Verweis ungültig. Mit @ neu auswählen.',
            timeout: 'Zeitlimit', failed: 'Startfehler', disconnected: 'Getrennt',
            retry: 'Wiederholen', all: 'Alle wiederholen', retrying: 'Verbinde…',
            scope: 'Nur fehlgeschlagene Verbindungen in diesem Chat.',
            settings: 'Projekteinstellungen', paused: 'Inaktiv', enabled: 'Aktiv',
            degraded: 'Teilweise aktiv', suspended: 'Angehalten',
            enable: 'Aktivieren', disable: 'Deaktivieren',
            disableHint: 'Projektfreigabe widerrufen und globales MCP wiederherstellen. Modelle bleiben erhalten.',
            enableHint: 'Aktivieren und MCP vor dem Start prüfen.',
            pending: 'Prüfen', add: 'Neu', replace: 'Ersetzen',
            later: 'Später', once: 'Dieser Chat', always: 'Immer erlauben',
            warning: 'Mit DSH-Rechten ausführen?', dynamic: 'Pakete können heruntergeladen werden und sich ändern.',
            remember: 'Liste für dieses Projekt merken.',
            error: 'Aktion fehlgeschlagen. Siehe /workspace.',
          },
          ru: {
            inspectionFailed: 'Настройки не загружены. См. /workspace.',
            saveFailed: 'Модель не сохранена. См. /workspace.',
            group: 'MCP проекта', ready: 'Подключено', queued: 'В очереди', starting: 'Запуск',
            disabled: 'Отключено', blocked: 'Заблокировано', tools: '{count} инструментов', tool: '{count} инструмент', toolsFew: '{count} инструмента', insert: 'Упомянуть',
            unavailable: 'Ссылка недоступна. Выберите заново через @.',
            timeout: 'Тайм-аут', failed: 'Сбой запуска', disconnected: 'Связь потеряна',
            retry: 'Повторить', all: 'Повторить всё', retrying: 'Повтор…',
            scope: 'Только неудачные подключения в этом чате.',
            settings: 'Настройки проекта', paused: 'Отключены', enabled: 'Включены',
            degraded: 'Частично', suspended: 'На паузе',
            enable: 'Включить', disable: 'Отключить',
            disableHint: 'Отозвать разрешение проекта и вернуть глобальные MCP, сохранив модели.',
            enableHint: 'Включить и проверить MCP перед запуском.',
            pending: 'Проверить', add: 'Добавить', replace: 'Заменить',
            later: 'Позже', once: 'Этот чат', always: 'Разрешать всегда',
            warning: 'Запустить с правами DSH?', dynamic: 'Загружаемые пакеты могут измениться.',
            remember: 'Запомнить список для проекта.',
            error: 'Ошибка действия. См. /workspace.',
          },
          pt: {
            inspectionFailed: 'Erro ao carregar ajustes. Veja /workspace.',
            saveFailed: 'Modelo não salvo. Veja /workspace.',
            group: 'MCP do projeto', ready: 'Conectado', queued: 'Na fila', starting: 'Iniciando',
            disabled: 'Desativado', blocked: 'Bloqueado', tools: '{count} ferramentas', tool: '{count} ferramenta', insert: 'Mencionar',
            unavailable: 'Referência inválida. Selecione de novo com @.',
            timeout: 'Tempo esgotado', failed: 'Falha ao iniciar', disconnected: 'Desconectado',
            retry: 'Repetir', all: 'Repetir tudo', retrying: 'Tentando…',
            scope: 'Só as conexões com falha nesta conversa.',
            settings: 'Ajustes do projeto', paused: 'Inativos', enabled: 'Ativos',
            degraded: 'Parciais', suspended: 'Suspensos',
            enable: 'Ativar', disable: 'Desativar',
            disableHint: 'Revogar a permissão do projeto e restaurar o MCP global sem alterar os modelos.',
            enableHint: 'Ativar e revisar o MCP antes de iniciar.',
            pending: 'Revisar', add: 'Adicionar', replace: 'Substituir',
            later: 'Agora não', once: 'Neste chat', always: 'Permitir sempre',
            warning: 'Executar com as permissões do DSH?', dynamic: 'Os pacotes podem ser baixados e mudar.',
            remember: 'Lembrar esta lista neste projeto.',
            error: 'Falha na ação. Veja /workspace.',
          },
        }))
        const listeners = new Set()
        const refresh = () => { for (const listener of listeners) listener() }
        ctx.remote.$on('commands/change', refresh)
        ctx.effect(() => ctx.connection.generation.subscribe(refresh))

        const source = 'workspace-mcp'
        const translate = ctx.locale.bind(namespace)
        let plurals
        function toolCount(count) {
          const locale = ctx.locale.getLocale().active
          if (plurals?.locale !== locale) plurals = { locale, rules: new Intl.PluralRules(locale) }
          const form = plurals.rules.select(count)
          return translate(form === 'one' ? 'tool' : form === 'few' && locale === 'ru' ? 'toolsFew' : 'tools', { count })
        }
        function duration(value, unit) {
          return value.toLocaleString(ctx.locale.getLocale().active, { style: 'unit', unit })
        }
        async function catalog(sessionId, signal, method = 'list') {
          const session = ctx.sessions.binding(sessionId)?.session
          const generation = ctx.connection.generation.getSnapshot()
          if (!generation || !session || ctx.sessions.subagentAddress(sessionId) !== undefined ||
              session.getSnapshot().openState !== 'open') return
          const result = await ctx.connection.rpc.call('/workspace-config', method, sessionId, signal)
          if (!result.ok || !result.value || ctx.sessions.binding(sessionId)?.session !== session ||
              generation !== ctx.connection.generation.getSnapshot()) return
          return { workspaceSession: sessionId, ...result.value }
        }
        function reference(sessionId, value) {
          return { source, ref: JSON.stringify([sessionId, value]), label: value, clipboardText: '@mcp:' + value }
        }
        ctx.effect(() => ctx.inputTriggers.registerSource({
          trigger: '@', name: source, order: -1, showGroupTitle: false,
          async candidates({ sessionId }, { query, signal, quoted, refreshAfter }) {
            if (quoted || signal.aborted) return []
            const report = await catalog(sessionId, signal).catch(() => undefined)
            if (!report || signal.aborted) return []
            if (report.starting) refreshAfter?.(500)
            const needle = query.trim().toLowerCase()
            const section = translate('group')
            const rows = []
            for (const { name, state, tools } of report.services) {
              if (state !== 'ready') continue
              if (name.toLowerCase().includes(needle) || section.toLowerCase().includes(needle)) {
                rows.push({ section, name, description: toolCount(tools.length), drill: !!tools.length })
              }
              if (needle) for (const tool of tools) {
                const value = name + '/' + tool
                if (value.toLowerCase().includes(needle) && !name.toLowerCase().includes(needle)) {
                  rows.push({ section, name: value, description: 'mcp__' + name + '__' + tool })
                }
              }
            }
            return rows
          },
          onPick({ session, candidate, action }) {
            if (action === 'drill') return { text: '@' + candidate.name + '/', continue: true }
            return { insert: reference(session.sessionId, candidate.name) }
          },
          codec: {
            clipboardText: ref => '@mcp:' + JSON.parse(ref)[1],
            async serialize(ref, signal) {
              const [sessionId, value] = JSON.parse(ref)
              const [name, tool] = value.split('/')
              const report = await catalog(sessionId, signal).catch(() => undefined)
              signal.throwIfAborted()
              if (!report?.services.some(item => item.name === name && item.state === 'ready' &&
                  (!tool || item.tools.includes(tool)))) throw new Error(translate('unavailable'))
              return '[Use workspace MCP ' + name + ': mcp__' + name + '__' + (tool || '*') + ']'
            },
          },
        }))

        const dock = {
          flex: 'none', boxSizing: 'border-box', marginInline: 'auto',
          width: 'calc(100% - 2 * var(--dsh-composer-side-clearance, 16px))',
          maxWidth: 'var(--dsh-composer-card-max-width, 720px)', overflowWrap: 'anywhere',
        }
        const retryable = new Set(['failed', 'timeout', 'disconnected'])
        const styles = `
          .dsh-workspace-mcp {
            container-type: inline-size;
            --line: var(--dsw-alias-border-l1, color-mix(in srgb, currentColor 12%, transparent));
            --muted: var(--dsw-alias-label-secondary, color-mix(in srgb, currentColor 68%, transparent));
            font-size: 12px; line-height: 1.5;
          }
          .dsh-workspace-mcp button {
            display: inline-flex; align-items: center; gap: 6px; min-width: 0;
            background: transparent; color: inherit; font: inherit; cursor: pointer;
            padding: 4px 6px; border: none; border-radius: 6px; text-align: start;
          }
          .dsh-workspace-mcp button:enabled:hover {
            background: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, currentColor 6%, transparent));
          }
          .dsh-workspace-mcp button:disabled { opacity: .55; cursor: default; }
          .dsh-workspace-mcp .action {
            box-sizing: border-box; min-height: 24px; padding: 2px 9px;
            border: 1px solid color-mix(in srgb, currentColor 14%, transparent);
            background: color-mix(in srgb, currentColor 2%, transparent);
            transition: background-color 120ms, border-color 120ms;
          }
          .dsh-workspace-mcp .action:enabled:hover {
            border-color: color-mix(in srgb, currentColor 22%, transparent);
            background: color-mix(in srgb, currentColor 6%, transparent);
          }
          .dsh-workspace-mcp .action:enabled:active {
            background: color-mix(in srgb, currentColor 10%, transparent);
          }
          .dsh-workspace-mcp .action:focus-visible {
            outline: 2px solid color-mix(in srgb, currentColor 45%, transparent); outline-offset: 2px;
          }
          .dsh-workspace-mcp .summary {
            border: 1px solid var(--line); border-radius: 12px; padding: 2px 9px;
          }
          .dsh-workspace-mcp .dot {
            display: inline-block; flex: none; width: 7px; height: 7px; border-radius: 50%;
          }
          .dsh-workspace-mcp .panel {
            max-width: 400px; margin-top: 5px; border: 1px solid var(--line);
            border-radius: 10px; overflow: auto; max-height: min(260px, 32vh);
            background: var(--dsw-specific-menu, transparent);
          }
          .dsh-workspace-mcp .service + .service { border-top: 1px solid var(--line); }
          .dsh-workspace-mcp .review {
            max-width: 520px; max-height: none; padding: 10px 12px; box-sizing: border-box;
          }
          .dsh-workspace-mcp .review-list {
            margin: 6px 0 9px; overflow: auto; max-height: min(24vh, 180px);
          }
          .dsh-workspace-mcp .review summary { cursor: pointer; padding: 5px 0; }
          .dsh-workspace-mcp .review summary::marker { color: var(--muted); }
          .dsh-workspace-mcp .review code { font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
          .dsh-workspace-mcp .review pre {
            font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 6px; padding: 6px 8px;
            background: color-mix(in srgb, currentColor 5%, transparent); border-radius: 6px;
          }
          .dsh-workspace-mcp .choices { flex-wrap: wrap; border-top: 1px solid var(--line); padding-top: 8px; }
          .dsh-workspace-mcp .choices button:first-child { margin-inline-end: auto; }
          .dsh-workspace-mcp .choices .once { font-weight: 600; border-color: currentColor; }
          .dsh-workspace-mcp .line { display: flex; gap: 6px; align-items: center; }
          .dsh-workspace-mcp > .line { flex-wrap: wrap; }
          .dsh-workspace-mcp .summary .compact { display: none; }
          @container (max-width: 380px) {
            .dsh-workspace-mcp .summary .group { display: none; }
            .dsh-workspace-mcp .summary .compact { display: inline; }
            .dsh-workspace-mcp > .line { gap: 4px; }
            .dsh-workspace-mcp > .line > button { padding-inline: 6px; }
          }
          .dsh-workspace-mcp .service .action { flex-shrink: 0; }
          .dsh-workspace-mcp .service > .line { padding: 5px 8px 5px 12px; min-height: 26px; }
          .dsh-workspace-mcp .name { flex: 1; min-width: min(28%, 96px); font-size: 13px; font-weight: 500; }
          .dsh-workspace-mcp .name > span { padding-inline: 6px; }
          .dsh-workspace-mcp .muted { color: var(--muted); }
          .dsh-workspace-mcp .tools { display: grid; padding: 0 8px 5px 25px; }
          .dsh-workspace-mcp .tools button { font-family: ui-monospace, monospace; }
        `
        function chevron(open) {
          return h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', 'aria-hidden': true,
            style: { transform: open ? 'rotate(180deg)' : undefined, flex: 'none' } },
          h('path', { d: 'M2 4l4 4 4-4', fill: 'none', stroke: 'currentColor', strokeWidth: 1.25,
            strokeLinecap: 'round', strokeLinejoin: 'round' }))
        }
        function dot(ready, inactive) {
          return h('span', { className: 'dot', 'aria-hidden': true,
            style: { background: inactive ? '#969ba3' : ready ? '#15966b' : '#d99028' } })
        }

        function ServiceList({ workspaceSession, workspaceId, services, paused, starting, phase, review, t }) {
          const [expanded, expand] = React.useState(!!review && !review.deferred)
          const [selected, select] = React.useState()
          const [pending, setPending] = React.useState()
          const operation = React.useRef(0)
          const connected = services.filter(service => service.state === 'ready').length
          const total = services.filter(service => service.state !== 'disabled').length
          const failed = services.filter(service => retryable.has(service.state)).length
          const busy = starting || !!pending
          const canPause = !paused && pending?.action !== 'disable'
          function mention(value, label) {
            return h('button', { key: value, type: 'button', title: t('insert') + ' @' + value,
              'aria-label': t('insert') + ' ' + value, onClick() {
                const binding = ctx.sessions.binding(workspaceSession)
                if (!binding) return
                const input = ctx.conversation.input.for(binding.ctx)
                if (input.addReferences([reference(workspaceSession, value)])) {
                  expand(false)
                  input.focus()
                } else input.notify('error', t('unavailable'))
              },
            }, label)
          }
          async function operate(action, target) {
            if (action === 'disable' ? !canPause : busy) return
            const version = ++operation.current
            setPending({ action, target })
            try {
              const payload = { sessionId: workspaceSession, workspaceId, target }
              if (['later', 'once', 'always'].includes(action)) payload.reviewId = review.id
              const result = await ctx.connection.rpc.call('/workspace-config', action, payload)
              if (operation.current !== version) return
              if (!result.ok || !result.value) throw new Error('Workspace action unavailable')
              if (action !== 'retry') select(undefined)
            } catch {
              if (operation.current !== version) return
              const binding = ctx.sessions.binding(workspaceSession)
              if (binding) ctx.conversation.input.for(binding.ctx).notify('error', t('error'))
            } finally {
              if (operation.current === version) {
                setPending(undefined)
                refresh()
              }
            }
          }
          function retryButton(name) {
            return h('button', { type: 'button', className: 'action', disabled: busy, onClick: () => operate('retry', name),
              title: t('scope'), 'aria-description': t('scope'), 'aria-label': name ? t('retry') + ' ' + name : t('all'),
            }, t(pending?.action === 'retry' && pending.target === name ? 'retrying' : name ? 'retry' : 'all'))
          }
          function service({ name, state, ms, tools }) {
            const ready = state === 'ready'
            const open = selected === name
            const status = t(state) + (state === 'timeout' ? ' · ' + duration(ms / 1000, 'second') : '')
            const count = toolCount(tools.length)
            return h('div', { className: 'service', key: name },
              h('div', { className: 'line', title: ready && ms !== undefined ? status + ' · ' + duration(ms, 'millisecond') : status },
                dot(ready, state === 'disabled'),
                h('div', { className: 'name' }, ready ? mention(name, name) : h('span', null, name)),
                tools.length ? h('button', { type: 'button', className: 'muted', 'aria-expanded': open,
                  'aria-label': name + ' · ' + count, onClick: () => select(open ? undefined : name),
                }, count, chevron(open)) : h('span', { className: 'muted' }, status),
                retryable.has(state) && retryButton(name)),
              open && tools.length > 0 && h('div', { className: 'tools' },
                tools.map(tool => mention(name + '/' + tool, tool))))
          }
          function authorization() {
            const dynamic = review.items.some(item =>
              ['npx', 'npm', 'pnpm', 'yarn', 'bunx', 'uv', 'uvx'].includes(item.command.split('/').pop()))
            return h('div', { className: 'panel review' },
              h('strong', null, t('warning')),
              dynamic && h('div', { className: 'muted' }, t('dynamic')),
              h('div', { className: 'review-list' },
                h('code', { dir: 'ltr', className: 'muted' }, review.root),
                review.items.map(item => h('details', { key: item.name, className: 'service' },
                  h('summary', null, h('strong', null, item.name), ' · ', t(item.action), ' · ',
                    h('code', null, item.command)),
                  h('pre', { dir: 'ltr' }, [item.executable, ...item.args].map(arg => JSON.stringify(arg)).join(' '),
                    item.envNames.length ? '\nenv  ' + item.envNames.join(', ') : ''))),
                services.filter(item => item.state !== 'pending').map(service)),
              h('div', { className: 'line choices' }, ['later', 'once', 'always'].map(choice =>
                h('button', { key: choice, type: 'button', className: 'action ' + choice,
                  disabled: busy, title: choice === 'always' ? t('remember') : undefined,
                  onClick: () => operate(choice) }, t(choice)))))
          }
          const count = review ? t('pending') + ' ' + review.items.length : total ? connected + '/' + total : t('disabled')
          const label = t(phase === 'ready' ? 'enabled' : phase)
          const allDisabled = phase === 'ready' && !total
          const action = paused ? 'enable' : 'disable'
          const toggle = h('button', {
            type: 'button', className: 'action', title: t(action + 'Hint'), disabled: paused ? busy : !canPause,
            onClick: () => operate(action),
          }, t(action))
          const hasServers = !paused && services.length > 0
          return h('div', { className: 'dsh-workspace-mcp', style: dock },
            h('style', null, styles),
            h('div', { className: 'line' },
              hasServers ? h('button', { type: 'button', className: 'summary', 'aria-expanded': expanded,
                title: allDisabled ? count : label,
                'aria-label': t('group') + ' ' + count, onClick: () => expand(!expanded) },
              dot(phase === 'ready' && connected === total, allDisabled),
              h('span', { className: 'group' }, t('group')), h('span', { className: 'compact' }, 'MCP'),
              h('span', { className: 'muted' }, count), chevron(expanded))
                : h('span', { className: 'line' }, dot(phase === 'ready', paused), t('settings'),
                  h('span', { className: 'muted' }, label)),
              expanded && failed > 1 && retryButton(),
              (!hasServers || expanded) && toggle),
            hasServers && expanded && (review ? authorization() : h('div', { className: 'panel' }, services.map(service))))
        }

        function ServiceNotice({ workspaceSession, t }) {
          const [notice, setNotice] = React.useState()
          React.useEffect(() => {
            const session = ctx.sessions.binding(workspaceSession)?.session
            if (!session || ctx.sessions.subagentAddress(workspaceSession) !== undefined) return
            let generation = 0
            let timer
            let request
            let open
            // Ignore responses from a previous session or connection.
            async function read(version) {
              try {
                request = new AbortController()
                const report = await catalog(workspaceSession, request.signal, 'panel')
                if (generation === version) setNotice(report)
              } catch {
                if (generation === version) setNotice(undefined)
              }
            }
            function schedule() {
              const version = ++generation
              clearTimeout(timer)
              request?.abort()
              if (!ctx.connection.generation.getSnapshot()) setNotice(undefined)
              else if (open) timer = setTimeout(() => read(version), 50)
            }
            function onSession() {
              const next = session.getSnapshot().openState === 'open'
              if (next === open) return
              open = next
              if (!open) setNotice(undefined)
              schedule()
            }
            listeners.add(schedule)
            const unsubscribe = session.subscribe(onSession)
            onSession()
            return () => {
              generation++
              clearTimeout(timer)
              request?.abort()
              unsubscribe()
              listeners.delete(schedule)
            }
          }, [workspaceSession])
          if (!notice || notice.workspaceSession !== workspaceSession) return null
          return h(React.Fragment, { key: workspaceSession },
            (notice.inspectionFailed || notice.saveFailed) && h('div', { role: 'status', style: { ...dock, fontSize: 13 } },
              t(notice.inspectionFailed ? 'inspectionFailed' : 'saveFailed')),
            notice.workspaceId && h(ServiceList, { key: notice.review?.id ?? notice.workspaceId, ...notice, t }))
        }

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: namespace, order: 15, locale: namespace,
          inject: sessionId => ({ workspaceSession: sessionId }),
        }, ServiceNotice))
      },
    }
  },
})
