-- Published module versions are immutable: attempts are pinned to them and grades depend on them.
CREATE OR REPLACE FUNCTION kotlid_reject_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER module_versions_immutable
  BEFORE UPDATE OR DELETE ON module_versions
  FOR EACH ROW EXECUTE FUNCTION kotlid_reject_mutation();
--> statement-breakpoint
-- The XP/coin ledger is append-only: balances are corrected by new compensating rows, never edits.
CREATE TRIGGER ledger_append_only
  BEFORE UPDATE OR DELETE ON ledger
  FOR EACH ROW EXECUTE FUNCTION kotlid_reject_mutation();
--> statement-breakpoint
-- modules.current_version_id must point at a version of the same module.
ALTER TABLE modules
  ADD CONSTRAINT modules_current_version_fk FOREIGN KEY (current_version_id) REFERENCES module_versions(id) ON DELETE RESTRICT;
