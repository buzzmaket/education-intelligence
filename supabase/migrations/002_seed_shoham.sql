-- Seed: שוהם – פרויקט ראשון
-- Run AFTER creating the first user via Supabase Auth dashboard

-- 1. Insert project
INSERT INTO projects (id, name, municipality, website_url, current_phase)
VALUES (
  'a1b2c3d4-0000-0000-0000-000000000001',
  'אקוסיסטם חינוכי – שוהם',
  'שוהם',
  'https://www.shoham.muni.il',
  1
);

-- 2. Insert team members (replace user_id with real UUIDs from Auth dashboard)
INSERT INTO team_members (project_id, name, role, email) VALUES
  ('a1b2c3d4-0000-0000-0000-000000000001', 'אפי',  'pedagogical_advisor', 'efi@buzzmarket.co.il'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'נדב',  'account_manager',     'nadav@buzzmarket.co.il'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'צורי', 'research',            'tzuri@buzzmarket.co.il'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'פלי',  'strategy',            'peli@buzzmarket.co.il'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'הוד',  'project_manager',     'hod@buzzmarket.co.il');

-- 3. Seed KPI row (empty – to be filled)
INSERT INTO municipality_kpis (project_id, source_year)
VALUES ('a1b2c3d4-0000-0000-0000-000000000001', 2024);

-- 4. Phase 1 tasks
INSERT INTO tasks (project_id, title, phase, status) VALUES
  ('a1b2c3d4-0000-0000-0000-000000000001', 'ראיון עומק – מנהל אגף החינוך (90 דקות)', 1, 'todo'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'ראיון עומק – ראש הרשות (45 דקות)', 1, 'todo'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'מפגש קבוצתי עם מובילי אקוסיסטם (60 דקות)', 1, 'todo'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'שאיבת נתונים מ-data.gov.il', 1, 'todo'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'שאיבת נתוני ראמ"ה', 1, 'todo'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'scraping אתר הרשות', 1, 'todo'),
  ('a1b2c3d4-0000-0000-0000-000000000001', 'מיפוי KPI ראשוני', 1, 'todo');
