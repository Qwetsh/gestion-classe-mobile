import { generatePseudonym, generateFullName } from '../../utils/pseudonymize';

/**
 * Rapprochement d'une liste Excel avec les élèves déjà dans la classe (collèges partagés, lot E).
 *
 * Une classe peut déjà contenir des élèves sans vrai nom sur ce téléphone : ceux récupérés chez
 * un collègue (le serveur ne connaît que le pseudo), ou retrouvés à la synchro. L'import leur
 * associe le vrai nom au lieu de les recréer en double.
 *
 * - Vrai nom déjà présent dans la classe : rien (liste importée deux fois).
 * - Un seul élève sans vrai nom porte ce pseudo, et une seule ligne de la liste le donne : on
 *   lui associe le nom.
 * - Plusieurs candidats possibles (deux « Léa MA ») : jamais d'appariement tout seul ; la ligne
 *   est laissée de côté, à associer à la main par un appui long sur l'élève.
 * - Personne avec ce pseudo : nouvel élève.
 *
 * Les pseudos se comparent sans majuscules, accents ni ponctuation : le site écrit « Léa MA. »,
 * le téléphone « Léa MA », et un élève récupéré peut venir de l'un ou l'autre.
 */

export const pseudoKey = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export interface ImportRow {
  firstName: string;
  lastName: string;
}

export interface ExistingStudent {
  id: string;
  pseudo: string;
  /** Vrai nom gardé sur ce téléphone ; absent pour un élève récupéré ou sans nom. */
  fullName?: string | null;
}

export interface ImportPlan {
  toCreate: ImportRow[];
  toLink: { studentId: string; row: ImportRow }[];
  alreadyThere: ImportRow[];
  byHand: ImportRow[];
}

const sameName = (a: string, b: string) =>
  a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;

export function planExcelImport(rows: ImportRow[], existing: ExistingStudent[]): ImportPlan {
  const plan: ImportPlan = { toCreate: [], toLink: [], alreadyThere: [], byHand: [] };
  const named = existing.filter((s) => s.fullName);
  const usedNames = new Set<string>();

  // 1. Déjà là sous son vrai nom (chaque élève nommé ne compte qu'une fois).
  const remaining: ImportRow[] = [];
  for (const row of rows) {
    const full = generateFullName(row.firstName, row.lastName);
    const hit = named.find((s) => !usedNames.has(s.id) && sameName(s.fullName as string, full));
    if (hit) {
      usedNames.add(hit.id);
      plan.alreadyThere.push(row);
    } else {
      remaining.push(row);
    }
  }

  // 2. Élèves sans vrai nom, rangés par pseudo ; lignes restantes, rangées par pseudo.
  const unnamedByPseudo = new Map<string, ExistingStudent[]>();
  for (const s of existing) {
    if (s.fullName) continue;
    const k = pseudoKey(s.pseudo);
    unnamedByPseudo.set(k, [...(unnamedByPseudo.get(k) ?? []), s]);
  }
  const rowsByPseudo = new Map<string, ImportRow[]>();
  for (const row of remaining) {
    const p = pseudoKey(generatePseudonym(row.firstName, row.lastName));
    rowsByPseudo.set(p, [...(rowsByPseudo.get(p) ?? []), row]);
  }

  for (const row of remaining) {
    const p = pseudoKey(generatePseudonym(row.firstName, row.lastName));
    const candidates = unnamedByPseudo.get(p) ?? [];
    if (candidates.length === 0) {
      plan.toCreate.push(row);
    } else if (candidates.length === 1 && (rowsByPseudo.get(p) ?? []).length === 1) {
      plan.toLink.push({ studentId: candidates[0].id, row });
    } else {
      plan.byHand.push(row);
    }
  }
  return plan;
}
