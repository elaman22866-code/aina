// В браузере личной папки нет: фото остаётся ссылкой, которую дал выбор файла.

export async function keepPhoto(_incidentId: string, sourceUri: string, _photoId: string): Promise<string> {
  return sourceUri;
}

export async function deletePhotoFile(_uri: string): Promise<void> {}

export async function deleteIncidentFiles(_incidentId: string): Promise<void> {}
