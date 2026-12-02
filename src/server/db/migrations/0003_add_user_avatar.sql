CREATE TABLE IF NOT EXISTS user_avatar (
  user_id bigint PRIMARY KEY REFERENCES user_extendeduser(id) ON DELETE CASCADE,
  content_type varchar(64) NOT NULL,
  data bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
