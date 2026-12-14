# Model download helper shared by setup-comfyui.ps1 and setup-triposr.ps1 (dot-sourced).
# For each file: live size check (HTTP HEAD), disk check, VRAM/RAM verdict, licence, then a y/N question.

function Install-Model($model, $baseDir, $gpu, $ram) {
    $verdict = 'cpu'
    if ($gpu -and $gpu.vram_gb -ge $model.vram_gb) { $verdict = 'fits the GPU' }
    elseif ($gpu -and $model.lowvram_gb -and $gpu.vram_gb -ge $model.lowvram_gb) { $verdict = 'runs in low-VRAM mode (slower)' }
    elseif ($model.cpu_ok) { $verdict = 'CPU only (slow)' }
    else { $verdict = 'does NOT fit this machine' }
    if ($ram.total -lt $model.ram_gb) { $verdict = "does NOT fit ($($model.ram_gb) GB RAM needed)" }

    Write-Host ''
    Write-Host ("[{0}] {1}" -f $model.id, $model.role) -ForegroundColor Cyan
    Write-Host ("  Licence: {0}. Commercial use: {1}" -f $model.licence, $model.commercial)
    Write-Host ("  Needs ~{0} GB VRAM ({1} GB with offloading), {2} GB RAM. On this machine: {3}" -f $model.vram_gb, $model.lowvram_gb, $model.ram_gb, $verdict)
    Write-Host ("  Note: {0}" -f $model.notes)
    if ($verdict -like 'does NOT*') { Write-Warn2 'Skipping: it would not run here.'; return $false }

    New-Item -ItemType Directory -Force -Path $baseDir | Out-Null
    $total = 0.0; $plan = @()
    foreach ($f in $model.files) {
        $folder = $model.folder; if ($f.folder) { $folder = $f.folder }
        $dest = Join-Path (Join-Path $baseDir $folder) $f.name
        if (Test-Path $dest) { Write-Ok "$($f.name) already present"; continue }
        $size = Get-RemoteSizeGB $f.url
        if ($null -eq $size) { Write-Warn2 "Could not read the size of $($f.name) (listed as ~$($f.size_gb) GB). It may be gated or moved."; $size = $f.size_gb }
        Write-Host ("  {0}: {1} GB  <- {2}" -f $f.name, $size, $f.url)
        $total += $size; $plan += @{ url = $f.url; dest = $dest }
    }
    if ($plan.Count -eq 0) { return $true }
    $free = Get-FreeGB $baseDir
    Write-Host ("  Download total {0:N2} GB; {1} GB free on that drive." -f $total, $free)
    if ($free -lt $total + 5) { Write-Bad 'Not enough disk space (keeping 5 GB spare). Skipping.'; return $false }
    if (-not (Ask-YesNo "  Download $($model.id) now?")) { return $false }
    foreach ($p in $plan) { Get-File $p.url $p.dest }
    Write-Ok "$($model.id) ready"
    return $true
}
