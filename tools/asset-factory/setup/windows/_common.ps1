# Shared helpers for the Luminara asset factory setup scripts (dot-sourced, never run directly).
# Nothing here installs or downloads anything by itself.
$ErrorActionPreference = 'Stop'
$script:FactoryDir = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$script:RepoDir = (Resolve-Path (Join-Path $FactoryDir '..\..')).Path
$script:WorkDir = Join-Path $FactoryDir 'work'
$script:SettingsFile = Join-Path $WorkDir 'settings.json'
$script:ModelsFile = Join-Path $FactoryDir 'config\models.json'

function Write-Step($msg) { Write-Host ''; Write-Host "== $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "   OK   $msg" -ForegroundColor Green }
function Write-Warn2($msg){ Write-Host "   WARN $msg" -ForegroundColor Yellow }
function Write-Bad($msg)  { Write-Host "   NO   $msg" -ForegroundColor Red }

function Ask-YesNo($question) {
    # Every install and download goes through here. Only a typed y/yes continues.
    $a = Read-Host "$question [y/N]"
    return ($a -match '^(y|yes)$')
}

function Get-Settings {
    if (Test-Path $SettingsFile) { return (Get-Content $SettingsFile -Raw | ConvertFrom-Json) }
    return [pscustomobject]@{}
}

function Set-Setting($name, $value) {
    New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
    $s = Get-Settings
    $s | Add-Member -NotePropertyName $name -NotePropertyValue $value -Force
    $s | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 $SettingsFile
    Write-Ok "saved $name in work\settings.json"
}

function Get-FreeGB($path) {
    $root = [System.IO.Path]::GetPathRoot((Resolve-Path $path).Path)
    $d = Get-CimInstance Win32_LogicalDisk -Filter ("DeviceID='" + $root.TrimEnd('\') + "'")
    return [math]::Round($d.FreeSpace / 1GB, 1)
}

function Get-Gpu {
    # Returns @{ name; vram_gb; driver } from nvidia-smi, or $null when there is no NVIDIA driver.
    $smi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
    if (-not $smi) { return $null }
    $line = & nvidia-smi --query-gpu=name,memory.total,memory.free,driver_version --format=csv,noheader,nounits 2>$null | Select-Object -First 1
    if (-not $line) { return $null }
    $p = $line.Split(',') | ForEach-Object { $_.Trim() }
    return @{ name = $p[0]; vram_gb = [math]::Round([double]$p[1] / 1024, 1); free_gb = [math]::Round([double]$p[2] / 1024, 1); driver = $p[3] }
}

function Get-RamGB {
    $cs = Get-CimInstance Win32_ComputerSystem
    $os = Get-CimInstance Win32_OperatingSystem
    return @{ total = [math]::Round($cs.TotalPhysicalMemory / 1GB, 1); free = [math]::Round($os.FreePhysicalMemory * 1KB / 1GB, 1) }
}

function Get-RemoteSizeGB($url) {
    # Exact size of a download, from an HTTP HEAD request (Hugging Face sends X-Linked-Size before its redirect).
    try {
        $r = Invoke-WebRequest -Uri $url -Method Head -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue
    } catch { $r = $_.Exception.Response }
    $len = $null
    foreach ($h in @('X-Linked-Size', 'Content-Length')) {
        try { $v = @($r.Headers[$h])[0]; if ($v -and [double]$v -gt 1000) { $len = [double]$v; break } } catch {}
    }
    if (-not $len) {
        try {
            $r2 = Invoke-WebRequest -Uri $url -Method Head -UseBasicParsing
            $len = [double](@($r2.Headers['Content-Length'])[0])
        } catch { return $null }
    }
    return [math]::Round($len / 1GB, 2)
}

function Get-File($url, $dest) {
    # curl.exe ships with Windows 10/11; -C - resumes an interrupted download.
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    & curl.exe -L --fail --retry 3 -C - -o $dest $url
    if ($LASTEXITCODE -ne 0) { throw "download failed: $url" }
}

function Find-Python {
    foreach ($c in @('py -3.12', 'py -3.13', 'py -3.11', 'python')) {
        $parts = $c.Split(' ')
        $exe = Get-Command $parts[0] -ErrorAction SilentlyContinue
        if (-not $exe) { continue }
        $args2 = @(); if ($parts.Length -gt 1) { $args2 = $parts[1..($parts.Length - 1)] }
        $v = & $parts[0] @args2 -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>$null
        if ($LASTEXITCODE -eq 0 -and $v -match '^3\.(1[0-3])$') { return @{ cmd = $parts[0]; args = $args2; version = $v } }
    }
    return $null
}

function Find-Blender {
    $s = Get-Settings
    if ($s.blender -and (Test-Path $s.blender)) { return $s.blender }
    $c = Get-Command blender -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    $found = Get-ChildItem 'C:\Program Files\Blender Foundation' -Filter blender.exe -Recurse -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1
    if ($found) { return $found.FullName }
    return $null
}

function Get-TorchIndex($gpu) {
    # CUDA 12.8 wheels run on any RTX 30-series card with a current driver (570+). CPU wheels otherwise.
    if ($gpu) { return 'https://download.pytorch.org/whl/cu128' }
    return 'https://download.pytorch.org/whl/cpu'
}
