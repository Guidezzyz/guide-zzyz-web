import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const backendDir = path.join(root, 'zzyz-web-backend-golang');
const jwtSecret = process.env.ADMIN_JWT_SECRET || randomBytes(32).toString('hex');
const registrationKey = process.env.ADMIN_REGISTRATION_KEY || randomBytes(32).toString('hex');

if (Buffer.byteLength(jwtSecret) < 32) {
  throw new Error('ADMIN_JWT_SECRET must contain at least 32 characters.');
}

const backend = spawn('go', ['run', '.'], {
  cwd: backendDir,
  env: {
    ...process.env,
    ADMIN_JWT_SECRET: jwtSecret,
    ADMIN_REGISTRATION_KEY: registrationKey,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || 'http://localhost:3000',
  },
  stdio: 'inherit',
});

const frontend = spawn(
  process.execPath,
  [
    path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
    '--host',
    '0.0.0.0',
    '--port',
    '3000',
    '--strictPort',
  ],
  { cwd: root, env: process.env, stdio: 'inherit' },
);

const children = [
  ['backend', backend],
  ['frontend', frontend],
];
let stopping = false;

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;

  for (const [, child] of children) {
    if (child.exitCode === null) child.kill();
  }
}

for (const [name, child] of children) {
  child.on('error', (error) => {
    console.error(`Could not start ${name}: ${error.message}`);
    stop(1);
  });
  child.on('exit', (code, signal) => {
    if (!stopping) {
      console.error(`${name} stopped${signal ? ` (${signal})` : ` with exit code ${code}`}.`);
      stop(code || 1);
    }
  });
}

process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));

console.log('Starting frontend and Go API. Open http://localhost:3000');
console.log(`First-admin registration key: ${registrationKey}`);
