import * as SecureStore from 'expo-secure-store';

import { API_URL, BARCODE_LOOKUP_TIMEOUT_MS, type Lang } from '@/constants';

import type {
  Analysis,
  BarcodeLookup,
  DictionaryExport,
  ProductCard,
  ProductSummary,
  ScanRecord,
} from './types';

const TOKEN_KEY = 'sostav.device_token';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Сеть недоступна или сервер не ответил — вызывающий код переходит в офлайн-режим. */
export class NetworkError extends Error {}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'DELETE';
  json?: unknown;
  form?: FormData;
  lang?: Lang;
  auth?: boolean;
  timeoutMs?: number;
  headers?: Record<string, string>;
};

async function request(path: string, options: RequestOptions = {}): Promise<Response> {
  // Автономный режим: сервера нет, вызывающий код ведёт себя как без сети.
  if (!API_URL) throw new NetworkError('server disabled');
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
  if (options.lang) headers['Accept-Language'] = options.lang;
  if (options.json !== undefined) headers['Content-Type'] = 'application/json';
  if (options.auth) headers.Authorization = `Bearer ${await deviceToken()}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15000);
  try {
    return await fetch(`${API_URL}/api/v1${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.form ?? (options.json !== undefined ? JSON.stringify(options.json) : undefined),
      signal: controller.signal,
    });
  } catch (error) {
    throw new NetworkError(String(error));
  } finally {
    clearTimeout(timer);
  }
}

async function json<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail ?? body);
    } catch {
      // тело не JSON — оставляем статус
    }
    throw new ApiError(response.status, detail);
  }
  return (await response.json()) as T;
}

// ---------- анонимное устройство ----------

let tokenPromise: Promise<string> | null = null;

export function deviceToken(): Promise<string> {
  tokenPromise ??= (async () => {
    const saved = await SecureStore.getItemAsync(TOKEN_KEY);
    if (saved) return saved;
    const response = await request('/devices', { method: 'POST', json: {} });
    const { token } = await json<{ token: string }>(response);
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    return token;
  })().catch((error) => {
    tokenPromise = null;
    throw error;
  });
  return tokenPromise;
}

export async function forgetDevice(): Promise<void> {
  tokenPromise = null;
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

// ---------- продукты ----------

export async function lookupBarcode(barcode: string, lang: Lang): Promise<BarcodeLookup> {
  const response = await request(`/products/barcode/${encodeURIComponent(barcode)}`, {
    lang,
    timeoutMs: BARCODE_LOOKUP_TIMEOUT_MS,
  });
  if (response.status === 404) {
    const body = await response.json();
    return { found: false, ...body };
  }
  return { found: true, card: await json<ProductCard>(response) };
}

export async function getProduct(id: string, lang: Lang): Promise<ProductCard> {
  return json(await request(`/products/${id}`, { lang }));
}

export async function searchProducts(query: string, lang: Lang): Promise<ProductSummary[]> {
  const params = new URLSearchParams({ q: query, limit: '30' });
  const body = await json<{ items: ProductSummary[] }>(await request(`/products/search?${params}`, { lang }));
  return body.items;
}

export async function analyzeText(text: string, lang: Lang): Promise<Analysis> {
  return json(await request('/analyze', { method: 'POST', json: { text }, lang, timeoutMs: 6000 }));
}

// ---------- OCR и заявки ----------

export type ServerOcr = {
  text: string;
  confidence: number | null;
  engine: 'gcv';
  ocr_ms: number;
  preview: Analysis | null;
};

export async function serverOcr(imageUri: string, lang: Lang): Promise<ServerOcr> {
  const form = new FormData();
  // React Native принимает объект {uri, name, type} как файл в multipart.
  form.append('file', { uri: imageUri, name: 'ingredients.jpg', type: 'image/jpeg' } as unknown as Blob);
  return json(await request('/ocr', { method: 'POST', form, lang, auth: true, timeoutMs: 12000 }));
}

export type SubmissionInput = {
  barcode: string | null;
  proposed_name: string | null;
  ocr_text: string;
  edited_text: string | null;
  ocr_engine: 'mlkit' | 'gcv';
  ocr_confidence: number | null;
  lang: Lang;
};

export async function createSubmission(
  input: SubmissionInput,
): Promise<{ id: string; status: string; preview: Analysis }> {
  return json(await request('/submissions', { method: 'POST', json: input, lang: input.lang, auth: true }));
}

export async function uploadSubmissionImage(id: string, kind: 'front' | 'ingredients', uri: string) {
  const form = new FormData();
  form.append('file', { uri, name: `${kind}.jpg`, type: 'image/jpeg' } as unknown as Blob);
  return json<{ url: string }>(
    await request(`/submissions/${id}/images/${kind}`, { method: 'POST', form, auth: true, timeoutMs: 30000 }),
  );
}

// ---------- история и словарь ----------

export async function syncScans(scans: ScanRecord[]): Promise<void> {
  if (!scans.length) return;
  await json(
    await request('/scans/sync', {
      method: 'POST',
      auth: true,
      json: {
        scans: scans.map((s) => ({
          id: s.id,
          product_id: s.product_id,
          submission_id: s.submission_id,
          mode: s.mode,
          barcode: s.barcode,
          score_seen: s.score,
          risk_seen: s.risk,
          recognition_ms: s.recognition_ms,
          scanned_at: s.scanned_at,
        })),
      },
    }),
  );
}

/** null — словарь не изменился (304). */
export async function fetchDictionary(etag: string | null): Promise<{ data: DictionaryExport; etag: string } | null> {
  const response = await request('/dictionary/export', {
    headers: etag ? { 'If-None-Match': etag } : undefined,
    timeoutMs: 60000,
  });
  if (response.status === 304) return null;
  const data = await json<DictionaryExport>(response);
  return { data, etag: response.headers.get('ETag') ?? `"dict-${data.version}"` };
}

export async function deleteAccount(): Promise<void> {
  const response = await request('/me', { method: 'DELETE', auth: true });
  if (!response.ok && response.status !== 401) throw new ApiError(response.status, response.statusText);
  await forgetDevice();
}
