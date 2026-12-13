param(
    [string] $Token,
    [string] $HostAddress = '127.0.0.1',
    [int] $Port = 8765
)

$ErrorActionPreference = 'Stop'

if (-not $Token) {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    $bytes = [byte[]]::new(16)
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $random.GetBytes($bytes)
    }
    finally {
        $random.Dispose()
    }
    $characters = foreach ($value in $bytes) {
        $alphabet[$value % $alphabet.Length]
    }
    $Token = -join $characters
}

if ($Token.Length -lt 16) {
    throw 'The token must be at least 16 characters.'
}

$env:MOBILE_CODEX_TOKEN = $Token
Write-Host "Mobile Codex token: $Token"
Write-Host "Open http://${HostAddress}:$Port on your phone."

python "$PSScriptRoot/mobile_codex.py" --host $HostAddress --port $Port
