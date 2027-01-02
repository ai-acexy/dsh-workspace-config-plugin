// Embedded once in the browser bundle. The Host owns selection, and the local
// deadline also removes decorations while the connection is recovering.
export function clientThemes(renderers) {
  return {
    has(id) {
      return Object.hasOwn(renderers, id)
    },
    mount(host, theme, locale, hero, composer) {
      const doc = host.ownerDocument
      const page = doc.defaultView
      let view, timer
      let disposed = false

      function dispose() {
        // Expiry, a new panel response and React cleanup can arrive in any order.
        if (disposed) return
        disposed = true
        clearTimeout(timer)
        doc.removeEventListener('visibilitychange', check)
        page.removeEventListener('focus', check)
        try {
          view?.dispose()
        } catch {
          // A broken renderer must never take down the MCP controls.
        }
        host.shadowRoot?.replaceChildren()
      }

      function check() {
        if (disposed) return
        clearTimeout(timer)
        const remaining = theme.endsAt - Date.now()
        if (!(remaining > 0)) return dispose()
        timer = setTimeout(check, Math.min(remaining, 2_147_483_647))
      }

      if (!this.has(theme.id) || !(theme.endsAt > Date.now())) return
      try {
        view = renderers[theme.id](host, locale, { hero, composer })
        doc.addEventListener('visibilitychange', check)
        page.addEventListener('focus', check)
        check()
      } catch {
        dispose()
      }
      return dispose
    },
  }
}
