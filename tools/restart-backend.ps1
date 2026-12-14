[CmdletBinding()]
param(
    [ValidateRange(1, 65535)][int] $Port = 8080,
    [ValidateRange(5, 600)][int] $StartupTimeoutSeconds = 90
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$repo = Split-Path $PSScriptRoot -Parent
$backend = Join-Path $repo 'backend'
$runtime = Join-Path $repo '.backend-runtime'
$statePath = Join-Path $runtime 'process.json'
New-Item -ItemType Directory -Path $runtime -Force | Out-Null

function Get-ManagedProcess($State) {
    if ($null -eq $State) {
        return $null
    }
    $candidate = Get-Process -Id $State.pid -ErrorAction SilentlyContinue
    if ($null -eq $candidate) {
        return $null
    }
    if ($candidate.StartTime.ToUniversalTime().Ticks.ToString() -ne $State.startTicks) {
        throw 'Recorded PID now belongs to another process. Refusing to stop it.'
    }
    $details = Get-CimInstance Win32_Process -Filter "ProcessId = $($State.pid)"
    if ($candidate.ProcessName -ne 'java' -or ($null -ne $details -and
            -not [string]::IsNullOrEmpty($details.CommandLine) -and
            -not $details.CommandLine.Contains($State.jar))) {
        throw 'Recorded process is not the managed backend. Refusing to stop it.'
    }
    return $candidate
}

function Stop-ManagedProcess($State) {
    $candidate = Get-ManagedProcess $State
    if ($null -ne $candidate) {
        Stop-Process -Id $candidate.Id -ErrorAction Stop
        if (-not $candidate.WaitForExit(15000)) {
            throw 'Backend did not stop within 15 seconds.'
        }
    }
}

function Start-Backend([string] $Jar, [int] $ListenPort) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    $stdout = Join-Path $runtime "$stamp.stdout.log"
    $stderr = Join-Path $runtime "$stamp.stderr.log"
    $process = Start-Process -FilePath $java -ArgumentList @('-jar', ('"' + $Jar + '"'), "--server.port=$ListenPort") -WorkingDirectory $backend -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
    $state = [pscustomobject]@{
        pid = $process.Id
        startTicks = $process.StartTime.ToUniversalTime().Ticks.ToString()
        jar = $Jar
        port = $ListenPort
        stdout = $stdout
        stderr = $stderr
    }
    try {
        $state | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
        $deadline = [DateTime]::UtcNow.AddSeconds($StartupTimeoutSeconds)
        while ([DateTime]::UtcNow -lt $deadline) {
            $process.Refresh()
            if ($process.HasExited) {
                throw "Java exited with code $($process.ExitCode)."
            }
            $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $ListenPort -ErrorAction SilentlyContinue)
            if (@($listeners | Where-Object OwningProcess -eq $process.Id).Count -gt 0) {
                try {
                    $response = Invoke-WebRequest -Uri "http://127.0.0.1:$ListenPort/api/account/providers" -UseBasicParsing -TimeoutSec 3
                    $body = $response.Content | ConvertFrom-Json
                    if ($response.StatusCode -eq 200 -and $body.google -is [bool]) {
                        Write-Host "Backend ready at http://localhost:$ListenPort (PID $($process.Id))."
                        Write-Host "Logs: $stdout and $stderr"
                        return $state
                    }
                }
                catch {
                    # The server may still be initializing.
                }
            }
            Start-Sleep -Seconds 1
        }
        throw "Backend was not ready within $StartupTimeoutSeconds seconds."
    }
    catch {
        Stop-ManagedProcess $state
        Write-Host "Startup failed. Logs: $stdout and $stderr"
        if (Test-Path -LiteralPath $stderr) {
            Get-Content -LiteralPath $stderr -Tail 30 | Write-Host
        }
        throw
    }
}

$lock = $null
try {
    try {
        $lock = [System.IO.File]::Open((Join-Path $runtime 'restart.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    }
    catch {
        throw 'Another backend restart is running, or the runtime directory is not writable.'
    }
    $java = Get-Command java -CommandType Application -ErrorAction Stop |
        Select-Object -First 1 -ExpandProperty Path
    $previous = $null
    if (Test-Path -LiteralPath $statePath) {
        $previous = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    }
    $managed = Get-ManagedProcess $previous
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
    foreach ($listener in $listeners) {
        if ($null -eq $managed -or $listener.OwningProcess -ne $managed.Id) {
            throw "Port $Port is occupied by an unmanaged process (PID $($listener.OwningProcess)). Stop the manually started backend before running this script."
        }
    }

    Write-Host 'Testing and building backend; the existing server remains running.'
    Push-Location $backend
    try {
        & .\gradlew.bat --no-daemon test bootJar
        if ($LASTEXITCODE -ne 0) {
            throw "Gradle failed with exit code $LASTEXITCODE. Existing backend left running."
        }
    }
    finally {
        Pop-Location
    }
    $jars = @(Get-ChildItem -LiteralPath (Join-Path $backend 'build/libs') -Filter '*.jar' | Where-Object Name -NotLike '*-plain.jar')
    if ($jars.Count -ne 1) {
        throw 'Expected exactly one executable JAR in backend/build/libs. Existing backend left running; remove stale build artifacts and retry.'
    }
    $release = Join-Path $runtime ((Get-Date -Format 'yyyyMMdd-HHmmss-fff') + '-' + [guid]::NewGuid().ToString('N') + '.jar')
    Copy-Item -LiteralPath $jars[0].FullName -Destination $release
    Stop-ManagedProcess $previous
    try {
        $null = Start-Backend $release $Port
    }
    catch {
        $startupFailure = $_
        if ($null -ne $previous -and (Test-Path -LiteralPath $previous.jar)) {
            Write-Host 'Restoring the previous JAR. Database migrations are not reverted.'
            try {
                $null = Start-Backend $previous.jar $previous.port
            }
            catch {
                throw "New backend failed: $startupFailure Rollback also failed: $_"
            }
            throw "New backend failed; previous JAR restored. Original error: $startupFailure"
        }
        throw $startupFailure
    }
}
finally {
    if ($null -ne $lock) {
        $lock.Dispose()
    }
}
