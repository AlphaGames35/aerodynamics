import { Client, Databases, ID, Permission, Role } from 'node-appwrite';

const DB_ID = process.env.APPWRITE_DATABASE_ID || 'aero_db';
const TEAM_ID = process.env.APPWRITE_TEACHER_TEAM_ID || 'teachers';
const COL_ASSIGNMENTS = 'assignments';
const COL_KEYS = 'answer_keys';
const COL_SUBMISSIONS = 'submissions';

function toIntArray(val) {
  if (Array.isArray(val)) return [...new Set(val.map(Number).filter(Number.isFinite))].sort((a, b) => a - b);
  if (val !== undefined && val !== null && val !== '') {
    const n = Number(val);
    return Number.isFinite(n) ? [n] : [];
  }
  return [];
}

function calcGrade(autoScore, autoTotal) {
  if (autoTotal <= 0) return null;
  const pct = (autoScore / autoTotal) * 100;
  if (pct >= 85) return 5;
  if (pct >= 70) return 4;
  if (pct >= 50) return 3;
  return 2;
}

export default async ({ req, res, error }) => {
  const userId = req.headers['x-appwrite-user-id'];
  if (!userId) {
    return res.json({ ok: false, message: 'Unauthorized' }, 401);
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    return res.json({ ok: false, message: 'Invalid JSON body' }, 400);
  }

  const assignmentId = String(body.assignment_id || '').trim();
  const clientAnswers = Array.isArray(body.answers) ? body.answers : [];
  const attachmentUrl = String(body.attachment_url || '').slice(0, 2000);
  const antiCheatViolation = String(body.anti_cheat_violation || '').trim().slice(0, 500);

  if (!assignmentId) {
    return res.json({ ok: false, message: 'Missing assignment_id' }, 400);
  }

  const client = new Client()
    .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
    .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
    .setKey(req.headers['x-appwrite-key'] || process.env.APPWRITE_API_KEY);

  const databases = new Databases(client);

  try {
    const assign = await databases.getDocument(DB_ID, COL_ASSIGNMENTS, assignmentId);
    let questions = [];
    try {
      const parsed = JSON.parse(assign.questions || '[]');
      questions = Array.isArray(parsed) ? parsed.filter(q => !q._meta) : [];
    } catch {
      questions = [];
    }

    // Ключи ответов читаются ТОЛЬКО на сервере из закрытой коллекции answer_keys
    let serverKeys = [];
    try {
      const keyDoc = await databases.getDocument(DB_ID, COL_KEYS, assignmentId);
      const parsedKeys = JSON.parse(keyDoc.keys || '[]');
      if (Array.isArray(parsedKeys)) serverKeys = parsedKeys;
    } catch {
      // Обратная совместимость со старыми тестами, пока ключи не мигрированы
      serverKeys = questions.map(q => ({ type: q.type, correct: q.correct, expected: q.expected }));
    }

    let autoScore = 0;
    let autoTotal = 0;
    let needsReview = assign.kind === 'homework';
    const verifiedAnswers = [];

    if (antiCheatViolation) {
      verifiedAnswers.push({
        question: '🛡️ Система антисписывания',
        type: 'text',
        text: antiCheatViolation
      });
    }

    if (assign.kind === 'homework') {
      for (const ans of clientAnswers) {
        verifiedAnswers.push({
          question: String(ans.question || '').slice(0, 500),
          type: String(ans.type || 'text'),
          text: String(ans.text || '').slice(0, 5000),
          photo: String(ans.photo || '').slice(0, 2000)
        });
      }
    } else {
      questions.forEach((q, idx) => {
        const key = serverKeys[idx] || {};
        const clientAns = clientAnswers.find(a => a && a.question === q.text) || clientAnswers[idx] || {};
        if (q.type === 'single' || q.type === 'multi') {
          autoTotal++;
          const chosen = toIntArray(clientAns.chosen);
          const corr = toIntArray(key.correct);
          const ok = corr.length > 0 && chosen.length === corr.length && chosen.every((v, i) => v === corr[i]);
          if (ok) autoScore++;
          verifiedAnswers.push({ question: q.text, type: q.type, chosen });
        } else if (q.type === 'text') {
          needsReview = true;
          verifiedAnswers.push({
            question: q.text,
            type: 'text',
            text: String(clientAns.text || '').slice(0, 5000)
          });
        } else if (q.type === 'photo') {
          needsReview = true;
          verifiedAnswers.push({
            question: q.text,
            type: 'photo',
            text: String(clientAns.text || '').slice(0, 2000),
            photo: String(clientAns.photo || '').slice(0, 2000)
          });
        }
      });
    }

    const grade = needsReview ? null : calcGrade(autoScore, autoTotal);
    const status = needsReview ? 'pending_review' : 'graded';
    const now = new Date().toISOString();
    const comment = antiCheatViolation
      ? antiCheatViolation
      : (needsReview ? '' : `Автопроверка (сервер): ${autoScore} из ${autoTotal}`);

    const doc = await databases.createDocument(
      DB_ID,
      COL_SUBMISSIONS,
      ID.unique(),
      {
        assignment_id: assignmentId,
        user_id: userId, // берётся из проверенного заголовка Appwrite, не от клиента!
        answers: JSON.stringify(verifiedAnswers),
        attachment_url: attachmentUrl,
        auto_score: autoScore,
        auto_total: autoTotal,
        status,
        grade,
        teacher_comment: comment,
        submitted_at: now,
        graded_at: needsReview ? '' : now
      },
      [
        Permission.read(Role.user(userId)),
        Permission.read(Role.team(TEAM_ID)),
        Permission.update(Role.team(TEAM_ID)),
        Permission.delete(Role.team(TEAM_ID))
      ]
    );

    return res.json({
      ok: true,
      submission: {
        id: doc.$id,
        assignment_id: assignmentId,
        user_id: userId,
        answers: verifiedAnswers,
        attachment_url: attachmentUrl,
        auto_score: autoScore,
        auto_total: autoTotal,
        status,
        grade,
        teacher_comment: comment,
        submitted_at: now,
        graded_at: needsReview ? null : now
      }
    });
  } catch (err) {
    error(err?.message || String(err));
    return res.json({ ok: false, message: 'Server grading error' }, 500);
  }
};
