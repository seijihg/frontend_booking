CREATE TABLE IF NOT EXISTS salon_sms_template (
  salon_id   bigint      NOT NULL REFERENCES salon_salon(id) ON DELETE CASCADE,
  kind       varchar(32) NOT NULL
             CHECK (kind IN ('confirmation', 'reminder', 'cancellation')),
  body       text        NOT NULL
             CHECK (char_length(body) BETWEEN 1 AND 320),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by bigint      REFERENCES user_extendeduser(id) ON DELETE SET NULL,
  PRIMARY KEY (salon_id, kind)
);
