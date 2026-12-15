-- Bounded metadata-only job observations; no memory plaintext or schedules.
CREATE INDEX IF NOT EXISTS cloud_jobs_due ON cloud_jobs(status,next_run_at,lease_until,job_id);

CREATE INDEX IF NOT EXISTS cloud_jobs_lease ON cloud_jobs(status,lease_until,job_id);

CREATE INDEX IF NOT EXISTS cloud_records_recent ON cloud_records(kind,updated_at DESC,record_id);

CREATE TABLE IF NOT EXISTS cloud_job_observations (
 job_id TEXT PRIMARY KEY REFERENCES cloud_jobs(job_id),
 attempt INTEGER NOT NULL CHECK(attempt>=1),
 job_type TEXT NOT NULL CHECK(job_type IN ('reflection','proactive','mission_monitor','heal_monitor')),
 sampled INTEGER NOT NULL CHECK(sampled BETWEEN 0 AND 100),
 stale INTEGER NOT NULL CHECK(stale BETWEEN 0 AND sampled),
 expired INTEGER NOT NULL CHECK(expired BETWEEN 0 AND sampled),
 truncated INTEGER NOT NULL CHECK(truncated IN (0,1)),
 observed_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO cloud_schema(version,applied_at) VALUES(2,unixepoch());
