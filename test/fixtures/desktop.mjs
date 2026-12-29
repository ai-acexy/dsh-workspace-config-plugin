import { realpathSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { INSTALL_ANCHOR, runProfile } from '@deepseek-ai/dsh/profile-boot'
import { initProfile, loadProfileDirectory, resolveProfileDir } from '@deepseek-ai/dsh-app-boot'
import { createLaunchEnvironmentSnapshot } from '@deepseek-ai/dsh-launch-environment'
import { PROFILE_TEMPLATES } from '@deepseek-ai/dsh-official-bundles'

// Exercise Desktop's shared Host layers without Electron or the app-only desktop-host bundle.
const cache = fileURLToPath(new URL('../../.cache', import.meta.url))
const root = process.cwd()
const home = join(root, 'home/.dsh')
const dir = resolveProfileDir('desktop')
if (dirname(root) !== cache || !/^workspace-proof-[a-zA-Z0-9]+$/.test(basename(root)) ||
    realpathSync(join(root, 'home')) !== join(root, 'home') || dir !== join(home, 'profiles/desktop')) {
  throw new Error('Expected an isolated desktop test directory')
}
if (process.argv[2] === '--init') {
  initProfile(dir, PROFILE_TEMPLATES.web.bundles)
} else {
  if (realpathSync(dir) !== dir) throw new Error('Expected a local desktop profile')
  const profile = loadProfileDirectory('dsh', dir, INSTALL_ANCHOR)
  if (profile.skippedBundles.length) throw new Error('Desktop fixture bundle unavailable')
  await runProfile({
    profile: 'desktop',
    resolvedProfile: { profile, installAnchor: INSTALL_ANCHOR },
    environment: createLaunchEnvironmentSnapshot([
      { source: 'process', values: { DSH_HOME: home, DSH_TELEMETRY_DISABLED: '1' } },
    ]),
    patchFiles: [],
    args: ['--no-open', '--host', '127.0.0.1', '--port', '34782'],
  })
}
