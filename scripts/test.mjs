import { copyFileSync, rmSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const outputDirectory = resolve('.test-dist');
const tscScript = resolve('node_modules', 'typescript', 'bin', 'tsc');
rmSync(outputDirectory, { recursive: true, force: true });
try {
  const compileRuntimeArchitecture = spawnSync(process.execPath, [tscScript,
    '--project', resolve('tsconfig.json'),
    '--outDir', outputDirectory,
    '--noEmit', 'false',
    '--incremental', 'false',
    '--module', 'commonjs',
    '--moduleResolution', 'node',
    '--target', 'ES2022',
    '--jsx', 'react-jsx',
    '--esModuleInterop',
    '--skipLibCheck',
  ], { stdio: 'inherit' });
  if (compileRuntimeArchitecture.status !== 0) process.exit(compileRuntimeArchitecture.status ?? 1);
  mkdirSync(resolve(outputDirectory, 'src', 'app'), { recursive: true });
  copyFileSync(resolve('src', 'app', 'globals.css'), resolve(outputDirectory, 'src', 'app', 'globals.css'));

  const run = spawnSync(process.execPath, [
    '--require',
    resolve('tests', 'register-aliases.cjs'),
    '--test',
    ...readdirSync(resolve(outputDirectory, 'tests'), { recursive: true })
      .filter(file => file.endsWith('.test.js'))
      .sort()
      .map(file => resolve(outputDirectory, 'tests', file)),
  ], { stdio: 'inherit' });
  process.exitCode = run.status ?? 1;
} finally {
  rmSync(outputDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
