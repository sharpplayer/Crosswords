$ErrorActionPreference = 'Stop'

$source = Join-Path $PSScriptRoot '..\backend\puzzles'
$destination = '\\192.168.0.6\TimeMachineBackup\Bvckup\Users\Raymond\Documents\My Projects\SS\Puzzles'

if (-not (Test-Path -LiteralPath $source -PathType Container)) {
    throw "Puzzle folder not found: $source"
}

& robocopy $source $destination /E /R:2 /W:2 /XJ

if ($LASTEXITCODE -ge 8) {
    throw "Puzzle backup failed (robocopy exit code $LASTEXITCODE)."
}

Write-Host "Puzzle backup complete: $destination"
