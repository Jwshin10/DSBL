// Writes src/licences.json: the licences of every package that ends up in the app, shown under
// Settings, Licences. Run `npm run licences` after adding or removing a package.
import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim();

const out = mkdtempSync(join(tmpdir(), 'linger-licences-'));
let sources;
try {
  execSync(`npx expo export --platform ios --source-maps external --output-dir "${out}"`, { stdio: 'inherit' });
  const folder = join(out, '_expo/static/js/ios');
  sources = JSON.parse(read(join(folder, readdirSync(folder).find((name) => name.endsWith('.map'))))).sources;
} finally {
  rmSync(out, { recursive: true, force: true });
}

// What the app asks for by name, and everything the bundle was really made from.
const folders = new Set(Object.keys(JSON.parse(read('package.json')).dependencies).map((name) => `node_modules/${name}`));
for (const source of sources) {
  const found = source.replaceAll('\\', '/').match(/node_modules\/(?:.*node_modules\/)?(?:@[^/]+\/)?[^/]+/);
  if (found) folders.add(found[0]);
}

// Packages that come without a copy of the licence of the project they are part of.
const partOf = (name) =>
  name.startsWith('@react-native/') ? 'react-native' : name.startsWith('expo') || name.startsWith('@expo/') ? 'expo' : null;

const byText = new Map();
for (const folder of folders) {
  const { name, license, author } = JSON.parse(read(join(folder, 'package.json')));
  let files = readdirSync(folder).filter((file) => /^(licen[cs]e|notice)/i.test(file)).map((file) => join(folder, file));
  const parent = partOf(name);
  if (!files.length && parent) files = [`node_modules/${parent}/LICENSE`].filter(existsSync);
  const by = typeof author === 'string' ? author.replace(/\s*[<(].*/, '') : author?.name;
  const text = files.length ? files.map(read).join('\n\n') : [`Licence: ${license}`, by && `By ${by}`].filter(Boolean).join('\n');
  if (!files.length) console.warn(`No licence file: ${name} (${license})`);
  byText.set(text, [...(byText.get(text) ?? []), name]);
}
const list = [...byText].map(([text, names]) => ({ names: [...new Set(names)].sort(), text }))
  .sort((a, b) => (a.names[0] < b.names[0] ? -1 : 1));
writeFileSync('src/licences.json', `${JSON.stringify(list, null, 2)}\n`);
console.log(`${folders.size} packages, ${list.length} licences`);
