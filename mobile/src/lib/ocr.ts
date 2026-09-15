import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { extractTextFromImage, isSupported as ocrSupported } from 'expo-text-extractor';
import { Platform } from 'react-native';

import { OCR_IMAGE_MAX_SIDE, type Lang } from '@/constants';

import { NetworkError, serverOcr } from './api';
import { findECodes } from './e-codes';
import type { Analysis } from './types';

export type OcrOutcome = {
  text: string;
  engine: 'mlkit' | 'gcv';
  confidence: number | null;
  /** Предварительный анализ, если его уже посчитал сервер вместе с OCR */
  preview: Analysis | null;
  imageUri: string;
  offline: boolean;
  elapsedMs: number;
};

const LATIN_LABEL_RE = /\b(ingredients?|zutaten|ingrédients|ingredienti|ingredientes|composition|skład)\b/i;

/**
 * On-device OCR (expo-text-extractor: ML Kit на Android, Apple Vision на iOS с языком по умолчанию)
 * не распознаёт кириллицу. Поэтому:
 *  1. OCR на телефоне читает латиницу и Е-коды мгновенно и без сети;
 *  2. если этикетка латинская — этого достаточно;
 *  3. иначе фото уходит на сервер в Google Cloud Vision (ru/kk);
 *  4. без сети — остаются Е-коды, найденные на телефоне, и офлайн-словарь.
 */
export async function recognizeIngredients(photoPath: string, lang: Lang): Promise<OcrOutcome> {
  const started = Date.now();
  const imageUri = await prepareImage(photoPath);

  let local = '';
  if (ocrSupported) {
    try {
      // Android-модуль открывает File(путь) и не понимает схему file://, iOS ждёт URL.
      const source = Platform.OS === 'android' ? imageUri.replace(/^file:\/\//, '') : imageUri;
      local = (await extractTextFromImage(source)).join('\n');
    } catch {
      // OCR на устройстве недоступен — полагаемся на сервер
    }
  }

  if (isLatinIngredientLabel(local)) {
    return { text: local, engine: 'mlkit', confidence: null, preview: null, imageUri, offline: false, elapsedMs: Date.now() - started };
  }

  try {
    const remote = await serverOcr(imageUri, lang);
    return {
      text: remote.text,
      engine: 'gcv',
      confidence: remote.confidence,
      preview: remote.preview,
      imageUri,
      offline: false,
      elapsedMs: Date.now() - started,
    };
  } catch (error) {
    if (error instanceof NetworkError && findECodes(local).length) {
      return { text: local, engine: 'mlkit', confidence: null, preview: null, imageUri, offline: true, elapsedMs: Date.now() - started };
    }
    throw error;
  }
}

export function isLatinIngredientLabel(text: string): boolean {
  const latinWords = text.match(/\b[a-zA-Z]{3,}\b/g)?.length ?? 0;
  return LATIN_LABEL_RE.test(text) && latinWords >= 5;
}

/** Уменьшаем фото до ~1600 px: быстрее загрузка на слабом мобильном интернете, OCR точность не теряет. */
async function prepareImage(photoPath: string): Promise<string> {
  const uri = photoPath.startsWith('file://') ? photoPath : `file://${photoPath}`;
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width: OCR_IMAGE_MAX_SIDE });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return result.uri;
}
