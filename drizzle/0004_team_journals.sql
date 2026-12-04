-- Task history and the action journal are evidence for grading (ТЗ FR-08, NFR «Аудит»): append-only.
CREATE TRIGGER task_events_append_only
  BEFORE UPDATE OR DELETE ON task_events
  FOR EACH ROW WHEN (pg_trigger_depth() = 0) EXECUTE FUNCTION kotlid_reject_mutation();
--> statement-breakpoint
CREATE TRIGGER audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION kotlid_reject_mutation();
--> statement-breakpoint
INSERT INTO settings (key, value) VALUES ('team_threshold', '50'::jsonb) ON CONFLICT (key) DO NOTHING;
