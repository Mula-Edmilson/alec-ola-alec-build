-- Explicit one-owner read-only grant for an enrolled Android device.
CREATE TABLE IF NOT EXISTS cloud_pair_grants (
 reader_id TEXT PRIMARY KEY REFERENCES cloud_devices(device_id),
 owner_id TEXT NOT NULL REFERENCES cloud_devices(device_id),
 record_id TEXT NOT NULL CHECK(record_id='desktop-'||owner_id),
 created_at INTEGER NOT NULL,
 revoked_at INTEGER,
 CHECK(reader_id<>owner_id)
);
CREATE INDEX IF NOT EXISTS cloud_pair_grants_owner ON cloud_pair_grants(owner_id);
CREATE INDEX IF NOT EXISTS cloud_pair_grants_record ON cloud_pair_grants(record_id);
CREATE TRIGGER IF NOT EXISTS cloud_pair_grant_insert_guard BEFORE INSERT ON cloud_pair_grants
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM cloud_devices WHERE device_id=NEW.reader_id AND device_type='android' AND revoked_at IS NULL AND scopes='["memory:read"]')
 OR NOT EXISTS(SELECT 1 FROM cloud_devices WHERE device_id=NEW.owner_id AND device_type='desktop' AND revoked_at IS NULL)
 THEN RAISE(ABORT,'invalid_pair_grant') END;
END;
INSERT OR IGNORE INTO cloud_schema(version,applied_at) VALUES(3,unixepoch());
