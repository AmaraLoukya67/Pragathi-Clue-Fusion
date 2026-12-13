# Firebase, Security Rules, Backend & Deployment Setup Guide
## Pragati University · PATHUB – STRIDES 2K27 · CLUE FUSION

> **Current Status:** Because Firebase provisioning was skipped during setup, the application currently runs against the **local Express server datastore** (`.data/live-competition.json` for Live Mode and an isolated in-memory store for Demonstration Mode). Follow the steps below whenever you are ready to connect Firebase Authentication and Cloud Firestore.

---

### 1. Collections Schema (Cloud Firestore)
Create the following 7 collections in Cloud Firestore:

1. `students/{studentId}` — `fullName`, `rollNumber` (unique check via backend/transaction), `branch`, `yearOfStudy`, `instructionsAccepted`, `createdAt`
2. `questions/{questionId}` — **Admin-only**: `theme`, `difficulty`, `topic`, `clues` (4 strings), `correctAnswer`, `acceptedAnswers`, `marks`, `timeLimitSeconds`
   - Mirror non-secret fields to `questions_public/{questionId}` so students never receive `correctAnswer` or `acceptedAnswers`.
3. `attempts/{attemptId}` — `studentId`, `theme`, `questionIds`, `currentIndex`, `questionStartedAt`, `questionExpiresAt`, `status`, `startedAt`, `completedAt`
4. `submissions/{submissionId}` — `attemptId`, `studentId`, `questionId`, `theme`, `difficulty`, `submittedAnswer`, `isCorrect`, `skipped`, `timedOut`, `marksAwarded`, `maxMarks`, `overriddenByAdmin`, `timeTakenMs`, `submittedAt`
5. `results/{studentId}` — `totalScore`, `correctCount`, `incorrectCount`, `skippedCount`, `completionTimeMs`, `rank`, `themeScores`
6. `admins/{adminId}` — `name`, `email`, `role: "admin"`, `createdAt`
7. `eventSettings/live` — `competitionStatus`, `themeOrderMode`, `resultsPublished`, `tieBreakerByTime`

---

### 2. Firebase Authentication Setup
1. Open the [Firebase Console](https://console.firebase.google.com/) and create or select your project.
2. Enable **Authentication → Sign-in method → Google** (for faculty/organizers) or **Email/Password** (for verified student accounts).
3. Add your production domain and AI Studio preview domain under **Authentication → Settings → Authorized domains**.
4. Never store unhashed passwords or rely on roll numbers alone for authentication.

---

### 3. Deploy Firestore Security Rules
1. Copy `firestore.rules.template` to `firestore.rules`.
2. Deploy via Firebase CLI:
   ```bash
   firebase login
   firebase init firestore
   firebase deploy --only firestore:rules
   ```
3. Add organizer UIDs into the `admins/{uid}` collection via Firebase Console so `isAdmin()` validates role-based access on the database side.

---

### 4. Backend & Environment Variables
Configure these environment variables before live deployment (never commit secrets to Git):
- `EVENT_ACCESS_CODE`: Official event code announced at PATHUB – STRIDES 2K27.
- `ADMIN_PASSCODE`: Strong administrator passcode for the Admin Portal.
- `SESSION_SECRET`: Long random string (32+ bytes) for signing `HttpOnly` session cookies.

---

### 5. Build & Production Deployment
```bash
npm install
npm run build
NODE_ENV=production npm start
```
The Express server listens on `PORT` (default `3000`) and serves the compiled Vite frontend from `dist/` alongside `/api/*` evaluation and admin endpoints.
