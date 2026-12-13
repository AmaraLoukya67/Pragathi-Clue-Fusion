import type { BranchOption, Difficulty, QuestionAdmin, ThemeId } from '../src/types.ts';

const NOW = '2026-12-10T08:00:00.000Z';

export interface DemoStudentSeed {
  id: string;
  fullName: string;
  rollNumber: string;
  branch: BranchOption;
  section: string;
  contactNumber: string;
  completedThemes: ThemeId[];
  scoreProfile: {
    'words-to-words': number;
    'emojis-to-words': number;
    'riddles-four-clues': number;
  };
  completionTimeMs: number;
}

export const DEMO_STUDENTS_SEED: DemoStudentSeed[] = [
  {
    id: 'demo-stu-1',
    fullName: 'Ananya Reddy',
    rollNumber: '24A31A0501',
    branch: 'CSE',
    section: 'A',
    contactNumber: '9876543210',
    completedThemes: ['words-to-words', 'emojis-to-words', 'riddles-four-clues'],
    scoreProfile: { 'words-to-words': 240, 'emojis-to-words': 220, 'riddles-four-clues': 260 },
    completionTimeMs: 412000,
  },
  {
    id: 'demo-stu-2',
    fullName: 'Rohan Kulkarni',
    rollNumber: '24A31A4214',
    branch: 'CSE(AIML)',
    section: 'B',
    contactNumber: '9876543211',
    completedThemes: ['words-to-words', 'emojis-to-words', 'riddles-four-clues'],
    scoreProfile: { 'words-to-words': 200, 'emojis-to-words': 240, 'riddles-four-clues': 210 },
    completionTimeMs: 448000,
  },
  {
    id: 'demo-stu-3',
    fullName: 'Sneha Verma',
    rollNumber: '25A31A4409',
    branch: 'CSE (DS)',
    section: 'A',
    contactNumber: '9876543212',
    completedThemes: ['words-to-words', 'emojis-to-words', 'riddles-four-clues'],
    scoreProfile: { 'words-to-words': 180, 'emojis-to-words': 180, 'riddles-four-clues': 190 },
    completionTimeMs: 495000,
  },
  {
    id: 'demo-stu-4',
    fullName: 'Karthikeya Naidu',
    rollNumber: '24A31A0422',
    branch: 'ECE',
    section: 'C',
    contactNumber: '9876543213',
    completedThemes: ['words-to-words', 'emojis-to-words', 'riddles-four-clues'],
    scoreProfile: { 'words-to-words': 150, 'emojis-to-words': 160, 'riddles-four-clues': 170 },
    completionTimeMs: 521000,
  },
  {
    id: 'demo-stu-5',
    fullName: 'Meghana Sai',
    rollNumber: '25A31A4318',
    branch: 'CSE(AI)',
    section: 'A',
    contactNumber: '9876543214',
    completedThemes: ['words-to-words', 'emojis-to-words', 'riddles-four-clues'],
    scoreProfile: { 'words-to-words': 140, 'emojis-to-words': 140, 'riddles-four-clues': 150 },
    completionTimeMs: 538000,
  },
  {
    id: 'demo-stu-6',
    fullName: 'Vikramaditya Rao',
    rollNumber: '24A31A4607',
    branch: 'CSE (CS)',
    section: 'B',
    contactNumber: '9876543215',
    completedThemes: ['words-to-words', 'emojis-to-words', 'riddles-four-clues'],
    scoreProfile: { 'words-to-words': 110, 'emojis-to-words': 120, 'riddles-four-clues': 130 },
    completionTimeMs: 562000,
  },
  {
    id: 'demo-stu-7',
    fullName: 'Harshitha Devi',
    rollNumber: '25A31A1205',
    branch: 'IT',
    section: 'A',
    contactNumber: '9876543216',
    completedThemes: ['words-to-words', 'emojis-to-words'],
    scoreProfile: { 'words-to-words': 110, 'emojis-to-words': 110, 'riddles-four-clues': 0 },
    completionTimeMs: 365000,
  },
  {
    id: 'demo-stu-8',
    fullName: 'Pranav Sharma',
    rollNumber: '24A31A0311',
    branch: 'MECH',
    section: 'B',
    contactNumber: '9876543217',
    completedThemes: ['words-to-words'],
    scoreProfile: { 'words-to-words': 90, 'emojis-to-words': 0, 'riddles-four-clues': 0 },
    completionTimeMs: 210000,
  },
];

export function buildDemoSeedRecords(questions: QuestionAdmin[]) {
  const students = DEMO_STUDENTS_SEED.map((s, idx) => ({
    id: s.id,
    fullName: s.fullName,
    rollNumber: s.rollNumber,
    branch: s.branch,
    section: s.section,
    contactNumber: s.contactNumber,
    instructionsAccepted: true,
    disqualified: false,
    mode: 'demo' as const,
    createdAt: new Date(Date.now() - (10 - idx) * 600000).toISOString(),
  }));

  const attempts: Array<{
    id: string;
    studentId: string;
    theme: ThemeId;
    questionIds: string[];
    currentIndex: number;
    questionStartedAt: string | null;
    questionExpiresAt: string | null;
    status: 'in_progress' | 'completed';
    startedAt: string;
    completedAt: string | null;
  }> = [];

  const submissions: Array<{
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
  }> = [];

  if (questions.length === 0) {
    return { students, attempts, submissions };
  }

  for (const stu of DEMO_STUDENTS_SEED) {
    const perThemeTime = Math.floor(stu.completionTimeMs / Math.max(1, stu.completedThemes.length));
    for (const theme of stu.completedThemes) {
      const themeQs = questions.filter((q) => q.theme === theme);
      if (themeQs.length === 0) continue;
      const attemptId = `demo-att-${stu.id}-${theme}`;
      attempts.push({
        id: attemptId,
        studentId: stu.id,
        theme,
        questionIds: themeQs.map((q) => q.id),
        currentIndex: themeQs.length,
        questionStartedAt: null,
        questionExpiresAt: null,
        status: 'completed',
        startedAt: NOW,
        completedAt: NOW,
      });

      let targetScore = stu.scoreProfile[theme];
      for (let i = 0; i < themeQs.length; i++) {
        const q = themeQs[i];
        const canAward = targetScore >= q.marks;
        if (canAward) targetScore -= q.marks;
        submissions.push({
          id: `demo-sub-${stu.id}-${q.id}`,
          attemptId,
          studentId: stu.id,
          questionId: q.id,
          theme: q.theme,
          difficulty: q.difficulty,
          submittedAnswer: q.correctAnswer && canAward ? q.correctAnswer : '',
          isCorrect: canAward,
          skipped: !canAward,
          timedOut: false,
          marksAwarded: canAward ? q.marks : 0,
          maxMarks: q.marks,
          overriddenByAdmin: false,
          timeTakenMs: Math.floor(perThemeTime / Math.max(1, themeQs.length)),
          submittedAt: NOW,
        });
      }
    }
  }

  return { students, attempts, submissions };
}
