$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot

if (-not (Test-Path -LiteralPath "node_modules")) {
    throw "Dependencies are missing. Run 'npm install' in the project root first."
}

Write-Host "Starting Foshan GIS demo..."
Write-Host "Open http://127.0.0.1:5173 after Vite reports ready."
& npm.cmd run dev
