# PowerShell 7.4+. Resume the dedicated demo without seeding or migrating a database.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$origin = 'http://127.0.0.78:5178'
$container = 'fn-shadcn-3957d78'
$api = 'http://127.0.0.1:8078'

function Wait-PreviewUrl([string]$Url) {
    for ($i = 0; $i -lt 30; $i++) {
        try {
            $null = Invoke-WebRequest -NoProxy -Uri $Url -TimeoutSec 2
            return
        } catch { Start-Sleep -Seconds 1 }
    }
    throw "Cannot reach $Url. Check .local logs."
}

function Test-PreviewPort([int]$Port) {
    return $Port -in [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port
}

$passwordFile = Join-Path $root '.local/database.env'
if (-not (Test-Path $passwordFile)) { throw 'See docs/shadcn-preview.md for first-time setup.' }
$running = docker inspect --type container --format '{{.State.Running}}' $container
if ($LASTEXITCODE) { throw 'Dedicated database not found.' }
if ($running -eq 'false') { docker start $container }
if ((docker port $container 5432/tcp) -ne '127.0.0.1:55478') { throw 'Unexpected database port.' }

if (-not (Test-PreviewPort 8078)) {
    $password = (Get-Content -Raw $passwordFile).Trim().Split('=')[1]
    $deepseekKeyFile = Join-Path $root '.local/deepseek.env'
    $deepseekKey = if (Test-Path $deepseekKeyFile) { (Get-Content -Raw $deepseekKeyFile).Trim().Split('=', 2)[1] } else { '' }
    $apiEnv = @{
        DATABASE_URL = "postgresql+psycopg://postgres:$password@127.0.0.1:55478/postgres"
        PRIVATE_FILES_DIR = Join-Path $root '.local/private'
        TRUSTED_ORIGINS = '["http://127.0.0.78:5178"]'
        DEEPSEEK_API_KEY = $deepseekKey
    }
    Start-Process -WindowStyle Hidden -WorkingDirectory "$root/backend" `
        -FilePath "$root/backend/.venv/Scripts/python.exe" -Environment $apiEnv `
        -ArgumentList '-m uvicorn app.main:app --host 127.0.0.1 --port 8078 --no-access-log' `
        -RedirectStandardError "$root/.local/api-start.log"
}
Wait-PreviewUrl "$api/api/v1/health"
if (-not (Test-PreviewPort 5178)) {
    Start-Process -WindowStyle Hidden -WorkingDirectory "$root/frontend" `
        -FilePath 'node.exe' -Environment @{ FN_API_TARGET = $api } `
        -ArgumentList 'node_modules/vite/bin/vite.js --host 127.0.0.78 --port 5178 --strictPort' `
        -RedirectStandardOutput "$root/.local/vite-start.log" -RedirectStandardError "$root/.local/vite-start-err.log"
}
Wait-PreviewUrl "$origin/api/v1/health"
Wait-PreviewUrl "$origin/preview/tasks.html"
Wait-PreviewUrl "$origin/preview/students.html"
Write-Output "$origin/preview/tasks.html" "$origin/preview/students.html"
