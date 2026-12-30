import { useLocalSearchParams } from 'expo-router';

import { AssistantScreen } from '@/screens/assistant';

export default function AssistantRoute() {
  // ask — готовый вопрос (кнопка «Объяснить простым языком» на карточке); at меняется при каждом нажатии.
  const { ask, at } = useLocalSearchParams<{ ask?: string; at?: string }>();
  return <AssistantScreen ask={ask} askId={at} />;
}
