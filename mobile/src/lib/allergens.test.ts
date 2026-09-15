import { personalWarnings } from './allergens';

describe('personalWarnings', () => {
  it('находит аллергены из профиля в составе и в «следах»', () => {
    const result = personalWarnings({ contains: ['gluten', 'soy'], may_contain: ['tree_nuts', 'sesame'] }, [
      'soy',
      'tree_nuts',
      'fish',
    ]);
    expect(result).toEqual({ contains: ['soy'], mayContain: ['tree_nuts'] });
  });

  it('непереносимость лактозы срабатывает на молоко', () => {
    expect(personalWarnings({ contains: ['milk'], may_contain: [] }, ['lactose']).contains).toEqual(['lactose']);
  });

  it('не дублирует аллерген в «может содержать», если он уже в составе', () => {
    const result = personalWarnings({ contains: ['milk'], may_contain: ['milk'] }, ['milk']);
    expect(result).toEqual({ contains: ['milk'], mayContain: [] });
  });

  it('пустой профиль — без предупреждений', () => {
    expect(personalWarnings({ contains: ['gluten'], may_contain: ['peanuts'] }, [])).toEqual({
      contains: [],
      mayContain: [],
    });
  });
});
