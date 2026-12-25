// BerryUIKI API — static consistency check (Node 20+, built-ins only).
//
//   node scripts/check.mjs
//
// Verifies, without any dependencies:
//   1. every .js/.mjs file parses (node --check);
//   2. HTML pages exist and every local script/stylesheet/image reference resolves;
//   3. CSS url(...) references resolve and no stylesheet pulls a remote resource;
//   4. the en and zh dictionaries have identical keys and matching {placeholders};
//   5. every i18n key referenced by markup or code exists in both dictionaries;
//   6. required entry files and documentation are present.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, '..');

const problems = [];
const notes = [];
const fail = (message) => problems.push(message);
const rel = (file) => path.relative(rootDir, file).split(path.sep).join('/');

const SKIP_DIRS = new Set(['.git', 'node_modules', '.local', 'dist']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(path.join(dir, entry.name), out);
    } else if (entry.isFile()) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

const files = walk(rootDir);
const byExt = (ext) => files.filter((file) => file.endsWith(ext));
const jsFiles = files.filter((file) => file.endsWith('.js') || file.endsWith('.mjs'));
const htmlFiles = byExt('.html');
const cssFiles = byExt('.css');

/* 1. JS syntax ------------------------------------------------------------- */
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    const detail = String(result.stderr || result.stdout || '').trim().split('\n').slice(0, 6).join('\n    ');
    fail(`JS syntax error in ${rel(file)}\n    ${detail}`);
  }
}

/* 2. HTML references ------------------------------------------------------- */
const PAGE_FOR_PATH = (urlPath) => {
  const clean = urlPath.split('#')[0].split('?')[0];
  if (!clean.startsWith('/')) return null;
  if (clean === '/') return 'index.html';
  if (clean.endsWith('/')) return clean.slice(1) + 'index.html';
  return clean.slice(1);
};

function checkRef(fromFile, ref, attribute) {
  if (!ref) return;
  if (/^(https?:)?\/\//i.test(ref)) {
    if (attribute !== 'a') fail(`${rel(fromFile)}: external ${attribute} reference "${ref}" (assets must be local)`);
    return;
  }
  if (ref.startsWith('#') || ref.startsWith('data:') || ref.startsWith('mailto:') || ref.startsWith('tel:')) return;
  if (attribute === 'a' && !ref.startsWith('/')) return; // in-page or relative links are handled elsewhere
  const target = PAGE_FOR_PATH(ref);
  if (!target) return;
  const resolved = path.join(rootDir, target);
  if (!fs.existsSync(resolved)) fail(`${rel(fromFile)}: ${attribute}="${ref}" does not resolve to a file`);
}

for (const file of htmlFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const tagPattern = /<(script|link|img|a|source)\b([^>]*)>/gi;
  let match;
  while ((match = tagPattern.exec(content))) {
    const tag = match[1].toLowerCase();
    const attrs = match[2];
    const relMatch = /\brel="([^"]*)"/i.exec(attrs);
    const relValue = relMatch ? relMatch[1] : '';
    const attrPattern = /\b(href|src)\s*=\s*"([^"]*)"/gi;
    let attr;
    while ((attr = attrPattern.exec(attrs))) {
      // A canonical/alternate <link> points at the production origin by design.
      if (tag === 'link' && /^(canonical|alternate)$/i.test(relValue)) continue;
      checkRef(file, attr[2].trim(), tag === 'a' ? 'a' : tag);
    }
  }
  const moduleImports = [...content.matchAll(/<script\b[^>]*type="module"[^>]*src="([^"]+)"/gi)].map((m) => m[1]);
  for (const ref of moduleImports) {
    if (!fs.existsSync(path.join(rootDir, PAGE_FOR_PATH(ref) || ''))) fail(`${rel(file)}: module script "${ref}" missing`);
  }
}

/* 3. CSS references -------------------------------------------------------- */
for (const file of cssFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const base = path.dirname(file);
  for (const match of content.matchAll(/url\(\s*['"]?([^'")]+?)['"]?\s*\)/gi)) {
    const ref = match[1].trim();
    if (ref.startsWith('data:') || ref.startsWith('#')) continue;
    if (/^(https?:)?\/\//i.test(ref)) {
      fail(`${rel(file)}: remote url(${ref}) in stylesheet`);
      continue;
    }
    const resolved = ref.startsWith('/') ? path.join(rootDir, ref.slice(1)) : path.resolve(base, ref.split('#')[0].split('?')[0]);
    if (!fs.existsSync(resolved)) fail(`${rel(file)}: url(${ref}) does not resolve to a file`);
  }
  for (const match of content.matchAll(/@import\s+(?:url\()?\s*['"]?([^'");]+)['"]?\s*\)?/gi)) {
    const ref = match[1].trim();
    if (/^(https?:)?\/\//i.test(ref) || ref.startsWith('/')) fail(`${rel(file)}: @import "${ref}" is not allowed`);
  }
}

/* 4. Dictionaries ---------------------------------------------------------- */
async function loadDict(name) {
  const file = path.join(rootDir, 'assets', name);
  if (!fs.existsSync(file)) {
    fail(`missing dictionary ${name}`);
    return {};
  }
  const mod = await import(pathToFileURL(file).href + `?t=${Date.now()}`);
  const dict = mod.default;
  if (!dict || typeof dict !== 'object') {
    fail(`${name} does not default-export an object`);
    return {};
  }
  return dict;
}

const EN = await loadDict('i18n-en.js');
const ZH = await loadDict('i18n-zh.js');
const enKeys = new Set(Object.keys(EN));
const zhKeys = new Set(Object.keys(ZH));

for (const key of enKeys) if (!zhKeys.has(key)) fail(`i18n: "${key}" is in en but missing from zh`);
for (const key of zhKeys) if (!enKeys.has(key)) fail(`i18n: "${key}" is in zh but missing from en`);
for (const key of enKeys) {
  if (!zhKeys.has(key)) continue;
  if (typeof EN[key] !== 'string' || typeof ZH[key] !== 'string') {
    fail(`i18n: "${key}" must be a string in both dictionaries`);
    continue;
  }
  if (!EN[key].trim()) fail(`i18n: "${key}" is empty in en`);
  if (!ZH[key].trim()) fail(`i18n: "${key}" is empty in zh`);
  const vars = (value) => [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  if (vars(EN[key]) !== vars(ZH[key])) {
    fail(`i18n: "${key}" placeholders differ (en: {${vars(EN[key])}} vs zh: {${vars(ZH[key])}})`);
    continue;
  }
  const enTags = (EN[key].match(/<\/?[a-z][^>]*>/gi) || []).length;
  const zhTags = (ZH[key].match(/<\/?[a-z][^>]*>/gi) || []).length;
  if (enTags !== zhTags && (enTags === 0 || zhTags === 0)) {
    fail(`i18n: "${key}" has markup in only one language`);
  }
}

/* 5. Used i18n keys -------------------------------------------------------- */
const used = new Map(); // key -> Set(source)
const use = (key, file) => {
  if (!used.has(key)) used.set(key, new Set());
  used.get(key).add(rel(file));
};

const KEY_LIKE = /^(?:common|home|plaza|auth|nav|console|overview|keys|usage|billing|connect|account|admin|adminNav|adminOverview|adminAccounts|adminChannels|adminCodes|adminDeposits|adminLogs|adminAudit|adminSettings|err)\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;

function scanText(file, content, { isHtml }) {
  // t('key') / t("key") calls
  for (const match of content.matchAll(/(?<![\w$.])t\(\s*(['"])([A-Za-z0-9_.-]+)\1\s*[,)]/g)) {
    use(match[2], file);
  }
  if (isHtml) {
    for (const match of content.matchAll(/\bdata-i18n="([^"]+)"/g)) use(match[1], file);
    for (const match of content.matchAll(/\bdata-i18n-title="([^"]+)"/g)) use(match[1], file);
    for (const match of content.matchAll(/\bdata-i18n-attr="([^"]+)"/g)) {
      for (const pair of match[1].split(';')) {
        const key = pair.split(':')[1];
        if (key) use(key.trim(), file);
      }
    }
  }
  // Any other literal that looks like a dictionary key (catches keys passed
  // around as variables, e.g. label arrays and status maps).
  for (const match of content.matchAll(/(['"`])([a-zA-Z][A-Za-z0-9_.-]*\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)\1(?!\s*\+)/g)) {
    if (KEY_LIKE.test(match[2])) use(match[2], file);
  }
}

for (const file of [...jsFiles, ...htmlFiles]) {
  if (/i18n-(en|zh)\.js$/.test(file)) continue;
  if (rel(file).startsWith('scripts/')) continue; // dev tooling is not UI
  const content = fs.readFileSync(file, 'utf8');
  scanText(file, content, { isHtml: file.endsWith('.html') });
}

for (const [key, sources] of used) {
  if (!enKeys.has(key)) fail(`i18n: key "${key}" used in ${[...sources].join(', ')} is missing from en`);
  if (!zhKeys.has(key)) fail(`i18n: key "${key}" used in ${[...sources].join(', ')} is missing from zh`);
}

// Keys defined but never referenced are reported as a note, not an error:
// some are referenced dynamically (err.* codes from the API, plaza.tag.*).
const cited = new Set();
for (const [key, sources] of used) cited.add(key);
const unused = [...enKeys].filter((key) => !cited.has(key) && !key.startsWith('plaza.tag.') && !key.startsWith('err.'));
if (unused.length) notes.push(`i18n keys not found by the static scan (${unused.length}): ${unused.slice(0, 20).join(', ')}${unused.length > 20 ? ', …' : ''}`);

// Dynamic families built by concatenation: every prefix must have at least
// the enumerated variants in both dictionaries.
const DYNAMIC_FAMILIES = [
  { prefix: 'billing.kind', variants: ['Manual', 'Redeem', 'Adjust', 'Crypto'] },
  { prefix: 'billing.depositStatus', variants: ['Pending', 'Credited', 'Underpaid', 'Failed', 'Expired'] },
  { prefix: 'adminDeposits.status', variants: ['Pending', 'Credited', 'Underpaid', 'Failed', 'Expired'] },
  { prefix: 'adminDeposits.stats', variants: ['Credited', 'Pending', 'Underpaid', 'Failed'] },
  { prefix: 'plaza.tag.', variants: ['reasoning', 'vision', 'tools', 'longContext', 'coding', 'fast', 'lightweight'] }
];
for (const family of DYNAMIC_FAMILIES) {
  for (const variant of family.variants) {
    const key = family.prefix + variant;
    if (!enKeys.has(key)) fail(`i18n: dynamic key "${key}" is missing from en`);
    if (!zhKeys.has(key)) fail(`i18n: dynamic key "${key}" is missing from zh`);
  }
}

/* 6. Required files -------------------------------------------------------- */
const REQUIRED = [
  'index.html',
  'console/index.html',
  'admin/index.html',
  'assets/base.css',
  'assets/console.css',
  'assets/home.css',
  'assets/plaza.css',
  'assets/theme.js',
  'assets/api.js',
  'assets/i18n.js',
  'assets/i18n-en.js',
  'assets/i18n-zh.js',
  'assets/fonts/PressStart2P.woff2',
  'assets/brand/favicon.svg',
  'package.json',
  'scripts/dev.mjs',
  'scripts/check.mjs',
  'README.md',
  'AGENTS.md',
  'CLAUDE.md',
  'docs/API.md',
  'docs/DEPLOY.md'
];
for (const item of REQUIRED) {
  if (!fs.existsSync(path.join(rootDir, item))) fail(`required file missing: ${item}`);
}

// package.json sanity
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  if (pkg.type !== 'module') fail('package.json: "type" must be "module"');
  if (pkg.scripts?.dev !== 'node scripts/dev.mjs') fail('package.json: scripts.dev must be "node scripts/dev.mjs"');
  if (pkg.scripts?.check !== 'node scripts/check.mjs') fail('package.json: scripts.check must be "node scripts/check.mjs"');
  if (pkg.dependencies && Object.keys(pkg.dependencies).length) fail('package.json: dependencies are not allowed (zero-dependency project)');
  if (pkg.devDependencies && Object.keys(pkg.devDependencies).length) fail('package.json: devDependencies are not allowed (zero-dependency project)');
} catch (error) {
  fail('package.json is not valid JSON: ' + error.message);
}

/* Report ------------------------------------------------------------------- */
console.log('BerryUIKI API — static check');
console.log(`  JS syntax         ${jsFiles.length} files checked`);
console.log(`  HTML pages        ${htmlFiles.length} pages checked`);
console.log(`  CSS stylesheets   ${cssFiles.length} files checked`);
console.log(`  i18n keys         ${enKeys.size} en / ${zhKeys.size} zh, ${used.size} referenced`);
if (notes.length) {
  console.log('');
  for (const note of notes) console.log('  note: ' + note);
}
if (problems.length) {
  console.log('');
  console.log(`FAILED — ${problems.length} problem${problems.length === 1 ? '' : 's'}:`);
  for (const problem of problems) console.log('  - ' + problem);
  process.exit(1);
}
console.log('');
console.log('All checks passed.');
