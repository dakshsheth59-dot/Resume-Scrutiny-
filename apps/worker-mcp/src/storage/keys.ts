/**
 * Zero-trust R2 key layout:
 * users/{user_id}/assessments/{assessment_id}/...
 */
export function assessmentPrefix(userId: string, assessmentId: string): string {
  return `users/${userId}/assessments/${assessmentId}`;
}

export function resumeObjectKey(
  userId: string,
  assessmentId: string,
  documentId: string,
  filename: string,
): string {
  const safe = filename.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 180);
  return `${assessmentPrefix(userId, assessmentId)}/resumes/${documentId}_${safe}`;
}

export function jobDescriptionKey(
  userId: string,
  assessmentId: string,
  documentId: string,
): string {
  return `${assessmentPrefix(userId, assessmentId)}/job_descriptions/${documentId}.txt`;
}

export function reportObjectKey(
  userId: string,
  assessmentId: string,
  kind: "excel" | "pdf" | "docx" | "markdown",
  filename: string,
): string {
  return `${assessmentPrefix(userId, assessmentId)}/reports/${kind}/${filename}`;
}

export function assertUserScopedKey(userId: string, key: string): void {
  const expected = `users/${userId}/`;
  if (!key.startsWith(expected)) {
    throw new Error("R2 key escapes user isolation boundary");
  }
}
