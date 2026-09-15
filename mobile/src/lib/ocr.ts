import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { extractTextFromImage, isSupported as ocrSupported } from 'expo-text-extractor';
import { Platform } from 'react-native';

import { OCR_IMAGE_MAX_SIDE, type Lang, SERVER_ENABLED } from '@/constants';

import { serverOcr } from './api';
import { isLatinIngredientLabel } from './label-language';
import { getVisionKey, recognizeWithVision } from './vision';

export type OcrOutcome = {
  text: string;
  engine: 'mlkit' | 'gcv';
  confidence: number | null;
  imageUri: string;
  /** OCR телефона не справился с кириллицей, а облачного распознавания нет: текст нужно поправить руками */
  limited: boolean;
  elapsedMs: number;
};

/**
 * OCR на телефоне (expo-text-extractor: ML Kit на Android, Apple Vision на iOS) не читает кириллицу.
 *  1. Латинская этикетка — хватает OCR телефона, мгновенно и без сети.
 *  2. Иначе — облачный Google Vision: через свой сервер, если он настроен,
 *     или напрямую с ключом, который пользователь указал в профиле.
 *  3. Облака нет или нет сети — отдаём что распознал телефон (Е-коды латиницей читаются всегда),
 *     а пользователь дописывает состав на следующем экране.
 */
export async function recognizeIngredients(photoPath: string, lang: Lang): Promise<OcrOutcome> {
  const started = Date.now();
  const imageUri = await prepareImage(photoPath);
  const outcome = (text: string, engine: 'mlkit' | 'gcv', confidence: number | null, limited: boolean): OcrOutcome => ({
    text,
    engine,
    confidence,
    imageUri,
    limited,
    elapsedMs: Date.now() - started,
  });

  let local = '';
  if (ocrSupported) {
    try {
      // Android-модуль открывает File(путь) и не понимает схему file://, iOS ждёт URL.
      const source = Platform.OS === 'android' ? imageUri.replace(/^file:\/\//, '') : imageUri;
      local = (await extractTextFromImage(source)).join('\n');
    } catch {
      // OCR на устройстве недоступен (например, телефон без сервисов Google)
    }
  }
  if (isLatinIngredientLabel(local)) return outcome(local, 'mlkit', null, false);

  if (SERVER_ENABLED) {
    try {
      const remote = await serverOcr(imageUri, lang);
      return outcome(remote.text, 'gcv', remote.confidence, false);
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

  return outcome(local, 'mlkit', null, true);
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
