// Конфигурация Appwrite для клиентского Web SDK (без серверного API-ключа!)
window.APP_APPWRITE_CONFIG = {
  endpoint: "https://fra.cloud.appwrite.io/v1",
  projectId: "6b2291c4002e02fbd29b",
  databaseId: "aero_db",
  bucketId: "aero_media",
  teacherTeamId: "teachers",
  collections: {
    profiles: "profiles",
    topic_progress: "topic_progress",
    assignments: "assignments",
    submissions: "submissions",
    answer_keys: "answer_keys"
  },
  // После деплоя Appwrite Functions (папка appwrite-functions/) впишите их ID сюда:
  functions: {
    gradeSubmissionId: "grade-submission",
    registerProfileId: "register-profile"
  }
};
