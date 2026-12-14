# Luminara asset factory: base setup (Blender, Python, Node, Git, the factory's Python and Node packages).
# Asks before every install. Run from the repo folder:
#   powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\setup.ps1
. (Join-Path $PSScriptRoot '_common.ps1')

Write-Host 'This sets up the asset factory. It asks before installing anything.' -ForegroundColor Cyan
Write-Host "Repo: $RepoDir"
$free = Get-FreeGB $RepoDir
Write-Host "Free disk: $free GB (this step needs about 2 GB; Blender itself is about 1 GB)"
if ($free -lt 4) { Write-Bad 'Less than 4 GB free. Free some space first.'; exit 1 }

$winget = Get-Command winget -ErrorAction SilentlyContinue
function Install-WithWinget($id, $label, $sizeNote) {
    if (-not $winget) { Write-Bad "winget is missing; install $label by hand from its website."; return $false }
    if (-not (Ask-YesNo "Install $label with winget ($sizeNote, free software)?")) { return $false }
    & winget install --id $id -e --accept-package-agreements --accept-source-agreements
    return ($LASTEXITCODE -eq 0)
}

Write-Step 'Blender (GPL, free) - modelling, rigging, rendering, glTF export'
$blender = Find-Blender
if (-not $blender) {
    if (Install-WithWinget 'BlenderFoundation.Blender' 'Blender' 'about 400 MB download') { $blender = Find-Blender }
}
if ($blender) { Write-Ok $blender; Set-Setting 'blender' $blender } else { Write-Warn2 'No Blender: the factory cannot build assets until it is installed.' }

Write-Step 'Python 3.12 (PSF licence, free) - runs the factory'
$py = Find-Python
if (-not $py) {
    if (Install-WithWinget 'Python.Python.3.12' 'Python 3.12' 'about 30 MB') {
        Write-Warn2 'Close this window, open a new PowerShell and run setup.ps1 again so Windows finds Python.'; exit 0
    }
    Write-Bad 'Python is required.'; exit 1
}
Write-Ok "Python $($py.version)"

Write-Step 'Node.js LTS (MIT, free) - gltfpack, glTF validator, Three.js preview'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    if (Install-WithWinget 'OpenJS.NodeJS.LTS' 'Node.js LTS' 'about 30 MB') {
        Write-Warn2 'Close this window, open a new PowerShell and run setup.ps1 again so Windows finds Node.'; exit 0
    }
}
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Install-WithWinget 'Git.Git' 'Git' 'about 60 MB' | Out-Null
}

Write-Step 'Factory Python environment (tools\asset-factory\.venv)'
$venv = Join-Path $FactoryDir '.venv'
$vpy = Join-Path $venv 'Scripts\python.exe'
if (-not (Test-Path $vpy)) {
    if (Ask-YesNo 'Create it and install numpy, pillow, scipy, psutil (about 120 MB, all BSD/MIT-style licences)?') {
        & $py.cmd @($py.args) -m venv $venv
        & $vpy -m pip install --upgrade pip
        & $vpy -m pip install numpy pillow scipy psutil
    }
}
if (Test-Path $vpy) { Write-Ok $vpy; Set-Setting 'python' $vpy }

Write-Step 'Node packages (gltfpack MIT, glTF-Validator Apache-2.0, the game''s three/vite)'
if (Get-Command npm -ErrorAction SilentlyContinue) {
    if (Ask-YesNo 'Run npm install in the repo and in tools\asset-factory (about 150 MB)?') {
        Push-Location $RepoDir; & npm install; Pop-Location
        Push-Location $FactoryDir; & npm install; Pop-Location
    }
}

Write-Step 'Check'
if ((Test-Path $vpy) -and $blender) {
    Push-Location $FactoryDir
    & $vpy factory.py doctor
    Pop-Location
    Write-Host ''
    Write-Host 'Next: build the material library, then try a request:' -ForegroundColor Cyan
    Write-Host '  cd tools\asset-factory'
    Write-Host '  .\.venv\Scripts\python factory.py materials'
    Write-Host '  .\.venv\Scripts\python factory.py make "a tavern, two oak trees and a well"'
}
