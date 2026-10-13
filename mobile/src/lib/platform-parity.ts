// Metro в браузере подставляет файл `x.web.ts` вместо `x.ts`, а TypeScript проверяет только `x.ts`.
// Поэтому новая функция в db.ts могла молча отсутствовать в вебе и падать только в браузере —
// так и вышло с избранным («hasFavorite is not a function»).
//
// Здесь проверка на этапе компиляции: если в веб-варианте не хватает чего-то из основного файла,
// tsc назовёт недостающие имена. Во время работы приложения файл ничего не делает.
// Появится новый `*.web.ts` — добавьте сюда его пару.
//
// Линтер, как и Metro, разрешает `./db` в `db.web.ts` и считает импорты дублями —
// но сравнить эти два файла и есть задача модуля.
/* eslint-disable import/no-duplicates */

import type * as CarePhotos from './care/photos';
import type * as CarePhotosWeb from './care/photos.web';
import type * as Db from './db';
import type * as DbWeb from './db.web';
import type * as SecureStore from './secure-storage';
import type * as SecureStoreWeb from './secure-storage.web';
import type * as ShareFile from './share-file';
import type * as ShareFileWeb from './share-file.web';

type Missing<Native, Web, File extends string> = [Exclude<keyof Native, keyof Web>] extends [never]
  ? true
  : // Шаблонная строка заставляет tsc раскрыть имена в тексте ошибки.
    `нет в ${File}: ${Exclude<keyof Native, keyof Web> & string}`;

export const dbWebIsComplete: Missing<typeof Db, typeof DbWeb, 'db.web.ts'> = true;
export const secureStoreWebIsComplete: Missing<typeof SecureStore, typeof SecureStoreWeb, 'secure-storage.web.ts'> =
  true;
export const carePhotosWebIsComplete: Missing<typeof CarePhotos, typeof CarePhotosWeb, 'care/photos.web.ts'> = true;
export const shareFileWebIsComplete: Missing<typeof ShareFile, typeof ShareFileWeb, 'share-file.web.ts'> = true;
