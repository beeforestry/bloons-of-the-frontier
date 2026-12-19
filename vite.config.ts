import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
let build = 'dev';
try { build = execSync('git rev-parse --short HEAD').toString().trim() + (execSync('git status --porcelain --untracked-files=no').toString().trim() ? '+' : ''); } catch { /* not a git checkout */ }
// base defaults to './' so dist/ works from any folder or sub-path; CI sets BASE=/<repo>/ for GitHub Pages.
// t138: n8ao imports `postprocessing` only for a pass class we don't use (see src/vendor/postprocessing-stub.ts)
// t141: the navmesh worker (src/overrun/navWorker.ts) code-splits, so workers build as ES modules
export default defineConfig({ worker: { format: 'es' }, resolve: { alias: { postprocessing: fileURLToPath(new URL('./src/vendor/postprocessing-stub.ts', import.meta.url)) } }, base: process.env.BASE || './', define: { __BUILD__: JSON.stringify(build), __METERED_APP__: JSON.stringify(process.env.METERED_APP || ''), __METERED_KEY__: JSON.stringify(process.env.METERED_API_KEY || '') }, build: { chunkSizeWarningLimit: 700, outDir: 'dist', assetsInlineLimit: 0 } });
