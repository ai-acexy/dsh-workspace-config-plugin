// DSH loads one classic browser script. Inline only explicitly registered, local renderers.
import { readFileSync, writeFileSync } from 'node:fs'
import { campaigns, schedule } from '../../dist/them/index.js'
import { clientThemes } from './lifecycle.mjs'

const themes = schedule(campaigns)
if (themes.length !== campaigns.length) throw new Error('Invalid or duplicate workspace theme')

export async function renderer(id) {
  if (!themes.some(theme => theme.id === id)) throw new Error('Unknown theme')
  const root = new URL('./' + id + '/', import.meta.url)
  const { mount, createScenes } = await import(new URL('client.mjs', root))
  const artwork = readFileSync(new URL('art.html', root), 'utf8')
  const scenes = createScenes ? ', (' + createScenes.toString() + ')()' : ''
  return '(host, locale, options) => (' + mount.toString() + ')(host, locale, ' + JSON.stringify(artwork) + ', options' + scenes + ')'
}

export async function bundle() {
  const source = readFileSync(new URL('../../client.js', import.meta.url), 'utf8')
  const marker = '/* Workspace themes */ {}'
  if (source.split(marker).length !== 2) throw new Error('Expected one workspace theme registry')
  const entries = await Promise.all(themes.map(async ({ id }) => JSON.stringify(id) + ': ' + await renderer(id)))
  return source.replace(marker, () => '(' + clientThemes.toString() + ')({\n' + entries.join(',\n') + '\n})')
}

if (import.meta.main) {
  writeFileSync(new URL('../../dist/client.js', import.meta.url), await bundle())
}
