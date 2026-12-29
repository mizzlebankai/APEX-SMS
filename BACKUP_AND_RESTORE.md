# Backup and Restore

## Hosted Supabase backups

Use the Supabase project's scheduled database backups in the Supabase Dashboard. Record the backup timestamp and project reference before every pilot cutover.

For a manual migration-safe snapshot:

```powershell
npx supabase db dump --linked --data-only --file backup-data.sql
npx supabase db dump --linked --schema-only --file backup-schema.sql
```

Store both files in an encrypted pilot operations location. Do not commit database dumps or secrets to the repository.

## Restore procedure

1. Confirm the target project is isolated and maintenance mode is active.
2. Create a fresh test database from the selected backup.
3. Restore the schema snapshot, then the data snapshot, in an isolated project:
   ```powershell
   psql "$DATABASE_URL" -f backup-schema.sql
   psql "$DATABASE_URL" -f backup-data.sql
   ```
4. Run `npx supabase db lint --linked` and `npx supabase test db`.
5. Sign in with a test school account and verify student, attendance, fee, assessment and audit reads.
6. Verify cross-school isolation by running the local pgTAP suites.
7. Only switch production traffic after the restoration and smoke checks pass.
