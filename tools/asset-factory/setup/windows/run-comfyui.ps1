# Starts the local ComfyUI server on 127.0.0.1:8188 only (not reachable from other machines).
# Picks --lowvram on 4 GB GPUs and --cpu when there is no NVIDIA GPU. Close the window to stop it.
. (Join-Path $PSScriptRoot '_common.ps1')
$s = Get-Settings
if (-not $s.comfyui_dir) { Write-Bad 'ComfyUI is not set up. Run setup-comfyui.ps1 first.'; exit 1 }
$vpy = Join-Path $s.comfyui_dir '.venv\Scripts\python.exe'
$gpu = Get-Gpu
$flags = @('--listen', '127.0.0.1', '--port', '8188', '--disable-auto-launch')
if (-not $gpu) { $flags += '--cpu' }
elseif ($gpu.vram_gb -lt 5) { $flags += '--lowvram' }
else { $flags += '--normalvram' }
Write-Host ("ComfyUI {0}" -f ($flags -join ' ')) -ForegroundColor Cyan
Push-Location $s.comfyui_dir
try { & $vpy main.py @flags } finally { Pop-Location }
