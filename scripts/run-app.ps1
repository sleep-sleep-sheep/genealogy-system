$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

if (-not (Test-Path "node_modules")) {
  Write-Host "Installing dependencies..."
  npm.cmd install
}

Write-Host "Starting genealogy DBMS..."
Write-Host "Frontend: http://localhost:5173"
Write-Host "API: http://localhost:3000"
Write-Host "For PostgreSQL, copy .env.example to .env, set DATABASE_URL, then run sql/schema.sql."
npm.cmd run dev
