import Constants, { ExecutionEnvironment } from 'expo-constants';

/**
 * Expo Go — готовое приложение из App Store и Google Play, в котором можно открыть проект
 * по QR-коду. В нём доступны только модули, вшитые в него самим Expo: нет OCR на устройстве
 * (ML Kit / Apple Vision) и нет шифрования локальной базы (SQLCipher). Всё остальное работает.
 */
export const IS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
