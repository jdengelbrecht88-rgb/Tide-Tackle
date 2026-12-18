import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** All files under public/, as paths relative to the site root. */
function publicFiles(dir = 'public'): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? publicFiles(full) : [relative('public', full).split('\\').join('/')];
  });
}

/**
 * Emits dist/sw.js from sw/sw.template.js with the list of files to precache
 * and a version that changes on every build, so phones pick up updates.
 */
function serviceWorker(): Plugin {
  return {
    name: 'tide-tackle-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = ['./', './index.html', ...Object.keys(bundle), ...publicFiles()]
        .filter((f) => !f.endsWith('.map'))
        .map((f) => (f.startsWith('./') ? f : `./${f}`));
      const precache = Array.from(new Set(files));
      const source = readFileSync('sw/sw.template.js', 'utf8')
        .replace('__VERSION__', JSON.stringify(new Date().toISOString()))
        .replace('__PRECACHE__', JSON.stringify(precache));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  // Relative asset paths, so the same build works at the site root or under a
  // sub-path such as GitHub Pages' /Tide-Tackle/. Routing uses the URL hash,
  // so no server rewrites are needed either way.
  base: './',
  plugins: [react(), serviceWorker()],
  test: { environment: 'node' },
} as never);
