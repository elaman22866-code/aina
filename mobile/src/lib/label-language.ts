const LATIN_LABEL_RE = /\b(ingredients?|zutaten|ingrédients|ingredienti|ingredientes|composition|skład)\b/i;

/**
 * Этикетка на латинице, которую OCR телефона прочитает сам (импортные товары).
 * Кириллица на устройстве не распознаётся — такие фото уходят на сервер.
 */
export function isLatinIngredientLabel(text: string): boolean {
  const latinWords = text.match(/\b[a-zA-Z]{3,}\b/g)?.length ?? 0;
  return LATIN_LABEL_RE.test(text) && latinWords >= 5;
}
