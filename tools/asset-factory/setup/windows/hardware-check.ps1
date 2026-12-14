# Luminara asset factory: hardware and tool check. READ-ONLY: installs nothing, downloads nothing.
# Run from the repo folder in PowerShell:
#   powershell -ExecutionPolicy Bypass -File tools\asset-factory\setup\windows\hardware-check.ps1
. (Join-Path $PSScriptRoot '_common.ps1')

$report = [ordered]@{ checked = (Get-Date).ToString('s') }

Write-Step 'GPU'
$gpu = Get-Gpu
if ($gpu) {
    Write-Ok ("{0}, {1} GB VRAM ({2} GB free now), driver {3}" -f $gpu.name, $gpu.vram_gb, $gpu.free_gb, $gpu.driver)
    $report.gpu = $gpu
} else {
    Write-Bad 'No NVIDIA GPU found (nvidia-smi missing). Image models would run on the CPU only (very slow).'
    $report.gpu = $null
}

Write-Step 'Memory and CPU'
$ram = Get-RamGB
$cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1)
Write-Ok ("RAM {0} GB total, {1} GB free now" -f $ram.total, $ram.free)
Write-Ok ("CPU {0} ({1} cores / {2} threads)" -f $cpu.Name.Trim(), $cpu.NumberOfCores, $cpu.NumberOfLogicalProcessors)
$report.ram = $ram; $report.cpu = @{ name = $cpu.Name.Trim(); cores = $cpu.NumberOfCores; threads = $cpu.NumberOfLogicalProcessors }

Write-Step 'Disk'
$free = Get-FreeGB $RepoDir
Write-Ok ("{0} GB free on the drive holding the repo" -f $free)
$report.disk_free_gb = $free

Write-Step 'Tools'
$tools = [ordered]@{}
$b = Find-Blender
if ($b) { Write-Ok "Blender: $b"; $tools.blender = $b } else { Write-Bad 'Blender not found (setup.ps1 can install it)' }
$py = Find-Python
if ($py) { Write-Ok ("Python {0} ({1} {2})" -f $py.version, $py.cmd, ($py.args -join ' ')); $tools.python = $py.version } else { Write-Bad 'Python 3.10-3.13 not found (setup.ps1 can install 3.12)' }
foreach ($t in @('node', 'git', 'winget', 'curl.exe')) {
    $c = Get-Command $t -ErrorAction SilentlyContinue
    if ($c) { Write-Ok "${t}: $($c.Source)"; $tools[$t] = $c.Source } else { Write-Bad "$t not found" }
}
$report.tools = $tools

Write-Step 'What fits this machine'
$models = (Get-Content $ModelsFile -Raw | ConvertFrom-Json).models
$fit = @()
foreach ($m in $models) {
    $verdict = 'no'
    if ($gpu -and $gpu.vram_gb -ge $m.vram_gb) { $verdict = 'GPU' }
    elseif ($gpu -and $m.lowvram_gb -and $gpu.vram_gb -ge $m.lowvram_gb) { $verdict = 'GPU low-VRAM mode (slower)' }
    elseif ($m.cpu_ok) { $verdict = 'CPU only (slow)' }
    if ($ram.total -lt $m.ram_gb) { $verdict = "no (needs $($m.ram_gb) GB RAM)" }
    $size = ($m.files | Measure-Object -Property size_gb -Sum).Sum
    $line = "{0,-16} {1,-30} {2,5:N1} GB download  licence: {3}" -f $m.id, $verdict, $size, $m.licence
    if ($verdict -like 'no*') { Write-Bad $line } elseif ($verdict -like 'GPU') { Write-Ok $line } else { Write-Warn2 $line }
    $fit += @{ id = $m.id; verdict = $verdict }
}
$report.fit = $fit

New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
$out = Join-Path $WorkDir 'hardware.json'
$report | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 $out
Write-Host ''
Write-Host "Saved $out. Nothing was installed." -ForegroundColor Cyan
if ($gpu -and $gpu.vram_gb -lt 5) { Write-Host 'Your GPU has about 4 GB: use SD 1.5 for images and ComfyUI in --lowvram mode; TripoSR runs with a small chunk size.' }
elseif ($gpu) { Write-Host 'Your GPU has 6 GB or more: SD 1.5 and TripoSR fit fully; SDXL fits with --lowvram.' }
