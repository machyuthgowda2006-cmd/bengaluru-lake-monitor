# Presentation mode (offline): builds the web app if needed and serves app + API from ONE address.
# No Vite dev server, so the first load is fast.
# Usage (from the project folder):
#   powershell -ExecutionPolicy Bypass -File scripts\demo.ps1               # http://localhost:8000
#   powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Port 8010    # if 8000 is taken
#   powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Rebuild      # after changing the frontend
param([int]$Port = 8000, [switch]$Rebuild)

$root = Split-Path -Parent $PSScriptRoot
$py = Join-Path $root ".venv\Scripts\python.exe"
if (-not (Test-Path $py)) { Write-Error "Missing .venv. See README.md 'First-time setup'."; exit 1 }
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    Write-Error "Port $Port is already in use. Close that program or pick another port, e.g. -Port 8010."
    exit 1
}

$dist = Join-Path $root "frontend\dist\index.html"
if ($Rebuild -or -not (Test-Path $dist)) {
    Write-Host "Building the web app..."
    Push-Location (Join-Path $root "frontend")
    npm run build
    $built = $LASTEXITCODE
    Pop-Location
    if ($built -ne 0) { Write-Error "Build failed."; exit 1 }
}

Set-Location (Join-Path $root "backend")
Write-Host "Open http://localhost:$Port  (Ctrl+C to stop)"
& $py -m uvicorn app.main:app --host 127.0.0.1 --port $Port
