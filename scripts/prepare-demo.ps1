
$ErrorActionPreference = "Stop"

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host " INVENTORY PRO - PREPARACION BLUE/GREEN" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# Verificar que estamos en la raiz del proyecto
if (-not (Test-Path ".\docker-compose.demo.yml")) {
    throw "Ejecuta este script desde la raiz de INVENTORY-PRO."
}

# Verificar Git
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw "Git no esta instalado o no esta disponible en PATH."
}

# Verificar Docker
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker no esta instalado o no esta disponible en PATH."
}

# Verificar que Docker este operativo
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    throw "Docker no esta disponible. Abre Docker Desktop y vuelve a intentarlo."
}

# Verificar tag BLUE
$blueTag = git rev-parse --verify "v1.0.0^{commit}" 2>$null
if ($LASTEXITCODE -ne 0) {
    throw "No se encuentra el tag v1.0.0. Recupera primero el repositorio y sus tags."
}

# Verificar rama GREEN
$branch = git branch --show-current
if ($branch -ne "develop/v2.0") {
    throw "La rama actual es '$branch'. Cambia a develop/v2.0 antes de preparar GREEN."
}

# Verificar archivos de entorno
if (-not (Test-Path ".\.env.demo")) {
    throw "No existe .env.demo. Copia .env.demo.example y configura la contraseña."
}

# Verificar que BLUE no se sobrescriba
$blueBackendDockerfile = ".\deployment\blue\backend\Dockerfile"
$blueFrontendDockerfile = ".\deployment\blue\frontend\Dockerfile"

if (-not (Test-Path $blueBackendDockerfile) -or
    -not (Test-Path $blueFrontendDockerfile)) {

    $existingBlueFiles = @()
    if (Test-Path ".\deployment\blue") {
        $existingBlueFiles = @(Get-ChildItem ".\deployment\blue" -Force)
    }

    if ($existingBlueFiles.Count -gt 0) {
        throw "La carpeta deployment/blue contiene archivos, pero faltan Dockerfiles. No se sobrescribira."
    }

    Write-Host "Recuperando codigo BLUE desde v1.0.0..." -ForegroundColor Yellow

    $archive = Join-Path $env:TEMP "inventory-blue-v1.0.0.zip"

    git archive --format=zip --output="$archive" v1.0.0
    if ($LASTEXITCODE -ne 0) {
        throw "No se pudo generar el archivo ZIP de BLUE."
    }

    New-Item -ItemType Directory -Force -Path ".\deployment\blue" | Out-Null
    Expand-Archive -LiteralPath $archive -DestinationPath ".\deployment\blue" -Force
}

# Verificar contextos
$requiredPaths = @(
    ".\deployment\blue\backend\Dockerfile",
    ".\deployment\blue\frontend\Dockerfile",
    ".\backend\Dockerfile",
    ".\frontend\Dockerfile",
    ".\database\init\01-create-databases.sql",
    ".\infrastructure\nginx\nginx.demo.conf",
    ".\infrastructure\nginx\active-version.demo.conf"
)

foreach ($path in $requiredPaths) {
    if (-not (Test-Path $path)) {
        throw "Falta un archivo requerido: $path"
    }
}

Write-Host "`nValidando configuracion Docker Compose..." -ForegroundColor Cyan

docker compose --env-file .env.demo -f docker-compose.demo.yml config -q
if ($LASTEXITCODE -ne 0) {
    throw "La configuracion de Docker Compose no es valida."
}

Write-Host "Configuracion validada correctamente." -ForegroundColor Green
Write-Host "`nConstruyendo imagenes BLUE y GREEN..." -ForegroundColor Cyan

docker compose --env-file .env.demo -f docker-compose.demo.yml build
if ($LASTEXITCODE -ne 0) {
    throw "La construccion de imagenes fallo."
}

Write-Host "`n========================================" -ForegroundColor Green
Write-Host " PREPARACION COMPLETADA" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host "BLUE:  inventory-demo-backend:v1.0.0"
Write-Host "GREEN: inventory-demo-backend:v2.0.0"
Write-Host "`nNo se iniciaron ni detuvieron contenedores."
