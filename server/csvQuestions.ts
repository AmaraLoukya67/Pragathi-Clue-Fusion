import fs from 'node:fs';
import path from 'node:path';
import type { CsvImportStatus, Difficulty, QuestionAdmin, ThemeId } from '../src/types.ts';

export const CSV_QUESTIONS_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Clue_Fusion_Questions_69dc6f4e.csv'
);

export const EXPECTED_TOTAL_QUESTIONS = 45;
export const EXPECTED_PER_THEME = 15;

export interface CsvLoadResult {
  status: CsvImportStatus;
  questions: QuestionAdmin[];
}

function parseCsvRows(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  // Strip UTF-8 BOM if present
  const input = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

function mapTheme(rawTheme: string): ThemeId | null {
  const normalized = rawTheme.trim().toLowerCase();
  if (normalized.includes('words to words') || normalized.startsWith('theme 1')) {
    return 'words-to-words';
  }
  if (normalized.includes('emojis to words') || normalized.startsWith('theme 2')) {
    return 'emojis-to-words';
  }
  if (normalized.includes('riddles') || normalized.startsWith('theme 3')) {
    return 'riddles-four-clues';
  }
  return null;
}

function mapDifficulty(rawDifficulty: string): Difficulty | null {
  const normalized = rawDifficulty.trim().toLowerCase();
  if (normalized === 'easy') return 'Easy';
  if (normalized === 'moderate') return 'Moderate';
  if (normalized === 'hard') return 'Hard';
  return null;
}

function extractFourClues(
  theme: ThemeId,
  rawQuestion: string
): [string, string, string, string] | null {
  const cleaned = rawQuestion.replace(/\r\n/g, '\n').trim();
  let parts: string[] = [];

  if (theme === 'words-to-words') {
    parts = cleaned
      .split(/\s*•\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
  } else if (theme === 'emojis-to-words') {
    parts = cleaned
      .split(/\s*\+\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
  } else {
    parts = cleaned
      .split('\n')
      .map((p) => p.trim())
      .filter(Boolean);
  }

  if (parts.length !== 4) {
    return null;
  }
  return [parts[0], parts[1], parts[2], parts[3]];
}

export function loadCsvQuestions(): CsvLoadResult {
  const emptyCounts: Record<ThemeId, number> = {
    'words-to-words': 0,
    'emojis-to-words': 0,
    'riddles-four-clues': 0,
  };

  try {
    if (!fs.existsSync(CSV_QUESTIONS_PATH)) {
      return {
        status: {
          ok: false,
          totalQuestions: 0,
          byTheme: emptyCounts,
          error: `Attached question sheet not found at ${CSV_QUESTIONS_PATH}.`,
        },
        questions: [],
      };
    }

    const rawCsv = fs.readFileSync(CSV_QUESTIONS_PATH, 'utf8');
    const rows = parseCsvRows(rawCsv);
    if (rows.length < 2) {
      return {
        status: {
          ok: false,
          totalQuestions: 0,
          byTheme: emptyCounts,
          error: 'Attached question sheet is empty or missing rows.',
        },
        questions: [],
      };
    }

    const header = rows[0].map((h) => h.trim().toLowerCase());
    const themeIdx = header.indexOf('theme');
    const diffIdx = header.indexOf('difficulty');
    const numIdx = header.indexOf('question number');
    const qIdx = header.indexOf('question');

    if (themeIdx === -1 || diffIdx === -1 || numIdx === -1 || qIdx === -1) {
      return {
        status: {
          ok: false,
          totalQuestions: 0,
          byTheme: emptyCounts,
          error:
            'Attached question sheet has invalid columns. Expected Theme, Difficulty, Question Number, Question.',
        },
        questions: [],
      };
    }

    const now = new Date().toISOString();
    const questions: QuestionAdmin[] = [];
    const byTheme: Record<ThemeId, number> = {
      'words-to-words': 0,
      'emojis-to-words': 0,
      'riddles-four-clues': 0,
    };

    for (let r = 1; r < rows.length; r++) {
      const cells = rows[r];
      const theme = mapTheme(cells[themeIdx] ?? '');
      const difficulty = mapDifficulty(cells[diffIdx] ?? '');
      const questionNumber = Number.parseInt((cells[numIdx] ?? '').trim(), 10);
      const rawQuestion = (cells[qIdx] ?? '').replace(/\r\n/g, '\n').trim();

      if (!theme || !difficulty || !Number.isFinite(questionNumber) || !rawQuestion) {
        return {
          status: {
            ok: false,
            totalQuestions: questions.length,
            byTheme,
            error: `Invalid row ${r + 1} in attached question sheet.`,
          },
          questions: [],
        };
      }

      const clues = extractFourClues(theme, rawQuestion);
      if (!clues) {
        return {
          status: {
            ok: false,
            totalQuestions: questions.length,
            byTheme,
            error: `Row ${r + 1} (Theme ${theme}, Question ${questionNumber}) does not contain 4 clues.`,
          },
          questions: [],
        };
      }

      byTheme[theme] += 1;
      const marks = difficulty === 'Easy' ? 10 : difficulty === 'Moderate' ? 20 : 30;
      const timeLimitSeconds = difficulty === 'Easy' ? 45 : difficulty === 'Moderate' ? 60 : 75;

      questions.push({
        id: `csv-${theme}-${questionNumber}`,
        questionNumber,
        theme,
        difficulty,
        rawQuestion,
        clues,
        marks,
        timeLimitSeconds,
        topic: '',
        correctAnswer: '',
        acceptedAnswers: [],
        createdAt: now,
        updatedAt: now,
      });
    }

    if (
      questions.length !== EXPECTED_TOTAL_QUESTIONS ||
      byTheme['words-to-words'] !== EXPECTED_PER_THEME ||
      byTheme['emojis-to-words'] !== EXPECTED_PER_THEME ||
      byTheme['riddles-four-clues'] !== EXPECTED_PER_THEME
    ) {
      return {
        status: {
          ok: false,
          totalQuestions: questions.length,
          byTheme,
          error: `Expected 45 questions (15 per theme), but found ${questions.length}.`,
        },
        questions: [],
      };
    }

    return {
      status: {
        ok: true,
        totalQuestions: questions.length,
        byTheme,
      },
      questions,
    };
  } catch (err) {
    return {
      status: {
        ok: false,
        totalQuestions: 0,
        byTheme: emptyCounts,
        error:
          err instanceof Error
            ? `Failed to access attached question sheet: ${err.message}`
            : 'Failed to access attached question sheet.',
      },
      questions: [],
    };
  }
}
