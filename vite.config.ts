import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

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
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }

          const filesToCopy = ['manifest.json', 'service-worker.js'];
          for (const file of filesToCopy) {
            const srcFile = path.resolve(__dirname, file);
            if (fs.existsSync(srcFile)) {
              fs.copyFileSync(srcFile, path.resolve(distDir, file));
            }
          }

          const dirsToCopy = ['data', 'assets', 'src/assets'];
          for (const dir of dirsToCopy) {
            const srcDir = path.resolve(__dirname, dir);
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
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
