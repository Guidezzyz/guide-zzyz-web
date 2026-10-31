-- Existing installations are upgraded in place. New columns keep safe defaults so
-- this file can be run against the database created by the previous version.
CREATE TABLE IF NOT EXISTS users (
  id                 VARCHAR(36) PRIMARY KEY,
  username           VARCHAR(100) NOT NULL,
  email              VARCHAR(255) UNIQUE NOT NULL,
  password_hash      VARCHAR(255) NOT NULL,
  avatar             TEXT DEFAULT '',
  grade              VARCHAR(20) DEFAULT '',
  bio                TEXT DEFAULT '',
  role               VARCHAR(20) NOT NULL DEFAULT 'user',
  nickname           VARCHAR(100) NOT NULL DEFAULT '',
  real_name          VARCHAR(100) NOT NULL DEFAULT '',
  gender             VARCHAR(20) NOT NULL DEFAULT 'undisclosed',
  enrollment_year    SMALLINT,
  email_verified_at  TIMESTAMPTZ,
  identity_verified_at TIMESTAMPTZ,
  status             VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS real_name VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(20) NOT NULL DEFAULT 'undisclosed';
ALTER TABLE users ADD COLUMN IF NOT EXISTS enrollment_year SMALLINT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS identity_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
UPDATE users SET nickname = username WHERE nickname = '';

CREATE TABLE IF NOT EXISTS cohort_verification_rules (
  id                 VARCHAR(36) PRIMARY KEY,
  enrollment_year    SMALLINT UNIQUE NOT NULL,
  director_name_hash VARCHAR(64) NOT NULL,
  status             VARCHAR(20) NOT NULL DEFAULT 'active',
  created_by         VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_verification_codes (
  id            VARCHAR(36) PRIMARY KEY,
  email         VARCHAR(255) NOT NULL,
  purpose       VARCHAR(30) NOT NULL,
  code_hash     VARCHAR(64) NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  attempt_count SMALLINT NOT NULL DEFAULT 0,
  consumed_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS email_verification_lookup_idx
  ON email_verification_codes (email, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS registration_verifications (
  id                    VARCHAR(36) PRIMARY KEY,
  email                 VARCHAR(255) NOT NULL,
  enrollment_year       SMALLINT NOT NULL,
  email_verified_at     TIMESTAMPTZ NOT NULL,
  director_verified_at  TIMESTAMPTZ NOT NULL,
  verification_ticket_hash VARCHAR(64) UNIQUE NOT NULL,
  expires_at            TIMESTAMPTZ NOT NULL,
  consumed_at           TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id            VARCHAR(36) PRIMARY KEY,
  admin_user_id VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  action        VARCHAR(100) NOT NULL,
  target_type   VARCHAR(50) NOT NULL,
  target_id     VARCHAR(100),
  metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS forum_counters (
  counter_name VARCHAR(50) PRIMARY KEY,
  next_value   BIGINT NOT NULL CHECK (next_value >= 0)
);
INSERT INTO forum_counters (counter_name, next_value)
VALUES ('post_number', 0)
ON CONFLICT (counter_name) DO NOTHING;

CREATE TABLE IF NOT EXISTS forum_posts (
  id            VARCHAR(36) PRIMARY KEY,
  public_number BIGINT UNIQUE NOT NULL CHECK (public_number BETWEEN 0 AND 99999999),
  author_id     VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title         VARCHAR(200) NOT NULL,
  content       TEXT NOT NULL,
  tags          TEXT[] NOT NULL DEFAULT '{}',
  images        TEXT[] NOT NULL DEFAULT '{}',
  is_anonymous  BOOLEAN NOT NULL DEFAULT TRUE,
  status        VARCHAR(30) NOT NULL DEFAULT 'published',
  source_key    VARCHAR(100) UNIQUE,
  deleted_by    VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at    TIMESTAMPTZ
);
ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS images TEXT[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS forum_posts_status_number_idx
  ON forum_posts (status, public_number DESC);
CREATE INDEX IF NOT EXISTS forum_posts_status_created_idx
  ON forum_posts (status, created_at DESC);

CREATE TABLE IF NOT EXISTS forum_post_counters (
  post_id    VARCHAR(36) PRIMARY KEY REFERENCES forum_posts(id) ON DELETE CASCADE,
  next_floor BIGINT NOT NULL DEFAULT 1 CHECK (next_floor >= 1)
);

CREATE TABLE IF NOT EXISTS forum_post_identities (
  post_id       VARCHAR(36) NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  user_id       VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  identity_date DATE NOT NULL DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date),
  anonymous_code VARCHAR(4) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id, identity_date)
);
ALTER TABLE forum_post_identities ADD COLUMN IF NOT EXISTS identity_date DATE;
UPDATE forum_post_identities
SET identity_date = (created_at AT TIME ZONE 'Asia/Shanghai')::date
WHERE identity_date IS NULL;
ALTER TABLE forum_post_identities
  ALTER COLUMN identity_date SET DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date),
  ALTER COLUMN identity_date SET NOT NULL;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'forum_post_identities'::regclass
      AND contype = 'p'
      AND pg_get_constraintdef(oid) NOT ILIKE '%identity_date%'
  ) THEN
    ALTER TABLE forum_post_identities DROP CONSTRAINT forum_post_identities_pkey;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'forum_post_identities'::regclass AND contype = 'p'
  ) THEN
    ALTER TABLE forum_post_identities
      ADD CONSTRAINT forum_post_identities_pkey PRIMARY KEY (post_id, user_id, identity_date);
  END IF;
END $$;
ALTER TABLE forum_post_identities
  DROP CONSTRAINT IF EXISTS forum_post_identities_post_id_anonymous_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS forum_post_identities_post_date_code_uidx
  ON forum_post_identities (post_id, identity_date, anonymous_code);
DROP INDEX IF EXISTS forum_post_identities_user_code_idx;
CREATE INDEX IF NOT EXISTS forum_post_identities_user_code_idx
  ON forum_post_identities (user_id, identity_date, anonymous_code);

CREATE TABLE IF NOT EXISTS forum_comments (
  id                VARCHAR(36) PRIMARY KEY,
  post_id           VARCHAR(36) NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  author_id         VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  parent_comment_id VARCHAR(36) REFERENCES forum_comments(id) ON DELETE RESTRICT,
  floor_number      BIGINT NOT NULL CHECK (floor_number >= 1),
  content           TEXT NOT NULL,
  is_anonymous      BOOLEAN NOT NULL DEFAULT TRUE,
  status            VARCHAR(30) NOT NULL DEFAULT 'published',
  deleted_by        VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ,
  UNIQUE (post_id, floor_number)
);
ALTER TABLE forum_comments ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS forum_comments_post_floor_idx
  ON forum_comments (post_id, floor_number);

CREATE TABLE IF NOT EXISTS forum_post_likes (
  post_id    VARCHAR(36) NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  user_id    VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS forum_post_bookmarks (
  post_id    VARCHAR(36) NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
  user_id    VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS forum_reports (
  id           VARCHAR(36) PRIMARY KEY,
  reporter_id  VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id      VARCHAR(36) REFERENCES forum_posts(id) ON DELETE CASCADE,
  comment_id   VARCHAR(36) REFERENCES forum_comments(id) ON DELETE CASCADE,
  reason       VARCHAR(30) NOT NULL,
  details      TEXT NOT NULL DEFAULT '',
  status       VARCHAR(20) NOT NULL DEFAULT 'open',
  resolved_by  VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  resolved_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((post_id IS NOT NULL AND comment_id IS NULL) OR (post_id IS NULL AND comment_id IS NOT NULL)),
  UNIQUE (reporter_id, post_id),
  UNIQUE (reporter_id, comment_id)
);
CREATE INDEX IF NOT EXISTS forum_reports_status_created_idx
  ON forum_reports (status, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_contact_messages (
  id         VARCHAR(36) PRIMARY KEY,
  user_id    VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject    VARCHAR(100) NOT NULL,
  message    TEXT NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'open',
  admin_response TEXT NOT NULL DEFAULT '',
  responded_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE admin_contact_messages ADD COLUMN IF NOT EXISTS admin_response TEXT NOT NULL DEFAULT '';
ALTER TABLE admin_contact_messages ADD COLUMN IF NOT EXISTS responded_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE admin_contact_messages ADD COLUMN IF NOT EXISTS responded_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS admin_contact_messages_status_created_idx
  ON admin_contact_messages (status, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id           VARCHAR(36) PRIMARY KEY,
  recipient_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id     VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  type         VARCHAR(40) NOT NULL,
  title        VARCHAR(150) NOT NULL,
  body         TEXT NOT NULL DEFAULT '',
  target_path  VARCHAR(500) NOT NULL DEFAULT '',
  source_key   VARCHAR(200) UNIQUE,
  metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notifications_recipient_created_idx
  ON notifications (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_recipient_unread_idx
  ON notifications (recipient_id, read_at) WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS announcements (
  id              VARCHAR(36) PRIMARY KEY,
  author_id       VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  title           VARCHAR(150) NOT NULL,
  content         TEXT NOT NULL,
  audience        VARCHAR(20) NOT NULL DEFAULT 'all',
  enrollment_year SMALLINT,
  status          VARCHAR(20) NOT NULL DEFAULT 'draft',
  is_pinned       BOOLEAN NOT NULL DEFAULT FALSE,
  publish_at      TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (audience = 'all' OR (audience = 'cohort' AND enrollment_year IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS announcements_status_publish_idx
  ON announcements (status, publish_at DESC);

CREATE TABLE IF NOT EXISTS announcement_reads (
  announcement_id VARCHAR(36) NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id          VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (announcement_id, user_id)
);

-- Legacy submission records. Forum posts will be introduced separately so the
-- existing submission feature is not silently changed into a public forum.
CREATE TABLE IF NOT EXISTS posts (
  id           VARCHAR(36) PRIMARY KEY,
  user_id      VARCHAR(36) REFERENCES users(id) ON DELETE CASCADE,
  username     VARCHAR(100) NOT NULL,
  category     VARCHAR(50) NOT NULL,
  file_name    VARCHAR(255) NOT NULL,
  file_size    BIGINT NOT NULL,
  storage_key  VARCHAR(255),
  mime_type    VARCHAR(150),
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  status       VARCHAR(20) DEFAULT 'pending',
  reviewed_by  VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at  TIMESTAMPTZ,
  review_note  TEXT NOT NULL DEFAULT ''
);

ALTER TABLE posts ADD COLUMN IF NOT EXISTS storage_key VARCHAR(255);
ALTER TABLE posts ADD COLUMN IF NOT EXISTS mime_type VARCHAR(150);
ALTER TABLE posts ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS review_note TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS posts_status_submitted_idx ON posts (status, submitted_at DESC);
