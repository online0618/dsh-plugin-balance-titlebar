// Local release preflight. No network, no writes: validates the public package
// shape, display resources, screenshots and accidental private-data markers.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (relative) => fs.readFileSync(path.join(root, relative))
const exists = (relative) => fs.existsSync(path.join(root, relative))
const json = (relative) => JSON.parse(read(relative).toString('utf8'))

function pngSize(buffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  assert.ok(buffer.subarray(0, 8).equals(signature), 'PNG signature missing')
  assert.equal(buffer.toString('ascii', 12, 16), 'IHDR', 'PNG IHDR missing')
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

const pkg = json('package.json')
assert.equal(pkg.name, 'dsh-plugin-balance-titlebar')
assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
assert.equal(pkg.private, undefined, 'public package must not set private: true')
assert.equal(pkg.license, 'MIT')
assert.equal(pkg.author, 'online0618')
assert.equal(pkg.repository.url, 'git+https://github.com/online0618/dsh-plugin-balance-titlebar.git')
assert.equal(pkg.homepage, 'https://github.com/online0618/dsh-plugin-balance-titlebar#readme')
assert.equal(pkg.bugs.url, 'https://github.com/online0618/dsh-plugin-balance-titlebar/issues')
assert.ok(pkg.keywords.includes('dsh-plugin'))
assert.equal(pkg.type, 'module')
assert.equal(pkg.engines.dsh, '^0.3.0-rc.2')
assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
assert.equal(pkg.dsh.client.platform, 'web')
assert.equal(pkg.dependencies, undefined)
for (const banned of ['preinstall', 'install', 'postinstall', 'prepare', 'prepack', 'postpack']) {
  assert.equal(pkg.scripts?.[banned], undefined, 'unexpected lifecycle script: ' + banned)
}

// Runtime entry points named by the manifest all exist.
assert.ok(exists(pkg.main), 'missing main: ' + pkg.main)
for (const [key, target] of Object.entries(pkg.exports)) {
  if (key === './icon') assert.equal(target, './icon.svg')
  else if (key === './locale/*.json') assert.equal(target, './locale/*.json')
  else assert.ok(exists(target), 'missing export target ' + key + ': ' + target)
}
for (const file of ['cordis.patch.yml', 'LICENSE', 'README.md', 'SECURITY.md', 'CHANGELOG.md', 'screenshots.json']) {
  assert.ok(exists(file), 'missing public file: ' + file)
}
assert.match(read('cordis.patch.yml').toString('utf8'), /name:\s*dsh-plugin-balance-titlebar/)

// DSH display metadata: title and description must exist in user and English locales.
for (const locale of ['en', 'zh']) {
  const meta = json('locale/' + locale + '.json').meta
  assert.ok(meta && typeof meta.title === 'string' && meta.title.trim().length > 0, 'missing title: ' + locale)
  assert.ok(typeof meta.description === 'string' && meta.description.trim().length > 0, 'missing description: ' + locale)
  assert.equal(meta.detail, undefined, 'no single-image detail doc is declared')
}

const svg = read('icon.svg').toString('utf8')
assert.match(svg, /^<svg[^>]*width="36"[^>]*height="36"[^>]*viewBox="0 0 36 36"/)
assert.ok(read('icon.svg').length < 256 * 1024)
assert.equal((svg.match(/<script\b/gi) || []).length, 0)
assert.equal((svg.match(/\son\w+=/gi) || []).length, 0)

// Raster assets used by the storefront / README.
const icon180 = pngSize(read('assets/icon-180.png'))
assert.deepEqual(icon180, { width: 180, height: 180 })
assert.ok(read('assets/icon-180.png').length < 256 * 1024)
const declaredScreenshots = json('screenshots.json')
assert.ok(Array.isArray(declaredScreenshots) && declaredScreenshots.length >= 1 && declaredScreenshots.length <= 8)
assert.equal(new Set(declaredScreenshots).size, declaredScreenshots.length)
for (const shot of declaredScreenshots) {
  assert.ok(typeof shot === 'string' && !shot.startsWith('/') && !shot.split('/').includes('..'), 'bad screenshot path: ' + shot)
  assert.ok(exists(shot), 'missing screenshot: ' + shot)
  const size = pngSize(read(shot))
  assert.ok(size.width > 200 && size.height > 40)
  assert.ok(read(shot).length < 5 * 1024 * 1024)
}
assert.deepEqual(declaredScreenshots, ['assets/screenshot-titlebar.png', 'assets/screenshot-expanded.png'])
const titlebarPng = pngSize(read('assets/screenshot-titlebar.png'))
assert.deepEqual(titlebarPng, { width: 1638, height: 58 })
const expandedPng = pngSize(read('assets/screenshot-expanded.png'))
assert.deepEqual(expandedPng, { width: 520, height: 502 })

// Public files must not contain this machine's absolute paths or obvious tokens.
const textExt = new Set(['.md', '.json', '.js', '.mjs', '.yml', '.yaml', '.svg', '.txt'])
function walk(dir, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules', 'submission', 'assets'].includes(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, found)
    else if (textExt.has(path.extname(entry.name)) && entry.name !== 'check-release.mjs') found.push(full)
  }
  return found
}
for (const file of walk(root)) {
  const text = fs.readFileSync(file, 'utf8')
  const relative = path.relative(root, file).replaceAll('\\', '/')
  assert.equal(/[A-Za-z]:[\\/](?:Users|dsh)[\\/]/i.test(text), false, 'local absolute path leaked in ' + relative)
  assert.equal(/\bsk-[A-Za-z0-9]{20,}\b/.test(text), false, 'possible API key pattern in ' + relative)
}

console.log('Release checks passed: manifest, exports, locales, icon, PNG screenshots, privacy scan.')
console.log('Public package:', pkg.name + '@' + pkg.version + ' · DSH ' + pkg.engines.dsh)
