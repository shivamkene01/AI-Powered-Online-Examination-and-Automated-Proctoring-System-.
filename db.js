const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

function initDb() {
  db.serialize(() => {
    // Users table
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        role TEXT
      )
    `);

    // Tests table
    db.run(`
      CREATE TABLE IF NOT EXISTS tests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        description TEXT,
        subject TEXT,
        topic TEXT,
        difficulty TEXT,
        duration INTEGER,
        passing_score INTEGER,
        creator_id INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(creator_id) REFERENCES users(id)
      )
    `);

    // Questions table
    db.run(`
      CREATE TABLE IF NOT EXISTS questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        test_id INTEGER,
        question TEXT,
        options TEXT, -- JSON array
        correctAnswer INTEGER,
        explanation TEXT,
        FOREIGN KEY(test_id) REFERENCES tests(id)
      )
    `);

    // Attempts table
    db.run(`
      CREATE TABLE IF NOT EXISTS attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        test_id INTEGER,
        student_id INTEGER,
        start_time DATETIME,
        end_time DATETIME,
        academic_score INTEGER,
        integrity_score INTEGER,
        status TEXT, -- 'in_progress', 'completed', 'review_required'
        FOREIGN KEY(test_id) REFERENCES tests(id),
        FOREIGN KEY(student_id) REFERENCES users(id)
      )
    `);

    // Answers table
    db.run(`
      CREATE TABLE IF NOT EXISTS answers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        attempt_id INTEGER,
        question_id INTEGER,
        selected_option INTEGER,
        FOREIGN KEY(attempt_id) REFERENCES attempts(id),
        FOREIGN KEY(question_id) REFERENCES questions(id)
      )
    `);

    // Proctor events table
    db.run(`
      CREATE TABLE IF NOT EXISTS proctor_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        attempt_id INTEGER,
        type TEXT,
        timestamp DATETIME,
        severity TEXT,
        duration INTEGER,
        FOREIGN KEY(attempt_id) REFERENCES attempts(id)
      )
    `);

    // Seed default admin, student, and starter assessment if none exists
    seedDefaults();
  });
  console.log('Database initialized successfully.');
}

function seedDefaults() {
  // Check if admin exists
  db.get("SELECT id FROM users WHERE username = 'admin'", (err, admin) => {
    if (!admin) {
      const hash = bcrypt.hashSync('admin123', 8);
      db.run("INSERT INTO users (username, password, role) VALUES ('admin', ?, 'admin')", [hash], function(err) {
        if (!err) {
          const adminId = this.lastID;
          console.log('[Seed] Created default admin account (user: admin, pass: admin123)');
          seedSampleAssessment(adminId);
        }
      });
    } else {
      seedSampleAssessment(admin.id);
    }
  });

  // Check if student exists
  db.get("SELECT id FROM users WHERE username = 'student'", (err, student) => {
    if (!student) {
      const hash = bcrypt.hashSync('student123', 8);
      db.run("INSERT INTO users (username, password, role) VALUES ('student', ?, 'student')", [hash], () => {
        console.log('[Seed] Created default student account (user: student, pass: student123)');
      });
    }
  });
}

function seedSampleAssessment(adminId) {
  db.get("SELECT COUNT(*) as count FROM tests", (err, row) => {
    if (row && row.count === 0) {
      db.run(
        `INSERT INTO tests (title, description, subject, topic, difficulty, duration, passing_score, creator_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          "Systems & Cloud Architecture Benchmark",
          "Comprehensive proctored assessment evaluating concurrency, virtualization, network protocols, and secure systems architecture.",
          "Computer Science",
          "Operating Systems & Cloud",
          "Medium",
          15, // 15 mins
          70, // 70% passing
          adminId
        ],
        function(err) {
          if (err) return;
          const testId = this.lastID;
          const sampleQuestions = [
            {
              question: "What is the primary role of the kernel in modern multitasking operating systems?",
              options: [
                "Rendering CSS layouts and window borders",
                "Managing CPU scheduling, virtual memory, and hardware devices in protected supervisor mode",
                "Compressing static images stored on disk",
                "Generating SSL TLS certificates automatically"
              ],
              correctAnswer: 1,
              explanation: "The OS kernel executes in privileged supervisor mode and coordinates memory allocations, CPU time slices, interrupts, and I/O communication."
            },
            {
              question: "Which of the following conditions is NOT required for a deadlock according to the Coffman conditions?",
              options: [
                "Mutual Exclusion",
                "Hold and Wait",
                "Resource Preemption Allowed",
                "Circular Wait"
              ],
              correctAnswer: 2,
              explanation: "The Coffman condition states 'No Preemption'. If preemption is allowed, deadlocks cannot persist."
            },
            {
              question: "How does Virtual Memory with Paging protect processes from interfering with each other?",
              options: [
                "By encrypting all variables with AES-256",
                "By mapping each process's virtual address space to disjoint physical memory frames via hardware page tables",
                "By executing only one process per computer restart",
                "By writing all memory buffers to swap disks synchronously"
              ],
              correctAnswer: 1,
              explanation: "Page tables managed by the MMU enforce hardware-level memory isolation so one process cannot access memory frames allocated to another."
            },
            {
              question: "In distributed cloud systems, what does the CAP theorem state regarding partitions?",
              options: [
                "A system can provide Consistency, Availability, and Partition Tolerance simultaneously at all times",
                "In the presence of a network partition, a distributed system must choose between Consistency or Availability",
                "Network partitions can always be completely prevented with redundant fiber",
                "Availability is guaranteed only if performance is sacrificed"
              ],
              correctAnswer: 1,
              explanation: "When network communication fails between nodes (partition), the system must choose between returning errors (favoring Consistency) or serving stale data (favoring Availability)."
            },
            {
              question: "What is the primary defense against Cross-Site Request Forgery (CSRF) in web application sessions?",
              options: [
                "Hashing passwords with bcrypt",
                "Anti-CSRF tokens (Synchronizer Token Pattern) or SameSite cookie flags",
                "Using HTTP GET for state-changing operations",
                "Disabling JavaScript in the client browser"
              ],
              correctAnswer: 1,
              explanation: "Anti-CSRF tokens and SameSite cookie attributes prevent malicious sites from forging authorized requests using stored user session cookies."
            }
          ];

          const stmt = db.prepare("INSERT INTO questions (test_id, question, options, correctAnswer, explanation) VALUES (?, ?, ?, ?, ?)");
          sampleQuestions.forEach(q => {
            stmt.run([testId, q.question, JSON.stringify(q.options), q.correctAnswer, q.explanation]);
          });
          stmt.finalize();
          console.log('[Seed] Seeded starter assessment: "Systems & Cloud Architecture Benchmark" with 5 questions.');
        }
      );
    }
  });
}

module.exports = { db, initDb };
