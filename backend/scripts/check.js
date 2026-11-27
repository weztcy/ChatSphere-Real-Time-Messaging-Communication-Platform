import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
for (const root of ['src', 'scripts', 'test']) {
  for (const file of await fs.readdir(root, { recursive: true }))
    if (file.endsWith('.js')) {
      const result = spawnSync(process.execPath, ['--check', `${root}/${file}`], {
        stdio: 'inherit',
      });
      if (result.status) process.exit(result.status);
    }
}
console.log('Backend syntax checks passed.');
