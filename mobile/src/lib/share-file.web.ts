// Веб-вариант share-file.ts: в браузере файл просто скачивается.

export type SharedFile = { name: string; bytes: Uint8Array; mimeType: string; uti?: string };
export type ShareResult = 'shared' | 'unavailable';

export async function shareFile({ name, bytes, mimeType }: SharedFile): Promise<ShareResult> {
  if (typeof document === 'undefined') return 'unavailable';
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Сразу отзывать ссылку нельзя: браузер мог ещё не начать скачивание.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'shared';
}
