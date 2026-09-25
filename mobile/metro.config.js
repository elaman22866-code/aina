// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Каталог товаров (assets/catalog.db) вшивается в сборку как ассет и открывается expo-sqlite.
// wasm нужен для веб-сборки: в браузере expo-sqlite работает через WebAssembly, а Metro
// по умолчанию это расширение не знает и обрывает сборку на импорте wa-sqlite.wasm.
config.resolver.assetExts.push('db', 'wasm');

module.exports = config;
