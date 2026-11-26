# One-click startup script for DataLine Capstone Demo (FastAPI + Vite React Flow)
$ErrorActionPreference = 'Stop'

Write-Host "Starting DataLine Backend API (http://127.0.0.1:8000)..." -ForegroundColor Cyan
$backend = Start-Process -FilePath "$PSScriptRoot\.venv\Scripts\python.exe" `
    -ArgumentList "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" `
    -WorkingDirectory $PSScriptRoot -PassThru

Write-Host "Starting DataLine Frontend UI (http://localhost:5173)..." -ForegroundColor Green
Push-Location "$PSScriptRoot\Interface"
try {
    npm run dev
} finally {
    Pop-Location
    if ($backend -and -not $backend.HasExited) {
        Write-Host "Stopping backend server..." -ForegroundColor Yellow
        Stop-Process -Id $backend.Id -Force
    }
}
