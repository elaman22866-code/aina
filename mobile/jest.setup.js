// AsyncStorage — нативный модуль: в jest его нет, и любой импорт supabase.ts падал бы на старте.
// Заглушка из самого пакета хранит значения в памяти, этого тестам хватает.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
