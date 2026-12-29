export const migrations = [
  `
  CREATE TABLE categories (name TEXT PRIMARY KEY COLLATE NOCASE);
  CREATE TABLE tags (name TEXT PRIMARY KEY COLLATE NOCASE);
  CREATE TABLE relationship_categories (name TEXT PRIMARY KEY COLLATE NOCASE);
  CREATE TABLE activities (
    id TEXT PRIMARY KEY NOT NULL, title TEXT, body TEXT NOT NULL,
    occurred INTEGER NOT NULL, created INTEGER NOT NULL, modified INTEGER NOT NULL,
    mood TEXT, category TEXT COLLATE NOCASE REFERENCES categories(name),
    favourite INTEGER NOT NULL CHECK(favourite IN (0,1)),
    pinned INTEGER NOT NULL CHECK(pinned IN (0,1))
  );
  CREATE TABLE activity_attachments (
    id TEXT PRIMARY KEY NOT NULL, activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('image','audio')), file TEXT NOT NULL, duration INTEGER
  );
  CREATE TABLE activity_tags (
    activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
    tag TEXT NOT NULL COLLATE NOCASE REFERENCES tags(name), PRIMARY KEY(activity_id, tag)
  );
  CREATE TABLE people (
    id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL CHECK(length(trim(name)) > 0),
    nickname TEXT, photo TEXT, category TEXT COLLATE NOCASE REFERENCES relationship_categories(name),
    birthday TEXT, phone TEXT, email TEXT, details TEXT, interests TEXT, likes TEXT,
    dislikes TEXT, occupation TEXT, location TEXT, rank INTEGER CHECK(rank BETWEEN 1 AND 10),
    favourite INTEGER NOT NULL CHECK(favourite IN (0,1)),
    archived INTEGER NOT NULL CHECK(archived IN (0,1)),
    created INTEGER NOT NULL, modified INTEGER NOT NULL
  );
  CREATE TABLE person_notes (
    id TEXT PRIMARY KEY NOT NULL, person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    body TEXT NOT NULL CHECK(length(trim(body)) > 0), created INTEGER NOT NULL, modified INTEGER NOT NULL
  );
  CREATE TABLE person_custom_fields (
    person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    label TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(person_id, label)
  );
  CREATE TABLE activity_mentions (
    activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
    person_id TEXT REFERENCES people(id) ON DELETE SET NULL,
    start INTEGER NOT NULL CHECK(start >= 0), label TEXT NOT NULL,
    PRIMARY KEY(activity_id, start)
  );
  CREATE TABLE manual_interactions (
    id TEXT PRIMARY KEY NOT NULL, person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    occurred INTEGER NOT NULL, kind TEXT, body TEXT, created INTEGER NOT NULL, modified INTEGER NOT NULL
  );
  CREATE TABLE daily_tarot_readings (
    day TEXT PRIMARY KEY NOT NULL, card INTEGER NOT NULL CHECK(card BETWEEN 0 AND 21),
    interpretation TEXT NOT NULL, drawn INTEGER NOT NULL
  );
  CREATE TABLE app_settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  CREATE INDEX activities_occurred ON activities(occurred);
  CREATE INDEX activities_feed ON activities(pinned DESC, occurred DESC, id);
  CREATE INDEX activities_modified ON activities(pinned DESC, modified DESC, id);
  CREATE INDEX attachments_activity ON activity_attachments(activity_id, kind);
  CREATE INDEX activity_tags_tag ON activity_tags(tag);
  CREATE INDEX mentions_person ON activity_mentions(person_id, activity_id);
  CREATE INDEX people_directory ON people(archived, name COLLATE NOCASE);
  CREATE INDEX notes_person ON person_notes(person_id, modified DESC);
  CREATE INDEX interactions_person ON manual_interactions(person_id, occurred DESC);
  CREATE INDEX interactions_occurred ON manual_interactions(occurred);
  CREATE VIEW interactions AS
    SELECT id, person_id, occurred, kind, body, NULL AS activity_id FROM manual_interactions
    UNION ALL
    SELECT a.id, m.person_id, a.occurred, 'Activity mention',
      COALESCE(a.title, substr(a.body, 1, 180)), a.id
    FROM activities a JOIN (
      SELECT DISTINCT activity_id, person_id FROM activity_mentions WHERE person_id IS NOT NULL
    ) m ON m.activity_id = a.id;
  `,
];

export const tables = [
  'categories', 'tags', 'relationship_categories', 'activities', 'people',
  'activity_attachments', 'activity_tags', 'person_notes', 'person_custom_fields',
  'activity_mentions', 'manual_interactions', 'daily_tarot_readings', 'app_settings',
] as const;
