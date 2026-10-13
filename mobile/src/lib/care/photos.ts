// Фото доказательств копируются в личную папку приложения (care/<обращение>/): снимок из галереи
// или камеры может быть удалён оттуда, а доказательство должно остаться. Другие приложения
// эту папку не видят; удаление обращения стирает её целиком. Веб-вариант — photos.web.ts.

import { Directory, File, Paths } from 'expo-file-system';

function incidentDir(incidentId: string) {
  return new Directory(Paths.document, 'care', incidentId);
}

export async function keepPhoto(incidentId: string, sourceUri: string, photoId: string): Promise<string> {
  const dir = incidentDir(incidentId);
  dir.create({ intermediates: true, idempotent: true });
  const target = new File(dir, `${photoId}.jpg`);
  await new File(sourceUri).copy(target);
  return target.uri;
}

export async function deletePhotoFile(uri: string): Promise<void> {
  const file = new File(uri);
  if (file.exists) file.delete();
}

export async function deleteIncidentFiles(incidentId: string): Promise<void> {
  const dir = incidentDir(incidentId);
  if (dir.exists) dir.delete();
}
