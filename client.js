window.__ModuleLoader__.load({
  id: '@acexy/dsh-workspace-config-plugin',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const namespace = 'workspace-config'
    return {
      inject: ['slots', 'locale', 'sessions', 'remote', 'remote:commands'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(namespace, {
          en: {
            title: 'MCP connection issues', timeout: 'Startup timed out', seconds: 's',
            failed: 'Startup failed', disconnected: 'Disconnected', retry: 'Retry', all: 'Retry all failed',
            retrying: 'Retrying…', details: 'Details', collapse: 'Hide details', close: 'Dismiss',
            scope: 'Retry only affects failed project services in this chat. Connected services stay online.',
            slow: 'For slow startup, increase startupTimeoutMs in the server configuration.',
            help: 'Run /workspace-config for the full status.', unresolved: 'Still unavailable after retry',
            error: 'Could not complete the retry. Check /workspace-config.',
          },
          zh: {
            title: 'MCP 连接异常', timeout: '启动超时', seconds: ' 秒',
            failed: '启动失败', disconnected: '连接已断开', retry: '重试', all: '重试全部异常服务',
            retrying: '正在重试…', details: '查看详情', collapse: '收起详情', close: '关闭',
            scope: '重试仅影响当前会话中异常的项目服务，已连接的服务保持在线。',
            slow: '若启动较慢，可在对应服务的配置中调大 startupTimeoutMs。',
            help: '运行 /workspace-config 可查看所有服务的状态。', unresolved: '重试后仍未连接',
            error: '未能完成重试，请运行 /workspace-config 查看状态。',
          },
        }))
        const listeners = new Set()
        const refresh = () => { for (const listener of listeners) listener() }
        ctx.remote.$on('commands/change', refresh)
        ctx.on('connection/reset', refresh)

        const row = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 10px' }
        function failures(summary) {
          const matches = summary.matchAll(/\. MCP (timeout|failed|disconnected): ([\w-]{1,32})(?: \((\d+) ms\))?/g)
          return Array.from(matches, ([, reason, name, ms]) => ({ reason, name, ms }))
        }
        function ServiceAlert({ workspaceSession, services, starting, t }) {
          const [expanded, expand] = React.useState(false)
          const [dismissed, dismiss] = React.useState()
          const [pending, setPending] = React.useState()
          const [unresolved, setUnresolved] = React.useState([])
          const [error, setError] = React.useState(false)
          const signature = JSON.stringify(services)
          if (dismissed === signature) return null
          async function retry(name) {
            if (pending || starting) return
            setPending(name ?? '*')
            setUnresolved([])
            setError(false)
            try {
              const line = '/workspace-config retry' + (name ? ' ' + name : '')
              const result = await ctx.remote.commands.execute(workspaceSession, line, [])
              const response = result.ok && result.value?.result
              if (!response || response.kind !== 'success' || !/^(ready|degraded)\b/.test(response.text)) {
                setError(true)
              } else {
                setUnresolved(failures(response.text).map(item => item.name).filter(id => !name || id === name))
              }
            } catch {
              setError(true)
            } finally {
              setPending(undefined)
              refresh()
            }
          }
          function button(label, onClick, disabled = false, props = {}) {
            return h('button', {
              type: 'button', onClick, disabled, ...props,
              style: {
                background: 'color-mix(in srgb, currentColor 4%, transparent)',
                border: '1px solid color-mix(in srgb, currentColor 16%, transparent)', borderRadius: 6,
                padding: '1px 8px', font: 'inherit', color: 'inherit', opacity: disabled ? .55 : 1,
                cursor: disabled ? 'default' : 'pointer',
              },
            }, label)
          }
          const busy = starting || !!pending
          return h('div', {
            role: 'alert',
            style: {
              borderInlineStart: '3px solid #d99028', background: 'rgba(221, 145, 24, .11)',
              flex: 'none', marginInline: 'var(--dsh-composer-side-clearance, 16px)',
              borderRadius: 8, padding: '8px 12px', fontSize: 13,
              lineHeight: 1.6, maxHeight: 'min(240px, 32vh)', overflow: 'auto', overflowWrap: 'anywhere',
            },
          },
          h('div', { style: row },
            h('strong', { style: { marginInlineEnd: 'auto' } }, 'DSH Workspace Config · ', t('title')),
            services.length > 1 && button(t(pending === '*' ? 'retrying' : 'all'), () => retry(), busy),
            button(t(expanded ? 'collapse' : 'details'), () => expand(!expanded), false, { 'aria-expanded': expanded }),
            button('×', () => dismiss(signature), false, { 'aria-label': t('close'), title: t('close') })),
          services.map(({ name, reason, ms }) => h('div', { key: name, style: { ...row, marginTop: 6 } },
            h('code', { style: { fontWeight: 600 } }, name),
            h('span', { style: { marginInlineEnd: 'auto' } }, t(reason), ms ? ' (' + ms / 1000 + t('seconds') + ')' : '',
              unresolved.includes(name) && ' · ' + t('unresolved')),
            button(t(pending === name ? 'retrying' : 'retry'), () => retry(name), busy,
              { 'aria-label': t('retry') + ' ' + name }))),
          expanded && h('div', { style: { marginTop: 6 } }, t('scope'), ' ',
            services.some(item => item.reason === 'timeout') && t('slow'), ' ', t('help')),
          error && h('div', null, t('error')))
        }

        function ServiceNotice({ workspaceSession, t }) {
          const [notice, setNotice] = React.useState()
          React.useEffect(() => {
            const session = ctx.sessions.binding(workspaceSession)?.session
            if (!session || ctx.sessions.subagentAddress(workspaceSession) !== undefined) return
            let generation = 0
            let timer
            let open
            // Passive updates read only the current session's command description.
            async function read(version) {
              try {
                const result = await ctx.remote.commands.list(workspaceSession)
                if (generation !== version || !result.ok) return
                const command = result.value.find(item => item.name === namespace)
                const summary = command?.description ?? ''
                const services = failures(summary)
                const starting = summary.startsWith('Workspace starting')
                setNotice(services.length ? { workspaceSession, services, starting } : undefined)
              } catch {
                // A new connection or command catalog will trigger a fresh read.
              }
            }
            function schedule() {
              const version = ++generation
              clearTimeout(timer)
              if (open) timer = setTimeout(() => read(version), 50)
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
              unsubscribe()
              listeners.delete(schedule)
            }
          }, [workspaceSession])
          if (!notice || notice.workspaceSession !== workspaceSession) return null
          return h(ServiceAlert, { ...notice, key: workspaceSession, t })
        }

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: namespace, order: 15, locale: namespace,
          inject: sessionId => ({ workspaceSession: sessionId }),
        }, ServiceNotice))
      },
    }
  },
})
