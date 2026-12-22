param(
    [string]$EnvFile = '.env.demo',
    [string]$ProjectName = 'fitnourish-demo',
    [string]$Destination = ('.local/pwa/' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
)
$ErrorActionPreference = 'Stop'
$composeArgs = @('compose', '--env-file', (Resolve-Path -LiteralPath $EnvFile).Path, '-p', $ProjectName)
$webId = (& docker @composeArgs ps -q web).Trim()
if (-not $webId) { throw 'Start this demo project first.' }
$evidenceRoot = [IO.Path]::GetFullPath($Destination)
if (Test-Path -LiteralPath $evidenceRoot) { throw 'Evidence destination already exists; choose a new directory.' }
New-Item -ItemType Directory -Path $evidenceRoot | Out-Null
$rootCertificate = Join-Path $evidenceRoot 'root.crt'
& docker cp "${webId}:/data/caddy/pki/authorities/local/root.crt" $rootCertificate
if ($LASTEXITCODE -ne 0) { throw 'Could not export the public test root certificate.' }
& docker build -f infra/pwa.Dockerfile -t fitnourish-pwa-verification:local .
if ($LASTEXITCODE -ne 0) { throw 'Browser verification image build failed.' }
& docker run --rm --init --network "container:$webId" --shm-size=1g --mount "type=bind,src=$rootCertificate,dst=/certs/root.crt,readonly" --mount "type=bind,src=$evidenceRoot,dst=/evidence" fitnourish-pwa-verification:local
if ($LASTEXITCODE -ne 0) { throw 'PWA verification failed; inspect pwa.json and the failed step.' }
Write-Output "PWA installation evidence: $evidenceRoot"
