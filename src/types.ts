export type AppMode = 'live' | 'demo';

export const BRANCH_OPTIONS = [
  'CSE',
  'CSE(AI)',
  'CSE(AIML)',
  'CSE (CS)',
  'CSE (DS)',
  'EEE',
  'ECE',
  'CIVIL',
  'MECH',
  'IT',
  'Other',
] as const;

export type BranchOption = (typeof BRANCH_OPTIONS)[number];

export type ThemeId = 'words-to-words' | 'emojis-to-words' | 'riddles-four-clues';

export type Difficulty = 'Easy' | 'Moderate' | 'Hard';

export const THEME_META: Record<
  ThemeId,
  {
    id: ThemeId;
    title: string;
    subtitle: string;
    description: string;
    orderIndex: number;
  }
> = {
  'words-to-words': {
    id: 'words-to-words',
    title: 'WORDS TO WORDS',
    subtitle: 'Semantic Tech Association',
    description:
      'Four interconnected technical words point to a single core computer science or engineering concept.',
    orderIndex: 1,
  },
  'emojis-to-words': {
    id: 'emojis-to-words',
    title: 'EMOJIS TO WORDS',
    subtitle: 'Visual Symbol Decoding',
    description:
      'Decode four expressive emoji and symbol clues into the exact programming, AI, or systems term.',
    orderIndex: 2,
  },
  'riddles-four-clues': {
    id: 'riddles-four-clues',
    title: 'RIDDLES WITH FOUR CLUES',
    subtitle: 'Four-Line Tech Deduction',
    description:
      'Solve four clever engineering riddles designed to test intuition across C, Java, Python, DSA, DBMS, and AI.',
    orderIndex: 3,
  },
};

export type CompetitionStatus = 'not_started' | 'active' | 'paused' | 'ended';
export type ThemeOrderMode = 'free' | 'fixed';

export interface EventSettings {
  competitionStatus: CompetitionStatus;
  themeOrderMode: ThemeOrderMode;
  resultsPublished: boolean;
  tieBreakerByTime: boolean;
  updatedAt: string;
}

export interface CsvImportStatus {
  ok: boolean;
  totalQuestions: number;
  byTheme: Record<ThemeId, number>;
  error?: string;
}

export interface QuestionPublic {
  id: string;
  questionNumber: number;
  theme: ThemeId;
  difficulty: Difficulty;
  rawQuestion: string;
  clues: [string, string, string, string];
  marks: number;
  timeLimitSeconds: number;
  topic: string;
}

export interface QuestionAdmin extends QuestionPublic {
  correctAnswer: string;
  acceptedAnswers: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StudentPublic {
  id: string;
  fullName: string;
  rollNumber: string;
  branch: BranchOption;
  customBranch?: string;
  section: string;
  contactNumber: string;
  instructionsAccepted: boolean;
  disqualified: boolean;
  violationReason?: string;
  violatedAt?: string;
  mode: AppMode;
  createdAt: string;
}

export interface AdminPublic {
  id: string;
  name: string;
  email: string;
  role: 'admin';
}

export interface ThemeProgress {
  theme: ThemeId;
  status: 'locked' | 'available' | 'in_progress' | 'completed' | 'terminated';
  answeredCount: number;
  totalQuestions: number;
  difficulties: Difficulty[];
}

export interface ThemeSheetPayload {
  theme: ThemeId;
  status: 'in_progress' | 'completed' | 'terminated';
  questions: QuestionPublic[];
  answers: Record<string, string>;
  answeredCount: number;
  totalQuestions: number;
  violationReason?: string;
}

export interface ActiveQuizState {
  status: 'in_progress' | 'theme_completed' | 'all_completed' | 'terminated' | 'not_started';
  theme: ThemeId;
  questionIndex: number;
  totalQuestionsInTheme: number;
  question: QuestionPublic | null;
  questionStartedAt: string | null;
  questionExpiresAt: string | null;
  serverNow: string;
  remainingSeconds: number;
  violationReason?: string;
}

export interface ThemeScoreBreakdown {
  theme: ThemeId;
  title: string;
  score: number;
  maxScore: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  totalQuestions: number;
}

export interface StudentResultSummary {
  published: boolean;
  competitionStatus: CompetitionStatus;
  student: StudentPublic;
  completedThemesCount: number;
  totalThemesCount: number;
  totalAnswered: number;
  totalQuestions: number;
  totalScore: number;
  maxPossibleScore: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  completionTimeMs: number;
  rank: number | null;
  totalParticipantsRanked: number;
  themeBreakdown: ThemeScoreBreakdown[];
}

export interface LeaderboardEntry {
  rank: number;
  studentId: string;
  fullName: string;
  rollNumber: string;
  branch: BranchOption;
  customBranch?: string;
  section: string;
  contactNumber: string;
  totalScore: number;
  maxPossibleScore: number;
  correctCount: number;
  incorrectCount: number;
  skippedCount: number;
  totalAnswered: number;
  completionTimeMs: number;
  completedThemes: ThemeId[];
  disqualified: boolean;
  violationReason?: string;
  status: 'registered' | 'in_progress' | 'completed' | 'terminated';
  themeScores: Record<ThemeId, number>;
}

export interface BranchPerformanceStat {
  branch: BranchOption;
  registeredCount: number;
  completedCount: number;
  averageScore: number;
  highestScore: number;
}

export interface ThemePerformanceStat {
  theme: ThemeId;
  title: string;
  attemptsCount: number;
  averageScore: number;
  accuracyPercent: number;
}

export interface SubmissionReviewItem {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  branch: BranchOption;
  section: string;
  questionId: string;
  questionNumber: number;
  theme: ThemeId;
  difficulty: Difficulty;
  topic: string;
  clues: [string, string, string, string];
  submittedAnswer: string;
  correctAnswer: string;
  acceptedAnswers: string[];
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

export interface AdminOverviewPayload {
  mode: AppMode;
  csvImportStatus: CsvImportStatus;
  settings: EventSettings;
  kpis: {
    totalRegistered: number;
    activeParticipants: number;
    completedQuizzes: number;
    terminatedCount: number;
    totalQuestions: number;
    maxPossibleScore: number;
    averageScore: number;
  };
  leaderboard: LeaderboardEntry[];
  branchPerformance: BranchPerformanceStat[];
  themePerformance: ThemePerformanceStat[];
}
