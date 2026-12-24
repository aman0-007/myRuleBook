import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

// Vite renames JS and CSS files on each build, so the service worker's precache
// list is generated from what was actually emitted. Without this the app shell
// is not available offline after a first visit.
function injectPrecacheManifest(distDir: string): void {
  const swPath = path.resolve(distDir, 'service-worker.js');
  const files = (fs.readdirSync(distDir, {recursive: true}) as string[])
    .map((file) => file.split(path.sep).join('/'))
    .filter((file) => fs.statSync(path.resolve(distDir, file)).isFile())
    .filter((file) => file !== 'service-worker.js')
    .sort();

  const hash = crypto.createHash('sha256').update(fs.readFileSync(swPath));
  for (const file of files) {
    hash.update(file).update(fs.readFileSync(path.resolve(distDir, file)));
  }

  // Datasets have their own list and cache in the service worker. The pages in
  // read/ and their styles repeat what the app already holds, so they stay out.
  const urls = ['./', ...files.filter((f) => !/^(data|read|css)\/|^sitemap/.test(f)).map((f) => `./${f}`)];
  const replaceOnce = (source: string, pattern: RegExp, value: string): string => {
    if (!pattern.test(source)) {
      throw new Error(`service-worker.js: could not find ${pattern}`);
    }
    return source.replace(pattern, () => value);
  };

  let sw = fs.readFileSync(swPath, 'utf8');
  sw = replaceOnce(
    sw,
    /const CACHE_VERSION = '[^']*';/,
    `const CACHE_VERSION = 'mrb-${hash.digest('hex').slice(0, 12)}';`
  );
  sw = replaceOnce(
    sw,
    /const PRECACHE_STATIC_URLS = \[[^\]]*\];/,
    `const PRECACHE_STATIC_URLS = ${JSON.stringify(urls, null, 2)};`
  );
  fs.writeFileSync(swPath, sw);
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      // Copies static PWA assets (manifest, service worker, JSON datasets,
      // icons, and generated images) into dist/ so all root-relative URLs
      // resolve identically in dev and production builds.
      {
        name: 'copy-static-pwa-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }

          const filesToCopy = ['manifest.json', 'service-worker.js', 'sitemap.xml'];
          for (const file of filesToCopy) {
            const srcFile = path.resolve(import.meta.dirname, file);
            if (fs.existsSync(srcFile)) {
              fs.copyFileSync(srcFile, path.resolve(distDir, file));
            }
          }

          const dirsToCopy = ['data', 'assets', 'src/assets', 'read', 'css'];
          for (const dir of dirsToCopy) {
            const srcDir = path.resolve(import.meta.dirname, dir);
            const destDir = path.resolve(distDir, dir);
            if (fs.existsSync(srcDir)) {
              fs.cpSync(srcDir, destDir, {recursive: true, force: true});
            }
          }

          // Keep <link rel="manifest" href="./manifest.json"> at root so
          // relative start_url, scope, and icon paths resolve from app root.
          const distIndex = path.resolve(distDir, 'index.html');
          if (fs.existsSync(distIndex)) {
            const html = fs.readFileSync(distIndex, 'utf8');
            const fixedHtml = html.replace(
              /href="\.\/assets\/manifest-[^"]+\.json"/g,
              'href="./manifest.json"'
            );
            fs.writeFileSync(distIndex, fixedHtml);
          }

          injectPrecacheManifest(distDir);
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
