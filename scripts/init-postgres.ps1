param(
  [string]$HostName = "172.20.53.66",
  [int]$Port = 5432,
  [string]$AdminDb = "postgres",
  [string]$DbName = "genealogy_db",
  [string]$User = "postgres",
  [string]$Password = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
  Write-Host "psql was not found. Install PostgreSQL client or add PostgreSQL bin directory to PATH."
  Write-Host "Example: C:\Program Files\PostgreSQL\16\bin"
  exit 1
}

if (-not $Password) {
  $secure = Read-Host "Password for PostgreSQL user $User" -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  $Password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

$env:PGPASSWORD = $Password

Write-Host "Checking PostgreSQL connection ${HostName}:${Port} ..."
psql -h $HostName -p $Port -U $User -d $AdminDb -v ON_ERROR_STOP=1 -c "select version();" | Out-Host

Write-Host "Creating database $DbName if needed ..."
$exists = psql -h $HostName -p $Port -U $User -d $AdminDb -tAc "select 1 from pg_database where datname = '$DbName'"
if ($exists.Trim() -ne "1") {
  psql -h $HostName -p $Port -U $User -d $AdminDb -v ON_ERROR_STOP=1 -c "create database $DbName encoding 'UTF8';" | Out-Host
}

Write-Host "Applying sql/schema.sql ..."
psql -h $HostName -p $Port -U $User -d $DbName -v ON_ERROR_STOP=1 -f "sql/schema.sql" | Out-Host

$databaseUrl = "postgres://${User}:$Password@${HostName}:$Port/$DbName"
@"
PORT=3000
DATABASE_URL=$databaseUrl
"@ | Set-Content -Path ".env" -Encoding UTF8

Write-Host "Done. .env was generated and database $DbName was initialized."
Write-Host "Run scripts/run-app.bat, then open http://localhost:5173"
