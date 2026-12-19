// Одноразовый скрипт настройки Appwrite (запускать локально на ПК, НЕ выкладывать API-ключ на сайт!)
// Запуск:
//   npm install node-appwrite
//   $env:APPWRITE_API_KEY="ВАШ_СЕРВЕРНЫЙ_API_KEY"; node setup-appwrite.mjs

import { Client, Databases, Storage, Teams, Permission, Role } from 'node-appwrite';

const ENDPOINT = 'https://fra.cloud.appwrite.io/v1';
const PROJECT_ID = '6b2291c4002e02fbd29b';
const API_KEY = process.env.APPWRITE_API_KEY;

if (!API_KEY) {
  console.error('Ошибка: задайте переменную окружения APPWRITE_API_KEY перед запуском.');
  process.exit(1);
}

const client = new Client()
  .setEndpoint(ENDPOINT)
  .setProject(PROJECT_ID)
  .setKey(API_KEY);

const databases = new Databases(client);
const storage = new Storage(client);
const teams = new Teams(client);

const DB_ID = 'aero_db';
const BUCKET_ID = 'aero_media';
const TEAM_ID = 'teachers';

async function safe(label, fn) {
  try {
    const res = await fn();
    console.log('OK:', label);
    return res;
  } catch (err) {
    if (err?.code === 409 || err?.code === 403) {
      console.log('Уже существует / лимит плана (пропуск):', label);
      return null;
    }
    throw err;
  }
}

async function main() {
  // 1. Команда преподавателей
  await safe('Team teachers', () => teams.create(TEAM_ID, 'Преподаватели'));

  // 2. База данных
  await safe('Database aero_db', () => databases.create(DB_ID, 'Aero Platform DB'));

  // 3. Storage Bucket для фото, аудио и видео
  await safe('Bucket aero_media', () =>
    storage.createBucket(
      BUCKET_ID,
      'Учебные медиафайлы',
      [
        Permission.read(Role.users()),
        Permission.create(Role.users()),
        Permission.update(Role.team(TEAM_ID)),
        Permission.delete(Role.team(TEAM_ID))
      ],
      true,  // fileSecurity
      true,  // enabled
      20 * 1024 * 1024 // 20 MB
    )
  );

  // 4. Коллекция profiles
  await safe('Collection profiles', () =>
    databases.createCollection(
      DB_ID,
      'profiles',
      'Профили пользователей',
      [
        Permission.create(Role.users()),
        Permission.read(Role.team(TEAM_ID)),
        Permission.update(Role.team(TEAM_ID)),
        Permission.delete(Role.team(TEAM_ID))
      ],
      true // documentSecurity
    )
  );
  await safe('profiles.full_name', () => databases.createStringAttribute(DB_ID, 'profiles', 'full_name', 200, true));
  await safe('profiles.course', () => databases.createStringAttribute(DB_ID, 'profiles', 'course', 60, true));
  await safe('profiles.class_unit', () => databases.createStringAttribute(DB_ID, 'profiles', 'class_unit', 120, true));
  await safe('profiles.email', () => databases.createStringAttribute(DB_ID, 'profiles', 'email', 200, false));
  await safe('profiles.role', () => databases.createStringAttribute(DB_ID, 'profiles', 'role', 20, true));
  await safe('profiles.status', () => databases.createStringAttribute(DB_ID, 'profiles', 'status', 20, true));
  await safe('profiles.created_at', () => databases.createStringAttribute(DB_ID, 'profiles', 'created_at', 40, false));

  // 5. Коллекция topic_progress
  await safe('Collection topic_progress', () =>
    databases.createCollection(
      DB_ID,
      'topic_progress',
      'Прогресс по лекциям',
      [
        Permission.create(Role.users()),
        Permission.read(Role.team(TEAM_ID))
      ],
      true
    )
  );
  await safe('topic_progress.user_id', () => databases.createStringAttribute(DB_ID, 'topic_progress', 'user_id', 64, true));
  await safe('topic_progress.topic_id', () => databases.createIntegerAttribute(DB_ID, 'topic_progress', 'topic_id', true));
  await safe('topic_progress.completed', () => databases.createBooleanAttribute(DB_ID, 'topic_progress', 'completed', true));
  await safe('topic_progress.updated_at', () => databases.createStringAttribute(DB_ID, 'topic_progress', 'updated_at', 40, false));

  // 6. Коллекция assignments (тесты и ДЗ)
  await safe('Collection assignments', () =>
    databases.createCollection(
      DB_ID,
      'assignments',
      'Тесты и домашние задания',
      [
        Permission.read(Role.users()),
        Permission.create(Role.team(TEAM_ID)),
        Permission.update(Role.team(TEAM_ID)),
        Permission.delete(Role.team(TEAM_ID))
      ],
      true
    )
  );
  await safe('assignments.kind', () => databases.createStringAttribute(DB_ID, 'assignments', 'kind', 20, true));
  await safe('assignments.subject', () => databases.createStringAttribute(DB_ID, 'assignments', 'subject', 120, true));
  await safe('assignments.title', () => databases.createStringAttribute(DB_ID, 'assignments', 'title', 250, true));
  await safe('assignments.variant', () => databases.createStringAttribute(DB_ID, 'assignments', 'variant', 120, false));
  await safe('assignments.description', () => databases.createStringAttribute(DB_ID, 'assignments', 'description', 4000, false));
  await safe('assignments.target_type', () => databases.createStringAttribute(DB_ID, 'assignments', 'target_type', 20, true));
  await safe('assignments.target_value', () => databases.createStringAttribute(DB_ID, 'assignments', 'target_value', 120, false));
  await safe('assignments.due_date', () => databases.createStringAttribute(DB_ID, 'assignments', 'due_date', 30, false));
  await safe('assignments.media_type', () => databases.createStringAttribute(DB_ID, 'assignments', 'media_type', 20, false));
  await safe('assignments.media_url', () => databases.createStringAttribute(DB_ID, 'assignments', 'media_url', 2000, false));
  await safe('assignments.questions', () => databases.createStringAttribute(DB_ID, 'assignments', 'questions', 65535, false));
  await safe('assignments.created_by', () => databases.createStringAttribute(DB_ID, 'assignments', 'created_by', 64, false));
  await safe('assignments.created_at', () => databases.createStringAttribute(DB_ID, 'assignments', 'created_at', 40, false));

  // 7. Коллекция submissions (отправленные работы и оценки)
  await safe('Collection submissions', () =>
    databases.createCollection(
      DB_ID,
      'submissions',
      'Отправленные работы и оценки',
      [
        Permission.create(Role.users()),
        Permission.read(Role.team(TEAM_ID)),
        Permission.update(Role.team(TEAM_ID)),
        Permission.delete(Role.team(TEAM_ID))
      ],
      true
    )
  );
  await safe('submissions.assignment_id', () => databases.createStringAttribute(DB_ID, 'submissions', 'assignment_id', 64, true));
  await safe('submissions.user_id', () => databases.createStringAttribute(DB_ID, 'submissions', 'user_id', 64, true));
  await safe('submissions.answers', () => databases.createStringAttribute(DB_ID, 'submissions', 'answers', 65535, false));
  await safe('submissions.attachment_url', () => databases.createStringAttribute(DB_ID, 'submissions', 'attachment_url', 2000, false));
  await safe('submissions.auto_score', () => databases.createIntegerAttribute(DB_ID, 'submissions', 'auto_score', false));
  await safe('submissions.auto_total', () => databases.createIntegerAttribute(DB_ID, 'submissions', 'auto_total', false));
  await safe('submissions.status', () => databases.createStringAttribute(DB_ID, 'submissions', 'status', 30, true));
  await safe('submissions.grade', () => databases.createIntegerAttribute(DB_ID, 'submissions', 'grade', false));
  await safe('submissions.teacher_comment', () => databases.createStringAttribute(DB_ID, 'submissions', 'teacher_comment', 2000, false));
  await safe('submissions.submitted_at', () => databases.createStringAttribute(DB_ID, 'submissions', 'submitted_at', 40, false));
  await safe('submissions.graded_at', () => databases.createStringAttribute(DB_ID, 'submissions', 'graded_at', 40, false));

  // 8. Закрытая коллекция answer_keys (ключи ответов — доступ ТОЛЬКО команде teachers / серверным функциям!)
  await safe('Collection answer_keys', () =>
    databases.createCollection(
      DB_ID,
      'answer_keys',
      'Ключи ответов (закрыто от курсантов)',
      [
        Permission.read(Role.team(TEAM_ID)),
        Permission.create(Role.team(TEAM_ID)),
        Permission.update(Role.team(TEAM_ID)),
        Permission.delete(Role.team(TEAM_ID))
      ],
      false
    )
  );
  await safe('answer_keys.keys', () => databases.createStringAttribute(DB_ID, 'answer_keys', 'keys', 65535, true));

  console.log('\nГотово! Все таблицы, колонки, Storage Bucket и команда teachers созданы.');
}

main().catch((err) => {
  console.error('Ошибка настройки:', err);
  process.exit(1);
});
