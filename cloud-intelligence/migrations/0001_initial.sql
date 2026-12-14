-- ALEC Cloud Intelligence v1. Single personal workspace. Opaque client-encrypted records only.
-- No device credentials, user data, schedules or paid resources are provisioned here.
CREATE TABLE IF NOT EXISTS cloud_schema (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS cloud_devices (
  device_id TEXT PRIMARY KEY CHECK(length(device_id) BETWEEN 1 AND 96),
  token_digest TEXT NOT NULL UNIQUE CHECK(length(token_digest)=64),
  device_type TEXT NOT NULL CHECK(device_type IN ('desktop','android','service')),
  scopes TEXT NOT NULL CHECK(json_valid(scopes) AND json_type(scopes)='array'),
  created_at INTEGER NOT NULL,
  revoked_at INTEGER
);

CREATE TABLE IF NOT EXISTS cloud_records (
  kind TEXT NOT NULL CHECK(kind IN ('memory','mission','heal','reflection','suggestion')),
  record_id TEXT NOT NULL CHECK(length(record_id) BETWEEN 1 AND 96),
  revision INTEGER NOT NULL CHECK(revision>=1),
  ciphertext TEXT,
  deleted INTEGER NOT NULL CHECK(deleted IN (0,1)),
  updated_at INTEGER NOT NULL,
  expires_at INTEGER,
  device_id TEXT NOT NULL REFERENCES cloud_devices(device_id),
  request_id TEXT NOT NULL CHECK(length(request_id) BETWEEN 1 AND 96),
  PRIMARY KEY(kind,record_id),
  CHECK((deleted=1 AND ciphertext IS NULL) OR
    (deleted=0 AND ciphertext IS NOT NULL AND length(ciphertext) BETWEEN 1 AND 32768))
);

CREATE TABLE IF NOT EXISTS cloud_changes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  record_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  deleted INTEGER NOT NULL CHECK(deleted IN (0,1)),
  device_id TEXT NOT NULL REFERENCES cloud_devices(device_id),
  request_id TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  UNIQUE(kind,record_id,revision),
  UNIQUE(device_id,request_id)
);

CREATE INDEX IF NOT EXISTS cloud_changes_record ON cloud_changes(kind,record_id,revision);

CREATE TRIGGER IF NOT EXISTS cloud_records_insert_guard BEFORE INSERT ON cloud_records
BEGIN
  SELECT CASE WHEN NEW.revision<>1 OR NOT EXISTS (
    SELECT 1 FROM cloud_devices WHERE device_id=NEW.device_id AND revoked_at IS NULL
  ) THEN RAISE(ABORT,'invalid_initial_revision_or_device') END;
END;

CREATE TRIGGER IF NOT EXISTS cloud_records_update_guard BEFORE UPDATE ON cloud_records
BEGIN
  SELECT CASE WHEN NEW.kind<>OLD.kind OR NEW.record_id<>OLD.record_id OR
    NEW.revision<>OLD.revision+1 OR NOT EXISTS (
      SELECT 1 FROM cloud_devices WHERE device_id=NEW.device_id AND revoked_at IS NULL
    ) THEN RAISE(ABORT,'invalid_revision_or_device') END;
END;

CREATE TRIGGER IF NOT EXISTS cloud_records_insert_change AFTER INSERT ON cloud_records
BEGIN
  INSERT INTO cloud_changes(kind,record_id,revision,deleted,device_id,request_id,changed_at)
  VALUES(NEW.kind,NEW.record_id,NEW.revision,NEW.deleted,NEW.device_id,NEW.request_id,NEW.updated_at);
END;

CREATE TRIGGER IF NOT EXISTS cloud_records_update_change AFTER UPDATE ON cloud_records
BEGIN
  INSERT INTO cloud_changes(kind,record_id,revision,deleted,device_id,request_id,changed_at)
  VALUES(NEW.kind,NEW.record_id,NEW.revision,NEW.deleted,NEW.device_id,NEW.request_id,NEW.updated_at);
END;

CREATE TABLE IF NOT EXISTS cloud_audit (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT,
  action TEXT NOT NULL CHECK(length(action) BETWEEN 1 AND 64),
  outcome TEXT NOT NULL CHECK(outcome IN ('allowed','denied','conflict','error')),
  request_id TEXT,
  recorded_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cloud_jobs (
  job_id TEXT PRIMARY KEY,
  job_type TEXT NOT NULL CHECK(job_type IN ('reflection','proactive','mission_monitor','heal_monitor')),
  status TEXT NOT NULL CHECK(status IN ('disabled','pending','running','completed','failed')),
  next_run_at INTEGER NOT NULL,
  lease_until INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO cloud_schema(version,applied_at) VALUES(1,unixepoch());
