import { fork } from 'node:child_process';

const children = new Set();
let stopping = false;
let exitCode = 0;

function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  exitCode = code;
  clearTimeout(startupTimeout);
  for (const child of children) child.kill('SIGTERM');
  if (children.size === 0) process.exit(exitCode);
  setTimeout(() => {
    for (const child of children) child.kill('SIGKILL');
    process.exit(exitCode);
  }, 20_000).unref();
}

function start(path, heapMiB) {
  const child = fork(path, [], { execArgv: [`--max-old-space-size=${heapMiB}`] });
  children.add(child);
  child.on('error', (error) => {
    console.error(path, error.message);
    shutdown(1);
  });
  child.on('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(path, 'unexpected exit', code ?? signal);
      shutdown(1);
    }
    if (stopping && children.size === 0) process.exit(exitCode);
  });
  return child;
}

const startupTimeout = setTimeout(() => {
  console.error('Worker did not become ready before the startup deadline');
  shutdown(1);
}, 150_000);
process.on('SIGTERM', () => shutdown());
process.on('SIGINT', () => shutdown());

const worker = start('apps/worker/dist/index.js', 192);
worker.on('message', (message) => {
  if (message !== 'ready' || stopping) return;
  clearTimeout(startupTimeout);
  if (children.size === 1) start('apps/api/dist/index.js', 160);
});
