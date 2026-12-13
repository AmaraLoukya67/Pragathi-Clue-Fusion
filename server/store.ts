import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  BRANCH_OPTIONS,
  THEME_META,
  type ActiveQuizState,
  type AdminOverviewPayload,
  type AdminPublic,
  type AppMode,
  type BranchOption,
  type BranchPerformanceStat,
  type CompetitionStatus,
  type CsvImportStatus,
  type Difficulty,
  type EventSettings,
  type LeaderboardEntry,
  type QuestionAdmin,
  type QuestionPublic,
  type StudentPublic,
  type StudentResultSummary,
  type SubmissionReviewItem,
  type ThemeId,
  type ThemeOrderMode,
  type ThemePerformanceStat,
  type ThemeProgress,
  type ThemeScoreBreakdown,
  type ThemeSheetPayload,
} from '../src/types.ts';
import { verifySecret } from './auth.ts';
import { loadCsvQuestions } from './csvQuestions.ts';
import { buildDemoSeedRecords } from './seedData.ts';

export interface StoredStudent extends StudentPublic {
  passcodeHash?: string;
  savedAnswers?: Record<string, string>;
  lastActiveTheme?: ThemeId | null;
}

export interface StoredAttempt {
  id: string;
  studentId: string;
  theme: ThemeId;
  questionIds: string[];
  currentIndex: number;
  questionStartedAt: string | null;
  questionExpiresAt: string | null;
  status: 'in_progress' | 'completed' | 'terminated';
  startedAt: string;
  completedAt: string | null;
  violationReason?: string;
}

export interface StoredSubmission {
  id: string;
  attemptId: string;
  studentId: string;
  questionId: string;
  theme: ThemeId;
  difficulty: Difficulty;
  submittedAnswer: string;
  isCorrect: boolean;
  skipped: boolean;
  timedOut: boolean;
  marksAwarded: number;
  maxMarks: number;
  overriddenByAdmin: boolean;
  overrideNote?: string;
  timeTakenMs: number;
  submittedAt: string;
}

export interface StoredAdmin {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

interface InternalSettings {
  competitionStatus: CompetitionStatus;
  themeOrderMode: ThemeOrderMode;
  resultsPublished: boolean;
  tieBreakerByTime: boolean;
  updatedAt: string;
}

interface DatabaseSlice {
  students: StoredStudent[];
  questions: QuestionAdmin[];
  attempts: StoredAttempt[];
  submissions: StoredSubmission[];
  admins: StoredAdmin[];
  settings: InternalSettings;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const LIVE_DB_FILE = path.join(DATA_DIR, 'live-competition.json');

const THEME_SEQUENCE: ThemeId[] = ['words-to-words', 'emojis-to-words', 'riddles-four-clues'];

export function normalizeAnswer(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function defaultMarksForDifficulty(diff: Difficulty): number {
  if (diff === 'Easy') return 10;
  if (diff === 'Moderate') return 20;
  return 30;
}

function toPublicQuestion(q: QuestionAdmin): QuestionPublic {
  return {
    id: q.id,
    questionNumber: q.questionNumber,
    theme: q.theme,
    difficulty: q.difficulty,
    rawQuestion: q.rawQuestion,
    clues: q.clues,
    marks: q.marks,
    timeLimitSeconds: q.timeLimitSeconds,
    topic: q.topic,
  };
}

function toPublicStudent(s: StoredStudent): StudentPublic {
  return {
    id: s.id,
    fullName: s.fullName,
    rollNumber: s.rollNumber,
    branch: s.branch,
    customBranch: s.customBranch,
    section: s.section,
    contactNumber: s.contactNumber,
    instructionsAccepted: s.instructionsAccepted,
    disqualified: Boolean(s.disqualified),
    violationReason: s.violationReason,
    violatedAt: s.violatedAt,
    mode: s.mode,
    createdAt: s.createdAt,
  };
}

function sortQuestions(questions: QuestionAdmin[]): QuestionAdmin[] {
  return [...questions].sort((a, b) => {
    const tDiff = THEME_SEQUENCE.indexOf(a.theme) - THEME_SEQUENCE.indexOf(b.theme);
    if (tDiff !== 0) return tDiff;
    return a.questionNumber - b.questionNumber;
  });
}

function createDefaultSettings(): InternalSettings {
  return {
    competitionStatus: 'active',
    themeOrderMode: 'free',
    resultsPublished: false,
    tieBreakerByTime: true,
    updatedAt: new Date().toISOString(),
  };
}

function mergeCsvQuestionsWithSavedKeys(
  csvQuestions: QuestionAdmin[],
  savedQuestions: Partial<QuestionAdmin>[] | undefined
): QuestionAdmin[] {
  const savedMap = new Map<string, Partial<QuestionAdmin>>();
  if (Array.isArray(savedQuestions)) {
    for (const q of savedQuestions) {
      if (q && typeof q.id === 'string' && q.id.startsWith('csv-')) {
        savedMap.set(q.id, q);
      }
    }
  }

  return sortQuestions(
    csvQuestions.map((csvQ) => {
      const existing = savedMap.get(csvQ.id);
      if (!existing) return structuredClone(csvQ);
      return {
        ...csvQ,
        topic: typeof existing.topic === 'string' ? existing.topic : csvQ.topic,
        correctAnswer:
          typeof existing.correctAnswer === 'string' ? existing.correctAnswer : csvQ.correctAnswer,
        acceptedAnswers: Array.isArray(existing.acceptedAnswers)
          ? existing.acceptedAnswers
          : csvQ.acceptedAnswers,
        marks:
          typeof existing.marks === 'number' && existing.marks >= 0 ? existing.marks : csvQ.marks,
        timeLimitSeconds:
          typeof existing.timeLimitSeconds === 'number' && existing.timeLimitSeconds >= 15
            ? existing.timeLimitSeconds
            : csvQ.timeLimitSeconds,
        updatedAt: typeof existing.updatedAt === 'string' ? existing.updatedAt : csvQ.updatedAt,
      };
    })
  );
}

function saveLiveSlice(slice: DatabaseSlice): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${LIVE_DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(slice, null, 2), 'utf8');
  fs.renameSync(tmpFile, LIVE_DB_FILE);
}

function loadLiveSlice(csvQuestions: QuestionAdmin[], csvOk: boolean): DatabaseSlice {
  const defaultSettings = createDefaultSettings();
  const initial: DatabaseSlice = {
    students: [],
    questions: csvOk ? structuredClone(sortQuestions(csvQuestions)) : [],
    attempts: [],
    submissions: [],
    admins: [],
    settings: defaultSettings,
  };

  try {
    if (fs.existsSync(LIVE_DB_FILE)) {
      const raw = fs.readFileSync(LIVE_DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSlice>;

      const syncedQuestions = csvOk
        ? mergeCsvQuestionsWithSavedKeys(csvQuestions, parsed.questions)
        : [];
      const validQIds = new Set(syncedQuestions.map((q) => q.id));

      const rawStudents = Array.isArray(parsed.students) ? parsed.students : [];
      const cleanedStudents: StoredStudent[] = rawStudents.map((stu) => {
        const cleanedSaved: Record<string, string> = {};
        if (stu.savedAnswers && typeof stu.savedAnswers === 'object') {
          for (const [qId, ans] of Object.entries(stu.savedAnswers)) {
            if (validQIds.has(qId) && typeof ans === 'string') {
              cleanedSaved[qId] = ans;
            }
          }
        }
        return {
          ...stu,
          savedAnswers: cleanedSaved,
        };
      });

      const rawSubmissions = Array.isArray(parsed.submissions) ? parsed.submissions : [];
      const cleanedSubmissions = rawSubmissions.filter((sub) => validQIds.has(sub.questionId));

      const rawAttempts = Array.isArray(parsed.attempts) ? parsed.attempts : [];
      const cleanedAttempts = rawAttempts.filter((att) =>
        att.questionIds.some((qId) => validQIds.has(qId))
      );

      const slice: DatabaseSlice = {
        students: cleanedStudents,
        questions: syncedQuestions,
        attempts: cleanedAttempts,
        submissions: cleanedSubmissions,
        admins: Array.isArray(parsed.admins) ? parsed.admins : [],
        settings: parsed.settings ? { ...defaultSettings, ...parsed.settings } : defaultSettings,
      };

      const oldQCount = Array.isArray(parsed.questions) ? parsed.questions.length : 0;
      const hadNonCsv =
        Array.isArray(parsed.questions) &&
        parsed.questions.some((q) => !q?.id || !String(q.id).startsWith('csv-'));

      if (hadNonCsv || oldQCount !== syncedQuestions.length) {
        saveLiveSlice(slice);
      }

      return slice;
    }
  } catch (err) {
    console.error('Failed to load live competition store, initializing fresh store:', err);
  }

  saveLiveSlice(initial);
  return initial;
}

class CompetitionStore {
  private csvStatus: CsvImportStatus;
  private csvQuestions: QuestionAdmin[];
  private live: DatabaseSlice;
  private demo: DatabaseSlice;

  constructor() {
    const csvResult = loadCsvQuestions();
    this.csvStatus = csvResult.status;
    this.csvQuestions = csvResult.questions;
    if (!this.csvStatus.ok) {
      console.error('CSV QUESTION IMPORT ERROR:', this.csvStatus.error);
    } else {
      console.log(
        `Verified ${this.csvStatus.totalQuestions} questions imported from attached CSV sheet.`
      );
    }
    this.live = loadLiveSlice(this.csvQuestions, this.csvStatus.ok);
    this.demo = this.createInitialDemoSlice();
  }

  private createInitialDemoSlice(): DatabaseSlice {
    const questions = this.csvStatus.ok ? structuredClone(sortQuestions(this.csvQuestions)) : [];
    const seeded = buildDemoSeedRecords(questions);
    return {
      students: seeded.students,
      questions,
      attempts: seeded.attempts,
      submissions: seeded.submissions,
      admins: [],
      settings: {
        ...createDefaultSettings(),
        resultsPublished: true,
      },
    };
  }

  public getCsvImportStatus(): CsvImportStatus {
    return this.csvStatus;
  }

  private getSlice(mode: AppMode): DatabaseSlice {
    return mode === 'demo' ? this.demo : this.live;
  }

  private persist(mode: AppMode): void {
    if (mode === 'live') {
      saveLiveSlice(this.live);
    }
  }

  public resetDemo(): void {
    this.demo = this.createInitialDemoSlice();
  }

  public getEventSettingsPublic(mode: AppMode): EventSettings {
    const s = this.getSlice(mode).settings;
    return {
      competitionStatus: s.competitionStatus,
      themeOrderMode: s.themeOrderMode,
      resultsPublished: s.resultsPublished,
      tieBreakerByTime: s.tieBreakerByTime,
      updatedAt: s.updatedAt,
    };
  }

  public getAdminAuthStatus(): {
    configuredByEnv: boolean;
    hasClaimedAdmin: boolean;
  } {
    const configuredByEnv = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
    );
    return {
      configuredByEnv,
      hasClaimedAdmin: this.live.admins.length > 0,
    };
  }

  public authenticateAdmin(input: { email?: string; password: string }): AdminPublic | null {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      const a = Buffer.from(input.password, 'utf8');
      const b = Buffer.from(envPass, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return {
          id: 'env-admin',
          name: 'Event Administrator',
          email: input.email?.trim() || 'admin@pragati.edu',
          role: 'admin',
        };
      }
      return null;
    }

    if (this.live.admins.length === 0) return null;
    const targetEmail = input.email?.trim().toLowerCase();
    const candidate = targetEmail
      ? this.live.admins.find((a) => a.email === targetEmail)
      : this.live.admins[0];
    if (!candidate) return null;
    if (!verifySecret(input.password, candidate.passwordHash)) return null;
    return { id: candidate.id, name: candidate.name, email: candidate.email, role: 'admin' };
  }

  public getAdminById(id: string): AdminPublic | null {
    if (id === 'env-admin') {
      return { id: 'env-admin', name: 'Event Administrator', email: 'admin@pragati.edu', role: 'admin' };
    }
    const found = this.live.admins.find((a) => a.id === id);
    return found ? { id: found.id, name: found.name, email: found.email, role: 'admin' } : null;
  }

  public registerStudent(
    mode: AppMode,
    input: {
      fullName: string;
      rollNumber: string;
      branch: BranchOption;
      customBranch?: string;
      section: string;
      contactNumber: string;
    }
  ): StudentPublic {
    const slice = this.getSlice(mode);
    const normalizedRoll = input.rollNumber.trim().toUpperCase();

    const existing = slice.students.find((s) => s.rollNumber === normalizedRoll);
    if (existing) {
      throw new Error(`Roll number ${normalizedRoll} is already registered. Please sign in instead.`);
    }

    const student: StoredStudent = {
      id: `${mode}-stu-${crypto.randomUUID()}`,
      fullName: input.fullName.trim(),
      rollNumber: normalizedRoll,
      branch: input.branch,
      customBranch: input.branch === 'Other' ? input.customBranch?.trim() || 'Other' : undefined,
      section: input.section.trim().toUpperCase(),
      contactNumber: input.contactNumber.trim(),
      instructionsAccepted: false,
      disqualified: false,
      mode,
      savedAnswers: {},
      lastActiveTheme: null,
      createdAt: new Date().toISOString(),
    };
    slice.students.push(student);
    this.persist(mode);
    return toPublicStudent(student);
  }

  public loginStudent(
    mode: AppMode,
    input: { rollNumber: string; contactNumber: string }
  ): StudentPublic | null {
    const slice = this.getSlice(mode);
    const normalizedRoll = input.rollNumber.trim().toUpperCase();
    const normalizedContact = input.contactNumber.trim();
    const found = slice.students.find((s) => s.rollNumber === normalizedRoll);
    if (!found) return null;
    const a = Buffer.from(normalizedContact, 'utf8');
    const b = Buffer.from(found.contactNumber.trim(), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return toPublicStudent(found);
  }

  public createOrGetDemoVisitor(): StudentPublic {
    const slice = this.demo;
    const visitorRoll = '25A31A0599';
    const existing = slice.students.find((s) => s.rollNumber === visitorRoll);
    if (existing) {
      return toPublicStudent(existing);
    }
    const student: StoredStudent = {
      id: `demo-stu-visitor`,
      fullName: 'Guest Explorer (Demo)',
      rollNumber: visitorRoll,
      branch: 'CSE',
      section: 'A',
      contactNumber: '9000000000',
      instructionsAccepted: false,
      disqualified: false,
      mode: 'demo',
      savedAnswers: {},
      lastActiveTheme: null,
      createdAt: new Date().toISOString(),
    };
    slice.students.push(student);
    return toPublicStudent(student);
  }

  public getStudentById(mode: AppMode, id: string): StudentPublic | null {
    const found = this.getSlice(mode).students.find((s) => s.id === id);
    return found ? toPublicStudent(found) : null;
  }

  public getLastActiveTheme(mode: AppMode, studentId: string): ThemeId | null {
    const found = this.getSlice(mode).students.find((s) => s.id === studentId);
    return found?.lastActiveTheme || null;
  }

  public clearLastActiveTheme(mode: AppMode, studentId: string): void {
    const found = this.getSlice(mode).students.find((s) => s.id === studentId);
    if (!found) return;
    found.lastActiveTheme = null;
    this.persist(mode);
  }

  public acceptInstructions(mode: AppMode, studentId: string): StudentPublic {
    const slice = this.getSlice(mode);
    const found = slice.students.find((s) => s.id === studentId);
    if (!found) throw new Error('Student profile not found.');
    found.instructionsAccepted = true;
    this.persist(mode);
    return toPublicStudent(found);
  }

  public recordViolation(mode: AppMode, studentId: string, reason: string): StudentPublic {
    const slice = this.getSlice(mode);
    const student = slice.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student not found.');

    const nowIso = new Date().toISOString();
    student.disqualified = true;
    student.violationReason = reason.trim() || 'Tab switch or window close detected during test';
    student.violatedAt = nowIso;

    for (const attempt of slice.attempts) {
      if (attempt.studentId === studentId && attempt.status === 'in_progress') {
        attempt.status = 'terminated';
        attempt.completedAt = nowIso;
        attempt.questionStartedAt = null;
        attempt.questionExpiresAt = null;
        attempt.violationReason = student.violationReason;
      }
    }

    this.persist(mode);
    return toPublicStudent(student);
  }

  public resetViolation(mode: AppMode, studentId: string): StudentPublic {
    const slice = this.getSlice(mode);
    const student = slice.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student not found.');
    student.disqualified = false;
    student.violationReason = undefined;
    student.violatedAt = undefined;

    for (const attempt of slice.attempts) {
      if (attempt.studentId === studentId && attempt.status === 'terminated') {
        attempt.status = 'in_progress';
        attempt.completedAt = null;
        attempt.violationReason = undefined;
      }
    }
    this.persist(mode);
    return toPublicStudent(student);
  }

  public getThemeProgress(mode: AppMode, studentId: string): ThemeProgress[] {
    const slice = this.getSlice(mode);
    const student = slice.students.find((s) => s.id === studentId);
    const orderMode = slice.settings.themeOrderMode;

    const results: ThemeProgress[] = [];
    for (let i = 0; i < THEME_SEQUENCE.length; i++) {
      const theme = THEME_SEQUENCE[i];
      const themeQuestions = slice.questions
        .filter((q) => q.theme === theme)
        .sort((a, b) => a.questionNumber - b.questionNumber);
      const attempt = slice.attempts.find((a) => a.studentId === studentId && a.theme === theme);

      let answeredCount = 0;
      for (const q of themeQuestions) {
        const draftVal = student?.savedAnswers?.[q.id];
        if (typeof draftVal === 'string' && draftVal.trim().length > 0) {
          answeredCount += 1;
        } else {
          const sub = slice.submissions.find(
            (s) => s.studentId === studentId && s.questionId === q.id
          );
          if (sub && sub.submittedAnswer.trim().length > 0) {
            answeredCount += 1;
          }
        }
      }

      let status: ThemeProgress['status'] = 'available';
      if (student?.disqualified || attempt?.status === 'terminated') {
        status = 'terminated';
      } else if (attempt?.status === 'completed') {
        status = 'completed';
      } else if (attempt?.status === 'in_progress' || answeredCount > 0) {
        status = 'in_progress';
      } else if (orderMode === 'fixed' && i > 0) {
        const prevTheme = THEME_SEQUENCE[i - 1];
        const prevAttempt = slice.attempts.find(
          (a) => a.studentId === studentId && a.theme === prevTheme
        );
        if (!prevAttempt || prevAttempt.status !== 'completed') {
          status = 'locked';
        }
      }

      results.push({
        theme,
        status,
        answeredCount,
        totalQuestions: themeQuestions.length,
        difficulties: ['Easy', 'Moderate', 'Hard'],
      });
    }
    return results;
  }

  private ensureCsvLoaded(): void {
    if (!this.csvStatus.ok) {
      throw new Error(
        this.csvStatus.error ||
          'Attached question sheet could not be accessed. No replacement questions were generated.'
      );
    }
  }

  private ensureThemeAccessible(
    slice: DatabaseSlice,
    student: StoredStudent,
    theme: ThemeId
  ): void {
    this.ensureCsvLoaded();
    if (!student.instructionsAccepted) {
      throw new Error('Please review and accept the competition instructions first.');
    }
    if (slice.settings.competitionStatus !== 'active') {
      throw new Error(
        slice.settings.competitionStatus === 'paused'
          ? 'The competition is currently paused by the organizers.'
          : slice.settings.competitionStatus === 'ended'
          ? 'The competition has concluded.'
          : 'The competition has not started yet. Please wait for the organizers.'
      );
    }
    if (slice.settings.themeOrderMode === 'fixed') {
      const idx = THEME_SEQUENCE.indexOf(theme);
      if (idx > 0) {
        const prevTheme = THEME_SEQUENCE[idx - 1];
        const prevAttempt = slice.attempts.find(
          (a) => a.studentId === student.id && a.theme === prevTheme
        );
        if (!prevAttempt || prevAttempt.status !== 'completed') {
          throw new Error(
            `Fixed theme order is enabled. Complete "${THEME_META[prevTheme].title}" before starting this theme.`
          );
        }
      }
    }
  }

  private upsertSubmissionForQuestion(
    mode: AppMode,
    slice: DatabaseSlice,
    attempt: StoredAttempt,
    studentId: string,
    q: QuestionAdmin,
    rawAnswer: string,
    nowIso: string
  ): void {
    const cleanedAnswer = rawAnswer.trim();
    const skipped = cleanedAnswer.length === 0;
    const normSubmitted = normalizeAnswer(cleanedAnswer);
    const validTargets = [q.correctAnswer, ...q.acceptedAnswers]
      .map(normalizeAnswer)
      .filter(Boolean);

    const isCorrect = !skipped && validTargets.length > 0 && validTargets.includes(normSubmitted);
    const marksAwarded = isCorrect ? q.marks : 0;

    const existing = slice.submissions.find(
      (s) => s.studentId === studentId && s.questionId === q.id
    );
    const elapsedTotalMs = Math.max(
      1000,
      Date.now() - new Date(attempt.startedAt).getTime()
    );
    const perQuestionMs = Math.round(elapsedTotalMs / Math.max(1, attempt.questionIds.length));

    if (existing) {
      existing.attemptId = attempt.id;
      existing.submittedAnswer = cleanedAnswer;
      existing.skipped = skipped;
      existing.timedOut = false;
      if (!existing.overriddenByAdmin) {
        existing.isCorrect = isCorrect;
        existing.marksAwarded = marksAwarded;
      }
      existing.timeTakenMs = perQuestionMs;
      existing.submittedAt = nowIso;
    } else {
      slice.submissions.push({
        id: `${mode}-sub-${crypto.randomUUID()}`,
        attemptId: attempt.id,
        studentId,
        questionId: q.id,
        theme: q.theme,
        difficulty: q.difficulty,
        submittedAnswer: cleanedAnswer,
        isCorrect,
        skipped,
        timedOut: false,
        marksAwarded,
        maxMarks: q.marks,
        overriddenByAdmin: false,
        timeTakenMs: perQuestionMs,
        submittedAt: nowIso,
      });
    }
  }

  public getOrStartThemeSheet(
    mode: AppMode,
    studentId: string,
    theme: ThemeId,
    markActive = true
  ): ThemeSheetPayload {
    const slice = this.getSlice(mode);
    const student = slice.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student not found.');

    this.ensureCsvLoaded();

    const themeQuestions = slice.questions
      .filter((q) => q.theme === theme)
      .sort((a, b) => a.questionNumber - b.questionNumber);

    let attempt = slice.attempts.find((a) => a.studentId === studentId && a.theme === theme);

    if (!student.disqualified && (!attempt || attempt.status === 'in_progress')) {
      this.ensureThemeAccessible(slice, student, theme);
    }

    const nowIso = new Date().toISOString();
    if (!attempt && !student.disqualified) {
      attempt = {
        id: `${mode}-att-${crypto.randomUUID()}`,
        studentId,
        theme,
        questionIds: themeQuestions.map((q) => q.id),
        currentIndex: 0,
        questionStartedAt: nowIso,
        questionExpiresAt: null,
        status: 'in_progress',
        startedAt: nowIso,
        completedAt: null,
      };
      slice.attempts.push(attempt);
    }

    if (markActive && !student.disqualified) {
      student.lastActiveTheme = theme;
      this.persist(mode);
    } else if (!attempt) {
      this.persist(mode);
    }

    const answers: Record<string, string> = {};
    let answeredCount = 0;
    for (const q of themeQuestions) {
      const savedDraft = student.savedAnswers?.[q.id];
      const existingSub = slice.submissions.find(
        (s) => s.studentId === studentId && s.questionId === q.id
      );
      const val =
        typeof savedDraft === 'string'
          ? savedDraft
          : existingSub?.submittedAnswer || '';
      answers[q.id] = val;
      if (val.trim().length > 0) answeredCount += 1;
    }

    const status: ThemeSheetPayload['status'] = student.disqualified || attempt?.status === 'terminated'
      ? 'terminated'
      : attempt?.status === 'completed'
      ? 'completed'
      : 'in_progress';

    return {
      theme,
      status,
      questions: themeQuestions.map(toPublicQuestion),
      answers,
      answeredCount,
      totalQuestions: themeQuestions.length,
      violationReason: student.violationReason || attempt?.violationReason,
    };
  }

  public saveThemeAnswers(
    mode: AppMode,
    studentId: string,
    input: { theme: ThemeId; answers: Record<string, string>; clearActive?: boolean }
  ): ThemeSheetPayload {
    const slice = this.getSlice(mode);
    const student = slice.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student not found.');
    if (student.disqualified) {
      throw new Error('Your session has been terminated due to an anti-cheat tab-switch violation.');
    }
    this.ensureThemeAccessible(slice, student, input.theme);

    const themeQuestions = slice.questions
      .filter((q) => q.theme === input.theme)
      .sort((a, b) => a.questionNumber - b.questionNumber);

    const nowIso = new Date().toISOString();
    let attempt = slice.attempts.find(
      (a) => a.studentId === studentId && a.theme === input.theme
    );
    if (!attempt) {
      attempt = {
        id: `${mode}-att-${crypto.randomUUID()}`,
        studentId,
        theme: input.theme,
        questionIds: themeQuestions.map((q) => q.id),
        currentIndex: 0,
        questionStartedAt: nowIso,
        questionExpiresAt: null,
        status: 'in_progress',
        startedAt: nowIso,
        completedAt: null,
      };
      slice.attempts.push(attempt);
    }

    if (attempt.status === 'completed') {
      return this.getOrStartThemeSheet(mode, studentId, input.theme, !input.clearActive);
    }

    if (!student.savedAnswers) {
      student.savedAnswers = {};
    }

    for (const q of themeQuestions) {
      if (Object.prototype.hasOwnProperty.call(input.answers, q.id)) {
        const val = String(input.answers[q.id] ?? '');
        student.savedAnswers[q.id] = val;
        this.upsertSubmissionForQuestion(mode, slice, attempt, studentId, q, val, nowIso);
      }
    }

    if (input.clearActive) {
      student.lastActiveTheme = null;
    } else {
      student.lastActiveTheme = input.theme;
    }

    this.persist(mode);
    return this.getOrStartThemeSheet(mode, studentId, input.theme, !input.clearActive);
  }

  public submitThemeSheet(
    mode: AppMode,
    studentId: string,
    input: { theme: ThemeId; answers: Record<string, string> }
  ): { sheet: ThemeSheetPayload; allCompleted: boolean } {
    const slice = this.getSlice(mode);
    const student = slice.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student not found.');
    if (student.disqualified) {
      throw new Error('Your session has been terminated due to an anti-cheat tab-switch violation.');
    }

    this.ensureThemeAccessible(slice, student, input.theme);
    this.saveThemeAnswers(mode, studentId, {
      theme: input.theme,
      answers: input.answers,
      clearActive: true,
    });

    const themeQuestions = slice.questions
      .filter((q) => q.theme === input.theme)
      .sort((a, b) => a.questionNumber - b.questionNumber);
    const attempt = slice.attempts.find(
      (a) => a.studentId === studentId && a.theme === input.theme
    );

    const nowIso = new Date().toISOString();
    if (attempt) {
      for (const q of themeQuestions) {
        const val = student.savedAnswers?.[q.id] ?? '';
        this.upsertSubmissionForQuestion(mode, slice, attempt, studentId, q, val, nowIso);
      }
      attempt.status = 'completed';
      attempt.completedAt = nowIso;
      attempt.currentIndex = themeQuestions.length;
    }

    student.lastActiveTheme = null;
    this.persist(mode);

    const allCompleted = THEME_SEQUENCE.every((t) =>
      slice.attempts.some(
        (a) => a.studentId === studentId && a.theme === t && a.status === 'completed'
      )
    );

    return {
      sheet: this.getOrStartThemeSheet(mode, studentId, input.theme, false),
      allCompleted,
    };
  }

  public startOrResumeTheme(mode: AppMode, studentId: string, theme: ThemeId): ActiveQuizState {
    const sheet = this.getOrStartThemeSheet(mode, studentId, theme, true);
    return {
      status:
        sheet.status === 'terminated'
          ? 'terminated'
          : sheet.status === 'completed'
          ? 'theme_completed'
          : 'in_progress',
      theme,
      questionIndex: 0,
      totalQuestionsInTheme: sheet.totalQuestions,
      question: sheet.questions[0] || null,
      questionStartedAt: new Date().toISOString(),
      questionExpiresAt: null,
      serverNow: new Date().toISOString(),
      remainingSeconds: 0,
      violationReason: sheet.violationReason,
    };
  }

  public getCurrentQuizState(mode: AppMode, studentId: string): ActiveQuizState | null {
    const slice = this.getSlice(mode);
    const student = slice.students.find((s) => s.id === studentId);
    if (student?.disqualified) {
      return {
        status: 'terminated',
        theme: student.lastActiveTheme || 'words-to-words',
        questionIndex: 0,
        totalQuestionsInTheme: 0,
        question: null,
        questionStartedAt: null,
        questionExpiresAt: null,
        serverNow: new Date().toISOString(),
        remainingSeconds: 0,
        violationReason: student.violationReason,
      };
    }

    const activeTheme = student?.lastActiveTheme;
    if (!activeTheme) return null;
    const sheet = this.getOrStartThemeSheet(mode, studentId, activeTheme, false);
    if (sheet.status !== 'in_progress') return null;

    return {
      status: 'in_progress',
      theme: activeTheme,
      questionIndex: 0,
      totalQuestionsInTheme: sheet.totalQuestions,
      question: sheet.questions[0] || null,
      questionStartedAt: null,
      questionExpiresAt: null,
      serverNow: new Date().toISOString(),
      remainingSeconds: 0,
    };
  }

  private computeLeaderboard(mode: AppMode): LeaderboardEntry[] {
    const slice = this.getSlice(mode);
    const maxPossibleScore = slice.questions.reduce((acc, q) => acc + q.marks, 0);

    const entries: LeaderboardEntry[] = slice.students.map((stu) => {
      const stuSubs = slice.submissions.filter((sub) => sub.studentId === stu.id);
      const stuAttempts = slice.attempts.filter((att) => att.studentId === stu.id);

      const themeScores: Record<ThemeId, number> = {
        'words-to-words': 0,
        'emojis-to-words': 0,
        'riddles-four-clues': 0,
      };
      let totalScore = 0;
      let correctCount = 0;
      let incorrectCount = 0;
      let skippedCount = 0;
      let totalAnswered = 0;
      let completionTimeMs = 0;

      for (const sub of stuSubs) {
        totalScore += sub.marksAwarded;
        themeScores[sub.theme] = (themeScores[sub.theme] || 0) + sub.marksAwarded;
        const hasText = sub.submittedAnswer.trim().length > 0;
        if (hasText) totalAnswered += 1;
        if (sub.isCorrect) correctCount += 1;
        else if (sub.skipped || !hasText) skippedCount += 1;
        else incorrectCount += 1;
        completionTimeMs += sub.timeTakenMs;
      }

      const completedThemes = stuAttempts
        .filter((a) => a.status === 'completed')
        .map((a) => a.theme);

      let status: LeaderboardEntry['status'] = 'registered';
      if (stu.disqualified || stuAttempts.some((a) => a.status === 'terminated')) {
        status = 'terminated';
      } else if (completedThemes.length === THEME_SEQUENCE.length) {
        status = 'completed';
      } else if (stuAttempts.length > 0 || totalAnswered > 0) {
        status = 'in_progress';
      }

      return {
        rank: 0,
        studentId: stu.id,
        fullName: stu.fullName,
        rollNumber: stu.rollNumber,
        branch: stu.branch,
        customBranch: stu.customBranch,
        section: stu.section,
        contactNumber: stu.contactNumber,
        totalScore,
        maxPossibleScore,
        correctCount,
        incorrectCount,
        skippedCount,
        totalAnswered,
        completionTimeMs,
        completedThemes,
        disqualified: Boolean(stu.disqualified),
        violationReason: stu.violationReason,
        status,
        themeScores,
      };
    });

    entries.sort((a, b) => {
      if (a.disqualified !== b.disqualified) return a.disqualified ? 1 : -1;
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      if (slice.settings.tieBreakerByTime) {
        const aTime = a.totalAnswered > 0 ? a.completionTimeMs : Number.MAX_SAFE_INTEGER;
        const bTime = b.totalAnswered > 0 ? b.completionTimeMs : Number.MAX_SAFE_INTEGER;
        if (aTime !== bTime) return aTime - bTime;
      }
      return a.rollNumber.localeCompare(b.rollNumber);
    });

    entries.forEach((entry, index) => {
      entry.rank = index + 1;
    });

    return entries;
  }

  public getStudentResult(mode: AppMode, studentId: string): StudentResultSummary {
    const slice = this.getSlice(mode);
    const stu = slice.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student not found.');

    const leaderboard = this.computeLeaderboard(mode);
    const me = leaderboard.find((l) => l.studentId === studentId);
    const published = slice.settings.resultsPublished;

    const stuAttempts = slice.attempts.filter((a) => a.studentId === studentId);
    const completedThemesCount = stuAttempts.filter((a) => a.status === 'completed').length;
    const stuSubs = slice.submissions.filter((sub) => sub.studentId === studentId);

    const themeBreakdown: ThemeScoreBreakdown[] = THEME_SEQUENCE.map((theme) => {
      const qs = slice.questions.filter((q) => q.theme === theme);
      const subs = stuSubs.filter((s) => s.theme === theme);
      const maxScore = qs.reduce((acc, q) => acc + q.marks, 0);
      return {
        theme,
        title: THEME_META[theme].title,
        score: published ? subs.reduce((acc, s) => acc + s.marksAwarded, 0) : 0,
        maxScore,
        correctCount: published ? subs.filter((s) => s.isCorrect).length : 0,
        incorrectCount: published
          ? subs.filter((s) => !s.isCorrect && s.submittedAnswer.trim().length > 0).length
          : 0,
        skippedCount: published
          ? qs.length - subs.filter((s) => s.submittedAnswer.trim().length > 0).length
          : 0,
        totalQuestions: qs.length,
      };
    });

    const totalAnswered = slice.questions.filter((q) => {
      const draft = stu.savedAnswers?.[q.id];
      if (typeof draft === 'string' && draft.trim().length > 0) return true;
      return stuSubs.some((s) => s.questionId === q.id && s.submittedAnswer.trim().length > 0);
    }).length;

    return {
      published,
      competitionStatus: slice.settings.competitionStatus,
      student: toPublicStudent(stu),
      completedThemesCount,
      totalThemesCount: THEME_SEQUENCE.length,
      totalAnswered,
      totalQuestions: slice.questions.length,
      totalScore: published && me ? me.totalScore : 0,
      maxPossibleScore: slice.questions.reduce((acc, q) => acc + q.marks, 0),
      correctCount: published && me ? me.correctCount : 0,
      incorrectCount: published && me ? me.incorrectCount : 0,
      skippedCount: published && me ? me.skippedCount : 0,
      completionTimeMs: me ? me.completionTimeMs : 0,
      rank: published && me ? me.rank : null,
      totalParticipantsRanked: leaderboard.length,
      themeBreakdown,
    };
  }

  public getAdminOverview(mode: AppMode): AdminOverviewPayload {
    const slice = this.getSlice(mode);
    const leaderboard = this.computeLeaderboard(mode);

    const activeParticipants = leaderboard.filter((l) => l.status === 'in_progress').length;
    const completedQuizzes = leaderboard.filter((l) => l.status === 'completed').length;
    const terminatedCount = leaderboard.filter((l) => l.status === 'terminated').length;
    const scoredParticipants = leaderboard.filter((l) => l.totalAnswered > 0);
    const averageScore =
      scoredParticipants.length > 0
        ? Math.round(
            scoredParticipants.reduce((acc, item) => acc + item.totalScore, 0) /
              scoredParticipants.length
          )
        : 0;

    const branchPerformance: BranchPerformanceStat[] = BRANCH_OPTIONS.map((branch) => {
      const members = leaderboard.filter((l) => l.branch === branch);
      const completedMembers = members.filter((l) => l.status === 'completed');
      const activeOrCompleted = members.filter((l) => l.totalAnswered > 0);
      return {
        branch,
        registeredCount: members.length,
        completedCount: completedMembers.length,
        averageScore:
          activeOrCompleted.length > 0
            ? Math.round(
                activeOrCompleted.reduce((acc, m) => acc + m.totalScore, 0) /
                  activeOrCompleted.length
              )
            : 0,
        highestScore: members.length > 0 ? Math.max(...members.map((m) => m.totalScore)) : 0,
      };
    });

    const themePerformance: ThemePerformanceStat[] = THEME_SEQUENCE.map((theme) => {
      const themeSubs = slice.submissions.filter(
        (s) => s.theme === theme && s.submittedAnswer.trim().length > 0
      );
      const themeAttempts = slice.attempts.filter((a) => a.theme === theme);
      const correct = themeSubs.filter((s) => s.isCorrect).length;
      const totalMarks = themeSubs.reduce((acc, s) => acc + s.marksAwarded, 0);
      return {
        theme,
        title: THEME_META[theme].title,
        attemptsCount: themeAttempts.length,
        averageScore:
          themeAttempts.length > 0 ? Math.round(totalMarks / themeAttempts.length) : 0,
        accuracyPercent:
          themeSubs.length > 0 ? Math.round((correct / themeSubs.length) * 100) : 0,
      };
    });

    return {
      mode,
      csvImportStatus: this.csvStatus,
      settings: this.getEventSettingsPublic(mode),
      kpis: {
        totalRegistered: slice.students.length,
        activeParticipants,
        completedQuizzes,
        terminatedCount,
        totalQuestions: slice.questions.length,
        maxPossibleScore: slice.questions.reduce((acc, q) => acc + q.marks, 0),
        averageScore,
      },
      leaderboard,
      branchPerformance,
      themePerformance,
    };
  }

  public getAdminQuestions(mode: AppMode): QuestionAdmin[] {
    return sortQuestions(this.getSlice(mode).questions);
  }

  public createQuestion(
    mode: AppMode,
    input: {
      theme: ThemeId;
      difficulty: Difficulty;
      topic: string;
      clues: [string, string, string, string];
      correctAnswer: string;
      acceptedAnswers: string[];
      marks?: number;
      timeLimitSeconds?: number;
    }
  ): QuestionAdmin {
    const slice = this.getSlice(mode);
    const now = new Date().toISOString();
    const maxNum = slice.questions
      .filter((q) => q.theme === input.theme)
      .reduce((max, q) => Math.max(max, q.questionNumber), 0);
    const cleanedClues: [string, string, string, string] = [
      input.clues[0].trim(),
      input.clues[1].trim(),
      input.clues[2].trim(),
      input.clues[3].trim(),
    ];
    const separator =
      input.theme === 'words-to-words'
        ? ' • '
        : input.theme === 'emojis-to-words'
        ? ' + '
        : '\n';

    const question: QuestionAdmin = {
      id: `q-${crypto.randomUUID().slice(0, 8)}`,
      questionNumber: maxNum + 1,
      theme: input.theme,
      difficulty: input.difficulty,
      rawQuestion: cleanedClues.join(separator),
      topic: input.topic.trim(),
      clues: cleanedClues,
      correctAnswer: input.correctAnswer.trim(),
      acceptedAnswers: Array.from(
        new Set(
          [input.correctAnswer, ...input.acceptedAnswers].map((a) => a.trim()).filter(Boolean)
        )
      ),
      marks:
        Number.isFinite(input.marks) && (input.marks ?? 0) >= 0
          ? Number(input.marks)
          : defaultMarksForDifficulty(input.difficulty),
      timeLimitSeconds:
        Number.isFinite(input.timeLimitSeconds) && (input.timeLimitSeconds ?? 0) >= 15
          ? Number(input.timeLimitSeconds)
          : 60,
      createdAt: now,
      updatedAt: now,
    };
    slice.questions.push(question);
    this.persist(mode);
    return question;
  }

  public updateQuestion(
    mode: AppMode,
    id: string,
    input: Partial<{
      theme: ThemeId;
      difficulty: Difficulty;
      topic: string;
      clues: [string, string, string, string];
      correctAnswer: string;
      acceptedAnswers: string[];
      marks: number;
      timeLimitSeconds: number;
    }>
  ): QuestionAdmin {
    const slice = this.getSlice(mode);
    const q = slice.questions.find((item) => item.id === id);
    if (!q) throw new Error('Question not found.');

    if (input.theme) q.theme = input.theme;
    if (input.difficulty) q.difficulty = input.difficulty;
    if (typeof input.topic === 'string') q.topic = input.topic.trim();
    if (Array.isArray(input.clues) && input.clues.length === 4) {
      q.clues = [
        input.clues[0].trim(),
        input.clues[1].trim(),
        input.clues[2].trim(),
        input.clues[3].trim(),
      ];
      const sep =
        q.theme === 'words-to-words' ? ' • ' : q.theme === 'emojis-to-words' ? ' + ' : '\n';
      q.rawQuestion = q.clues.join(sep);
    }
    if (typeof input.correctAnswer === 'string') {
      q.correctAnswer = input.correctAnswer.trim();
    }
    if (Array.isArray(input.acceptedAnswers)) {
      q.acceptedAnswers = Array.from(
        new Set([q.correctAnswer, ...input.acceptedAnswers].map((a) => a.trim()).filter(Boolean))
      );
    } else if (typeof input.correctAnswer === 'string') {
      q.acceptedAnswers = Array.from(
        new Set([q.correctAnswer, ...q.acceptedAnswers].map((a) => a.trim()).filter(Boolean))
      );
    }
    if (typeof input.marks === 'number' && input.marks >= 0) {
      q.marks = input.marks;
    }
    if (typeof input.timeLimitSeconds === 'number' && input.timeLimitSeconds >= 15) {
      q.timeLimitSeconds = input.timeLimitSeconds;
    }
    q.updatedAt = new Date().toISOString();

    // Re-evaluate existing non-overridden submissions for this question
    const validTargets = [q.correctAnswer, ...q.acceptedAnswers]
      .map(normalizeAnswer)
      .filter(Boolean);
    for (const sub of slice.submissions) {
      if (sub.questionId !== q.id) continue;
      sub.maxMarks = q.marks;
      if (!sub.overriddenByAdmin) {
        const normSubmitted = normalizeAnswer(sub.submittedAnswer);
        const isCorrect =
          normSubmitted.length > 0 &&
          validTargets.length > 0 &&
          validTargets.includes(normSubmitted);
        sub.isCorrect = isCorrect;
        sub.marksAwarded = isCorrect ? q.marks : 0;
      }
    }

    this.persist(mode);
    return q;
  }

  public deleteQuestion(mode: AppMode, id: string): void {
    const slice = this.getSlice(mode);
    const idx = slice.questions.findIndex((item) => item.id === id);
    if (idx === -1) throw new Error('Question not found.');
    slice.questions.splice(idx, 1);
    this.persist(mode);
  }

  public bulkImportQuestions(
    mode: AppMode,
    items: Array<{
      theme: ThemeId;
      difficulty: Difficulty;
      topic?: string;
      clues: string[];
      correctAnswer: string;
      acceptedAnswers?: string[];
      marks?: number;
      timeLimitSeconds?: number;
    }>
  ): QuestionAdmin[] {
    const created: QuestionAdmin[] = [];
    for (const item of items) {
      if (!item.clues || item.clues.length !== 4 || !item.correctAnswer?.trim()) {
        continue;
      }
      created.push(
        this.createQuestion(mode, {
          theme: item.theme,
          difficulty: item.difficulty,
          topic: item.topic || '',
          clues: [item.clues[0], item.clues[1], item.clues[2], item.clues[3]],
          correctAnswer: item.correctAnswer,
          acceptedAnswers: item.acceptedAnswers || [],
          marks: item.marks,
          timeLimitSeconds: item.timeLimitSeconds,
        })
      );
    }
    return created;
  }

  public getSubmissionsForReview(mode: AppMode): SubmissionReviewItem[] {
    const slice = this.getSlice(mode);
    return slice.submissions
      .filter((sub) => sub.submittedAnswer.trim().length > 0 || sub.overriddenByAdmin)
      .map((sub) => {
        const stu = slice.students.find((s) => s.id === sub.studentId);
        const q = slice.questions.find((item) => item.id === sub.questionId);
        return {
          id: sub.id,
          studentId: sub.studentId,
          studentName: stu?.fullName || 'Unknown Student',
          rollNumber: stu?.rollNumber || 'UNKNOWN',
          branch: stu?.branch || 'CSE',
          section: stu?.section || '-',
          questionId: sub.questionId,
          questionNumber: q?.questionNumber || 0,
          theme: sub.theme,
          difficulty: sub.difficulty,
          topic: q?.topic || '',
          clues: q?.clues || ['', '', '', ''],
          submittedAnswer: sub.submittedAnswer,
          correctAnswer: q ? q.correctAnswer || 'Pending Answer Key' : '[Deleted Question]',
          acceptedAnswers: q?.acceptedAnswers || [],
          isCorrect: sub.isCorrect,
          skipped: sub.skipped,
          timedOut: sub.timedOut,
          marksAwarded: sub.marksAwarded,
          maxMarks: sub.maxMarks,
          overriddenByAdmin: sub.overriddenByAdmin,
          overrideNote: sub.overrideNote,
          timeTakenMs: sub.timeTakenMs,
          submittedAt: sub.submittedAt,
        };
      })
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

  public overrideSubmissionMarks(
    mode: AppMode,
    submissionId: string,
    input: { marksAwarded: number; isCorrect: boolean; overrideNote?: string }
  ): SubmissionReviewItem {
    const slice = this.getSlice(mode);
    const sub = slice.submissions.find((s) => s.id === submissionId);
    if (!sub) throw new Error('Submission not found.');
    if (input.marksAwarded < 0 || input.marksAwarded > sub.maxMarks * 2) {
      throw new Error(`Marks must be between 0 and ${sub.maxMarks * 2}.`);
    }
    sub.marksAwarded = Math.round(input.marksAwarded);
    sub.isCorrect = input.isCorrect;
    sub.overriddenByAdmin = true;
    sub.overrideNote = input.overrideNote?.trim() || 'Reviewed by organizer';
    this.persist(mode);

    const updated = this.getSubmissionsForReview(mode).find((item) => item.id === submissionId);
    if (!updated) throw new Error('Submission not found after update.');
    return updated;
  }

  public updateSettings(
    mode: AppMode,
    input: Partial<{
      competitionStatus: CompetitionStatus;
      themeOrderMode: ThemeOrderMode;
      resultsPublished: boolean;
      tieBreakerByTime: boolean;
    }>
  ): EventSettings {
    const slice = this.getSlice(mode);
    if (input.competitionStatus) slice.settings.competitionStatus = input.competitionStatus;
    if (input.themeOrderMode) slice.settings.themeOrderMode = input.themeOrderMode;
    if (typeof input.resultsPublished === 'boolean') {
      slice.settings.resultsPublished = input.resultsPublished;
    }
    if (typeof input.tieBreakerByTime === 'boolean') {
      slice.settings.tieBreakerByTime = input.tieBreakerByTime;
    }
    slice.settings.updatedAt = new Date().toISOString();
    this.persist(mode);
    return this.getEventSettingsPublic(mode);
  }

  public exportCsvResults(mode: AppMode): string {
    const leaderboard = this.computeLeaderboard(mode);
    const escapeCell = (val: string | number): string => {
      let str = String(val);
      if (/^[=+\-@]/.test(str)) {
        str = `'${str}`;
      }
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Rank',
      'Roll Number',
      'Full Name',
      'Branch',
      'Section',
      'Contact No',
      'Status',
      'Disqualified',
      'Total Score',
      'Max Possible Score',
      'Words To Words',
      'Emojis To Words',
      'Riddles With Four Clues',
      'Correct',
      'Incorrect',
      'Skipped',
      'Completion Time (sec)',
    ];

    const rows = leaderboard.map((row) => [
      row.rank,
      row.rollNumber,
      row.fullName,
      row.customBranch ? `${row.branch} (${row.customBranch})` : row.branch,
      row.section,
      row.contactNumber,
      row.status,
      row.disqualified ? 'YES' : 'NO',
      row.totalScore,
      row.maxPossibleScore,
      row.themeScores['words-to-words'] || 0,
      row.themeScores['emojis-to-words'] || 0,
      row.themeScores['riddles-four-clues'] || 0,
      row.correctCount,
      row.incorrectCount,
      row.skippedCount,
      (row.completionTimeMs / 1000).toFixed(1),
    ]);

    return [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\r\n');
  }
}

export const store = new CompetitionStore();
