import * as XLSX from 'xlsx';
import { readAsStringAsync, EncodingType } from 'expo-file-system/legacy';
import {
  createStudentsBatch,
  createLocalMappingsBatch,
  getStudentsByClassId,
  getLocalMappingsByClassId,
} from '../database';
import { planExcelImport } from './importPlan';
import {
  generatePseudonym,
  normalizeName,
  generateFullName,
} from '../../utils';

/**
 * Excel import result
 */
export interface ImportResult {
  success: boolean;
  /** Nouveaux élèves créés. */
  studentsImported: number;
  /** Élèves déjà dans la classe sans vrai nom (récupérés chez un collègue) : nom associé. */
  studentsLinked?: number;
  /** Vrais noms déjà présents dans la classe : rien fait. */
  alreadyPresent?: number;
  /** Pseudo ambigu : à associer à la main (vrais noms, affichés sur ce téléphone seulement). */
  toLinkByHand?: string[];
  errors: string[];
}

/**
 * Student data from Excel
 */
interface ExcelStudent {
  firstName: string;
  lastName: string;
}

/**
 * Parse Excel file and return student data
 */
async function parseExcelFile(fileUri: string): Promise<ExcelStudent[]> {
  // Read file as base64
  const base64 = await readAsStringAsync(fileUri, {
    encoding: EncodingType.Base64,
  });

  // Parse Excel
  const workbook = XLSX.read(base64, { type: 'base64' });

  // Get first sheet
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Le fichier Excel est vide');
  }

  const worksheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json<string[]>(worksheet, {
    header: 1,
    defval: '',
  });

  if (data.length < 2) {
    throw new Error('Le fichier doit contenir au moins un en-tete et une ligne de donnees');
  }

  // Find column indices
  const headers = data[0].map((h) => h?.toString().toLowerCase().trim() || '');

  // Look for "Nom" and "Prénom" columns (case insensitive)
  let lastNameIndex = headers.findIndex((h) =>
    h === 'nom' || h === 'nom de famille' || h === 'lastname' || h === 'last name'
  );
  let firstNameIndex = headers.findIndex((h) =>
    h === 'prenom' || h === 'prénom' || h === 'firstname' || h === 'first name'
  );

  // If not found by name, try first two columns
  if (lastNameIndex === -1 || firstNameIndex === -1) {
    if (data[0].length >= 2) {
      // Assume Nom is first, Prénom is second
      lastNameIndex = 0;
      firstNameIndex = 1;
      console.log('[ExcelImport] Using column positions: Nom=0, Prénom=1');
    } else {
      throw new Error('Le fichier doit contenir les colonnes "Nom" et "Prénom"');
    }
  }

  // Parse student rows
  const students: ExcelStudent[] = [];
  const errors: string[] = [];

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const lastName = row[lastNameIndex]?.toString().trim() || '';
    const firstName = row[firstNameIndex]?.toString().trim() || '';

    if (!lastName && !firstName) {
      // Skip empty rows
      continue;
    }

    if (!lastName) {
      errors.push(`Ligne ${i + 1}: Nom manquant`);
      continue;
    }

    if (!firstName) {
      errors.push(`Ligne ${i + 1}: Prénom manquant`);
      continue;
    }

    students.push({
      firstName: normalizeName(firstName),
      lastName: normalizeName(lastName),
    });
  }

  if (errors.length > 0) {
    console.warn('[ExcelImport] Parse warnings:', errors);
  }

  return students;
}

/**
 * Import students from an Excel file into a class
 */
export async function importStudentsFromExcel(
  fileUri: string,
  userId: string,
  classId: string
): Promise<ImportResult> {
  const errors: string[] = [];

  try {
    // Parse Excel file
    const excelStudents = await parseExcelFile(fileUri);

    if (excelStudents.length === 0) {
      return {
        success: false,
        studentsImported: 0,
        errors: ['Aucun élève valide trouvé dans le fichier'],
      };
    }

    // Rapprochement avec les élèves déjà dans la classe (lot E : élèves récupérés).
    const [current, mappings] = await Promise.all([
      getStudentsByClassId(classId),
      getLocalMappingsByClassId(classId),
    ]);
    const nameById = new Map(mappings.map((m) => [m.studentId, m.fullName]));
    const plan = planExcelImport(
      excelStudents,
      current.map((st) => ({ id: st.id, pseudo: st.pseudo, fullName: nameById.get(st.id) ?? null }))
    );

    const studentIds = plan.toCreate.length > 0
      ? await createStudentsBatch(
          userId,
          plan.toCreate.map((s) => ({ pseudo: generatePseudonym(s.firstName, s.lastName), classId }))
        )
      : [];

    // Vrais noms : RGPD, jamais synchronisés.
    const mappingsToCreate = [
      ...plan.toCreate.map((s, index) => ({ studentId: studentIds[index], ...s })),
      ...plan.toLink.map((l) => ({ studentId: l.studentId, ...l.row })),
    ].map((m) => ({
      studentId: m.studentId,
      firstName: m.firstName,
      lastName: m.lastName,
      fullName: generateFullName(m.firstName, m.lastName),
    }));
    if (mappingsToCreate.length > 0) {
      await createLocalMappingsBatch(mappingsToCreate);
    }

    console.log('[ExcelImport] Imported', studentIds.length, 'new,', plan.toLink.length, 'linked,',
      plan.alreadyThere.length, 'already there,', plan.byHand.length, 'by hand');

    return {
      success: true,
      studentsImported: studentIds.length,
      studentsLinked: plan.toLink.length,
      alreadyPresent: plan.alreadyThere.length,
      toLinkByHand: plan.byHand.map((s) => generateFullName(s.firstName, s.lastName)),
      errors: [],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur inconnue';
    console.error('[ExcelImport] Import failed:', message);

    return {
      success: false,
      studentsImported: 0,
      errors: [message],
    };
  }
}
