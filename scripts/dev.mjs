import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWindows = process.platform === 'win32';

const services = [
  { name: 'ml-service', color: '\x1b[33m', dir: path.join(rootDir, 'ml-service') },
  { name: 'backend', color: '\x1b[36m', dir: path.join(rootDir, 'backend') },
  { name: 'frontend', color: '\x1b[35m', dir: path.join(rootDir, 'frontend') },
];

const RESET = '\x1b[0m';
const children = [];
let shuttingDown = false;

function prefixLines(stream, label, color, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${color}[${label}]${RESET} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`${color}[${label}]${RESET} ${buffer}\n`);
    }
  });
}

function killChildTree(child) {
  if (!child.pid) return;
  if (isWindows) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
  } else {
    child.kill('SIGTERM');
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    killChildTree(child);
  }
  setTimeout(() => process.exit(exitCode), 250);
}

for (const svc of services) {
  const child = isWindows
    ? spawn('cmd.exe', ['/d', '/s', '/c', 'npm run dev'], {
        cwd: svc.dir,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
    : spawn('npm', ['run', 'dev'], {
        cwd: svc.dir,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

  children.push(child);
  prefixLines(child.stdout, svc.name, svc.color, process.stdout);
  prefixLines(child.stderr, svc.name, svc.color, process.stderr);

  child.on('exit', (code) => {
    if (shuttingDown) return;
    const status = code ?? 0;
    process.stderr.write(
      `${svc.color}[${svc.name}]${RESET} exited with code ${status}. Other service remains running.\n`
    );
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
