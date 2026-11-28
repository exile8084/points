/**
 * API 개발 서버와 Vite 를 함께 실행합니다. (추가 의존성 없음)
 * 추가 인자는 Vite 로 전달됩니다. 예) npm run dev -- --host
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const commands = [
  ['dev-server.mjs'],
  ['node_modules/vite/bin/vite.js', ...process.argv.slice(2)],
];

let stopping = false;
const children = commands.map((args) => spawn(process.execPath, args, { cwd: root, stdio: 'inherit' }));

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}

// 둘 중 하나라도 끝나면 나머지도 정리합니다.
for (const child of children) {
  child.on('exit', (code) => stop(code ?? 0));
  child.on('error', (error) => {
    console.error(error);
    stop(1);
  });
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
