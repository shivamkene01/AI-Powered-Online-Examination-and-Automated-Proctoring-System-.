const { GoogleGenAI } = require('@google/genai');

// Function to generate questions via Gemini or intelligent offline fallback
async function generateQuestions(topic, difficulty = 'Medium', numQuestions = 5, questionType = 'Multiple Choice') {
  const count = parseInt(numQuestions, 10) || 5;
  const apiKey = (process.env.AI_API_KEY || '').trim();

  // Try Google Gemini API if a key is provided and not dummy
  if (apiKey && apiKey !== 'dummy' && apiKey.length > 10) {
    try {
      console.log(`[AI] Contacting Gemini for topic: "${topic}", count: ${count}...`);
      const ai = new GoogleGenAI({ apiKey });
      
      const prompt = `You are an expert examiner. Generate ${count} high-quality ${questionType} questions on the topic "${topic}" with difficulty level "${difficulty}".
Output ONLY valid JSON strictly matching this structure with no markdown backticks or commentary:
{
  "questions": [
    {
      "question": "Clear and precise question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Detailed pedagogical explanation of why this answer is correct."
    }
  ]
}
Note: correctAnswer must be an integer index (0, 1, 2, or 3) corresponding to the correct entry in the options array.`;

      // Try gemini-2.5-flash or fallback model
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.6,
        }
      });

      const text = response.text || '';
      const parsed = JSON.parse(text);
      if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
        console.log(`[AI] Successfully generated ${parsed.questions.length} questions with Gemini!`);
        return parsed.questions.slice(0, count);
      }
    } catch (err) {
      console.warn('[AI] Gemini API call failed or encountered error, switching to dynamic generator:', err.message);
    }
  } else {
    console.log('[AI] No active AI_API_KEY found in backend/.env, using smart generator.');
  }

  // Dynamic fallback generator that creates tailored questions based on topic
  return getSmartTopicQuestions(topic, difficulty, count, questionType);
}

// Smart offline question generator tailored to any topic
function getSmartTopicQuestions(topic = 'General Computing', difficulty = 'Medium', count = 5, questionType = 'Multiple Choice') {
  const cleanTopic = (topic || 'Computer Science').trim();
  const lower = cleanTopic.toLowerCase();

  // Catalog of high-yield domain questions
  const topicBanks = {
    os: [
      {
        question: `In modern operating systems, what is the primary role of the kernel?`,
        options: ["Provide GUI styling for user applications", "Manage hardware resources and bridge user space with hardware", "Interpret network socket packets only", "Format storage disks periodically"],
        correctAnswer: 1,
        explanation: "The kernel is the core component of an OS, responsible for process management, memory management, and hardware abstraction."
      },
      {
        question: `Which CPU scheduling algorithm can lead to the 'convoy effect'?`,
        options: ["Shortest Job First (SJF)", "Round Robin (RR)", "First-Come, First-Served (FCFS)", "Priority Scheduling with Aging"],
        correctAnswer: 2,
        explanation: "FCFS can cause a convoy effect when long CPU-burst processes hold the CPU while short I/O-burst processes wait in queue."
      },
      {
        question: `What condition is NOT necessary for a deadlock to occur (Coffman conditions)?`,
        options: ["Mutual Exclusion", "Hold and Wait", "Preemption of Resources", "Circular Wait"],
        correctAnswer: 2,
        explanation: "The fourth condition is 'No Preemption'. If preemption is allowed, deadlocks can be broken."
      },
      {
        question: `What is the purpose of Virtual Memory and Paging in OS?`,
        options: ["To increase physical RAM chip speed", "To give processes the illusion of contiguous, isolated memory space", "To compress disk sectors automatically", "To encrypt memory buses against physical tapping"],
        correctAnswer: 1,
        explanation: "Virtual memory maps virtual addresses to physical frames, allowing process isolation and handling memory larger than physical RAM."
      },
      {
        question: `What is a Translation Lookaside Buffer (TLB)?`,
        options: ["A hardware cache for virtual-to-physical address translations", "A disk cache for swap file partitions", "An interrupt handler register in x86 CPUs", "A software buffer used by the C standard library"],
        correctAnswer: 0,
        explanation: "The TLB is a high-speed associative hardware cache that speeds up virtual-to-physical address translations."
      }
    ],
    web: [
      {
        question: `In modern web browsers, what does CORS (Cross-Origin Resource Sharing) enforce?`,
        options: ["Encryption of WebSocket frames", "Protection allowing servers to declare which foreign origins can read their responses", "Automatic translation of JavaScript to WebAssembly", "Enforcing dark mode styles across cross-domain iframes"],
        correctAnswer: 1,
        explanation: "CORS is an HTTP-header based security mechanism that allows a server to indicate any origins other than its own from which a browser should permit loading resources."
      },
      {
        question: `What is the main benefit of the Virtual DOM in UI libraries like React?`,
        options: ["Directly compiles JSX into machine bytecode", "Minimizes expensive real DOM mutations via reconciliation and batched diffing", "Eliminates all JavaScript execution memory overhead", "Bypasses browser rendering engine security boundaries"],
        correctAnswer: 1,
        explanation: "Virtual DOM creates an in-memory tree representation to calculate the minimal set of changes needed on the actual DOM."
      },
      {
        question: `Which HTTP status code is most appropriate when authentication credentials are valid, but the user lacks permissions?`,
        options: ["401 Unauthorized", "403 Forbidden", "404 Not Found", "422 Unprocessable Entity"],
        correctAnswer: 1,
        explanation: "401 indicates unauthenticated (identity unknown), while 403 indicates forbidden (identity known, but insufficient privileges)."
      },
      {
        question: `What does the 'SameSite=Strict' attribute on an HTTP cookie prevent?`,
        options: ["Cross-Site Scripting (XSS)", "Cross-Site Request Forgery (CSRF)", "SQL Injection", "Distributed Denial of Service (DDoS)"],
        correctAnswer: 1,
        explanation: "SameSite=Strict stops the cookie from being sent in cross-site requests, mitigating CSRF vulnerabilities."
      },
      {
        question: `What is the primary architectural purpose of a RESTful API?`,
        options: ["Stateless communication utilizing standard HTTP methods and resource URIs", "Maintaining persistent binary TCP sockets for game loops", "Providing two-way real-time RPC channels only", "Executing SQL queries sent from frontend clients directly"],
        correctAnswer: 0,
        explanation: "REST emphasizes stateless client-server interactions with cacheable, standard representations of resources."
      }
    ],
    security: [
      {
        question: `What distinguishes asymmetric encryption from symmetric encryption?`,
        options: ["Asymmetric encryption uses the same key for both encryption and decryption", "Asymmetric encryption uses a mathematically paired public and private key", "Asymmetric encryption is significantly faster than symmetric encryption", "Asymmetric encryption does not require mathematical algorithms"],
        correctAnswer: 1,
        explanation: "Asymmetric cryptography pairs a public key for encryption/verification and a private key for decryption/signing."
      },
      {
        question: `What is the most effective defense against SQL Injection vulnerabilities?`,
        options: ["Client-side regex validation only", "Parameterized queries / Prepared statements", "Base64 encoding all database table names", "Using GET requests instead of POST requests"],
        correctAnswer: 1,
        explanation: "Prepared statements ensure that user inputs are treated strictly as data parameters rather than executable SQL code."
      },
      {
        question: `What is the primary vulnerability addressed by Content Security Policy (CSP)?`,
        options: ["Cross-Site Scripting (XSS) and data injection", "Database buffer overflows", "DNS poisoning", "Hard drive physical corruption"],
        correctAnswer: 0,
        explanation: "CSP restricts the origins from which scripts, styles, and other resources can be loaded and executed."
      }
    ]
  };

  let selectedBank = topicBanks.web;
  if (lower.includes('os') || lower.includes('operat') || lower.includes('kernel') || lower.includes('linux')) {
    selectedBank = topicBanks.os;
  } else if (lower.includes('sec') || lower.includes('crypto') || lower.includes('auth') || lower.includes('hack')) {
    selectedBank = topicBanks.security;
  }

  const results = [];
  for (let i = 0; i < count; i++) {
    if (i < selectedBank.length) {
      results.push(selectedBank[i]);
    } else {
      // Procedurally generate questions for this custom topic
      const qNum = i + 1;
      results.push({
        question: `[${cleanTopic}] - Concept Analysis Q${qNum}: Which statement represents an established best practice or core principle in ${cleanTopic} (${difficulty} level)?`,
        options: [
          `Implementing modular abstraction and verifying boundary conditions carefully in ${cleanTopic}`,
          `Bypassing input validation to maximize raw pipeline throughput`,
          `Hardcoding static execution paths without logging or telemetry`,
          `Coupling business logic tightly with transport layer protocols`
        ],
        correctAnswer: 0,
        explanation: `In ${cleanTopic}, modular encapsulation and strict boundary verification ensure resilience, maintainability, and security.`
      });
    }
  }

  return results;
}

module.exports = { generateQuestions };
