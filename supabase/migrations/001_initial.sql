-- ============================================================
-- Education Intelligence Platform – Initial Schema
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================
-- PROJECTS
-- ============================================================
CREATE TABLE projects (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        TEXT NOT NULL,
  municipality TEXT NOT NULL,
  website_url  TEXT,
  status       TEXT DEFAULT 'active'
                CHECK (status IN ('active', 'completed', 'archived')),
  current_phase INT DEFAULT 1 CHECK (current_phase BETWEEN 1 AND 4),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TEAM MEMBERS
-- ============================================================
CREATE TABLE team_members (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN (
                'pedagogical_advisor',
                'account_manager',
                'research',
                'strategy',
                'project_manager'
              )),
  email       TEXT NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- DOCUMENTS  (core content store)
-- ============================================================
CREATE TABLE documents (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id         UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title              TEXT NOT NULL,
  content            TEXT,
  source_type        TEXT NOT NULL CHECK (source_type IN (
                       'interview', 'survey', 'upload',
                       'api_data', 'web_scrape', 'transcription'
                     )),
  original_file_url  TEXT,
  tags               TEXT[] DEFAULT '{}',
  phase              INT CHECK (phase BETWEEN 1 AND 4),
  metadata           JSONB DEFAULT '{}',
  created_by         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ DEFAULT NOW(),
  processing_status  TEXT DEFAULT 'ready'
                     CHECK (processing_status IN (
                       'pending', 'processing', 'ready', 'error'
                     )),
  processing_error   TEXT
);
CREATE INDEX idx_documents_project_id     ON documents(project_id);
CREATE INDEX idx_documents_source_type    ON documents(source_type);
CREATE INDEX idx_documents_phase          ON documents(phase);
CREATE INDEX idx_documents_content_trgm   ON documents USING gin(content gin_trgm_ops);

-- ============================================================
-- DOCUMENT CHUNKS  (pgvector RAG)
-- ============================================================
CREATE TABLE document_chunks (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  project_id   UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  chunk_index  INT NOT NULL,
  content      TEXT NOT NULL,
  embedding    VECTOR(1536),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_chunks_project_id  ON document_chunks(project_id);
CREATE INDEX idx_chunks_document_id ON document_chunks(document_id);
CREATE INDEX idx_chunks_embedding
  ON document_chunks USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- ============================================================
-- DATA CACHE  (external API responses)
-- ============================================================
CREATE TABLE data_cache (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source      TEXT NOT NULL CHECK (source IN (
                'data.gov.il', 'rama', 'cbs', 'web'
              )),
  endpoint    TEXT NOT NULL,
  raw_data    JSONB,
  fetched_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- INSIGHTS  (Claude Q&A history)
-- ============================================================
CREATE TABLE insights (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id            UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  question              TEXT NOT NULL,
  answer                TEXT NOT NULL,
  source_document_ids   UUID[] DEFAULT '{}',
  model_used            TEXT DEFAULT 'claude-sonnet-4-20250514',
  tokens_used           INT,
  created_by            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_insights_project_id ON insights(project_id);

-- ============================================================
-- TASKS
-- ============================================================
CREATE TABLE tasks (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id   UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  description  TEXT,
  assigned_to  UUID REFERENCES team_members(id) ON DELETE SET NULL,
  status       TEXT DEFAULT 'todo'
               CHECK (status IN ('todo', 'in_progress', 'done')),
  due_date     DATE,
  phase        INT CHECK (phase BETWEEN 1 AND 4),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_tasks_project_id  ON tasks(project_id);
CREATE INDEX idx_tasks_assigned_to ON tasks(assigned_to);

-- ============================================================
-- MUNICIPALITY KPIs
-- ============================================================
CREATE TABLE municipality_kpis (
  id                            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id                    UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tipuach_index                 NUMERIC(3,1) CHECK (tipuach_index BETWEEN 1 AND 10),
  budget_per_student            NUMERIC(10,2),
  bagrut_rate                   NUMERIC(5,2),
  bagrut_excellence_rate        NUMERIC(5,2),
  tech_bagrut_rate              NUMERIC(5,2),
  dropout_rate                  NUMERIC(5,2),
  wellbeing_score               NUMERIC(5,2),
  youth_movement_participation  NUMERIC(5,2),
  avg_class_size                NUMERIC(4,1),
  special_ed_rate               NUMERIC(5,2),
  source_year                   INT,
  notes                         TEXT,
  updated_at                    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- DOCUMENT ANNOTATIONS  (per-user highlights & comments)
-- ============================================================
CREATE TABLE document_annotations (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  project_id   UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  selected_text TEXT,
  comment      TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
ALTER TABLE projects              ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members          ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents             ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks       ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_cache            ENABLE ROW LEVEL SECURITY;
ALTER TABLE insights              ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE municipality_kpis     ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_annotations  ENABLE ROW LEVEL SECURITY;

-- Helper function: is the current user a member of this project?
CREATE OR REPLACE FUNCTION is_project_member(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM team_members
    WHERE project_id = p_project_id
      AND user_id = auth.uid()
  );
$$;

-- Apply policy to every table
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'documents','document_chunks','data_cache',
    'insights','tasks','municipality_kpis','document_annotations'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY project_members_only ON %I
       USING (is_project_member(project_id))
       WITH CHECK (is_project_member(project_id));',
      tbl
    );
  END LOOP;
END;
$$;

-- Projects: visible only if member
CREATE POLICY project_members_only ON projects
  USING (is_project_member(id))
  WITH CHECK (is_project_member(id));

-- Team members: visible only within own project
CREATE POLICY project_members_only ON team_members
  USING (is_project_member(project_id))
  WITH CHECK (is_project_member(project_id));

-- ============================================================
-- pgvector SEMANTIC SEARCH FUNCTION
-- ============================================================
CREATE OR REPLACE FUNCTION match_chunks(
  query_embedding  VECTOR(1536),
  p_project_id     UUID,
  match_count      INT DEFAULT 10,
  min_similarity   FLOAT DEFAULT 0.5
)
RETURNS TABLE (
  id           UUID,
  document_id  UUID,
  content      TEXT,
  similarity   FLOAT
)
LANGUAGE sql STABLE AS $$
  SELECT
    dc.id,
    dc.document_id,
    dc.content,
    1 - (dc.embedding <=> query_embedding) AS similarity
  FROM document_chunks dc
  WHERE dc.project_id = p_project_id
    AND 1 - (dc.embedding <=> query_embedding) >= min_similarity
  ORDER BY dc.embedding <=> query_embedding
  LIMIT match_count;
$$;
