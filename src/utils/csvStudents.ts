import { BLUEPRINT_LIMITS, type FormLevel, type Gender } from '../types/discipline';

export const SCHOOL_CSV_ASSET_PATH =
  `${import.meta.env.BASE_URL}assets/aistudio/SENARAI_NAMA_MURID_TERKINI_UPDATED_6_APRIL_2026_699691ce.csv`;

export interface ParsedCsvStudent {
  studentCode: string;
  fullName: string;
  className: string;
  formLevel: FormLevel;
  gender: Gender;
  guardianName: string;
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols;
}

export function deriveYearFromClassName(className: string): FormLevel {
  const match = className.trim().match(/^([1-6])\b/);
  if (match) {
    return `Tahun ${match[1]}` as FormLevel;
  }
  const formMatch = className.trim().match(/([1-6])/);
  if (formMatch) {
    return `Tahun ${formMatch[1]}` as FormLevel;
  }
  return 'Tahun 4';
}

export function parseStudentsFromCsvText(rawText: string): ParsedCsvStudent[] {
  const lines = rawText.split(/\r?\n/);
  const result: ParsedCsvStudent[] = [];
  const seenCodes = new Set<string>();

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Match numbered student rows like "1.,230101031254,NAME,..." or "32,230201010702,NAME,..."
    if (!/^\d+\.?,/.test(trimmed)) continue;

    const cols = splitCsvLine(trimmed);
    const rawId = (cols[1] || '').trim();
    const rawName = (cols[2] || '').trim();
    const rawClass = (cols[4] || '').trim();
    const rawGender = (cols[5] || '').trim().toUpperCase();

    if (!rawId || !rawName || !rawClass) continue;

    const studentCode = rawId
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '-')
      .slice(0, BLUEPRINT_LIMITS.studentCodeMax);

    if (studentCode.length < 2 || seenCodes.has(studentCode)) continue;
    seenCodes.add(studentCode);

    const fullName = rawName.slice(0, BLUEPRINT_LIMITS.personNameMax);
    const className = rawClass.slice(0, BLUEPRINT_LIMITS.classNameMax);
    const formLevel = deriveYearFromClassName(className);
    const gender: Gender = rawGender === 'PEREMPUAN' ? 'Perempuan' : 'Lelaki';

    result.push({
      studentCode,
      fullName,
      className,
      formLevel,
      gender,
      guardianName: 'Penjaga Berdaftar',
    });
  }

  return result;
}

export async function fetchSchoolCsvStudents(): Promise<ParsedCsvStudent[]> {
  const res = await fetch(SCHOOL_CSV_ASSET_PATH);
  if (!res.ok) {
    throw new Error('Gagal memuatkan fail senarai nama murid CSV.');
  }
  const text = await res.text();
  return parseStudentsFromCsvText(text);
}
