import * as XLSX from 'xlsx';
import {
  BLUEPRINT_LIMITS,
  type FormLevel,
  type Gender,
  type StudentRecord,
} from '../types/discipline';
import { deriveYearFromClassName } from './csvStudents';

export interface ExcelImportRow {
  rowIndex: number;
  bilLabel: string;
  studentCode: string;
  fullName: string;
  className: string;
  formLevel: FormLevel;
  gender: Gender;
  guardianName: string;
  duplicateReason: string | null;
  validationError: string | null;
  willImport: boolean;
}

export interface ExcelParseResult {
  fileName: string;
  sheetNames: string[];
  selectedSheet: string;
  detectedColumns: {
    bil: boolean;
    namaMurid: boolean;
    kelas: boolean;
    idMurid: boolean;
    tahun: boolean;
    jantina: boolean;
  };
  rows: ExcelImportRow[];
  totalRows: number;
  validNewCount: number;
  duplicateCount: number;
  invalidCount: number;
}

function normalizeHeader(cell: unknown): string {
  return String(cell ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeIdentity(fullName: string, className: string): string {
  const cleanName = fullName.trim().toUpperCase().replace(/\s+/g, ' ');
  const cleanClass = className.trim().toUpperCase().replace(/\s+/g, ' ');
  return `${cleanName}::${cleanClass}`;
}

function makeDeterministicCode(fullName: string, className: string, rowNum: number): string {
  const input = `${fullName.toUpperCase()}::${className.toUpperCase()}`;
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  const shortHash = hash.toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `M-${shortHash}-${String(rowNum).padStart(2, '0')}`.slice(
    0,
    BLUEPRINT_LIMITS.studentCodeMax
  );
}

function parseYearCell(rawYear: string, className: string): FormLevel {
  const cleaned = rawYear.trim();
  const numMatch = cleaned.match(/([1-6])/);
  if (numMatch) {
    return `Tahun ${numMatch[1]}` as FormLevel;
  }
  return deriveYearFromClassName(className);
}

export function validateExcelFile(file: File): void {
  const nameLower = file.name.toLowerCase();
  if (!nameLower.endsWith('.xlsx') && !nameLower.endsWith('.xls')) {
    throw new Error(
      'Format fail tidak sah. Sila pilih fail Excel (.xlsx atau .xls) sahaja.'
    );
  }
  if (file.size === 0) {
    throw new Error('Fail Excel yang dipilih adalah kosong (0 bait).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Saiz fail Excel melebihi had maksimum 5 MB.');
  }
}

export async function readExcelWorkbook(file: File): Promise<XLSX.WorkBook> {
  validateExcelFile(file);
  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new Error('Fail Excel ini tidak mengandungi sebarang helaian (sheet).');
    }
    return workbook;
  } catch (err) {
    if (err instanceof Error && err.message.includes('helaian')) {
      throw err;
    }
    throw new Error(
      'Gagal membaca kandungan fail Excel. Pastikan fail tidak rosak atau dilindungi kata laluan.'
    );
  }
}

export function parseExcelSheet(
  workbook: XLSX.WorkBook,
  fileName: string,
  sheetName: string,
  existingStudents: StudentRecord[]
): ExcelParseResult {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Helaian "${sheetName}" tidak ditemui dalam fail Excel.`);
  }

  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rawRows.length === 0) {
    throw new Error(`Helaian "${sheetName}" adalah kosong.`);
  }

  // Locate header row (scan first 25 rows)
  let headerRowIdx = -1;
  let bilCol = -1;
  let nameCol = -1;
  let classCol = -1;
  let idCol = -1;
  let yearCol = -1;
  let genderCol = -1;

  const scanLimit = Math.min(rawRows.length, 25);
  for (let r = 0; r < scanLimit; r++) {
    const row = rawRows[r] || [];
    let foundBil = -1;
    let foundName = -1;
    let foundClass = -1;
    let foundId = -1;
    let foundYear = -1;
    let foundGender = -1;

    for (let c = 0; c < row.length; c++) {
      const h = normalizeHeader(row[c]);
      if (!h) continue;
      if (foundBil === -1 && (h === 'bil.' || h === 'bil' || h === 'no.' || h === 'no')) {
        foundBil = c;
      } else if (
        foundName === -1 &&
        (h === 'nama murid' || h === 'nama penuh' || h === 'nama' || h === 'student name')
      ) {
        foundName = c;
      } else if (
        foundClass === -1 &&
        (h === 'kelas' || h === 'nama kelas' || h === 'class')
      ) {
        foundClass = c;
      } else if (
        foundId === -1 &&
        (h === 'id murid' || h === 'kod murid' || h === 'no murid' || h === 'id')
      ) {
        foundId = c;
      } else if (
        foundYear === -1 &&
        (h === 'tahun' || h === 'darjah' || h === 'tingkatan')
      ) {
        foundYear = c;
      } else if (foundGender === -1 && (h === 'jantina' || h === 'gender')) {
        foundGender = c;
      }
    }

    if (foundName !== -1 && foundClass !== -1) {
      headerRowIdx = r;
      bilCol = foundBil;
      nameCol = foundName;
      classCol = foundClass;
      idCol = foundId;
      yearCol = foundYear;
      genderCol = foundGender;
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'Lajur wajib tidak ditemui. Pastikan fail Excel mengandungi lajur "Bil.", "Nama Murid" (atau "Nama"), dan "Kelas" (atau "Nama Kelas").'
    );
  }

  const existingIdentities = new Set<string>();
  const existingCodes = new Set<string>();
  for (const stu of existingStudents) {
    existingIdentities.add(normalizeIdentity(stu.fullName, stu.className));
    existingCodes.add(stu.studentCode.trim().toUpperCase());
  }

  const seenIdentitiesInFile = new Set<string>();
  const seenCodesInFile = new Set<string>();

  const parsedRows: ExcelImportRow[] = [];
  let seq = 0;

  for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
    const row = rawRows[r] || [];
    const rawName = String(row[nameCol] ?? '').trim();
    const rawClass = String(row[classCol] ?? '').trim();
    const rawBil = bilCol !== -1 ? String(row[bilCol] ?? '').trim() : '';
    const rawId = idCol !== -1 ? String(row[idCol] ?? '').trim() : '';
    const rawYear = yearCol !== -1 ? String(row[yearCol] ?? '').trim() : '';
    const rawGender = genderCol !== -1 ? String(row[genderCol] ?? '').trim().toUpperCase() : '';

    // Skip completely blank or repeated header rows
    if (!rawName && !rawClass) continue;
    const nameLower = rawName.toLowerCase();
    if (nameLower === 'nama' || nameLower === 'nama murid') continue;

    seq += 1;
    const bilLabel = rawBil || `${seq}.`;
    const fullName = rawName.replace(/\s+/g, ' ').slice(0, BLUEPRINT_LIMITS.personNameMax);
    const className = rawClass.replace(/\s+/g, ' ').toUpperCase().slice(0, BLUEPRINT_LIMITS.classNameMax);

    let validationError: string | null = null;
    if (fullName.length < 2) {
      validationError = 'Nama murid terlalu pendek atau kosong';
    } else if (className.length < 2) {
      validationError = 'Nama kelas tidak sah atau kosong';
    }

    const sanitizedId = rawId
      ? rawId
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, '-')
          .slice(0, BLUEPRINT_LIMITS.studentCodeMax)
      : '';
    const studentCode =
      sanitizedId.length >= 2
        ? sanitizedId
        : makeDeterministicCode(fullName, className, seq);

    const identityKey = normalizeIdentity(fullName, className);
    let duplicateReason: string | null = null;

    if (!validationError) {
      if (existingIdentities.has(identityKey) || (sanitizedId && existingCodes.has(studentCode))) {
        duplicateReason = 'Sudah wujud dalam pangkalan data';
      } else if (
        seenIdentitiesInFile.has(identityKey) ||
        (sanitizedId && seenCodesInFile.has(studentCode))
      ) {
        duplicateReason = 'Rekod berganda dalam fail Excel';
      }
    }

    seenIdentitiesInFile.add(identityKey);
    if (sanitizedId) seenCodesInFile.add(studentCode);

    const formLevel = rawYear
      ? parseYearCell(rawYear, className)
      : deriveYearFromClassName(className);
    const gender: Gender =
      rawGender === 'PEREMPUAN' || rawGender === 'P' ? 'Perempuan' : 'Lelaki';

    parsedRows.push({
      rowIndex: r + 1,
      bilLabel,
      studentCode,
      fullName,
      className,
      formLevel,
      gender,
      guardianName: 'Penjaga Berdaftar',
      duplicateReason,
      validationError,
      willImport: !validationError && !duplicateReason,
    });
  }

  if (parsedRows.length === 0) {
    throw new Error(
      'Tiada baris rekod murid ditemui di bawah pengepala lajur dalam fail Excel ini.'
    );
  }

  const validNewCount = parsedRows.filter((r) => r.willImport).length;
  const duplicateCount = parsedRows.filter((r) => r.duplicateReason !== null).length;
  const invalidCount = parsedRows.filter((r) => r.validationError !== null).length;

  return {
    fileName,
    sheetNames: workbook.SheetNames,
    selectedSheet: sheetName,
    detectedColumns: {
      bil: bilCol !== -1,
      namaMurid: nameCol !== -1,
      kelas: classCol !== -1,
      idMurid: idCol !== -1,
      tahun: yearCol !== -1,
      jantina: genderCol !== -1,
    },
    rows: parsedRows,
    totalRows: parsedRows.length,
    validNewCount,
    duplicateCount,
    invalidCount,
  };
}

export function downloadExcelTemplate(): void {
  const rows = [
    ['Bil.', 'Nama Murid', 'Kelas', 'Tahun', 'Jantina'],
    ['1.', 'MUHAMMAD RAYYAN BIN AZMAN', '5 ANGGERIK', 'Tahun 5', 'LELAKI'],
    ['2.', 'NUR DAMIA QAISARA BINTI HAFIZ', '5 ANGGERIK', 'Tahun 5', 'PEREMPUAN'],
    ['3.', 'ADAM MIKHAIL BIN RAZAK', '5 CEMPAKA', 'Tahun 5', 'LELAKI'],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 8 },
    { wch: 36 },
    { wch: 16 },
    { wch: 12 },
    { wch: 14 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Senarai Murid');
  XLSX.writeFile(workbook, 'Templat_Import_Murid_EDisiplin.xlsx');
}
