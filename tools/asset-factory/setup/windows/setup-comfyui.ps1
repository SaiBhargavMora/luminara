# Luminara asset factory: local ComfyUI (GPL-3.0, free) for concept images, references and textures.
# Asks before every install and every model download. Run from the repo folder:
#   powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\setup-comfyui.ps1
# Optional: -Dir D:\LuminaraAI\ComfyUI to put it on another drive (models need 3-15 GB).
param([string]$Dir = (Join-Path $env:USERPROFILE 'LuminaraAI\ComfyUI'))
. (Join-Path $PSScriptRoot '_common.ps1')
. (Join-Path $PSScriptRoot '_models.ps1')

$gpu = Get-Gpu; $ram = Get-RamGB
if ($gpu) { Write-Host ("GPU: {0}, {1} GB VRAM. RAM: {2} GB." -f $gpu.name, $gpu.vram_gb, $ram.total) }
else { Write-Warn2 'No NVIDIA GPU found: ComfyUI would run on the CPU (minutes per image).' }

$py = Find-Python
if (-not $py) { Write-Bad 'Python 3.10-3.13 not found. Run setup.ps1 first.'; exit 1 }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Write-Bad 'Git not found. Run setup.ps1 first.'; exit 1 }

Write-Step "ComfyUI in $Dir"
if (-not (Test-Path (Join-Path $Dir 'main.py'))) {
    $parent = Split-Path $Dir; New-Item -ItemType Directory -Force -Path $parent | Out-Null
    Write-Host ("Free disk there: {0} GB. ComfyUI + PyTorch (CUDA) needs about 6 GB before models." -f (Get-FreeGB $parent))
    if (-not (Ask-YesNo 'Clone ComfyUI from github.com/comfyanonymous/ComfyUI (about 50 MB)?')) { exit 0 }
    & git clone --depth 1 https://github.com/comfyanonymous/ComfyUI $Dir
}
$vpy = Join-Path $Dir '.venv\Scripts\python.exe'
if (-not (Test-Path $vpy)) {
    $idx = Get-TorchIndex $gpu
    if (-not (Ask-YesNo "Create ComfyUI's Python environment and install PyTorch from $idx (about 3 GB, BSD licence)?")) { exit 0 }
    & $py.cmd @($py.args) -m venv (Join-Path $Dir '.venv')
    & $vpy -m pip install --upgrade pip
    & $vpy -m pip install torch torchvision torchaudio --index-url $idx
    & $vpy -m pip install -r (Join-Path $Dir 'requirements.txt')
}
& $vpy -c "import torch; print('torch', torch.__version__, 'CUDA', torch.cuda.is_available())"
Set-Setting 'comfyui_dir' $Dir

Write-Step 'Models (each one asks separately; nothing large downloads without a yes)'
$models = (Get-Content $ModelsFile -Raw | ConvertFrom-Json).models | Where-Object { $_.engine -eq 'comfyui' }
foreach ($m in $models) { Install-Model $m $Dir $gpu $ram | Out-Null }

Write-Host ''
Write-Host 'Start ComfyUI with:' -ForegroundColor Cyan
Write-Host '  powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\run-comfyui.ps1'
Write-Host 'Then, in another PowerShell window:'
Write-Host '  cd tools\asset-factory'
Write-Host '  .\.venv\Scripts\python factory.py comfy concept_sd15 --prompt "a mossy stone watchtower at dusk"'
