// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Каталог товаров (assets/catalog.db) вшивается в сборку как ассет и открывается expo-sqlite.
config.resolver.assetExts.push('db');

module.exports = config;
