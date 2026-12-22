import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { EnginePort } from '../src/engine/uci.ts';

/** Runs the app's own engine outside a browser, for scripts and tests. */
export function startStockfish() {
  const child = spawn(process.execPath, ['public/engine/stockfish-19-lite-single.js'], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  child.on('exit', (code) => {
    if (code) throw new Error(`The engine stopped with code ${code}`);
  });
  const lines = createInterface({ input: child.stdout });
  const port: EnginePort = {
    send: (command) => child.stdin.write(`${command}\n`),
    onLine: (listener) => lines.on('line', listener),
  };
  return { port, stop: () => child.kill() };
}
