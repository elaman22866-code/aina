// Google Cloud Vision напрямую с телефона — для автономного режима, где нет своего сервера.
// Ключ вводит сам пользователь в профиле; он хранится в Keychain / Android Keystore и уходит
// только в Google. На сервере то же самое делает backend/app/services/ocr.py.

import * as SecureStore from 'expo-secure-store';

const KEY_NAME = 'sostav.vision_api_key';
const VISION_URL = 'https://vision.googleapis.com/v1/images:annotate';
const LANGUAGE_HINTS = ['ru', 'kk', 'en'];
const TIMEOUT_MS = 12000;

export class VisionError extends Error {}

export const getVisionKey = () => SecureStore.getItemAsync(KEY_NAME);

export async function setVisionKey(key: string | null): Promise<void> {
  const value = key?.trim();
  if (value) await SecureStore.setItemAsync(KEY_NAME, value);
  else await SecureStore.deleteItemAsync(KEY_NAME);
}

export async function recognizeWithVision(
  base64Jpeg: string,
  apiKey: string,
): Promise<{ text: string; confidence: number | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(VISION_URL, {
      method: 'POST',
      // Ключ в заголовке, а не в адресе: адреса попадают в логи прокси.
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey },
      body: JSON.stringify({
        requests: [
          {
            image: { content: base64Jpeg },
            features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
            imageContext: { languageHints: LANGUAGE_HINTS },
          },
        ],
      }),
      signal: controller.signal,
    });
  } catch (error) {
    throw new VisionError(String(error));
  } finally {
    clearTimeout(timer);
  }

  const body = (await response.json().catch(() => ({}))) as VisionResponse;
  if (!response.ok) throw new VisionError(body.error?.message ?? `HTTP ${response.status}`);
  const result = body.responses?.[0];
  if (!result || result.error) throw new VisionError(result?.error?.message ?? 'empty response');

  const blocks = (result.fullTextAnnotation?.pages ?? []).flatMap((p) => p.blocks ?? []);
  const values = blocks.map((b) => b.confidence).filter((c): c is number => typeof c === 'number');
  const confidence = values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 1000) / 1000 : null;
  return { text: (result.fullTextAnnotation?.text ?? '').trim(), confidence };
}

type VisionResponse = {
  error?: { message?: string };
  responses?: {
    error?: { message?: string };
    fullTextAnnotation?: { text?: string; pages?: { blocks?: { confidence?: number }[] }[] };
  }[];
};
