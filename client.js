import { messages } from './src/client/locales.mjs'
import { registerPanel } from './src/client/panel.mjs'
import { clientThemes } from './src/themes/lifecycle.mjs'

const namespace = 'workspace-config'

export function register(loader, renderers) {
  loader.load({
    id: '@acexy/dsh-workspace-config-plugin',
    factory(requireModule) {
      const React = requireModule('react')
      const themes = clientThemes(renderers)
      return {
        inject: ['slots', 'locale', 'sessions', 'remote', 'inputTriggers', 'conversation', 'connection'],
        apply(ctx) {
          ctx.effect(() => ctx.locale.register(namespace, messages))
          registerPanel(ctx, React, namespace, themes)
        },
      }
    },
  })
}
