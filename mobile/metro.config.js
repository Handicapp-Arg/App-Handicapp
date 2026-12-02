const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '..');

const config = getDefaultConfig(projectRoot);

// Permitir que Metro resuelva archivos fuera de mobile/ (packages/shared).
// Solo `packages/`, no la raíz entera: vigilar el monorepo completo metía
// `frontend/.next` y `backend/dist` (miles de archivos) y el vigilante de
// archivos se pasaba del tiempo límite ("Failed to start watch mode"), con
// lo que Metro escuchaba pero nunca entregaba el bundle.
config.watchFolders = [path.resolve(monorepoRoot, 'packages')];

// Buscar node_modules primero en mobile/, luego en la raíz del monorepo
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

module.exports = config;
