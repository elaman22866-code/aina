import {
  addMemberTo,
  checksFor,
  fromRemote,
  mergeProfiles,
  parseProfile,
  type Profile,
  type RemoteProfile,
  removeMemberFrom,
  setActiveMemberIn,
  toggleMemberCodeIn,
  toRemote,
  touch,
} from './profile';

const at = (iso: string) => new Date(iso).toISOString();

const profile = (over: Partial<Profile> = {}): Profile => ({
  displayName: null,
  lang: 'ru',
  allergens: [],
  diets: [],
  avoid: [],
  onboarded: false,
  updatedAt: at('2026-01-01T00:00:00Z'),
  members: [],
  activeMember: null,
  ...over,
});

describe('parseProfile', () => {
  it('без сохранённого профиля берёт язык телефона', () => {
    expect(parseProfile(null, 'kk')).toMatchObject({ lang: 'kk', allergens: [], onboarded: false });
  });

  it('читает старый формат — только язык и аллергии', () => {
    const saved = JSON.stringify({ lang: 'en', allergens: ['milk'] });
    expect(parseProfile(saved, 'ru')).toMatchObject({ lang: 'en', allergens: ['milk'], diets: [], avoid: [] });
  });

  it('выбрасывает коды, которых нет в справочниках', () => {
    const saved = JSON.stringify({ lang: 'ru', allergens: ['milk', 'кирпич'], diets: ['halal', 'нет'], avoid: ['нет'] });
    expect(parseProfile(saved, 'ru')).toMatchObject({ allergens: ['milk'], diets: ['halal'], avoid: [] });
  });

  it('не падает на испорченном JSON', () => {
    expect(parseProfile('{не json', 'ru').lang).toBe('ru');
  });

  it('неизвестный язык заменяет языком телефона', () => {
    expect(parseProfile(JSON.stringify({ lang: 'de' }), 'kk').lang).toBe('kk');
  });
});

describe('mergeProfiles', () => {
  it('без облачного профиля остаётся телефонный', () => {
    const local = profile({ allergens: ['milk'] });
    expect(mergeProfiles(local, null)).toBe(local);
  });

  it('выигрывает профиль, изменённый позже', () => {
    const local = profile({ allergens: ['milk'], updatedAt: at('2026-02-01T00:00:00Z') });
    const remote = profile({ allergens: ['eggs'], updatedAt: at('2026-03-01T00:00:00Z') });
    expect(mergeProfiles(local, remote)).toEqual(remote);
  });

  it('снятая на телефоне аллергия не возвращается из облака', () => {
    const local = profile({ allergens: [], updatedAt: at('2026-03-01T00:00:00Z') });
    const remote = profile({ allergens: ['milk'], updatedAt: at('2026-02-01T00:00:00Z') });
    expect(mergeProfiles(local, remote).allergens).toEqual([]);
  });

  it('пустой профиль из триггера (1970 год) проигрывает настройкам с телефона', () => {
    const local = profile({ allergens: ['milk'], updatedAt: at('2026-01-01T00:00:00Z') });
    const fresh = fromRemote(
      {
        id: 'u1',
        display_name: null,
        lang: 'ru',
        allergens: [],
        diets: [],
        avoid: [],
        onboarded: false,
        updated_at: new Date(0).toISOString(),
      },
      'ru',
    );
    expect(mergeProfiles(local, fresh)).toBe(local);
  });
});

describe('обмен с облаком', () => {
  const row: RemoteProfile = {
    id: 'u1',
    display_name: 'Ел',
    lang: 'kk',
    allergens: ['milk', 'кирпич'] as string[],
    diets: ['halal'],
    avoid: ['sugar'],
    onboarded: true,
    updated_at: at('2026-05-01T00:00:00Z'),
  };

  it('из облака приходят только известные коды', () => {
    expect(fromRemote(row, 'ru')).toEqual({
      displayName: 'Ел',
      lang: 'kk',
      allergens: ['milk'],
      diets: ['halal'],
      avoid: ['sugar'],
      onboarded: true,
      updatedAt: row.updated_at,
      members: [],
      activeMember: null,
    });
  });

  it('незаполненный профиль не считается пройденной настройкой', () => {
    expect(fromRemote({ ...row, onboarded: false }, 'ru').onboarded).toBe(false);
  });

  it('обратное преобразование сохраняет время изменения', () => {
    const local = profile({ displayName: 'Ел', onboarded: true, updatedAt: at('2026-05-01T00:00:00Z') });
    expect(toRemote(local, 'u1')).toMatchObject({ id: 'u1', display_name: 'Ел', onboarded: true, updated_at: local.updatedAt });
  });

  it('профиль пережил дорогу в облако и обратно', () => {
    const local = profile({ displayName: 'Ел', allergens: ['milk'], diets: ['vegan'], onboarded: true });
    expect(fromRemote(toRemote(local, 'u1'), 'ru')).toEqual(local);
  });
});

describe('семья', () => {
  const withChild = () => toggleMemberCodeIn(addMemberTo(profile({ allergens: ['gluten'] }), ' Аружан ', 'm1'), 'm1', 'allergens', 'milk');

  it('проверяем для себя, пока не выбран член семьи', () => {
    expect(checksFor(withChild())).toMatchObject({ allergens: ['gluten'], name: null, memberId: null });
  });
  it('выбрали ребёнка — проверяются его отметки и подписывается его имя', () => {
    const child = setActiveMemberIn(withChild(), 'm1');
    expect(checksFor(child)).toEqual({ allergens: ['milk'], diets: [], avoid: [], name: 'Аружан', memberId: 'm1' });
  });
  it('удалили выбранного — снова проверяем для себя', () => {
    const removed = removeMemberFrom(setActiveMemberIn(withChild(), 'm1'), 'm1');
    expect(removed.members).toEqual([]);
    expect(removed.activeMember).toBeNull();
  });
  it('пустое имя не добавляется, несуществующий выбор сбрасывается', () => {
    expect(addMemberTo(profile(), '   ', 'x').members).toEqual([]);
    expect(setActiveMemberIn(profile(), 'нет-такого').activeMember).toBeNull();
  });
  it('семья переживает сохранение, а мусор в ней отбрасывается', () => {
    const saved = JSON.stringify({ ...setActiveMemberIn(withChild(), 'm1'), members: [...withChild().members, { id: 1 }, { id: 'x', name: '' }] });
    const parsed = parseProfile(saved, 'ru');
    expect(parsed.members.map((m) => m.name)).toEqual(['Аружан']);
    expect(parsed.activeMember).toBe('m1');
  });
  it('облачный профиль новее, но семья с телефона не теряется', () => {
    const local = setActiveMemberIn(withChild(), 'm1');
    const remote = profile({ allergens: ['eggs'], updatedAt: at('2099-01-01T00:00:00Z') });
    const merged = mergeProfiles(local, remote);
    expect(merged.allergens).toEqual(['eggs']);
    expect(merged.members).toEqual(local.members);
    expect(merged.activeMember).toBe('m1');
  });
});

describe('touch', () => {
  it('любое изменение двигает время — без этого слияние не увидит правку', () => {
    const before = profile({ updatedAt: at('2020-01-01T00:00:00Z') });
    const after = touch(before, { lang: 'en' });
    expect(after.lang).toBe('en');
    expect(Date.parse(after.updatedAt)).toBeGreaterThan(Date.parse(before.updatedAt));
  });
});
