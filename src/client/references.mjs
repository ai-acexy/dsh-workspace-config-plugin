const source = 'workspace-mcp'
export function reference(sessionId, value) {
  return { source, ref: JSON.stringify([sessionId, value]), label: value, clipboardText: '@mcp:' + value }
}

export function registerReferences(ctx, namespace) {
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
    if (!result.ok || !result.value || signal.aborted || session.getSnapshot().openState !== 'open' ||
        ctx.sessions.binding(sessionId)?.session !== session ||
        generation !== ctx.connection.generation.getSnapshot()) return
    return { workspaceSession: sessionId, ...result.value }
  }
  function parseReference(ref) {
    let pair
    try {
      pair = JSON.parse(ref)
    } catch {
      throw new Error(translate('unavailable'))
    }
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || !pair[0] ||
        typeof pair[1] !== 'string' || !/^[\w-]{1,32}(?:\/[\w.-]+)?$/.test(pair[1])) {
      throw new Error(translate('unavailable'))
    }
    return pair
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
      clipboardText: ref => '@mcp:' + parseReference(ref)[1],
      async serialize(ref, signal) {
        const [sessionId, value] = parseReference(ref)
        const [name, tool] = value.split('/')
        const report = await catalog(sessionId, signal).catch(() => undefined)
        signal.throwIfAborted()
        if (!report?.services.some(item => item.name === name && item.state === 'ready' &&
            (!tool || item.tools.includes(tool)))) throw new Error(translate('unavailable'))
        return '[Use workspace MCP ' + name + ': mcp__' + name + '__' + (tool || '*') + ']'
      },
    },
  }))
  return { catalog, duration, toolCount }
}
