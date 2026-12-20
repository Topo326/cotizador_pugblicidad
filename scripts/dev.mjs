import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const pnpmBin = isWin ? 'pnpm.cmd' : 'pnpm';

const children = [];
let shuttingDown = false;

function startProcess(name, args) {
  const child = spawn(pnpmBin, args, {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWin,
    env: process.env,
  });

  const prefix = `[${name}] `;

  child.stdout?.on('data', (chunk) => {
    process.stdout.write(prefixLines(chunk.toString(), prefix));
  });

  child.stderr?.on('data', (chunk) => {
    process.stderr.write(prefixLines(chunk.toString(), prefix));
  });

  child.on('exit', (code, signal) => {
    if (!shuttingDown) {
      const reason = signal ? `signal ${signal}` : `code ${code ?? 0}`;
      console.error(`${prefix}Proceso terminado (${reason}). Cerrando servicios restantes...`);
      shutdown(code && code !== 0 ? code : 0);
    }
  });

  child.on('error', (err) => {
    console.error(`${prefix}Error al iniciar:`, err);
    if (!shuttingDown) {
      shutdown(1);
    }
  });

  children.push(child);
  return child;
}

function prefixLines(text, prefix) {
  return text
    .split(/\r?\n/)
    .map((line, index, arr) => {
      if (index === arr.length - 1 && line === '') return '';
      return `${prefix}${line}\n`;
    })
    .join('');
}

function terminateChild(child) {
  if (!child || child.killed || child.exitCode !== null) return;
  if (isWin && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      shell: false,
    });
  } else {
    child.kill('SIGTERM');
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    terminateChild(child);
  }

  setTimeout(() => process.exit(exitCode), 300).unref();
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

startProcess('server', ['exec', 'tsx', 'watch', 'server/src/index.ts']);
startProcess('web', ['exec', 'vite']);
