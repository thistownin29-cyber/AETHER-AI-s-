$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$envPath = Join-Path $PSScriptRoot ".env"
$token = $null
if (Test-Path $envPath) {
    $line = Get-Content $envPath | Where-Object { $_ -match '^AETHER_TUNNEL_TOKEN=' } | Select-Object -First 1
    if ($line) { $token = ($line -split '=', 2)[1].Trim() }
}
if (-not $token -or $token -notmatch '^[0-9a-fA-F]{64}$') {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $token = [BitConverter]::ToString($bytes).Replace("-", "").ToLowerInvariant()
    Set-Content -Path $envPath -Value ("AETHER_TUNNEL_TOKEN=" + $token) -Encoding ascii
    Write-Host "Created inference/.env with a new random 256-bit tunnel token."
} else {
    Write-Host "Using the existing inference/.env token."
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker was not found. Install Docker Desktop, reopen PowerShell, and run this script again."
}
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw "Docker is installed but its engine is not running. Start Docker Desktop and retry." }

Write-Host "Starting private Ollama..."
docker compose -f inference/compose.yaml up -d ollama
if ($LASTEXITCODE -ne 0) { throw "Could not start Ollama." }

Write-Host "Downloading the default Qwen3.5 4B model (about 4 GB)..."
docker exec aether-ollama ollama pull qwen3.5:4b
if ($LASTEXITCODE -ne 0) { throw "Model download failed. Check network access and available disk space." }

Write-Host "Starting authenticated Caddy and Cloudflare Quick Tunnel..."
docker compose --env-file $envPath -f inference/compose.yaml -f inference/remote-tunnel.compose.yaml up -d
if ($LASTEXITCODE -ne 0) { throw "Could not start the authenticated inference tunnel." }

Write-Host ""
Write-Host "AETHER inference is running locally."
Write-Host "Open inference/.env in a secure editor and copy AETHER_TUNNEL_TOKEN into Render's AETHER_MODEL_API_KEY."
Write-Host "Next, read the temporary HTTPS URL from the Cloudflare log and set AETHER_MODEL_BASE_URL to that URL plus /v1."
Write-Host "Keep this computer awake and connected while using AETHER."
Write-Host ""
Write-Host "Following Cloudflare tunnel logs (Ctrl+C stops log viewing, not the containers)..."
docker compose --env-file $envPath -f inference/compose.yaml -f inference/remote-tunnel.compose.yaml logs -f cloudflared
