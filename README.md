# AegisAssess — Secure Online Assessment & Ethical Proctoring Platform

Production-ready MVP web application for secure, proctored assessments featuring Gemini AI question generation, non-invasive browser proctoring telemetry, dual academic vs integrity scoring, and Three.js visual elements.

---

## 🚀 Quick Start

Both servers run locally:

### 1. Start the Backend (Port 3000)
```bash
cd backend
npm install
node server.js
```

### 2. Start the Frontend (Port 5173)
```bash
cd frontend
npm install
npm run dev
```

Visit **[http://localhost:5173](http://localhost:5173)** in your browser.

---

## 🔑 Where to Change APIs, Keys & Interfaces

### 1. AI API Key (Gemini Integration)
* **File:** [`backend/.env`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/backend/.env)
* **Configuration:**
  ```env
  AI_API_KEY=your_gemini_api_key_here
  JWT_SECRET=your_jwt_secret_here
  PORT=3000
  ```
* **How it works:**
  - When `AI_API_KEY` is provided, questions are dynamically generated using Google Gemini (`gemini-2.5-flash`).
  - If `AI_API_KEY` is empty or absent, the platform automatically switches to the built-in intelligent generator, ensuring test creation never crashes or halts.

### 2. AI Model & Question Generation Logic
* **File:** [`backend/ai.js`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/backend/ai.js)
* **What you can change:**
  - Change the Gemini model on line 37: `model: 'gemini-2.5-flash'`
  - Adjust prompt guidelines or temperature
  - Add domain question banks in `getSmartTopicQuestions()`

### 3. Frontend API Connection URL
* **File:** [`frontend/src/lib/api.js`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/frontend/src/lib/api.js)
* **Line 4:**
  ```javascript
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
  ```
* For production deployment, set `VITE_API_URL=https://your-api-domain.com/api` in `frontend/.env`.

### 4. Proctoring Rules & Deductions
* **File:** [`backend/server.js`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/backend/server.js)
* **Lines 282–295 (Submission Scoring):**
  ```javascript
  if (e.severity === 'high') integrity_score -= 15;     // Tab switch
  else if (e.severity === 'medium') integrity_score -= 8; // Window blur / Fullscreen exit
  else integrity_score -= 4;
  
  if (integrity_score < 75) {
    status = 'review_required'; // Flags for human review instead of auto-failing
  }
  ```

### 5. UI Theme, Navigation & Pages
* **Navbar & Branding:** [`frontend/src/components/Navbar.jsx`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/frontend/src/components/Navbar.jsx)
* **Three.js 3D Background:** [`frontend/src/components/ThreeBackground.jsx`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/frontend/src/components/ThreeBackground.jsx)
* **Landing Page:** [`frontend/src/pages/LandingPage.jsx`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/frontend/src/pages/LandingPage.jsx)
* **Candidate Exam Runner (HUD & Webcam):** [`frontend/src/pages/AssessmentRunner.jsx`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/frontend/src/pages/AssessmentRunner.jsx)
* **Admin Dashboard & Analytics:** [`frontend/src/pages/Dashboard.jsx`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/frontend/src/pages/Dashboard.jsx)
* **Assessment Creator Studio:** [`frontend/src/pages/AssessmentCreator.jsx`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/frontend/src/pages/AssessmentCreator.jsx)
* **Dual Results & Audit Timeline:** [`frontend/src/pages/ResultsPage.jsx`](file:///Users/shivamkene/.gemini/antigravity/scratch/assessment-platform/frontend/src/pages/ResultsPage.jsx)

---

## 🛡️ Pre-Seeded Demo Accounts (One-Click Ready)
* **Faculty / Admin:**
  - Username: `admin`
  - Password: `admin123`
* **Student Candidate:**
  - Username: `student`
  - Password: `student123`
*(Or click the "One-Click Instant Demo Login" buttons directly on the landing page or login page!)*
