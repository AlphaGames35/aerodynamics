import { Client, Databases, Permission, Query, Role } from 'node-appwrite';

const DB_ID = process.env.APPWRITE_DATABASE_ID || 'aero_db';
const TEAM_ID = process.env.APPWRITE_TEACHER_TEAM_ID || 'teachers';
const COL_PROFILES = 'profiles';
const COL_ASSIGNMENTS = 'assignments';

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

  const fullName = String(body.full_name || '').trim().slice(0, 200);
  const course = String(body.course || '').trim().slice(0, 60);
  const classUnit = String(body.class_unit || '').trim().slice(0, 120);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 200);
  // Роль teacher можно запросить, но сервер ВСЕГДА ставит status: 'pending'
  const requestedRole = body.role === 'teacher' ? 'teacher' : 'cadet';

  if (!fullName || !classUnit) {
    return res.json({ ok: false, message: 'ФИО и классное отделение обязательны.' }, 400);
  }

  const client = new Client()
    .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
    .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
    .setKey(req.headers['x-appwrite-key'] || process.env.APPWRITE_API_KEY);

  const databases = new Databases(client);

  try {
    // Проверяем серверный флаг allowRegistration в system_config
    const cfgRes = await databases.listDocuments(DB_ID, COL_ASSIGNMENTS, [
      Query.equal('kind', 'system_config'),
      Query.limit(1)
    ]);
    const cfgDoc = cfgRes.documents[0];
    if (cfgDoc && typeof cfgDoc.description === 'string') {
      try {
        const cfg = JSON.parse(cfgDoc.description);
        if (cfg.allowRegistration === false) {
          return res.json({ ok: false, message: 'Регистрация новых аккаунтов временно отключена преподавателем.' }, 403);
        }
      } catch {}
    }

    // Принудительно ставим status: 'pending' на сервере — обойти модерацию невозможно!
    const doc = await databases.createDocument(
      DB_ID,
      COL_PROFILES,
      userId,
      {
        full_name: fullName,
        course: requestedRole === 'teacher' ? 'Преподаватель' : (course || '1 курс'),
        class_unit: classUnit,
        email,
        role: requestedRole,
        status: 'pending',
        created_at: new Date().toISOString()
      },
      [
        Permission.read(Role.user(userId)),
        Permission.read(Role.team(TEAM_ID)),
        Permission.update(Role.team(TEAM_ID)),
        Permission.delete(Role.team(TEAM_ID))
      ]
    );

    return res.json({ ok: true, id: doc.$id, status: 'pending' });
  } catch (err) {
    error(err?.message || String(err));
    return res.json({ ok: false, message: 'Ошибка создания профиля' }, 500);
  }
};
