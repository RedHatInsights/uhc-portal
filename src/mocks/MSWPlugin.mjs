import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const WORKER_FILENAME = 'mockServiceWorker.js';
const pluginDirectory = path.dirname(fileURLToPath(import.meta.url));

/**
 * http-server publishes the dist/ directory, while webpack's output path is
 * dist/apps/<app>/. MSW requests the worker at /mockServiceWorker.js, and
 * Caddy forwards that path to the dist/ root.
 */
function servedWorkerPath(outputPath) {
  const normalized = path.normalize(outputPath);
  const appsDir = `${path.sep}apps${path.sep}`;
  const appsIndex = normalized.lastIndexOf(appsDir);
  const servedRoot = appsIndex === -1 ? normalized : normalized.slice(0, appsIndex);
  return path.join(servedRoot, WORKER_FILENAME);
}

/**
 * Webpack plugin that publishes mockServiceWorker.js where the dev server
 * can serve it at /mockServiceWorker.js.
 * Only used in development — excluded from production builds via fec.config.js.
 */
export class MSWPlugin {
  apply(compiler) {
    compiler.hooks.emit.tapAsync('MSWPlugin', (compilation, callback) => {
      const content = fs.readFileSync(
        path.resolve(pluginDirectory, `../../public/${WORKER_FILENAME}`),
      );
      compilation.emitAsset(WORKER_FILENAME, new compiler.webpack.sources.RawSource(content));
      callback();
    });

    compiler.hooks.afterEmit.tap('MSWPlugin', (compilation) => {
      const outputFile = path.join(compilation.outputOptions.path, WORKER_FILENAME);
      const servedFile = servedWorkerPath(compilation.outputOptions.path);
      if (outputFile === servedFile) {
        return;
      }
      fs.mkdirSync(path.dirname(servedFile), { recursive: true });
      fs.copyFileSync(outputFile, servedFile);
    });
  }
}
