$ErrorActionPreference = 'Stop'
$auditData = 'G:\3d\3D Labs\.codex-tmp\audit-20261005-postgres'
$auditBin = 'C:\Program Files\PostgreSQL\18\bin'
if (Test-Path -LiteralPath $auditData) { throw 'Audit cluster path already exists; refusing to reuse it' }
& "$auditBin/initdb.exe" -D $auditData -A trust -U postgres --no-locale -E UTF8
if ($LASTEXITCODE -ne 0) { throw 'Audit initdb failed' }
try {
  & "$auditBin/pg_ctl.exe" -D $auditData -l 'G:\3d\3D Labs\docs\audit\2026-10-05\postgres.log' -o '-p 55439 -h 127.0.0.1' -w start
  if ($LASTEXITCODE -ne 0) { throw 'Audit server failed to start' }
  & 'G:\3d\3D Labs\tests\sql\run-order-lifecycle-checks.ps1' -Port 55439 -PostgresBin $auditBin
} finally {
  & "$auditBin/pg_ctl.exe" -D $auditData -m fast -w stop
}
