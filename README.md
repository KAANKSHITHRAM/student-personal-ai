# Scholara — AI College Student Study Assistant

Scholara is a full-stack AI-powered academic study platform designed for college students. It provides private per-student study spaces with Google authentication, PDF text extraction and TF-IDF Retrieval-Augmented Generation (RAG) with page citations, structured notes generation, MCQ generation with backend-sealed answer keys, interactive quizzes, mark-adapted exam answers, and an administrator console.

## Features
- **Public Home Page**: Introduces all study modules, student workflow, benefits, and security architecture.
- **Authentication & Isolation**: Google Sign-In via Firebase Auth paired with strict per-user Firestore Security Rules (`firestore.rules`).
- **Student Dashboard**: Displays uploaded PDF counts, generated notes, completed quizzes, average score, shortcuts, and recent activity logs.
- **AI Academic Chatbot**: Step-by-step explanations in simple English with follow-up conversation memory and saved history.
- **PDF Library & Chat with PDF (RAG)**: Extracts PDF text page-by-page using Mozilla `pdfjs-dist`, detects scanned image-only PDFs needing OCR, sanitizes prompt-injection patterns, and answers questions with TF-IDF passage retrieval and exact page citations.
- **AI Notes Generator**: Generates Short, Detailed, Unit-Wise, Definitions, Concepts, Important Questions, Revision, and Exam Prep notes.
- **AI MCQ Generator & Interactive Quiz System**: Produces deduplicated JSON MCQs with AES-256-GCM sealed answer keys so answers cannot be inspected before submission; backend `/api/quiz/submit` calculates scores.
- **Exam Answer Generator**: Formats answers specifically for 2-mark, 5-mark, 8-mark, 10-mark, or custom mark weightages.
- **Administrator Console**: Server-verified admin access (`requireAdmin`) with student counts, usage/error monitoring, and account suspension controls.

## Technology Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide React
- **Backend**: Node.js 22, Express, TypeScript (`tsx`), Multer, `pdfjs-dist`, `express-rate-limit`, Helmet, CORS
- **AI Layer**: Interchangeable `AIProvider` interface (`server/aiProvider.ts`) powered by `@google/genai` (`gemini-4-hydrogen`)
- **Database & Auth**: Firebase Authentication & Cloud Firestore with hardened security rules (`firestore.rules`)

## Environment Variables
See `.env.example`:
- `GEMINI_API_KEY`: Gemini API key (configured server-side only; never exposed to the browser)
- `APP_URL`: Hosted application URL for CORS allowlisting
- `ALLOWED_ORIGINS`: Optional comma-separated production origins
- `QUIZ_SIGNING_SECRET`: Optional secret for sealing quiz answer keys

## Local Development & Verification Commands
```bash
npm install
npm run dev          # Starts Express + Vite dev server on port 3000
npm run lint         # TypeScript type check
npm run build        # Production frontend bundle
npx eslint firestore.rules
node --test server/server.test.ts
```

## Scalability & Load-Testing Notes (500+ Registered Students)
- **Stateless API Tier**: Express routes carry no in-memory session state; quiz keys are self-contained AES-256-GCM tokens and document chunks persist in Firestore subcollections, allowing horizontal scaling.
- **Per-User Rate Limiting**: `/api/*` enforces 35 requests/minute per verified `uid` to prevent single-user quota exhaustion.
- **Free-Tier Limits**: Free Gemini and Firestore Spark quotas impose daily request/read/write limits and concurrent rate ceilings. Supporting 500+ *registered* students is practical since typical daily concurrency is ~5–15% active simultaneously, whereas 500 *simultaneous* AI requests require paid tier API quotas, request queuing, and load testing (e.g., ramping 25 -> 100 -> 250 virtual users in Locust against `/health` and `/api/chat`).

## Final-Year Project Report Outline
1. **Abstract & Problem Statement**
2. **Literature Review & Existing Systems**
3. **System Architecture & Interchangeable AI Provider Design**
4. **Database Schema & Zero-Trust Security Rules**
5. **PDF Extraction & TF-IDF RAG Implementation**
6. **Module Implementation (Chatbot, Notes, MCQ, Quiz Scoring, Exam Answers, Admin)**
7. **Security Testing, Unit Testing & Concurrency Plan**
8. **Deployment, Limitations & Future Scope (OCR, Vector Embeddings)**
