window.__ModuleLoader__.load({
  id: '@acexy/dsh-workspace-config-plugin',
  factory(require) {
    const React = require('react')
    const { Tooltip } = require('@deepseek-ai/dsh-client-ui-primitives/client')
    const h = React.createElement
    const namespace = 'workspace-config'
    const themes = /* Workspace themes */ {}

    function Decoration({ theme, locale, hero }) {
      const ref = React.useRef(null)
      React.useLayoutEffect(() => themes.mount(ref.current, theme, locale, hero),
        [theme.id, theme.endsAt, locale, hero])
      return h('span', { ref, 'data-workspace-theme': theme.id,
        style: { position: 'absolute', pointerEvents: 'none' } })
    }
    return {
      inject: ['slots', 'locale', 'sessions', 'remote', 'inputTriggers', 'conversation', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(namespace, {
          en: {
            inspectionFailed: 'Could not load workspace settings. Check .dsh/cordis.patch.yml and file permissions.',
            modelUnavailable: 'Workspace model unavailable. Check the selected model before sending.',
            disableFailed: 'Could not disable {names}. Global MCP settings still apply.',
            saveFailed: 'Model not saved. See /workspace.',
            group: 'Workspace MCP', ready: 'Connected', queued: 'Queued', starting: 'Starting',
            disabled: 'Disabled', blocked: 'Blocked', tools: '{count} tools', tool: '{count} tool', insert: 'Mention',
            fallback: 'Using global', fallbackHint: 'The project server did not start. Global MCP settings still apply.',
            unavailable: 'MCP reference unavailable. Reselect with @.',
            timeout: 'Timeout', failed: 'Startup failed', disconnected: 'Disconnected',
            failedShort: 'Failed', disconnectedShort: 'Offline',
            retry: 'Retry', all: 'Retry all', retrying: 'Retrying…',
            scope: 'Only failed connections in this chat.',
            settings: 'Workspace settings', paused: 'Paused', enabled: 'Active',
            degraded: 'Partial', suspended: 'Suspended',
            enable: 'Enable', disable: 'Disable',
            disableHint: 'Revoke workspace approval and restore global MCP. Keep current models.',
            enableHint: 'Enable settings. Review MCP before starting.',
            pending: 'Review', add: 'Add', replace: 'Replace',
            later: 'Not now', once: 'This time', always: 'Always allow',
            onceHint: 'Only for the current Agent in this chat. A new Agent needs fresh approval.',
            warning: 'Run these programs with DSH permissions?', dynamic: 'Packages may be downloaded and can change.',
            remember: 'Remember this list for this workspace.',
            error: 'Action failed. See /workspace.',
          },
          zh: {
            inspectionFailed: '配置加载失败，请检查 .dsh/cordis.patch.yml 和读取权限。',
            modelUnavailable: '工作区模型不可用，发送前请确认当前所选模型。',
            disableFailed: '未能禁用 {names}，仍沿用全局 MCP 设置。',
            saveFailed: '模型未保存，见 /workspace',
            group: '工作区 MCP', ready: '已连接', queued: '排队中', starting: '启动中',
            disabled: '已禁用', blocked: '已阻止', tools: '{count} 个工具', insert: '引用',
            fallback: '沿用全局', fallbackHint: '项目服务未启动，仍沿用同名全局 MCP 的设置。',
            unavailable: '引用失效，请用 @ 重选。',
            timeout: '超时', failed: '启动失败', disconnected: '已断开',
            failedShort: '失败', disconnectedShort: '断开',
            retry: '重试', all: '重试全部', retrying: '重试中…',
            scope: '仅重试当前对话的异常连接。',
            settings: '工作区配置', paused: '已停用', enabled: '已启用',
            degraded: '部分可用', suspended: '已暂停',
            enable: '启用', disable: '停用',
            disableHint: '撤销本工作区授权，恢复全局 MCP，保留已选模型。',
            enableHint: '启用工作区配置，启动 MCP 前需授权。',
            pending: '待授权', add: '新增', replace: '替换',
            later: '暂不加载', once: '仅本次', always: '始终允许',
            onceHint: '仅当前对话的 Agent 在本次运行期间有效，Agent 重建后需重新授权。',
            warning: '允许以下程序以 DSH 权限运行？', dynamic: '可能下载并运行软件包，内容可能变化。',
            remember: '本工作区记住这份清单。',
            error: '操作失败，见 /workspace',
          },
          ja: {
            inspectionFailed: '設定を読み込めません。.dsh/cordis.patch.yml と読み取り権限を確認してください。',
            modelUnavailable: 'プロジェクトのモデルを利用できません。送信前に選択中のモデルを確認してください。',
            disableFailed: '{names} を無効にできません。グローバル MCP 設定が適用されます。',
            saveFailed: 'モデルの保存に失敗。詳細は /workspace',
            group: 'プロジェクト MCP', ready: '接続済み', queued: '待機中', starting: '起動中',
            disabled: '無効', blocked: 'ブロック中', tools: 'ツール {count} 件', insert: '参照',
            fallback: 'グローバル', fallbackHint: 'プロジェクトのサーバーは起動していません。同名のグローバル MCP 設定が適用されます。',
            unavailable: '参照が無効です。@ で再選択してください。',
            timeout: 'タイムアウト', failed: '起動失敗', disconnected: '切断',
            failedShort: '失敗', disconnectedShort: '切断',
            retry: '再試行', all: 'すべて再試行', retrying: '再試行中…',
            scope: 'このチャットの失敗した接続のみ再試行します。',
            settings: 'プロジェクト設定', paused: '無効', enabled: '有効',
            degraded: '一部利用可', suspended: '一時停止中',
            enable: '有効化', disable: '無効化',
            disableHint: 'このワークスペースの許可を取り消し、グローバル MCP に戻します。選択中のモデルは維持します。',
            enableHint: '有効化後、MCP の起動には許可が必要です。',
            pending: '要確認', add: '追加', replace: '置換',
            later: '後で', once: '今回のみ', always: '常に許可',
            onceHint: 'このチャットの現在の Agent が終了するまで有効です。再作成後は再度許可が必要です。',
            warning: 'DSH の権限で実行しますか？', dynamic: 'パッケージは取得時に変わる場合があります。',
            remember: 'このワークスペースで一覧を記憶します。',
            error: '操作に失敗。詳細は /workspace',
          },
          es: {
            inspectionFailed: 'No se pudieron cargar los ajustes. Revisa .dsh/cordis.patch.yml y los permisos de lectura.',
            modelUnavailable: 'El modelo del proyecto no está disponible. Comprueba el modelo antes de enviar.',
            disableFailed: 'No se pudo desactivar {names}. Se mantienen los ajustes globales de MCP.',
            saveFailed: 'Modelo sin guardar. Ver /workspace.',
            group: 'MCP del proyecto', ready: 'Conectado', queued: 'En cola', starting: 'Iniciando',
            disabled: 'Desactivado', blocked: 'Bloqueado', tools: '{count} herramientas', tool: '{count} herramienta', insert: 'Mencionar',
            fallback: 'Ajustes globales', fallbackHint: 'El servidor del proyecto no se inició. Se mantienen los ajustes globales de MCP.',
            unavailable: 'Referencia no válida. Elige otra con @.',
            timeout: 'Tiempo agotado', failed: 'Inicio fallido', disconnected: 'Desconectado',
            failedShort: 'Fallo', disconnectedShort: 'Sin conexión',
            retry: 'Reintentar', all: 'Reintentar todo', retrying: 'Reintentando…',
            scope: 'Solo las conexiones fallidas de este chat.',
            settings: 'Ajustes del proyecto', paused: 'Inactivos', enabled: 'Activos',
            degraded: 'Parciales', suspended: 'En pausa',
            enable: 'Activar', disable: 'Desactivar',
            disableHint: 'Revocar el permiso del proyecto y restaurar el MCP global sin cambiar los modelos.',
            enableHint: 'Activar y revisar MCP antes de iniciarlo.',
            pending: 'Revisar', add: 'Añadir', replace: 'Sustituir',
            later: 'Ahora no', once: 'Esta vez', always: 'Permitir siempre',
            onceHint: 'Solo para el agente actual de este chat. Si se vuelve a crear, hará falta otro permiso.',
            warning: '¿Ejecutar con los permisos de DSH?', dynamic: 'Los paquetes pueden descargarse y cambiar.',
            remember: 'Recordar esta lista en este proyecto.',
            error: 'Error en la acción. Ver /workspace.',
          },
          fr: {
            inspectionFailed: 'Réglages non chargés. Vérifiez .dsh/cordis.patch.yml et les droits de lecture.',
            modelUnavailable: 'Modèle du projet indisponible. Vérifiez le modèle sélectionné avant l’envoi.',
            disableFailed: 'Impossible de désactiver {names}. Les réglages MCP globaux restent en vigueur.',
            saveFailed: 'Modèle non enregistré. Voir /workspace.',
            group: 'MCP du projet', ready: 'Connecté', queued: 'En attente', starting: 'Démarrage',
            disabled: 'Désactivé', blocked: 'Bloqué', tools: '{count} outils', tool: '{count} outil', insert: 'Mentionner',
            fallback: 'Config. globale', fallbackHint: 'Le serveur du projet n’a pas démarré. La configuration MCP globale reste en vigueur.',
            unavailable: 'Référence invalide. Choisissez à nouveau avec @.',
            timeout: 'Délai dépassé', failed: 'Échec au démarrage', disconnected: 'Déconnecté',
            failedShort: 'Échec', disconnectedShort: 'Hors ligne',
            retry: 'Réessayer', all: 'Tout réessayer', retrying: 'Nouvel essai…',
            scope: 'Uniquement les connexions en échec dans ce chat.',
            settings: 'Réglages du projet', paused: 'Inactifs', enabled: 'Actifs',
            degraded: 'Partiels', suspended: 'Suspendus',
            enable: 'Activer', disable: 'Désactiver',
            disableHint: 'Révoquer l’autorisation du projet et rétablir le MCP global sans changer les modèles.',
            enableHint: 'Activer et valider MCP avant le démarrage.',
            pending: 'À valider', add: 'Ajout', replace: 'Remplacement',
            later: 'Plus tard', once: 'Cette fois', always: 'Toujours autoriser',
            onceHint: 'Pour l’agent actuel de cette conversation. Un nouvel agent nécessitera une nouvelle autorisation.',
            warning: 'Exécuter avec les droits de DSH ?', dynamic: 'Les paquets téléchargés peuvent changer.',
            remember: 'Mémoriser cette liste pour ce projet.',
            error: 'Échec de l’action. Voir /workspace.',
          },
          de: {
            inspectionFailed: 'Laden fehlgeschlagen. Bitte .dsh/cordis.patch.yml und Leserechte prüfen.',
            modelUnavailable: 'Projektmodell nicht verfügbar. Vor dem Senden das ausgewählte Modell prüfen.',
            disableFailed: '{names} konnte nicht deaktiviert werden. Die globalen MCP-Einstellungen gelten weiterhin.',
            saveFailed: 'Modell nicht gespeichert. Siehe /workspace.',
            group: 'Projekt-MCP', ready: 'Verbunden', queued: 'Wartet', starting: 'Startet',
            disabled: 'Deaktiviert', blocked: 'Blockiert', tools: '{count} Tools', tool: '{count} Tool', insert: 'Erwähnen',
            fallback: 'Global', fallbackHint: 'Der Projektserver wurde nicht gestartet. Die globalen MCP-Einstellungen gelten weiterhin.',
            unavailable: 'Verweis ungültig. Mit @ neu auswählen.',
            timeout: 'Zeitlimit', failed: 'Startfehler', disconnected: 'Getrennt',
            failedShort: 'Fehler', disconnectedShort: 'Getrennt',
            retry: 'Wiederholen', all: 'Alle wiederholen', retrying: 'Verbinde…',
            scope: 'Nur fehlgeschlagene Verbindungen in diesem Chat.',
            settings: 'Projekteinstellungen', paused: 'Inaktiv', enabled: 'Aktiv',
            degraded: 'Teilweise aktiv', suspended: 'Angehalten',
            enable: 'Aktivieren', disable: 'Deaktivieren',
            disableHint: 'Projektfreigabe widerrufen und globales MCP wiederherstellen. Modelle bleiben erhalten.',
            enableHint: 'Aktivieren und MCP vor dem Start prüfen.',
            pending: 'Prüfen', add: 'Neu', replace: 'Ersetzen',
            later: 'Später', once: 'Diesmal', always: 'Immer erlauben',
            onceHint: 'Nur für den aktuellen Agenten dieses Chats. Ein neuer Agent braucht eine neue Freigabe.',
            warning: 'Mit DSH-Rechten ausführen?', dynamic: 'Pakete können heruntergeladen werden und sich ändern.',
            remember: 'Liste für dieses Projekt merken.',
            error: 'Aktion fehlgeschlagen. Siehe /workspace.',
          },
          ru: {
            inspectionFailed: 'Настройки не загружены. Проверьте .dsh/cordis.patch.yml и права на чтение.',
            modelUnavailable: 'Модель проекта недоступна. Перед отправкой проверьте выбранную модель.',
            disableFailed: 'Не удалось отключить {names}. Действуют глобальные настройки MCP.',
            saveFailed: 'Модель не сохранена. См. /workspace.',
            group: 'MCP проекта', ready: 'Подключено', queued: 'В очереди', starting: 'Запуск',
            disabled: 'Отключено', blocked: 'Заблокировано', tools: '{count} инструментов', tool: '{count} инструмент', toolsFew: '{count} инструмента', insert: 'Упомянуть',
            fallback: 'Глобальные', fallbackHint: 'Сервер проекта не запущен. Действуют глобальные настройки MCP.',
            unavailable: 'Ссылка недоступна. Выберите заново через @.',
            timeout: 'Тайм-аут', failed: 'Сбой запуска', disconnected: 'Связь потеряна',
            failedShort: 'Сбой', disconnectedShort: 'Нет связи',
            retry: 'Повторить', all: 'Повторить всё', retrying: 'Повтор…',
            scope: 'Только неудачные подключения в этом чате.',
            settings: 'Настройки проекта', paused: 'Отключены', enabled: 'Включены',
            degraded: 'Частично', suspended: 'На паузе',
            enable: 'Включить', disable: 'Отключить',
            disableHint: 'Отозвать разрешение проекта и вернуть глобальные MCP, сохранив модели.',
            enableHint: 'Включить и проверить MCP перед запуском.',
            pending: 'Проверить', add: 'Добавить', replace: 'Заменить',
            later: 'Позже', once: 'Один раз', always: 'Разрешать всегда',
            onceHint: 'Только для текущего агента этого чата. Новому агенту потребуется новое разрешение.',
            warning: 'Запустить с правами DSH?', dynamic: 'Загружаемые пакеты могут измениться.',
            remember: 'Запомнить список для проекта.',
            error: 'Ошибка действия. См. /workspace.',
          },
          pt: {
            inspectionFailed: 'Erro ao carregar ajustes. Verifique .dsh/cordis.patch.yml e as permissões de leitura.',
            modelUnavailable: 'Modelo do projeto indisponível. Confira o modelo selecionado antes de enviar.',
            disableFailed: 'Não foi possível desativar {names}. Os ajustes globais de MCP continuam em vigor.',
            saveFailed: 'Modelo não salvo. Veja /workspace.',
            group: 'MCP do projeto', ready: 'Conectado', queued: 'Na fila', starting: 'Iniciando',
            disabled: 'Desativado', blocked: 'Bloqueado', tools: '{count} ferramentas', tool: '{count} ferramenta', insert: 'Mencionar',
            fallback: 'Config. global', fallbackHint: 'O servidor do projeto não foi iniciado. As configurações globais do MCP continuam em vigor.',
            unavailable: 'Referência inválida. Selecione de novo com @.',
            timeout: 'Tempo esgotado', failed: 'Falha ao iniciar', disconnected: 'Desconectado',
            failedShort: 'Falha', disconnectedShort: 'Offline',
            retry: 'Repetir', all: 'Repetir tudo', retrying: 'Tentando…',
            scope: 'Só as conexões com falha nesta conversa.',
            settings: 'Ajustes do projeto', paused: 'Inativos', enabled: 'Ativos',
            degraded: 'Parciais', suspended: 'Suspensos',
            enable: 'Ativar', disable: 'Desativar',
            disableHint: 'Revogar a permissão do projeto e restaurar o MCP global sem alterar os modelos.',
            enableHint: 'Ativar e revisar o MCP antes de iniciar.',
            pending: 'Revisar', add: 'Adicionar', replace: 'Substituir',
            later: 'Agora não', once: 'Desta vez', always: 'Permitir sempre',
            onceHint: 'Apenas para o agente atual desta conversa. Um novo agente precisará de outra permissão.',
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
        function duration(value, unit, unitDisplay = 'short') {
          return value.toLocaleString(ctx.locale.getLocale().active, { style: 'unit', unit, unitDisplay })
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
        const reviewChoices = ['later', 'once', 'always']
        const warning = 'var(--dsw-alias-state-warn-primary, #e79816)'
        const danger = 'var(--dsw-alias-state-error-primary, #dc4242)'
        const tones = {
          ready: 'var(--dsw-alias-state-success-primary, #15966b)', starting: 'var(--accent)',
          timeout: warning, failed: `color-mix(in srgb, ${danger} 46%, var(--muted))`,
          disconnected: 'var(--dsw-alias-state-done-primary, #8956cd)',
          blocked: danger, fallback: 'var(--muted)', pending: warning, degraded: warning, suspended: warning,
        }
        const styles = `
          .dsh-workspace-mcp {
            container-type: inline-size;
            --line: var(--dsw-alias-border-l1, color-mix(in srgb, currentColor 12%, transparent));
            --edge: var(--dsw-alias-border-l2, color-mix(in srgb, currentColor 14%, transparent));
            --muted: var(--dsw-alias-label-secondary, color-mix(in srgb, currentColor 68%, transparent));
            --accent: var(--dsw-alias-state-business-primary, #4176e6);
            --ink: var(--dsw-alias-label-primary, CanvasText);
            --accent-ink: color-mix(in srgb, var(--accent) 74%, var(--ink));
            --hover: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, currentColor 6%, transparent));
            --surface: var(--dsw-specific-menu, Canvas);
            font-size: 12px; line-height: 1.5; font-variant-numeric: tabular-nums;
            color: var(--ink);
          }
          .dsh-workspace-mcp button {
            display: inline-flex; align-items: center; gap: 5px; min-width: 0;
            box-sizing: border-box; min-height: 26px;
            background: transparent; color: inherit; font: inherit; cursor: pointer;
            padding: 3px 6px; border: none; border-radius: 6px; text-align: start;
          }
          .dsh-workspace-mcp :is(button, summary):focus-visible {
            outline: 2px solid var(--dsw-focus-ring-color, var(--accent)); outline-offset: 1px;
          }
          .dsh-workspace-mcp button:disabled { opacity: .5; cursor: default; }
          .dsh-workspace-mcp :is(.action, .summary, .settings) {
            padding: 3px 9px; border-radius: 8px; font-weight: 500;
            border: 1px solid var(--edge); background: var(--surface);
            box-shadow: 0 1px 2px var(--line);
          }
          .dsh-workspace-mcp .action.icon-button {
            flex: none; width: 26px; height: 26px; padding: 0; justify-content: center;
          }
          .dsh-workspace-mcp svg { flex: none; }
          .dsh-workspace-mcp .disable { color: var(--muted); }
          .dsh-workspace-mcp :is(.retry, .enable, .once) {
            color: var(--accent-ink);
            border-color: color-mix(in srgb, var(--accent) 20%, transparent);
            background: color-mix(in srgb, var(--accent) 7%, transparent);
          }
          .dsh-workspace-mcp :is(.summary, .settings) {
            gap: 8px; border-radius: 999px; corner-shape: round; padding: 3px 8px 3px 12px;
          }
          .dsh-workspace-mcp .settings { display: inline-flex; align-items: center; min-width: 0; box-shadow: none; }
          .dsh-workspace-mcp .summary[aria-expanded=true] {
            border-color: color-mix(in srgb, var(--ink) 18%, transparent);
          }
          .dsh-workspace-mcp > .line:not([data-skin]) > :is(button.summary, .settings) {
            position: relative; border-color: transparent;
          }
          .dsh-workspace-mcp > .line:not([data-skin]) > :is(button.summary, .settings)::before {
            content: ''; position: absolute; inset: -1px; padding: 1px;
            pointer-events: none; border-radius: inherit; corner-shape: inherit;
            background: linear-gradient(95deg,var(--edge) 56%,light-dark(#e4c78f,#89734e) 78%,light-dark(#eca336,#cd923b));
            mask: linear-gradient(black 0 0) content-box, linear-gradient(black 0 0);
            mask-composite: exclude;
          }
          .dsh-workspace-mcp .line[data-skin] { isolation: isolate; width: 100%; }
          .dsh-workspace-mcp .line[data-skin] :is(button.summary, .settings) {
            --muted: light-dark(#89501d,#ffd890);
            color: light-dark(#62331f,#fff3d3);
            background: transparent; border-color: transparent; box-shadow: none;
          }
          .dsh-workspace-mcp .line[data-skin] .summary .count {
            background: linear-gradient(125deg,light-dark(#fffdf1b8,#732b27),light-dark(#ffffff6b,#4f251f));
            box-shadow: inset 0 0 0 .56px #e7a04080;
          }
          .dsh-workspace-mcp .count {
            color: var(--muted); font-size: 11px; line-height: 18px; padding: 0 6px;
            background: var(--hover); border-radius: 999px; corner-shape: round;
          }
          .dsh-workspace-mcp .icon-chevron { color: var(--muted); }
          .dsh-workspace-mcp [aria-expanded=true] .icon-chevron { transform: rotate(180deg); }
          .dsh-workspace-mcp .dot {
            position: relative; flex: none; width: 8px; height: 8px; border-radius: 50%; corner-shape: round;
          }
          .dsh-workspace-mcp .dot:not(.starting)::before {
            content: ''; position: absolute; inset: -3px; pointer-events: none;
            border-radius: 50%; corner-shape: round; background: currentColor; opacity: .12;
          }
          .dsh-workspace-mcp .dot .spinner { position: absolute; inset: -3px; }
          .dsh-workspace-mcp .panel {
            box-sizing: border-box; max-width: var(--panel-width); margin-top: 7px; border: 1px solid var(--edge);
            border-radius: 12px; overflow: auto; max-height: min(260px, 32vh);
            background: var(--surface); box-shadow: 0 2px 6px var(--line);
          }
          .dsh-workspace-mcp .service + .service { border-top: 1px solid var(--line); }
          .dsh-workspace-mcp .review { max-height: none; padding: 10px 12px; }
          .dsh-workspace-mcp .review > :is(strong, .muted) { display: block; text-wrap: balance; }
          .dsh-workspace-mcp .review-list {
            margin: 6px 0 9px; overflow: auto; max-height: min(24vh, 180px);
          }
          .dsh-workspace-mcp .review summary { cursor: pointer; padding: 6px; border-radius: 6px; }
          .dsh-workspace-mcp .review summary:focus-visible { outline-offset: -2px; }
          .dsh-workspace-mcp .review summary::marker { color: var(--muted); }
          .dsh-workspace-mcp .review code { font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
          .dsh-workspace-mcp .review pre {
            font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 6px; padding: 6px 8px;
            background: color-mix(in srgb, currentColor 5%, transparent); border-radius: 6px;
          }
          .dsh-workspace-mcp .choices { flex-wrap: wrap; border-top: 1px solid var(--line); padding-top: 8px; }
          .dsh-workspace-mcp .choices button:first-child { margin-inline-end: auto; }
          .dsh-workspace-mcp .choices .once { font-weight: 600; }
          .dsh-workspace-mcp .line { display: flex; gap: 7px; align-items: center; }
          .dsh-workspace-mcp .toolbar { width: fit-content; min-width: min(100%, var(--panel-width)); max-width: 100%; }
          .dsh-workspace-mcp .toolbar:not([data-skin]) .disable,
          .dsh-workspace-mcp .line[data-skin] > :is(.summary, .settings) + .action { margin-inline-start: auto; }
          .dsh-workspace-mcp .summary .compact { display: none; }
          .dsh-workspace-mcp .service > .line { box-sizing: border-box; min-height: 40px; padding: 7px 9px 7px 12px; }
          .dsh-workspace-mcp .state-mark {
            display: inline-flex; flex: none; align-items: center; justify-content: center;
            width: 16px; height: 16px; margin-inline: -4px;
            color: color-mix(in srgb, var(--tone) 75%, var(--ink));
          }
          .dsh-workspace-mcp .service-info { flex: 1; min-width: 0; display: flex; align-items: center; }
          .dsh-workspace-mcp .name { flex: 1; min-width: 0; font-size: 13px; font-weight: 500; }
          .dsh-workspace-mcp .name > * {
            display: block; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
          }
          .dsh-workspace-mcp .name > span { padding-inline: 6px; box-sizing: border-box; }
          .dsh-workspace-mcp .muted { color: var(--muted); }
          .dsh-workspace-mcp .service-info > .status {
            padding: 1px 6px; border-radius: 6px; font-weight: 500;
            color: color-mix(in srgb, var(--tone) 56%, var(--ink));
            background: color-mix(in srgb, var(--tone) 9%, transparent);
          }
          .dsh-workspace-mcp .service.failed .state-mark { color: var(--tone); }
          .dsh-workspace-mcp .service.failed .status {
            color: color-mix(in srgb, var(--tone) 60%, var(--muted));
            background: color-mix(in srgb, var(--tone) 5%, transparent);
            font-weight: 400;
          }
          .dsh-workspace-mcp :is(.status-short, .tool-total) { display: none; }
          .dsh-workspace-mcp .tools {
            display: grid; margin: 0 9px 8px 15px; padding-inline-start: 10px;
            border-inline-start: 1px solid var(--edge);
          }
          .dsh-workspace-mcp .tools button { font-family: ui-monospace, monospace; text-wrap: balance; }
          .dsh-workspace-mcp .tools button::after { content: '@'; margin-inline-start: auto; opacity: 0; }
          .dsh-workspace-mcp .tools button:is(:hover, :focus-visible)::after { opacity: 1; }
          @container (max-width: 380px) {
            .dsh-workspace-mcp .summary .group { display: none; }
            .dsh-workspace-mcp .summary .compact { display: inline; }
            .dsh-workspace-mcp :is(.summary, .settings) { gap: 6px; padding-inline: 9px 6px; }
            .dsh-workspace-mcp > .line, .dsh-workspace-mcp .service > .line { gap: 4px; }
            .dsh-workspace-mcp .service > .line { padding-inline: 9px 6px; }
            .dsh-workspace-mcp .service-info > .status { padding-inline: 4px; }
            .dsh-workspace-mcp .choices .action { padding-inline: 6px; }
            .dsh-workspace-mcp .tools { margin-inline: 12px 6px; padding-inline-start: 7px; }
          }
          @container (max-width: 319px) {
            .dsh-workspace-mcp .status-short { display: inline; }
            .dsh-workspace-mcp .status-full {
              position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
            }
          }
          @container (max-width: 300px) {
            .dsh-workspace-mcp .settings {
              position: relative; flex-wrap: wrap; row-gap: 0; padding-inline-start: 23px; border-radius: 12px;
            }
            .dsh-workspace-mcp .settings .dot { position: absolute; inset-inline-start: 9px; }
            .dsh-workspace-mcp .choices {
              display: grid; grid-template-columns: repeat(3, auto); gap: 4px; align-items: stretch;
            }
            .dsh-workspace-mcp .choices button:first-child { margin-inline-end: 0; }
            .dsh-workspace-mcp .choices .action {
              justify-content: center; text-align: center; padding-inline: 4px;
              min-width: auto; overflow-wrap: break-word; text-wrap: balance;
            }
          }
          @container (max-width: 270px) {
            .dsh-workspace-mcp .tool-caption { display: none; }
            .dsh-workspace-mcp .tool-total { display: inline-flex; gap: 4px; align-items: center; }
          }
          @container (max-width: 240px) {
            .dsh-workspace-mcp .name { font-size: 12px; }
            .dsh-workspace-mcp .name > :is(button, span) { padding-inline: 4px; }
          }
          @media (hover: hover) {
            .dsh-workspace-mcp :is(button:enabled, summary):hover { background: var(--hover); }
            .dsh-workspace-mcp :is(.action, .summary):enabled:hover {
              border-color: color-mix(in srgb, currentColor 22%, transparent);
              box-shadow: 0 2px 5px var(--line);
            }
            .dsh-workspace-mcp :is(.retry, .enable, .once):enabled:hover {
              background: color-mix(in srgb, var(--accent) 14%, transparent);
            }
            .dsh-workspace-mcp .disable:enabled:hover {
              color: var(--dsw-alias-state-error-primary, #cc4343);
              background: var(--dsw-alias-interactive-bg-hover-danger, var(--hover));
            }
            .dsh-workspace-mcp :is(.name, .tools) button:hover { color: var(--accent-ink); }
          }
          .dsh-workspace-mcp button:enabled:active {
            background: var(--dsw-alias-interactive-bg-active, var(--hover)); box-shadow: none;
          }
          @keyframes dsh-workspace-spin { to { stroke-dashoffset: -100; } }
          @keyframes dsh-workspace-breathe {
            from { opacity: .07; transform: scale(.85); }
            to { opacity: .24; transform: scale(1.18); }
          }
          @keyframes dsh-workspace-reveal { from { opacity: 0; transform: translateY(3px); } }
          @media (prefers-reduced-motion: no-preference) {
            .dsh-workspace-mcp :is(button, summary) {
              transition: background-color 150ms, border-color 150ms, color 150ms, box-shadow 150ms, transform 120ms;
            }
            .dsh-workspace-mcp .icon-chevron { transition: transform 180ms ease; }
            .dsh-workspace-mcp .retry svg { transition: transform 220ms ease; }
            .dsh-workspace-mcp .tools button::after { transition: opacity 150ms; }
            .dsh-workspace-mcp :is(.summary, .action):enabled:active { transform: scale(.97); }
            .dsh-workspace-mcp :is(.panel, .tools) { animation: dsh-workspace-reveal 160ms ease-out; }
            .dsh-workspace-mcp .dot:not(.starting)::before {
              box-shadow: 0 0 3px currentColor;
              animation: dsh-workspace-breathe 1.5s ease-in-out infinite alternate;
            }
            .dsh-workspace-mcp .spinner .arc {
              animation: dsh-workspace-spin 1.1s linear infinite;
            }
          }
          @media (hover: hover) and (prefers-reduced-motion: no-preference) {
            .dsh-workspace-mcp .retry:enabled:hover svg { transform: rotate(40deg); }
          }
        `
        const paths = {
          ready: 'M5 8.1l2 2 4-4.3',
          timeout: 'M8 4.4V8l2.5 1.6',
          failed: 'M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2',
          disconnected: 'M9 4.6l1.5-1.5a2.7 2.7 0 0 1 3.8 3.8l-1.5 1.5M7 11.4l-1.5 1.5a2.7 2.7 0 0 1-3.8-3.8l1.5-1.5M2 2l12 12',
          blocked: 'M3.5 7h9v6.5h-9zM5.2 7V5a2.8 2.8 0 0 1 5.6 0v2M8 9.8v1',
          fallback: 'M1.75 8h12.5M8 1.75C4.3 5 4.3 11 8 14.25C11.7 11 11.7 5 8 1.75Z',
          disabled: 'M5.2 8h5.6',
          queued: 'M5 8h.1M8 8h.1M11 8h.1',
          pending: 'M8 4.5v4M8 11v.1',
          wrench: 'M13.8 4.6a4 4 0 0 1-5.2 4.8l-4.4 4.4a1.5 1.5 0 0 1-2.1-2.1l4.4-4.4a4 4 0 0 1 4.8-5.2L8.8 4.6l2.5 2.5Z',
          chevron: 'M3.5 6l4.5 4.5L12.5 6',
          disable: 'M8 1.5v6M4.2 3.9a5.8 5.8 0 1 0 7.6 0',
          enable: 'M4.5 2.7 13 8l-8.5 5.3Z',
          retry: 'M13.4 6a5.75 5.75 0 1 0 0 4M13.4 2.5V6H10',
          retryAll: 'M2.6 6a5.75 5.75 0 0 1 10.8 0M13.4 2.5V6H10M13.4 10a5.75 5.75 0 0 1-10.8 0M2.6 13.5V10H6',
        }
        function icon(name, size = name === 'chevron' ? 13 : 15) {
          const circled = ['ready', 'timeout', 'failed', 'disabled', 'queued', 'pending', 'fallback'].includes(name)
          return h('svg', { className: 'icon-' + name, width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': true,
            fill: 'none', stroke: 'currentColor', strokeWidth: 1.65, strokeLinecap: 'round', strokeLinejoin: 'round' },
            circled && h('circle', { cx: 8, cy: 8, r: 6.25, fill: 'currentColor', fillOpacity: .08 }),
            h('path', { d: paths[name] }))
        }
        function spinner() {
          // Keep the circular track fixed and move only the stroke along it.
          const circle = { cx: 7, cy: 7, r: 5.75 }
          return h('svg', { className: 'spinner', width: 14, height: 14, viewBox: '0 0 14 14',
            fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, 'aria-hidden': true },
            h('circle', { ...circle, opacity: .2 }),
            h('circle', { ...circle, className: 'arc', pathLength: 100, strokeDasharray: '33 67', strokeLinecap: 'round' }))
        }
        function Hint({ activeHint, children, label, onlyWhenClipped }) {
          const [dismissed, dismiss] = React.useState(false)
          // DSH tracks hover and keyboard focus independently. Dismiss the previous
          // hint without moving focus, then re-arm it for the next interaction.
          function activate() {
            if (activeHint.current === dismiss) return
            activeHint.current?.(true)
            activeHint.current = dismiss
          }
          React.useEffect(() => {
            if (dismissed) dismiss(false)
          }, [dismissed])
          React.useEffect(() => () => {
            if (activeHint.current === dismiss) activeHint.current = undefined
          }, [activeHint])
          return h(Tooltip, { label, onlyWhenClipped, side: 'top', portal: true, delayMs: 240,
            maxWidth: 260, disabled: children.props.disabled || dismissed },
            React.cloneElement(children, { title: '', onPointerEnter: activate, onFocus: activate,
              onKeyDown: event => { if (event.key === 'Escape') dismiss(true) } }))
        }
        function IconButton({ glyph, title, children, activeHint, ...props }) {
          return h(Hint, { activeHint, label: title ? children + '\n' + title : children },
            h('button', { type: 'button', 'aria-label': children, 'aria-description': title, ...props },
              props['aria-busy'] ? spinner() : icon(glyph)))
        }
        function dot(state, showSpinner = true) {
          const loading = state === 'starting' && showSpinner
          const color = tones[state] ?? 'var(--muted)'
          return h('span', { className: loading ? 'dot starting' : 'dot', 'aria-hidden': true,
            style: { color, background: loading ? 'transparent' : color } }, loading && spinner())
        }

        function ServiceList({ workspaceSession, workspaceId, services, paused, starting, phase, review, theme, hero, t }) {
          const [expanded, expand] = React.useState(!!review && !review.deferred)
          const [selected, select] = React.useState()
          const [pending, setPending] = React.useState()
          const [reviewId, setReviewId] = React.useState(review?.id)
          const operation = React.useRef(0)
          const activeHint = React.useRef()
          // Reset prompt-specific UI without remounting the workspace's animated header.
          if (reviewId !== review?.id) {
            setReviewId(review?.id)
            expand(!!review && !review.deferred)
            select(undefined)
          }
          const connected = services.filter(service => service.state === 'ready').length
          const total = services.filter(service => service.state !== 'disabled').length
          const failures = services.filter(service => retryable.has(service.state))
          const failed = failures.length
          const busy = starting || !!pending
          const canPause = !paused && pending?.action !== 'disable'
          function mention(value, label) {
            // Only expanded tool names can wrap. Explicit breaks override nowrap in service rows.
            const tool = value !== label
            const text = tool && label.includes('_') ? h('span', null, label.split('_').flatMap((part, index) =>
              index ? ['_', h('wbr', { key: index }), part] : [part])) : label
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
            }, text)
          }
          async function operate(action, target) {
            if (action === 'disable' ? !canPause : busy) return
            const version = ++operation.current
            // Failed rows leave the retry list as soon as their connections restart.
            setPending({ action, target, keepRetryAll: action === 'retry' && failed > 1 })
            try {
              const payload = { sessionId: workspaceSession, workspaceId, target }
              if (reviewChoices.includes(action)) payload.reviewId = review.id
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
            const retrying = pending?.action === 'retry' && pending.target === name
            const label = name ? t('retry') + ' ' + name : t('all')
            return h(IconButton, { activeHint, glyph: name ? 'retry' : 'retryAll', className: 'action icon-button retry',
              disabled: busy, 'aria-busy': retrying, 'aria-label': label,
              onClick: () => operate('retry', name),
              title: name ? undefined : t('scope'), 'aria-description': t('scope'),
            }, retrying ? t('retrying') : label)
          }
          function service({ name, state, ms, tools, disableFailed }) {
            const ready = state === 'ready'
            const open = selected === name
            const timeout = state === 'timeout'
            const status = t(state) + (timeout ? ' · ' + duration(ms / 1000, 'second') : '')
            const title = disableFailed ? t('disableFailed', { names: name }) : state === 'fallback' ? t('fallbackHint')
              : ready && ms !== undefined ? status + ' · ' + duration(ms, 'millisecond') : status
            const short = timeout ? duration(ms / 1000, 'second', 'narrow') : retryable.has(state) ? t(state + 'Short') : undefined
            const count = toolCount(tools.length)
            const toolLabel = name + ' · ' + count
            const details = tools.length
              ? h(Hint, { activeHint, label: toolLabel },
                h('button', { type: 'button', className: 'muted', 'aria-expanded': open,
                  'aria-label': toolLabel, onClick: () => select(open ? undefined : name) },
                h('span', { className: 'tool-caption' }, count),
                h('span', { className: 'tool-total', 'aria-hidden': true }, icon('wrench', 13), tools.length),
                icon('chevron')))
              : h('span', { className: 'status' },
                short ? h('span', { className: 'status-full' }, status) : status,
                short && h(Hint, { activeHint, label: status },
                  h('span', { className: 'status-short', 'aria-hidden': true }, short)))
            return h('div', { className: state === 'failed' ? 'service failed' : 'service',
              key: name, style: { '--tone': tones[state] ?? 'var(--muted)' } },
              h('div', { className: 'line', title },
                h('span', { className: 'state-mark', 'aria-hidden': true }, state === 'starting' ? spinner() : icon(state, 16)),
                h('div', { className: 'service-info' },
                  h('div', { className: 'name' },
                    h(Hint, { activeHint, label: ready ? t('insert') + ' @' + name : name, onlyWhenClipped: !ready },
                      ready ? mention(name, name) : h('span', null, name))),
                  details),
                retryable.has(state) && retryButton(name)),
              open && tools.length > 0 && h('div', { className: 'tools' },
                tools.map(tool => mention(name + '/' + tool, tool))))
          }
          function authorization() {
            const dynamic = review.items.some(item =>
              ['npx', 'npm', 'pnpm', 'yarn', 'bunx', 'uv', 'uvx'].includes(item.command.split('/').pop()))
            return h('div', { key: review.id, className: 'panel review' },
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
              h('div', { className: 'line choices' }, reviewChoices.map(choice =>
                h('button', { key: choice, type: 'button', className: 'action ' + choice,
                  disabled: busy, title: choice === 'always' ? t('remember') : choice === 'once' ? t('onceHint') : undefined,
                  'aria-description': choice === 'once' ? t('onceHint') : undefined,
                  onClick: () => operate(choice) }, t(choice)))))
          }
          const count = review ? t('pending') + ' ' + review.items.length : total ? connected + '/' + total : t('disabled')
          const label = t(phase === 'ready' ? 'enabled' : phase)
          const issue = failures[0]?.state
          let summaryState = phase
          if (phase === 'ready' && !total) summaryState = 'disabled'
          else if (phase === 'degraded' && total && services.every(s => s.state === 'fallback' || s.state === 'disabled')) summaryState = 'fallback'
          else if (phase === 'ready' && connected < total) summaryState = 'degraded'
          if (summaryState === 'degraded' && issue && failed === total && failures.every(item => item.state === issue)) {
            summaryState = issue
          }
          const summaryTitle = summaryState === phase ? label : t(summaryState)
          const action = paused ? 'enable' : 'disable'
          const toggle = h(IconButton, {
            activeHint, glyph: action, className: 'action icon-button ' + action, title: t(action + 'Hint'), disabled: paused ? busy : !canPause,
            onClick: () => operate(action),
          }, t(action))
          const hasServers = !paused && services.length > 0
          const decorate = theme && themes.has?.(theme.id)
          return h('div', { className: 'dsh-workspace-mcp', style: { ...dock, '--panel-width': review ? '520px' : '400px' } },
            h('style', null, styles),
            h('div', { className: hasServers && expanded ? 'line toolbar' : 'line' },
              hasServers ? h('button', { type: 'button', className: 'summary', 'aria-expanded': expanded,
                title: summaryTitle, 'aria-description': summaryTitle, 'aria-busy': starting,
                'aria-label': t('group') + ' ' + count, onClick: () => expand(!expanded) },
              dot(summaryState, !expanded),
              h('span', { className: 'group' }, t('group')), h('span', { className: 'compact' }, 'MCP'),
              h('span', { className: 'count' }, count), icon('chevron'))
                : h('span', { className: 'settings' }, dot(phase), t('settings'),
                  h('span', { className: 'muted' }, label)),
              expanded && (failed > 1 || pending?.keepRetryAll) && retryButton(),
              (!hasServers || expanded) && toggle,
              decorate && h(Decoration, { theme, locale: ctx.locale.getLocale().active, hero })),
            hasServers && expanded && (review ? authorization() : h('div', { className: 'panel' }, services.map(service))))
        }

        // DSH unmounts the workspace mark while the picker names a different
        // workspace. Keep that signal local to the conversation displaying it.
        const WorkspaceMatch = React.createContext(null)
        function WorkspaceFrame({ hero, children }) {
          const [confirmed, confirm] = React.useState()
          const value = React.useMemo(() => ({ hero, confirmed, confirm }), [hero, confirmed])
          return h(WorkspaceMatch.Provider, { value }, children)
        }
        function WorkspaceMark({ workspaceSession }) {
          const confirm = React.useContext(WorkspaceMatch)?.confirm
          React.useLayoutEffect(() => {
            confirm?.(workspaceSession)
            return () => confirm?.(undefined)
          }, [confirm, workspaceSession])
          return null
        }

        function ServiceNotice({ workspaceSession, t }) {
          const match = React.useContext(WorkspaceMatch)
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
          if (!notice || notice.workspaceSession !== workspaceSession ||
              (match?.hero && match.confirmed !== workspaceSession)) return null
          const unmasked = notice.services.filter(item => item.disableFailed).map(item => item.name)
          const warnings = []
          if (notice.inspectionFailed) warnings.push(t('inspectionFailed'))
          if (notice.saveFailed) warnings.push(t('saveFailed'))
          if (notice.modelUnavailable) warnings.push(t('modelUnavailable'))
          if (unmasked.length) warnings.push(t('disableFailed', { names: unmasked.join(', ') }))
          return h(React.Fragment, { key: workspaceSession },
            warnings.length > 0 && h('div', { role: 'status', style: { ...dock, fontSize: 13 } },
              warnings.map(text => h('div', { key: text }, text))),
            notice.workspaceId && h(ServiceList, { key: notice.workspaceId, ...notice, hero: match?.hero, t }))
        }

        ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
          name: 'conversation.hero.frame', id: namespace,
        }, WorkspaceFrame))
        ctx.slots.inject('conversation.hero.workspace.mark', () => ctx.slots.register({
          name: 'conversation.hero.workspace.mark', id: namespace,
          inject: sessionId => ({ workspaceSession: sessionId }),
        }, WorkspaceMark))
        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: namespace, order: 15, locale: namespace,
          inject: sessionId => ({ workspaceSession: sessionId }),
        }, ServiceNotice))
      },
    }
  },
})
