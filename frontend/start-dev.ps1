$ErrorActionPreference = 'Stop'
$env:TAILSCALE_HOST = 'poojachamakura.tail04d2a6.ts.net'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$composeFile = Join-Path $repoRoot 'compose.yaml'
$restartBackend = Join-Path $repoRoot 'tools\restart-backend.ps1'
$viteCommand = Join-Path $PSScriptRoot 'node_modules\.bin\vite.cmd'
$dockerDesktop = 'C:\Program Files\Docker\Docker\Docker Desktop.exe'

if (-not (Test-Path -LiteralPath $viteCommand)) {
    throw 'Vite is not installed. Run npm install in frontend first.'
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker CLI is not available on PATH. Install Docker Desktop first.'
}

# Docker can print warnings on stderr even when a command succeeds. Check its exit code instead.
$ErrorActionPreference = 'Continue'
& docker info *> $null
if ($LASTEXITCODE -ne 0) {
    if (-not (Test-Path -LiteralPath $dockerDesktop)) {
        throw 'Docker Desktop is not installed in its default location.'
    }

    Write-Host 'Starting Docker Desktop...'
    Start-Process -FilePath $dockerDesktop -WindowStyle Hidden
    $dockerReady = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        Start-Sleep -Seconds 2
        & docker info *> $null
        if ($LASTEXITCODE -eq 0) {
            $dockerReady = $true
            break
        }
    }

    if (-not $dockerReady) {
        throw 'Docker Desktop did not become ready within two minutes.'
    }
}

& docker compose --file $composeFile up --detach
if ($LASTEXITCODE -ne 0) {
    throw 'Docker Compose failed to start the local containers.'
}

$databaseReady = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    & docker compose --file $composeFile exec -T postgres pg_isready -U crosswords -d crosswords *> $null
    if ($LASTEXITCODE -eq 0) {
        $databaseReady = $true
        break
    }
    Start-Sleep -Seconds 2
}

if (-not $databaseReady) {
    throw 'PostgreSQL did not become ready within one minute.'
}

$ErrorActionPreference = 'Stop'
$env:FRONTEND_URL = "https://$env:TAILSCALE_HOST/"
Write-Host 'Building and restarting backend...'
& $restartBackend -StartupTimeoutSeconds 120

Push-Location $PSScriptRoot
try {
    & $viteCommand --host 127.0.0.1
    if ($LASTEXITCODE -ne 0) {
        throw "Vite exited with code $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}

