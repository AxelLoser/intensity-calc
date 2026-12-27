import { execFileSync, spawnSync } from 'node:child_process';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function getChangedFiles() {
  try {
    const out = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' });
    return out
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.slice(3).trim().replace(/^"|"$/g, '').replace(/\\/g, '/'));
  } catch {
    return [];
  }
}

function runCommand(cmd, args) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const result = process.platform === 'win32'
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', cmd, ...args], { stdio: 'inherit' })
    : spawnSync(cmd, args, { stdio: 'inherit' });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const forceAll = process.argv.includes('--all');
const changed = forceAll ? [] : getChangedFiles();

if (forceAll || changed.length === 0) {
  console.log('Running full unit + E2E test suite.');
  runCommand(npmCmd, ['run', 'test:unit']);
  runCommand(npmCmd, ['run', 'test:e2e']);
  process.exit(0);
}

const changedE2eSpecs = changed.filter((f) => /^tests\/e2e\/.*\.spec\.mjs$/.test(f));
const needsUnit = changed.some(
  (f) =>
    f.startsWith('js/') ||
    f.startsWith('tests/unit/') ||
    f === 'package.json' ||
    f === 'sql/schema.sql',
);
const needsFullE2e = changed.some(
  (f) =>
    f.startsWith('api/') ||
    f.startsWith('js/') ||
    f.startsWith('css/') ||
    f === 'index.html' ||
    f === 'sw.js' ||
    f === 'manifest.json' ||
    f === 'sql/schema.sql' ||
    f === 'docker-compose.yml' ||
    f === 'playwright.config.mjs' ||
    f === 'tests/e2e/helpers.mjs',
);

if (!needsUnit && !needsFullE2e && changedE2eSpecs.length === 0) {
  console.log('No code/test changes detected for selective run; running fast unit tests.');
  runCommand(npmCmd, ['run', 'test:unit']);
  process.exit(0);
}

if (needsUnit) {
  runCommand(npmCmd, ['run', 'test:unit']);
}

if (needsFullE2e) {
  runCommand(npmCmd, ['run', 'test:e2e']);
} else if (changedE2eSpecs.length > 0) {
  runCommand(npxCmd, ['playwright', 'test', ...changedE2eSpecs]);
}
