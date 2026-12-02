// Copies what the Windows 7 app bundles: the static Next.js build (run `npm run build`
// in the repository root first) and the shared SQLite backup module.
const fs = require('fs');
const path = require('path');

const here = __dirname;
const root = path.resolve(here, '..', '..');
const nextDir = path.join(root, '.next');
const buildDir = path.join(here, 'app');
const sharedDir = path.join(here, 'shared');

if (!fs.existsSync(path.join(nextDir, 'BUILD_ID'))) {
  console.error('No Next.js build found. Run `npm run build` in the repository root first.');
  process.exit(1);
}

function copyHtml(from, to) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'api') copyHtml(source, path.join(to, entry.name));
    } else if (entry.name.endsWith('.html')) {
      fs.mkdirSync(to, { recursive: true });
      fs.copyFileSync(source, path.join(to, entry.name));
    }
  }
}

fs.rmSync(buildDir, { recursive: true, force: true });
copyHtml(path.join(nextDir, 'server', 'pages'), path.join(buildDir, 'pages'));
fs.cpSync(path.join(nextDir, 'static'), path.join(buildDir, '_next', 'static'), { recursive: true });
fs.cpSync(path.join(root, 'public'), path.join(buildDir, 'public'), { recursive: true });
fs.copyFileSync(path.join(nextDir, 'routes-manifest.json'), path.join(buildDir, 'routes-manifest.json'));
fs.copyFileSync(path.join(nextDir, 'BUILD_ID'), path.join(buildDir, 'BUILD_ID'));

fs.rmSync(sharedDir, { recursive: true, force: true });
fs.mkdirSync(sharedDir, { recursive: true });
fs.copyFileSync(path.join(here, '..', 'database', 'firestore-backup.js'), path.join(sharedDir, 'firestore-backup.js'));

console.log('Windows 7 app files are ready.');
