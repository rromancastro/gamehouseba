import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

// Webpack compilers run sequentially in separate processes. Their memory is
// released before collecting page data.
// The heap limit does not cap total RSS; native allocations also consume RAM.
if (!/^\.next-release-[A-Za-z0-9-]+$/.test(process.env.NEXT_BUILD_DIRECTORY || '') || existsSync(process.env.NEXT_BUILD_DIRECTORY)) {
  console.error('Indicá NEXT_BUILD_DIRECTORY con una carpeta .next-release-* nueva para conservar el build activo.');
  process.exitCode = 1;
} else if (process.argv.length !== 2) {
  console.error('build:vps no acepta argumentos adicionales.');
  process.exitCode = 1;
} else {
  const child = spawn(process.execPath, [
    '--max-old-space-size=1024',
    fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url)),
    'build', '--webpack',
  ], {
    stdio: 'inherit', windowsHide: true,
    env: { ...process.env, NEXT_LOW_MEMORY_BUILD: 'true' },
  });
  child.once('error', () => { console.error('No se pudo iniciar la compilación del VPS.'); process.exitCode = 1; });
  child.once('exit', (code, signal) => {
    if (signal) console.error('La compilación terminó por señal ' + signal + '.');
    process.exitCode = code ?? 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal));
}
