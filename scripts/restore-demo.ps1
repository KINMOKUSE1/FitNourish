param(
    [Parameter(Mandatory)][string]$Backup,
    [string]$EnvFile = '.env.demo',
    [Parameter(Mandatory)][string]$ProjectName
)
$ErrorActionPreference = 'Stop'
$composeArgs = @('compose', '--env-file', (Resolve-Path -LiteralPath $EnvFile).Path, '-p', $ProjectName)
$existing = & docker @composeArgs ps --all -q
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect the target project.' }
if ($existing) { throw 'Target project already has containers; choose a new project name. Nothing changed.' }
$backupRoot = (Resolve-Path -LiteralPath $Backup).Path
$manifest = Get-Content -LiteralPath (Join-Path $backupRoot 'manifest.json') -Raw | ConvertFrom-Json
if ((Get-FileHash -LiteralPath (Join-Path $backupRoot 'database.dump') -Algorithm SHA256).Hash -ne $manifest.databaseSha256 -or
    (Get-FileHash -LiteralPath (Join-Path $backupRoot 'private-files.tar.gz') -Algorithm SHA256).Hash -ne $manifest.filesSha256) {
    throw 'Backup checksums do not match; no data restored.'
}
& docker @composeArgs up -d --wait db
if ($LASTEXITCODE -ne 0) { throw 'Target database did not become ready.' }
& docker @composeArgs create api
if ($LASTEXITCODE -ne 0) { throw 'Target API container could not be created.' }
$apiId = (& docker @composeArgs ps --all -q api).Trim()
$dbId = (& docker @composeArgs ps -q db).Trim()
$api = (& docker inspect $apiId | ConvertFrom-Json)[0]
if ($api.State.Running) { throw 'Restore only into a stopped, empty demo target.' }
$tables = (& docker exec $dbId psql -U fitnourish -d fitnourish_demo -Atc "select count(*) from information_schema.tables where table_schema='public'").Trim()
if ($LASTEXITCODE -ne 0 -or $tables -ne '0') { throw 'Target database is not empty; nothing overwritten.' }
$volumeName = ($api.Mounts | Where-Object Destination -eq '/data/private').Name
if (-not $volumeName) { throw 'Target private-file volume not found.' }
& docker run --rm --mount "type=volume,src=$volumeName,dst=/data/private,readonly" --entrypoint sh $api.Image -c 'test -z "$(ls -A /data/private)"'
if ($LASTEXITCODE -ne 0) { throw 'Target private-file directory is not empty; nothing overwritten.' }
$dumpPath = '/tmp/fitnourish-restore-' + [guid]::NewGuid().ToString('N') + '.dump'
& docker cp (Join-Path $backupRoot 'database.dump') "${dbId}:$dumpPath"
if ($LASTEXITCODE -ne 0) { throw 'Copying the database backup failed.' }
& docker exec $dbId pg_restore -U fitnourish -d fitnourish_demo --no-owner --exit-on-error $dumpPath
if ($LASTEXITCODE -ne 0) { throw 'Restore failed; partial target preserved for inspection.' }
& docker run --rm --user 0 --mount "type=volume,src=$volumeName,dst=/data/private" --mount "type=bind,src=$backupRoot,dst=/backup,readonly" --entrypoint tar $api.Image -C /data/private -xzf /backup/private-files.tar.gz
if ($LASTEXITCODE -ne 0) { throw 'Private-file restore failed; target preserved for inspection.' }
& docker @composeArgs up -d --wait
if ($LASTEXITCODE -ne 0) { throw 'Restored services did not become ready.' }
Write-Output "Restored database and private files into the previously empty project $ProjectName"
