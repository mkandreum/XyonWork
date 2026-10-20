import { promises as fs } from 'fs';
import path from 'path';

/**
 * Sella dist/boot.js con la misma version que /api/version (backend/version.json).
 *
 * boot.js compara su ASSET_VERSION con /api/version para recargar cuando hay un
 * despliegue nuevo. Si el valor se queda cableado, la comparacion nunca coincide y
 * la pagina se recarga en bucle (y en /reset-password se pierde el token del enlace).
 *
 * Corre como `postbuild` (despues de `vite build`, que ya copio public/boot.js a dist).
 */
async function main() {
  const root = path.resolve(process.cwd());
  const versionPath = path.join(root, 'backend', 'version.json');
  const bootPath = path.join(root, 'dist', 'boot.js');

  const { version } = JSON.parse(await fs.readFile(versionPath, 'utf8'));
  if (!version) throw new Error('[stamp-boot] backend/version.json no tiene "version"');

  const boot = await fs.readFile(bootPath, 'utf8');
  if (!boot.includes('__BUILD_VERSION__')) {
    throw new Error('[stamp-boot] __BUILD_VERSION__ no encontrado en dist/boot.js');
  }

  await fs.writeFile(bootPath, boot.replace(/__BUILD_VERSION__/g, version), 'utf8');
  console.log(`[stamp-boot] dist/boot.js sellado con la version ${version}`);
}

main().catch((err) => {
  console.error('[stamp-boot] Failed to stamp boot.js', err);
  process.exit(1);
});
