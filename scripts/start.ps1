# One-command local start (offline): API and web app on this laptop only.
# Usage (from the project folder):
#   powershell -ExecutionPolicy Bypass -File scripts\start.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\start.ps1 -ApiPort 8010 -WebPort 5174   # if 8000/5173 are taken
param([int]$ApiPort = 8000, [int]$WebPort = 5173)

$root = Split-Path -Parent $PSScriptRoot
$py = Join-Path $root ".venv\Scripts\python.exe"
if (-not (Test-Path $py)) { Write-Error "Missing .venv. See README.md 'First-time setup'."; exit 1 }

# Another program on the API port would silently answer the web app's requests, so stop early instead.
foreach ($port in @($ApiPort, $WebPort)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        Write-Error "Port $port is already in use. Close that program or pick other ports, e.g. -ApiPort 8010 -WebPort 5174."
        exit 1
    }
}

$api = Start-Process -PassThru -NoNewWindow -WorkingDirectory (Join-Path $root "backend") `
    -FilePath $py -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$ApiPort"
try {
    $env:LAKES_API = "http://127.0.0.1:$ApiPort"
    $env:LAKES_WEB_PORT = "$WebPort"
    Set-Location (Join-Path $root "frontend")
    Write-Host "Open http://localhost:$WebPort  (Ctrl+C to stop)"
    npm run dev
} finally {
    Stop-Process -Id $api.Id -ErrorAction SilentlyContinue
}
