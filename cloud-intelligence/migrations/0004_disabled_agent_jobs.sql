-- Prepare four bounded agent jobs without activation or Cron registration.
-- Idempotent: existing jobs (including their current status) are never changed.
INSERT OR IGNORE INTO cloud_jobs(job_id,job_type,status,next_run_at,lease_until,attempts,updated_at)
VALUES ('alec-reflection','reflection','disabled',0,NULL,0,unixepoch()),
 ('alec-proactive','proactive','disabled',0,NULL,0,unixepoch()),
 ('alec-mission-monitor','mission_monitor','disabled',0,NULL,0,unixepoch()),
 ('alec-heal-monitor','heal_monitor','disabled',0,NULL,0,unixepoch());
INSERT OR IGNORE INTO cloud_schema(version,applied_at) VALUES(4,unixepoch());
