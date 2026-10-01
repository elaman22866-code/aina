// Отдать файл пользователю: сохраняем во временную папку и открываем системное меню
// «Поделиться» — оттуда файл уходит в «Файлы», почту, мессенджер или открывается в Excel.
// В браузере вместо этого обычное скачивание (share-file.web.ts).

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export type SharedFile = { name: string; bytes: Uint8Array; mimeType: string; uti?: string };
/** unavailable — на устройстве нет меню «Поделиться» */
export type ShareResult = 'shared' | 'unavailable';

export async function shareFile({ name, bytes, mimeType, uti }: SharedFile): Promise<ShareResult> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(bytes);
  await Sharing.shareAsync(file.uri, { mimeType, UTI: uti, dialogTitle: name });
  return 'shared';
}
