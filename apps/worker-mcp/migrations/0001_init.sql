-- Resume Scrutiny D1 schema (Phase 2)
-- All tenant data is scoped by user_id; R2 keys mirror users/{user_id}/assessments/{assessment_id}/...

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY NOT NULL,
  email TEXT,
  display_name TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS assessments (
  assessment_id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'created'
    CHECK (status IN (
      'created',
      'uploaded',
      'extracting',
      'extracted',
      'running',
      'completed',
      'failed',
      'deleted'
    )),
  target_job_title TEXT,
  target_company TEXT,
  target_industry TEXT,
  country TEXT,
  city TEXT,
  seniority TEXT,
  salary_min REAL,
  salary_max REAL,
  salary_currency TEXT DEFAULT 'USD',
  job_description_r2_key TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  completed_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_assessments_user_id ON assessments(user_id);
CREATE INDEX IF NOT EXISTS idx_assessments_user_created ON assessments(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS resume_documents (
  document_id TEXT PRIMARY KEY NOT NULL,
  assessment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (assessment_id) REFERENCES assessments(assessment_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_resume_documents_user_assessment
  ON resume_documents(user_id, assessment_id);

CREATE TABLE IF NOT EXISTS extracted_resumes (
  extraction_id TEXT PRIMARY KEY NOT NULL,
  assessment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  document_id TEXT NOT NULL,
  canonical_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (assessment_id) REFERENCES assessments(assessment_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id) REFERENCES resume_documents(document_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_extracted_resumes_assessment
  ON extracted_resumes(assessment_id);

CREATE TABLE IF NOT EXISTS agent_executions (
  execution_id TEXT PRIMARY KEY NOT NULL,
  assessment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  stage INTEGER,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'completed', 'failed', 'conflict_detected')),
  input_json TEXT,
  output_json TEXT,
  error_message TEXT,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (assessment_id) REFERENCES assessments(assessment_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_agent_executions_assessment
  ON agent_executions(user_id, assessment_id, agent_id);

CREATE TABLE IF NOT EXISTS assessment_scores (
  score_id TEXT PRIMARY KEY NOT NULL,
  assessment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  scores_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (assessment_id) REFERENCES assessments(assessment_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_assessment_scores_assessment
  ON assessment_scores(assessment_id);

CREATE TABLE IF NOT EXISTS rewrite_proposals (
  proposal_id TEXT PRIMARY KEY NOT NULL,
  assessment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  variant TEXT NOT NULL,
  diffs_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (assessment_id) REFERENCES assessments(assessment_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rewrite_proposals_assessment
  ON rewrite_proposals(user_id, assessment_id);

CREATE TABLE IF NOT EXISTS report_artifacts (
  artifact_id TEXT PRIMARY KEY NOT NULL,
  assessment_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('excel', 'pdf', 'docx', 'markdown')),
  r2_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (assessment_id) REFERENCES assessments(assessment_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_report_artifacts_assessment
  ON report_artifacts(user_id, assessment_id);

CREATE TABLE IF NOT EXISTS mcp_tool_audit_log (
  audit_id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT,
  tool_name TEXT NOT NULL,
  request_id TEXT,
  assessment_id TEXT,
  success INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  duration_ms INTEGER,
  input_summary TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_mcp_tool_audit_created
  ON mcp_tool_audit_log(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcp_tool_audit_user
  ON mcp_tool_audit_log(user_id, created_at DESC);
