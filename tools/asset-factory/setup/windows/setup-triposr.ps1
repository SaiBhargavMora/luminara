# Luminara asset factory: TripoSR (MIT, free) for rough image-to-3D blockouts.
# Asks before every install and download. Run from the repo folder:
#   powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\setup-triposr.ps1
param([string]$Dir = (Join-Path $env:USERPROFILE 'LuminaraAI\TripoSR'))
. (Join-Path $PSScriptRoot '_common.ps1')
. (Join-Path $PSScriptRoot '_models.ps1')

$gpu = Get-Gpu; $ram = Get-RamGB
if ($gpu) { Write-Host ("GPU: {0}, {1} GB VRAM. RAM: {2} GB." -f $gpu.name, $gpu.vram_gb, $ram.total) }
else { Write-Warn2 'No NVIDIA GPU: TripoSR will run on the CPU (a few minutes per object).' }
$py = Find-Python
if (-not $py) { Write-Bad 'Python 3.10-3.13 not found. Run setup.ps1 first.'; exit 1 }

Write-Step "TripoSR code in $Dir"
if (-not (Test-Path (Join-Path $Dir 'run.py'))) {
    New-Item -ItemType Directory -Force -Path (Split-Path $Dir) | Out-Null
    if (-not (Ask-YesNo 'Clone github.com/VAST-AI-Research/TripoSR (a few MB, MIT)?')) { exit 0 }
    & git clone --depth 1 https://github.com/VAST-AI-Research/TripoSR $Dir
}

$vpy = Join-Path $Dir '.venv\Scripts\python.exe'
if (-not (Test-Path $vpy)) {
    $idx = Get-TorchIndex $gpu
    Write-Host 'TripoSR gets its own Python environment so it cannot break ComfyUI''s.'
    if (-not (Ask-YesNo "Create it and install PyTorch from $idx plus TripoSR's packages (about 3.5 GB)?")) { exit 0 }
    & $py.cmd @($py.args) -m venv (Join-Path $Dir '.venv')
    & $vpy -m pip install --upgrade pip
    & $vpy -m pip install torch torchvision --index-url $idx
    # requirements.txt minus torchmcubes (needs a C++/CUDA compiler) and gradio (web demo only)
    & $vpy -m pip install omegaconf Pillow einops "transformers==4.35.0" trimesh rembg huggingface-hub "imageio[ffmpeg]" xatlas moderngl PyMCubes onnxruntime
    $site = & $vpy -c "import sysconfig; print(sysconfig.get_paths()['purelib'])"
    Copy-Item (Join-Path $PSScriptRoot 'torchmcubes_shim.py') (Join-Path $site 'torchmcubes.py') -Force
    Write-Ok 'installed the torchmcubes shim (PyMCubes), so no compiler is needed'
}

Write-Step 'Weights'
$model = (Get-Content $ModelsFile -Raw | ConvertFrom-Json).models | Where-Object { $_.id -eq 'triposr' }
$wdir = Join-Path $Dir 'weights'
if (Install-Model $model $wdir $gpu $ram) {
    # Install-Model puts files under <weights>\models\triposr; TripoSR loads a folder holding config.yaml + model.ckpt
    Set-Setting 'triposr_model' (Join-Path $wdir $model.folder)
}
Set-Setting 'triposr_dir' $Dir
Set-Setting 'triposr_python' $vpy

Write-Step 'Smoke test'
if (Ask-YesNo 'Reconstruct TripoSR''s bundled example chair to check everything works (about 1 minute)?') {
    Push-Location (Join-Path $FactoryDir '')
    $fpy = Join-Path $FactoryDir '.venv\Scripts\python.exe'
    & $fpy factory.py img2mesh (Join-Path $Dir 'examples\chair.png') --name triposr_smoke_chair
    Pop-Location
}
Write-Host ''
Write-Host 'Use it with:' -ForegroundColor Cyan
Write-Host '  cd tools\asset-factory'
Write-Host '  .\.venv\Scripts\python factory.py img2mesh path\to\picture.png --name my_object'
Write-Host 'Results stay in library\references\img2mesh and are always marked needs_review.'
