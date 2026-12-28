$ErrorActionPreference = 'Stop'

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$source = Join-Path $repo 'backend\puzzles'
$compose = Join-Path $repo 'compose.yaml'
$runtime = Join-Path $repo '.backend-runtime'
$destination = '\\192.168.0.6\TimeMachineBackup\Bvckup\Users\Raymond\Documents\My Projects\SS\Puzzles'

if (-not (Test-Path -LiteralPath $source -PathType Container)) {
    throw "Puzzle folder not found: $source"
}

& robocopy $source $destination /E /R:2 /W:2 /XJ

if ($LASTEXITCODE -ge 8) {
    throw "Puzzle backup failed (robocopy exit code $LASTEXITCODE)."
}

Write-Host "Puzzle backup complete: $destination"

# The running backend uses the PostgreSQL service in compose.yaml. Refuse to
# back up a different database silently if its connection setting changes.
$databaseUrl = $env:DB_URL
if ([string]::IsNullOrWhiteSpace($databaseUrl)) {
    $databaseSetting = Get-Content -LiteralPath (Join-Path $repo 'backend\.env') |
        Where-Object { $_ -match '^DB_URL=' } | Select-Object -First 1
    if ($null -ne $databaseSetting) {
        $databaseUrl = $databaseSetting.Substring(7).Trim().Trim('"', "'")
    }
}
if ($databaseUrl -notmatch '^jdbc:postgresql://(localhost|127\.0\.0\.1):55432/crosswords(\?.*)?$') {
    throw 'The backend database is not the PostgreSQL service in compose.yaml. Database backup was not attempted.'
}

New-Item -ItemType Directory -Path $runtime -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$name = "crosswords-db-$stamp.dump"
$containerDump = "/tmp/$name"
$localDump = Join-Path $runtime $name
$partialDump = Join-Path $destination "$name.partial"
$finalDump = Join-Path $destination $name

try {
    & docker compose -f $compose exec -T postgres pg_dump -U crosswords -d crosswords -Fc -f $containerDump
    if ($LASTEXITCODE -ne 0) {
        throw "Database dump failed (pg_dump exit code $LASTEXITCODE)."
    }

    & docker compose -f $compose exec -T postgres pg_restore --list $containerDump | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "Database dump validation failed (pg_restore exit code $LASTEXITCODE)."
    }

    & docker compose -f $compose cp "postgres:$containerDump" $localDump
    if ($LASTEXITCODE -ne 0) {
        throw "Could not copy database dump from PostgreSQL (Docker exit code $LASTEXITCODE)."
    }
    $localLength = (Get-Item -LiteralPath $localDump).Length
    if ($localLength -eq 0) {
        throw 'Database dump is empty.'
    }

    Copy-Item -LiteralPath $localDump -Destination $partialDump -ErrorAction Stop
    if ((Get-Item -LiteralPath $partialDump).Length -ne $localLength) {
        throw 'Database dump copy to the backup location is incomplete.'
    }
    Move-Item -LiteralPath $partialDump -Destination $finalDump -ErrorAction Stop
    Write-Host "Database backup complete: $finalDump"
} finally {
    if (Test-Path -LiteralPath $localDump) {
        Remove-Item -LiteralPath $localDump -Force
    }
    if (Test-Path -LiteralPath $partialDump) {
        Remove-Item -LiteralPath $partialDump -Force
    }
    & docker compose -f $compose exec -T postgres rm -f -- $containerDump 2>$null | Out-Null
}
