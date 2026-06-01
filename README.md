# AI-Powered Mock Interview Platform

🔗 **GitHub Repository:**
https://github.com/Sanjay-Git-0510/AI-Powered-Interview

📹 **Project Demo Video:**
https://drive.google.com/file/d/18VM__8Zn37YJIETuwtHpYOEs4DBECSNI/view?usp=sharing

Stateful MERN mock interview simulator with adaptive difficulty, Gemini-powered evaluation, and a Tailwind React SPA. **No authentication** — loads directly into onboarding.

## Features

* Resume upload (PDF, TXT, DOCX) with AI-suggested job roles in a dropdown
* JD selected from resume analysis (no manual paste required)
* Fixed 6-question plan: 2 Easy → 2 Medium → 2 Hard (technical, behavioral, conceptual, scenario)
* 60-second per-question timer with time-efficiency penalties
* 5-metric scoring: Accuracy, Clarity, Depth, Relevance, Time Efficiency
* Early termination when 3 consecutive scores fall below 3/10
* Final dashboard: readiness score (0–100), hiring badge, feedback blocks

> **Note:** AI evaluation responses may take a few seconds to generate. The platform uses **Gemini 2.5 Flash**, a reasoning model that analyzes answers before producing detailed feedback and scoring. Response time may vary depending on answer length and API load.

## Prerequisites

* Node.js 18+
* MongoDB running locally or Atlas URI
* Google AI Studio API key for Gemini

## Setup

### 1. Backend

```bash
cd AIPOWERDMOCKINTERVIEW
cp .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY=your_key_here
MONGODB_URI=mongodb://127.0.0.1:27017/mock-interview
PORT=5000
```

```bash
npm install
npm run dev
```

### 2. Frontend

```bash
cd client
npm install
npm run dev
```

Open **http://localhost:3000** — the Vite dev server proxies `/api` to port 5000.

## API Endpoints

| Method | Path                            | Description                                               |
| ------ | ------------------------------- | --------------------------------------------------------- |
| POST   | `/api/interview/analyze-resume` | Upload resume file → job options dropdown                 |
| POST   | `/api/interview/start`          | Start session (resume, jobDescription, selectedRoleTitle) |
| GET    | `/api/interview/:id`            | Get session state                                         |
| POST   | `/api/interview/:id/submit`     | Submit answer + evaluate                                  |
| POST   | `/api/interview/:id/end`        | End early → generate report                               |

## Project Structure

```text
├── server.js
├── models/Interview.js
├── routes/interviewRoutes.js
└── client/
    └── src/
        ├── App.jsx
        └── components/
            ├── Onboarding.jsx
            ├── InterviewPanel.jsx
            └── Dashboard.jsx
```

## License

MIT
