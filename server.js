require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db, initDb } = require('./db');
const { generateQuestions } = require('./ai');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-mvp-key';

// Initialize DB and Seed Defaults
initDb();

// Middleware to authenticate JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'No authorization token provided. Please log in.' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(401).json({ error: 'Session expired or invalid token. Please log in again.' });
    }
    req.user = user;
    next();
  });
}

// ---------------- AUTH ROUTES ----------------

// Register
app.post('/api/auth/register', (req, res) => {
  const { username, password, role } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }
  
  const cleanUsername = username.trim();
  const userRole = role === 'admin' ? 'admin' : 'student';
  const hashedPassword = bcrypt.hashSync(password, 8);
  
  db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', [cleanUsername, hashedPassword, userRole], function(err) {
    if (err) {
      if (err.message.includes('UNIQUE')) {
        return res.status(400).json({ error: 'Username is already taken. Please choose another or login.' });
      }
      return res.status(400).json({ error: err.message });
    }
    const token = jwt.sign({ id: this.lastID, username: cleanUsername, role: userRole }, JWT_SECRET, { expiresIn: '48h' });
    res.json({ token, user: { id: this.lastID, username: cleanUsername, role: userRole } });
  });
});

// Login
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  const cleanUsername = username.trim();
  
  db.get('SELECT * FROM users WHERE username = ?', [cleanUsername], (err, user) => {
    if (err || !user) {
      return res.status(400).json({ error: 'User not found. Check username or create an account.' });
    }
    
    if (!bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Incorrect password. Please try again.' });
    }
    
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '48h' });
    res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
  });
});

// Quick 1-click Demo Login
app.post('/api/auth/demo-login', (req, res) => {
  const role = req.body.role === 'admin' ? 'admin' : 'student';
  const targetUsername = role === 'admin' ? 'admin' : 'student';

  db.get('SELECT * FROM users WHERE username = ?', [targetUsername], (err, user) => {
    if (err || !user) {
      return res.status(400).json({ error: 'Demo user not initialized.' });
    }
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '48h' });
    res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
  });
});

// Verify current session
app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

// ---------------- TEST MANAGEMENT ROUTES ----------------

// Create test
app.post('/api/tests', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Unauthorized: Only Admin / Faculty can create assessments.' });
  }
  
  const { title, description, subject, topic, difficulty, duration, passing_score, questions } = req.body;
  
  if (!title || !questions || !Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ error: 'Test title and at least one question are required.' });
  }

  db.serialize(() => {
    db.run('BEGIN TRANSACTION');
    db.run(
      'INSERT INTO tests (title, description, subject, topic, difficulty, duration, passing_score, creator_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        title.trim(),
        description || '',
        subject || 'General',
        topic || 'General Knowledge',
        difficulty || 'Medium',
        parseInt(duration, 10) || 30,
        parseInt(passing_score, 10) || 60,
        req.user.id
      ],
      function(err) {
        if (err) {
          db.run('ROLLBACK');
          return res.status(500).json({ error: err.message });
        }
        const testId = this.lastID;
        const stmt = db.prepare('INSERT INTO questions (test_id, question, options, correctAnswer, explanation) VALUES (?, ?, ?, ?, ?)');
        questions.forEach(q => {
          stmt.run([
            testId,
            q.question,
            JSON.stringify(q.options || []),
            typeof q.correctAnswer === 'number' ? q.correctAnswer : 0,
            q.explanation || ''
          ]);
        });
        stmt.finalize();
        db.run('COMMIT');
        res.json({ id: testId, message: 'Assessment published successfully' });
      }
    );
  });
});

// AI generate questions endpoint
app.post('/api/tests/generate', authenticateToken, async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Unauthorized: Only Admin users can generate assessment questions.' });
  }

  const { topic, difficulty, numQuestions, questionType } = req.body;
  try {
    const questions = await generateQuestions(topic, difficulty, numQuestions, questionType);
    res.json({ questions });
  } catch (err) {
    console.error('Error in /api/tests/generate:', err);
    res.status(500).json({ error: 'Failed to generate questions: ' + err.message });
  }
});

// List all tests (with question count)
app.get('/api/tests', authenticateToken, (req, res) => {
  db.all(`
    SELECT t.id, t.title, t.description, t.subject, t.topic, t.difficulty, t.duration, t.passing_score,
           COUNT(q.id) as question_count
    FROM tests t
    LEFT JOIN questions q ON q.test_id = t.id
    GROUP BY t.id
    ORDER BY t.id DESC
  `, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Get single test for student to take (correctAnswer hidden)
app.get('/api/tests/:id', authenticateToken, (req, res) => {
  db.get('SELECT * FROM tests WHERE id = ?', [req.params.id], (err, test) => {
    if (err || !test) return res.status(404).json({ error: 'Assessment not found' });
    
    db.all('SELECT id, question, options FROM questions WHERE test_id = ? ORDER BY id ASC', [test.id], (err, questions) => {
      if (err) return res.status(500).json({ error: err.message });
      const sanitized = questions.map(q => ({
        id: q.id,
        question: q.question,
        options: JSON.parse(q.options || '[]')
      }));
      res.json({ ...test, questions: sanitized });
    });
  });
});

// Delete a test (Admin only)
app.delete('/api/tests/:id', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin privileges required' });
  }
  const testId = req.params.id;
  db.serialize(() => {
    db.run('DELETE FROM questions WHERE test_id = ?', [testId]);
    db.run('DELETE FROM tests WHERE id = ?', [testId], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
});

// ---------------- ATTEMPT & PROCTORING ROUTES ----------------

// Start an attempt
app.post('/api/tests/:id/start', authenticateToken, (req, res) => {
  const testId = req.params.id;
  const studentId = req.user.id;
  
  db.run(
    'INSERT INTO attempts (test_id, student_id, start_time, status) VALUES (?, ?, datetime("now"), "in_progress")',
    [testId, studentId],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ attemptId: this.lastID });
    }
  );
});

// Save an answer during exam
app.post('/api/attempts/:id/answer', authenticateToken, (req, res) => {
  const attemptId = req.params.id;
  const { question_id, selected_option } = req.body;
  
  // Upsert or insert answer
  db.get('SELECT id FROM answers WHERE attempt_id = ? AND question_id = ?', [attemptId, question_id], (err, row) => {
    if (row) {
      db.run('UPDATE answers SET selected_option = ? WHERE id = ?', [selected_option, row.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, updated: true });
      });
    } else {
      db.run('INSERT INTO answers (attempt_id, question_id, selected_option) VALUES (?, ?, ?)', [attemptId, question_id, selected_option], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, inserted: true });
      });
    }
  });
});

// Log proctoring event
app.post('/api/attempts/:id/event', authenticateToken, (req, res) => {
  const attemptId = req.params.id;
  const { type, severity, duration } = req.body;
  
  db.run(
    'INSERT INTO proctor_events (attempt_id, type, timestamp, severity, duration) VALUES (?, ?, datetime("now"), ?, ?)',
    [attemptId, type || 'ANOMALY', severity || 'medium', parseInt(duration, 10) || 0],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, eventId: this.lastID });
    }
  );
});

// Submit test and calculate dual scores (Academic + Integrity)
app.post('/api/attempts/:id/submit', authenticateToken, (req, res) => {
  const attemptId = req.params.id;
  
  db.get('SELECT * FROM attempts WHERE id = ?', [attemptId], (err, attempt) => {
    if (err || !attempt) return res.status(404).json({ error: 'Attempt not found' });
    
    // Get test info (passing_score)
    db.get('SELECT passing_score FROM tests WHERE id = ?', [attempt.test_id], (err, test) => {
      const passingScore = test ? test.passing_score : 60;
      
      // Get all questions for this test to know total count
      db.all('SELECT id, correctAnswer FROM questions WHERE test_id = ?', [attempt.test_id], (err, allQuestions) => {
        const totalQuestions = allQuestions.length || 1;
        
        // Get student's submitted answers
        db.all('SELECT question_id, selected_option FROM answers WHERE attempt_id = ?', [attemptId], (err, studentAnswers) => {
          const answerMap = {};
          studentAnswers.forEach(a => {
            answerMap[a.question_id] = a.selected_option;
          });

          let correctCount = 0;
          allQuestions.forEach(q => {
            if (answerMap[q.id] !== undefined && answerMap[q.id] === q.correctAnswer) {
              correctCount++;
            }
          });

          // Academic Score is purely based on question accuracy (0-100)
          const academic_score = Math.round((correctCount / totalQuestions) * 100);

          // Calculate Session Integrity Score from proctoring events
          db.all('SELECT * FROM proctor_events WHERE attempt_id = ?', [attemptId], (err, events) => {
            let integrity_score = 100;
            events.forEach(e => {
              if (e.severity === 'high') integrity_score -= 15;
              else if (e.severity === 'medium') integrity_score -= 8;
              else integrity_score -= 4;
            });
            integrity_score = Math.max(0, Math.min(100, integrity_score));

            // Status determination: Does NOT silently lower academic score!
            // If integrity drops below 75, status is flagged for human review
            let status = 'completed';
            if (integrity_score < 75) {
              status = 'review_required';
            }

            db.run(
              'UPDATE attempts SET end_time = datetime("now"), academic_score = ?, integrity_score = ?, status = ? WHERE id = ?',
              [academic_score, integrity_score, status, attemptId],
              (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({
                  academic_score,
                  integrity_score,
                  status,
                  passed: academic_score >= passingScore,
                  correctCount,
                  totalQuestions
                });
              }
            );
          });
        });
      });
    });
  });
});

// Get comprehensive attempt result (with question review and proctor timeline)
app.get('/api/attempts/:id/result', authenticateToken, (req, res) => {
  const attemptId = req.params.id;
  
  db.get(`
    SELECT a.*, t.title as test_title, t.subject, t.passing_score, t.duration, u.username as student_username
    FROM attempts a
    JOIN tests t ON a.test_id = t.id
    JOIN users u ON a.student_id = u.id
    WHERE a.id = ?
  `, [attemptId], (err, attempt) => {
    if (err || !attempt) return res.status(404).json({ error: 'Attempt not found' });
    
    // Fetch proctor events
    db.all('SELECT * FROM proctor_events WHERE attempt_id = ? ORDER BY timestamp ASC', [attempt.id], (err, events) => {
      
      // Fetch questions and student answers for audit/review
      db.all(`
        SELECT q.id, q.question, q.options, q.correctAnswer, q.explanation, ans.selected_option
        FROM questions q
        LEFT JOIN answers ans ON ans.question_id = q.id AND ans.attempt_id = ?
        WHERE q.test_id = ?
        ORDER BY q.id ASC
      `, [attempt.id, attempt.test_id], (err, questionRows) => {
        const questionsWithReview = (questionRows || []).map(q => ({
          id: q.id,
          question: q.question,
          options: JSON.parse(q.options || '[]'),
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          selected_option: q.selected_option !== null ? q.selected_option : -1,
          isCorrect: q.selected_option === q.correctAnswer
        }));

        res.json({
          ...attempt,
          passed: attempt.academic_score >= attempt.passing_score,
          events: events || [],
          questions: questionsWithReview
        });
      });
    });
  });
});

// Admin stats summary
app.get('/api/admin/stats', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin privileges required' });
  }

  db.serialize(() => {
    db.get('SELECT COUNT(*) as total_tests FROM tests', (err, testsRow) => {
      db.get('SELECT COUNT(*) as total_attempts, AVG(academic_score) as avg_score, AVG(integrity_score) as avg_integrity FROM attempts WHERE status != "in_progress"', (err, attRow) => {
        db.get('SELECT COUNT(*) as flagged_count FROM attempts WHERE status = "review_required"', (err, flagRow) => {
          res.json({
            totalTests: testsRow ? testsRow.total_tests : 0,
            totalAttempts: attRow ? attRow.total_attempts : 0,
            avgScore: attRow && attRow.avg_score ? Math.round(attRow.avg_score) : 0,
            avgIntegrity: attRow && attRow.avg_integrity ? Math.round(attRow.avg_integrity) : 100,
            flaggedCount: flagRow ? flagRow.flagged_count : 0
          });
        });
      });
    });
  });
});

// Admin attempts list
app.get('/api/admin/attempts', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin privileges required' });
  }
  
  db.all(`
    SELECT a.*, u.username, t.title, t.passing_score,
           (SELECT COUNT(*) FROM proctor_events pe WHERE pe.attempt_id = a.id) as event_count
    FROM attempts a 
    JOIN users u ON a.student_id = u.id 
    JOIN tests t ON a.test_id = t.id
    ORDER BY a.start_time DESC
  `, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
