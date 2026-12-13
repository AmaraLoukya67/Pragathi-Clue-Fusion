import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  BRANCH_OPTIONS,
  type AppMode,
  type BranchOption,
  type Difficulty,
  type ThemeId,
} from './src/types.ts';
import {
  clearSessionCookie,
  extractSessionFromRequest,
  setSessionCookie,
  signSessionToken,
  verifyCsrfProtection,
  type SessionPayload,
} from './server/auth.ts';
import { store } from './server/store.ts';

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

const VALID_THEMES: ThemeId[] = ['words-to-words', 'emojis-to-words', 'riddles-four-clues'];
const VALID_DIFFICULTIES: Difficulty[] = ['Easy', 'Moderate', 'Hard'];

function parseMode(raw: unknown): AppMode {
  return raw === 'demo' ? 'demo' : 'live';
}

function requireStudent(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = extractSessionFromRequest(req);
  if (!session || session.role !== 'student') {
    res.status(401).json({ error: 'Student authentication required.' });
    return;
  }
  const student = store.getStudentById(session.mode, session.sub);
  if (!student) {
    res.status(401).json({ error: 'Session expired or student record not found.' });
    return;
  }
  req.session = session;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = extractSessionFromRequest(req);
  if (!session || session.role !== 'admin') {
    res.status(403).json({ error: 'Administrator authorization required.' });
    return;
  }
  const admin = store.getAdminById(session.sub);
  if (!admin) {
    res.status(403).json({ error: 'Administrator session is invalid or expired.' });
    return;
  }
  req.session = session;
  next();
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (!verifyCsrfProtection(req)) {
      res.status(403).json({ error: 'Security check failed: invalid request origin or missing header.' });
      return;
    }
    next();
  });

  // =========================================================================
  // HEALTH & EVENT STATUS
  // =========================================================================
  app.get('/api/health', (_req: Request, res: Response) => {
    const csvImportStatus = store.getCsvImportStatus();
    res.json({
      ok: csvImportStatus.ok,
      datastore: 'local-server-store',
      firebaseConfigured: false,
      csvImportStatus,
      serverTime: new Date().toISOString(),
    });
  });

  app.get('/api/event/status', (req: Request, res: Response) => {
    const mode = parseMode(req.query.mode);
    res.json({
      mode,
      firebaseConfigured: false,
      csvImportStatus: store.getCsvImportStatus(),
      settings: store.getEventSettingsPublic(mode),
    });
  });

  // =========================================================================
  // STUDENT & ADMIN SESSION RECOVERY
  // =========================================================================
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.json({ authenticated: false, role: null, user: null, activeQuiz: null });
      return;
    }

    if (session.role === 'admin') {
      const admin = store.getAdminById(session.sub);
      if (!admin) {
        clearSessionCookie(req, res);
        res.json({ authenticated: false, role: null, user: null, activeQuiz: null });
        return;
      }
      res.json({
        authenticated: true,
        role: 'admin',
        mode: session.mode,
        admin,
        user: null,
        activeQuiz: null,
      });
      return;
    }

    const student = store.getStudentById(session.mode, session.sub);
    if (!student) {
      clearSessionCookie(req, res);
      res.json({ authenticated: false, role: null, user: null, activeQuiz: null });
      return;
    }

    const activeQuiz = store.getCurrentQuizState(session.mode, student.id);
    const settings = store.getEventSettingsPublic(session.mode);
    res.json({
      authenticated: true,
      role: 'student',
      mode: session.mode,
      user: student,
      admin: null,
      activeQuiz,
      settings,
      csvImportStatus: store.getCsvImportStatus(),
    });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const mode = parseMode(body.mode);
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const rollNumber = typeof body.rollNumber === 'string' ? body.rollNumber.trim().toUpperCase() : '';
      const branch = body.branch as BranchOption;
      const customBranch = typeof body.customBranch === 'string' ? body.customBranch.trim() : undefined;
      const section = typeof body.section === 'string' ? body.section.trim().toUpperCase() : '';
      const contactNumber = typeof body.contactNumber === 'string' ? body.contactNumber.trim() : '';

      if (fullName.length < 2 || fullName.length > 80) {
        res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
        return;
      }
      if (!/^[A-Z0-9]{5,20}$/.test(rollNumber)) {
        res.status(400).json({ error: 'Roll number must be 5–20 alphanumeric characters.' });
        return;
      }
      if (!BRANCH_OPTIONS.includes(branch)) {
        res.status(400).json({ error: 'Please select a valid branch.' });
        return;
      }
      if (branch === 'Other' && (!customBranch || customBranch.length < 2)) {
        res.status(400).json({ error: 'Please specify your branch name.' });
        return;
      }
      if (!section || section.length > 10) {
        res.status(400).json({ error: 'Section is required (e.g., A, B, C).' });
        return;
      }
      if (!/^[0-9]{10}$/.test(contactNumber)) {
        res.status(400).json({ error: 'Contact number must be a valid 10-digit mobile number.' });
        return;
      }

      const student = store.registerStudent(mode, {
        fullName,
        rollNumber,
        branch,
        customBranch,
        section,
        contactNumber,
      });

      const token = signSessionToken({ sub: student.id, role: 'student', mode });
      setSessionCookie(req, res, token);
      res.status(201).json({
        student,
        mode,
        settings: store.getEventSettingsPublic(mode),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const mode = parseMode(body.mode);
    const rollNumber = typeof body.rollNumber === 'string' ? body.rollNumber.trim().toUpperCase() : '';
    const contactNumber = typeof body.contactNumber === 'string' ? body.contactNumber.trim() : '';

    if (!rollNumber || !/^[0-9]{10}$/.test(contactNumber)) {
      res.status(400).json({ error: 'Roll number and registered 10-digit contact number are required.' });
      return;
    }

    const student = store.loginStudent(mode, { rollNumber, contactNumber });
    if (!student) {
      res.status(401).json({ error: 'Invalid roll number or registered contact number.' });
      return;
    }

    const token = signSessionToken({ sub: student.id, role: 'student', mode });
    setSessionCookie(req, res, token);
    const activeQuiz = store.getCurrentQuizState(mode, student.id);
    res.json({
      student,
      mode,
      activeQuiz,
      settings: store.getEventSettingsPublic(mode),
    });
  });

  app.post('/api/auth/demo-quick-login', (req: Request, res: Response) => {
    const student = store.createOrGetDemoVisitor();
    const token = signSessionToken({ sub: student.id, role: 'student', mode: 'demo' });
    setSessionCookie(req, res, token);
    const activeQuiz = store.getCurrentQuizState('demo', student.id);
    res.json({
      student,
      mode: 'demo',
      activeQuiz,
      settings: store.getEventSettingsPublic('demo'),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // =========================================================================
  // STUDENT QUIZ, VIOLATION LOCK & RESULTS ENDPOINTS
  // =========================================================================
  app.post('/api/quiz/accept-instructions', requireStudent, (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const student = store.acceptInstructions(session.mode, session.sub);
      res.json({ student });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save agreement.' });
    }
  });

  app.get('/api/quiz/themes', requireStudent, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const themes = store.getThemeProgress(session.mode, session.sub);
    const activeQuiz = store.getCurrentQuizState(session.mode, session.sub);
    const settings = store.getEventSettingsPublic(session.mode);
    const csvImportStatus = store.getCsvImportStatus();
    res.json({ themes, activeQuiz, settings, csvImportStatus });
  });

  app.post('/api/quiz/start-theme', requireStudent, (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const theme = req.body?.theme as ThemeId;
      if (!VALID_THEMES.includes(theme)) {
        res.status(400).json({ error: 'Invalid theme selected.' });
        return;
      }
      const sheet = store.getOrStartThemeSheet(session.mode, session.sub, theme, true);
      const quizState = store.startOrResumeTheme(session.mode, session.sub, theme);
      res.json({ quizState, sheet });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not start theme.' });
    }
  });

  app.get('/api/quiz/theme-sheet', requireStudent, (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const theme = req.query.theme as ThemeId;
      if (!VALID_THEMES.includes(theme)) {
        res.status(400).json({ error: 'Invalid theme requested.' });
        return;
      }
      const sheet = store.getOrStartThemeSheet(session.mode, session.sub, theme, true);
      const settings = store.getEventSettingsPublic(session.mode);
      const csvImportStatus = store.getCsvImportStatus();
      res.json({ sheet, settings, csvImportStatus });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to load theme questions.' });
    }
  });

  app.post('/api/quiz/save-answers', requireStudent, (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const body = req.body ?? {};
      const theme = body.theme as ThemeId;
      if (!VALID_THEMES.includes(theme)) {
        res.status(400).json({ error: 'Invalid theme.' });
        return;
      }
      const rawAnswers = body.answers;
      if (!rawAnswers || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
        res.status(400).json({ error: 'Answers payload must be an object.' });
        return;
      }
      const answers: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawAnswers as Record<string, unknown>)) {
        answers[k] = typeof v === 'string' ? v.slice(0, 300) : String(v ?? '').slice(0, 300);
      }
      const clearActive = Boolean(body.clearActive);
      const sheet = store.saveThemeAnswers(session.mode, session.sub, {
        theme,
        answers,
        clearActive,
      });
      res.json({ saved: true, sheet });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save answers.' });
    }
  });

  app.post('/api/quiz/submit-theme', requireStudent, (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const body = req.body ?? {};
      const theme = body.theme as ThemeId;
      if (!VALID_THEMES.includes(theme)) {
        res.status(400).json({ error: 'Invalid theme.' });
        return;
      }
      const rawAnswers = body.answers && typeof body.answers === 'object' ? body.answers : {};
      const answers: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawAnswers as Record<string, unknown>)) {
        answers[k] = typeof v === 'string' ? v.slice(0, 300) : String(v ?? '').slice(0, 300);
      }
      const result = store.submitThemeSheet(session.mode, session.sub, { theme, answers });
      res.json({ submitted: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Theme submission failed.' });
    }
  });

  app.post('/api/quiz/exit-arena', requireStudent, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    store.clearLastActiveTheme(session.mode, session.sub);
    res.json({ ok: true });
  });

  app.get('/api/quiz/current', requireStudent, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const quizState = store.getCurrentQuizState(session.mode, session.sub);
    const settings = store.getEventSettingsPublic(session.mode);
    res.json({ quizState, settings });
  });

  app.post('/api/quiz/violation', requireStudent, (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const reason =
        typeof req.body?.reason === 'string'
          ? req.body.reason
          : 'Tab switch or window exit detected during active challenge';
      const student = store.recordViolation(session.mode, session.sub, reason);
      res.json({ terminated: true, student });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Violation logging failed.' });
    }
  });

  app.get('/api/results/me', requireStudent, (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const result = store.getStudentResult(session.mode, session.sub);
      res.json({ result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to fetch results.' });
    }
  });

  // =========================================================================
  // ADMIN AUTH & PORTAL ENDPOINTS
  // =========================================================================
  app.get('/api/admin/auth-status', (req: Request, res: Response) => {
    const status = store.getAdminAuthStatus();
    const session = extractSessionFromRequest(req);
    const admin = session?.role === 'admin' ? store.getAdminById(session.sub) : null;
    res.json({
      ...status,
      authenticated: Boolean(admin),
      admin,
    });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const email = typeof body.email === 'string' ? body.email : undefined;
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Administrator passcode is required.' });
      return;
    }

    const status = store.getAdminAuthStatus();
    if (!status.configuredByEnv && !status.hasClaimedAdmin) {
      res.status(401).json({
        error: 'Organizer passcode is not configured yet. Please set the server passcode before signing in.',
      });
      return;
    }

    const admin = store.authenticateAdmin({ email, password });
    if (!admin) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    const token = signSessionToken({ sub: admin.id, role: 'admin', mode: 'live' });
    setSessionCookie(req, res, token);
    res.json({ admin });
  });

  app.get('/api/admin/overview', requireAdmin, (req: AuthedRequest, res: Response) => {
    const mode = parseMode(req.query.mode);
    res.json(store.getAdminOverview(mode));
  });

  app.post('/api/admin/students/:id/reset-violation', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const mode = parseMode(req.body?.mode);
      const student = store.resetViolation(mode, req.params.id);
      res.json({ student });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Reset failed.' });
    }
  });

  app.get('/api/admin/questions', requireAdmin, (req: AuthedRequest, res: Response) => {
    const mode = parseMode(req.query.mode);
    res.json({ questions: store.getAdminQuestions(mode) });
  });

  app.post('/api/admin/questions', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const mode = parseMode(body.mode);
      const theme = body.theme as ThemeId;
      const difficulty = body.difficulty as Difficulty;
      const topic = typeof body.topic === 'string' ? body.topic : 'General Tech';
      const clues: string[] = Array.isArray(body.clues)
        ? body.clues.map((v: unknown) => String(v))
        : [];
      const correctAnswer = typeof body.correctAnswer === 'string' ? body.correctAnswer : '';
      const acceptedAnswers: string[] = Array.isArray(body.acceptedAnswers)
        ? body.acceptedAnswers.map((v: unknown) => String(v))
        : [];
      const marks = typeof body.marks === 'number' ? body.marks : undefined;
      const timeLimitSeconds =
        typeof body.timeLimitSeconds === 'number' ? body.timeLimitSeconds : undefined;

      if (!VALID_THEMES.includes(theme)) {
        res.status(400).json({ error: 'Invalid theme selected.' });
        return;
      }
      if (!VALID_DIFFICULTIES.includes(difficulty)) {
        res.status(400).json({ error: 'Invalid difficulty selected.' });
        return;
      }
      if (clues.length !== 4 || clues.some((c: string) => !c.trim())) {
        res.status(400).json({ error: 'Every question must have exactly four non-empty clues.' });
        return;
      }
      if (!correctAnswer.trim()) {
        res.status(400).json({ error: 'Correct answer is required.' });
        return;
      }

      const created = store.createQuestion(mode, {
        theme,
        difficulty,
        topic,
        clues: [clues[0], clues[1], clues[2], clues[3]],
        correctAnswer,
        acceptedAnswers,
        marks,
        timeLimitSeconds,
      });
      res.status(201).json({ question: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to add question.' });
    }
  });

  app.put('/api/admin/questions/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const mode = parseMode(body.mode);
      const updated = store.updateQuestion(mode, req.params.id, {
        theme: body.theme,
        difficulty: body.difficulty,
        topic: body.topic,
        clues: body.clues,
        correctAnswer: body.correctAnswer,
        acceptedAnswers: body.acceptedAnswers,
        marks: body.marks,
        timeLimitSeconds: body.timeLimitSeconds,
      });
      res.json({ question: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update question.' });
    }
  });

  app.delete('/api/admin/questions/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const mode = parseMode(req.query.mode);
      store.deleteQuestion(mode, req.params.id);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete question.' });
    }
  });

  app.post('/api/admin/questions/bulk', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const mode = parseMode(body.mode);
      const items = Array.isArray(body.questions) ? body.questions : [];
      if (items.length === 0) {
        res.status(400).json({ error: 'Provide an array of questions to import.' });
        return;
      }
      const created = store.bulkImportQuestions(mode, items);
      res.status(201).json({ importedCount: created.length, questions: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk import failed.' });
    }
  });

  app.get('/api/admin/submissions', requireAdmin, (req: AuthedRequest, res: Response) => {
    const mode = parseMode(req.query.mode);
    res.json({ submissions: store.getSubmissionsForReview(mode) });
  });

  app.patch('/api/admin/submissions/:id/override', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const mode = parseMode(body.mode);
      const marksAwarded = Number(body.marksAwarded);
      const isCorrect = Boolean(body.isCorrect);
      const overrideNote = typeof body.overrideNote === 'string' ? body.overrideNote : undefined;

      if (!Number.isFinite(marksAwarded)) {
        res.status(400).json({ error: 'Valid numeric marksAwarded is required.' });
        return;
      }
      const submission = store.overrideSubmissionMarks(mode, req.params.id, {
        marksAwarded,
        isCorrect,
        overrideNote,
      });
      res.json({ submission });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Override failed.' });
    }
  });

  app.patch('/api/admin/settings', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const mode = parseMode(body.mode);
      const settings = store.updateSettings(mode, {
        competitionStatus: body.competitionStatus,
        themeOrderMode: body.themeOrderMode,
        resultsPublished: body.resultsPublished,
        tieBreakerByTime: body.tieBreakerByTime,
      });
      res.json({ settings });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update settings.' });
    }
  });

  app.get('/api/admin/export-csv', requireAdmin, (req: AuthedRequest, res: Response) => {
    const mode = parseMode(req.query.mode);
    const csv = store.exportCsvResults(mode);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="clue-fusion-strides-2k27-${mode}-results.csv"`
    );
    res.send(csv);
  });

  app.post('/api/admin/demo/reset', requireAdmin, (_req: AuthedRequest, res: Response) => {
    store.resetDemo();
    res.json({ ok: true });
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC SERVING
  // =========================================================================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CLUE FUSION · STRIDES 2K27 server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
