param(
    [string]$EnvFile = '.env.demo',
    [string]$ProjectName = 'fitnourish-demo',
    [string]$Destination = ('.local/backups/' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
)
$ErrorActionPreference = 'Stop'
$composeArgs = @('compose', '--env-file', (Resolve-Path -LiteralPath $EnvFile).Path, '-p', $ProjectName)
$backupRoot = [IO.Path]::GetFullPath($Destination)
if (Test-Path -LiteralPath $backupRoot) { throw 'Backup destination already exists; no files changed.' }
$apiId = (& docker @composeArgs ps --all -q api).Trim()
$dbId = (& docker @composeArgs ps -q db).Trim()
if (-not $apiId -or -not $dbId) { throw 'Create this demo project and start its database first.' }
$api = (& docker inspect $apiId | ConvertFrom-Json)[0]
$volumeName = ($api.Mounts | Where-Object Destination -eq '/data/private').Name
if (-not $volumeName) { throw 'Private-file volume not found.' }
$wasRunning = $api.State.Running
New-Item -ItemType Directory -Path $backupRoot | Out-Null
try {
    if ($wasRunning) {
        & docker @composeArgs stop --timeout 90 api
        if ($LASTEXITCODE -ne 0) { throw 'Could not pause demo writes.' }
    }
    $dumpPath = '/tmp/fitnourish-backup-' + [guid]::NewGuid().ToString('N') + '.dump'
    & docker exec $dbId pg_dump -U fitnourish -d fitnourish_demo -Fc --no-owner -f $dumpPath
    if ($LASTEXITCODE -ne 0) { throw 'Database backup failed.' }
    & docker cp "${dbId}:$dumpPath" (Join-Path $backupRoot 'database.dump')
    if ($LASTEXITCODE -ne 0) { throw 'Database backup copy failed.' }
    & docker run --rm --user 0 --mount "type=volume,src=$volumeName,dst=/data/private,readonly" --mount "type=bind,src=$backupRoot,dst=/backup" --entrypoint tar $api.Image -C /data/private -czf /backup/private-files.tar.gz .
    if ($LASTEXITCODE -ne 0) { throw 'Private-file backup failed.' }
    $schema = (& docker exec $dbId psql -U fitnourish -d fitnourish_demo -Atc 'select version_num from alembic_version').Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Could not read migration revision.' }
    $manifest = @{
        createdAt = (Get-Date).ToUniversalTime().ToString('o')
        schema = $schema
        databaseSha256 = (Get-FileHash -LiteralPath (Join-Path $backupRoot 'database.dump') -Algorithm SHA256).Hash
        filesSha256 = (Get-FileHash -LiteralPath (Join-Path $backupRoot 'private-files.tar.gz') -Algorithm SHA256).Hash
    }
    [IO.File]::WriteAllText((Join-Path $backupRoot 'manifest.json'), ($manifest | ConvertTo-Json) + "`n", [Text.UTF8Encoding]::new($false))
    Write-Output "Database and private files backed up to $backupRoot"
} finally {
    if ($wasRunning) {
        & docker @composeArgs start api
        if ($LASTEXITCODE -ne 0) { Write-Error 'Restarting the demo API failed; inspect this project.' }
    }
}
