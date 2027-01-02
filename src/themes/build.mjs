import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { campaigns, schedule } from '../../dist/themes/index.js'

const themes = schedule(campaigns)
if (themes.length !== campaigns.length) throw new Error('Invalid or duplicate workspace theme')

// Both the DSH entry and the offline reviewer use the same renderer and artwork.
async function compile(entries, preview = false) {
  const imports = []
  const renderers = entries.map(({ id }, index) => {
    const path = './src/themes/' + id
    imports.push(`import { mount as mount${index} } from '${path}/client.mjs'`,
      `import artwork${index} from '${path}/art.html'`)
    const render = `(host, locale, options) => mount${index}(host, locale, artwork${index}, options)`
    return preview ? render : `'${id}': ${render}`
  })
  const entry = preview ? `export default ${renderers[0]}` :
    `import { register } from './client.js'\nregister(window.__ModuleLoader__, {\n${renderers.join(',\n')}\n})`
  const { outputFiles } = await build({
    stdin: { contents: [...imports, entry].join('\n'), resolveDir: fileURLToPath(new URL('../../', import.meta.url)) },
    bundle: true, write: false, format: 'iife', platform: 'browser', target: 'es2022',
    loader: { '.html': 'text' }, charset: 'utf8', legalComments: 'none',
    globalName: preview ? 'preview' : undefined,
  })
  return outputFiles[0].text
}

export async function renderer(id) {
  const theme = themes.find(theme => theme.id === id)
  if (!theme) throw new Error('Unknown theme')
  return `(() => {\n${await compile([theme], true)}return preview.default\n})()`
}

export function bundle() {
  return compile(themes)
}

if (import.meta.main) {
  writeFileSync(new URL('../../dist/client.js', import.meta.url), await bundle())
}
