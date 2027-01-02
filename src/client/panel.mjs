import { createControls } from './controls.mjs'
import { reference, registerReferences } from './references.mjs'
import { dock, styles, tones } from './styles.mjs'

const retryable = new Set(['failed', 'timeout', 'disconnected'])
const reviewChoices = ['later', 'once', 'always']

export function registerPanel(ctx, React, namespace, themes) {
  const h = React.createElement
  const { dot, Hint, icon, IconButton, spinner } = createControls(React)
  const { catalog, duration, toolCount } = registerReferences(ctx, namespace)
  const listeners = new Set()
  const refresh = () => { for (const listener of listeners) listener() }
  ctx.remote.$on('commands/change', refresh)
  ctx.effect(() => ctx.connection.generation.subscribe(refresh))

  function Decoration({ theme, locale, hero, composer }) {
    const ref = React.useRef(null)
    React.useLayoutEffect(() => themes.mount(composer?.host ?? ref.current, theme, locale, hero, composer),
      [theme.id, theme.endsAt, locale, hero, composer])
    if (composer) return null
    return h('span', { ref, 'data-workspace-theme': theme.id,
      style: { position: 'absolute', pointerEvents: 'none' } })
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
    async function operate(event, action, target) {
      if (action === 'disable' ? !canPause : busy) return
      // A keyboard action can remove its own button. Move before dispatch, never after an async response.
      if (event.detail === 0 && (reviewChoices.includes(action) || action === 'retry')) {
        event.currentTarget.closest('.dsh-workspace-mcp')?.querySelector('.summary')?.focus({ preventScroll: true })
      }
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
        onClick: event => operate(event, 'retry', name),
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
        h('div', { className: 'line choices' }, reviewChoices.map(choice => {
          const hint = choice === 'always' ? t('remember') : choice === 'once' ? t('onceHint') : undefined
          const button = h('button', { key: choice, type: 'button', className: 'action ' + choice,
            disabled: busy, 'aria-description': hint, onClick: event => operate(event, choice) }, t(choice))
          return hint ? h(Hint, { key: choice, activeHint, label: hint }, button) : button
        })))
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
      onClick: event => operate(event, action),
    }, t(action))
    const hasServers = !paused && services.length > 0
    const decorate = theme && themes.has(theme.id)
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
    const [overlay, setOverlay] = React.useState()
    const value = React.useMemo(() => ({ hero, confirmed, confirm, overlay, setOverlay }), [hero, confirmed, overlay])
    return h(WorkspaceMatch.Provider, { value }, children)
  }
  // The same session can appear in multiple frames. Pair the dock only with its own input.
  function InputOverlay({ workspaceSession }) {
    const ref = React.useRef(null)
    const setOverlay = React.useContext(WorkspaceMatch)?.setOverlay
    React.useLayoutEffect(() => {
      if (!setOverlay || !ref.current) return
      const overlay = {
        session: workspaceSession, host: ref.current,
        state() {
          const binding = ctx.sessions.binding(workspaceSession)
          return binding && ctx.conversation.input.for(binding.ctx).state
        },
      }
      setOverlay(overlay)
      return () => setOverlay(current => current === overlay ? undefined : current)
    }, [setOverlay, workspaceSession])
    return h('span', { ref, hidden: true })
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
    const composer = match?.overlay
    return h(React.Fragment, { key: workspaceSession },
      warnings.length > 0 && h('div', { role: 'status', style: { ...dock, fontSize: 13 } },
        warnings.map(text => h('div', { key: text }, text))),
      composer?.session === workspaceSession && notice.theme && themes.has(notice.theme.id) &&
        h(Decoration, { theme: notice.theme, locale: ctx.locale.getLocale().active, composer }),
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
  ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
    name: 'conversation.input.overlay', id: namespace,
    inject: sessionId => ({ workspaceSession: sessionId }),
  }, InputOverlay))
}
