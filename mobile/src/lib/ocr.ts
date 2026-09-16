import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { OCR_IMAGE_MAX_SIDE, type Lang, SERVER_ENABLED } from '@/constants';

import { serverOcr } from './api';
import { isLatinIngredientLabel } from './label-language';
import { IS_EXPO_GO } from './runtime';
import { getVisionKey, recognizeWithVision } from './vision';

export type OcrEngine = 'device' | 'gcv' | 'manual';

export type OcrOutcome = {
  text: string;
  engine: OcrEngine;
  confidence: number | null;
  imageUri: string;
  /** Распознать не удалось ничем: состав нужно дописать вручную */
  limited: boolean;
  elapsedMs: number;
};

/**
 * Порядок распознавания:
 *  1. OCR самого телефона (ML Kit на Android, Apple Vision на iOS) — мгновенно и без сети,
 *     но читает только латиницу и в Expo Go недоступен;
 *  2. латинская этикетка — этого достаточно;
 *  3. иначе облачный Google Vision: через свой сервер, если он настроен, или напрямую
 *     с ключом, который пользователь указал в профиле;
 *  4. ничего не вышло — отдаём, что есть, и пользователь дописывает состав сам.
 */
export async function recognizeIngredients(photoPath: string, lang: Lang): Promise<OcrOutcome> {
  const started = Date.now();
  const imageUri = await prepareImage(photoPath);
  const outcome = (text: string, engine: OcrEngine, confidence: number | null, limited: boolean): OcrOutcome => ({
    text,
    engine,
    confidence,
    imageUri,
    limited,
    elapsedMs: Date.now() - started,
  });

  const local = await deviceOcr(imageUri);
  if (isLatinIngredientLabel(local)) return outcome(local, 'device', null, false);

  if (SERVER_ENABLED) {
    try {
      const remote = await serverOcr(imageUri, lang);
      if (remote.text) return outcome(remote.text, 'gcv', remote.confidence, false);
    } catch {
      // нет сети или распознавание на сервере не настроено (503) — пробуем дальше
    }
  }

  const visionKey = await getVisionKey();
  if (visionKey) {
    try {
      const remote = await recognizeWithVision(await imageBase64(imageUri), visionKey);
      if (remote.text) return outcome(remote.text, 'gcv', remote.confidence, false);
    } catch {
      // нет сети, ключ неверный или закончилась квота — работаем с тем, что распознал телефон
    }
  }

  return outcome(local, local ? 'device' : 'manual', null, true);
}

/** В Expo Go нативного OCR нет, поэтому модуль подключается лениво и его отсутствие не ломает запуск. */
async function deviceOcr(imageUri: string): Promise<string> {
  if (IS_EXPO_GO) return '';
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const extractor = require('expo-text-extractor') as typeof import('expo-text-extractor');
    if (!extractor.isSupported) return '';
    // Android-модуль открывает File(путь) и не понимает схему file://, iOS ждёт URL.
    const source = Platform.OS === 'android' ? imageUri.replace(/^file:\/\//, '') : imageUri;
    return (await extractor.extractTextFromImage(source)).join('\n');
  } catch {
    return '';
  }
}

/** Уменьшаем фото до ~1600 px: быстрее отправка на слабом мобильном интернете, точность OCR не теряется. */
async function prepareImage(photoPath: string): Promise<string> {
  const uri = photoPath.startsWith('file://') ? photoPath : `file://${photoPath}`;
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width: OCR_IMAGE_MAX_SIDE });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return result.uri;
}

async function imageBase64(uri: string): Promise<string> {
  const image = await ImageManipulator.manipulate(uri).renderAsync();
  const result = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
  if (!result.base64) throw new Error('base64 unavailable');
  return result.base64;
}
