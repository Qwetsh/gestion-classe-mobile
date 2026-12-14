import { planExcelImport, pseudoKey } from '../../services/import/importPlan';

const row = (firstName: string, lastName: string) => ({ firstName, lastName });

describe('planExcelImport (lot E : élèves récupérés)', () => {
  it('classe vide : tout est créé', () => {
    const plan = planExcelImport([row('Léa', 'Martin'), row('Tom', 'Durand')], []);
    expect(plan.toCreate).toHaveLength(2);
    expect(plan.toLink).toHaveLength(0);
  });

  it('associe le vrai nom à un élève récupéré sans nom, sans le recréer', () => {
    const plan = planExcelImport(
      [row('Léa', 'Martin'), row('Tom', 'Durand')],
      [{ id: 's1', pseudo: 'Léa MA.', fullName: null }]
    );
    expect(plan.toLink).toEqual([{ studentId: 's1', row: row('Léa', 'Martin') }]);
    expect(plan.toCreate).toEqual([row('Tom', 'Durand')]);
  });

  it('reconnaît le pseudo du site comme celui du téléphone (point, casse, accents)', () => {
    expect(pseudoKey('Léa MA.')).toBe(pseudoKey('LEA MA'));
    const plan = planExcelImport([row('Lea', 'Martin')], [{ id: 's1', pseudo: 'Léa MA.' }]);
    expect(plan.toLink).toHaveLength(1);
  });

  it("n'apparie jamais tout seul deux élèves de même pseudo", () => {
    const plan = planExcelImport(
      [row('Léa', 'Martin'), row('Léa', 'Marchand')],
      [
        { id: 's1', pseudo: 'Léa MA', fullName: null },
        { id: 's2', pseudo: 'Léa MA', fullName: null },
      ]
    );
    expect(plan.toLink).toHaveLength(0);
    expect(plan.toCreate).toHaveLength(0);
    expect(plan.byHand).toHaveLength(2);
  });

  it('un seul élève sans nom mais deux lignes de même pseudo : à la main, rien créé', () => {
    const plan = planExcelImport(
      [row('Léa', 'Martin'), row('Léa', 'Marchand')],
      [{ id: 's1', pseudo: 'Léa MA', fullName: null }]
    );
    expect(plan.toLink).toHaveLength(0);
    expect(plan.toCreate).toHaveLength(0);
    expect(plan.byHand).toHaveLength(2);
  });

  it('liste importée deux fois : les vrais noms déjà là ne sont pas recréés', () => {
    const plan = planExcelImport(
      [row('Léa', 'Martin'), row('Tom', 'Durand')],
      [
        { id: 's1', pseudo: 'Léa MA', fullName: 'Léa Martin' },
        { id: 's2', pseudo: 'Tom DU', fullName: 'Tom Durand' },
      ]
    );
    expect(plan.alreadyThere).toHaveLength(2);
    expect(plan.toCreate).toHaveLength(0);
  });

  it('même pseudo qu’un élève déjà nommé autrement : nouvel élève', () => {
    const plan = planExcelImport(
      [row('Léa', 'Marchand')],
      [{ id: 's1', pseudo: 'Léa MA', fullName: 'Léa Martin' }]
    );
    expect(plan.toCreate).toEqual([row('Léa', 'Marchand')]);
    expect(plan.toLink).toHaveLength(0);
  });
});
