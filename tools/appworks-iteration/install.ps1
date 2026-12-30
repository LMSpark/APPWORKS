# Register one task as the signed-in user. No password or elevation.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = 'D:\SPARK_AppWorks'
$name = 'SPARK-AppWorks-Continuous-Delivery'
if ($PWD.Path -ne $root -or $PSScriptRoot -ne "$root\tools\appworks-iteration" -or
    (git branch --show-current) -ne 'main') { throw 'Unexpected workspace' }
$service = New-Object -ComObject Schedule.Service
$service.Connect()
$folder = $service.GetFolder('\')
if ($folder.GetTasks(1) | Where-Object { $_.Name -eq $name -or $_.Xml -match 'appworks-iteration' }) {
    throw 'Task already registered. Inspect it before maintenance.'
}
$python = (Get-Command python.exe).Source
$pythonw = Join-Path (Split-Path $python) 'pythonw.exe'
$node = node -p "require('fs').realpathSync(process.execPath)"
$base = Join-Path $env:APPDATA 'npm\node_modules\@openai\codex\node_modules\@openai\codex-win32-x64'
$tools = [ordered]@{
    node = $node
    pnpm = Join-Path (Split-Path $node) 'node_modules\corepack\dist\pnpm.js'
    codex = Join-Path $base 'vendor\x86_64-pc-windows-msvc\bin\codex.exe'
    git = (Get-Command git.exe).Source
    identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
}
$store = "$root\artifacts\appworks-iteration"
foreach ($file in @($pythonw,$tools.node,$tools.pnpm,$tools.codex,$tools.git)) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Unavailable runtime $file" }
}
if (-not (Test-Path -LiteralPath "$store\control.json")) {
    [IO.File]::WriteAllText("$store\paths.json", ($tools | ConvertTo-Json), [Text.UTF8Encoding]::new($false))
    & $python -B -X utf8 "$PSScriptRoot\run.py" init
    if ($LASTEXITCODE -ne 0) { throw 'Initialization failed' }
}
$definition = $service.NewTask(0)
$definition.RegistrationInfo.Description = 'SPARK AppWorks main. Exclusive local iteration and evidence recovery.'
$definition.Principal.UserId = $tools.identity
$definition.Principal.LogonType = 3
$definition.Principal.RunLevel = 0
$definition.Settings.MultipleInstances = 2
$definition.Settings.StartWhenAvailable = $true
$definition.Settings.ExecutionTimeLimit = 'P2D'
$definition.Settings.StopIfGoingOnBatteries = $false
$definition.Settings.DisallowStartIfOnBatteries = $false
$definition.Settings.WakeToRun = $false
$action = $definition.Actions.Create(0)
$action.Path = $pythonw
$action.Arguments = '-B -X utf8 "D:\SPARK_AppWorks\tools\appworks-iteration\run.py" tick'
$action.WorkingDirectory = $root
$start = Get-Date
# One commissioning wake, followed by the normal repeating schedule.
$first = $definition.Triggers.Create(1)
$first.StartBoundary = $start.AddSeconds(45).ToString('s')
$first.EndBoundary = $start.AddMinutes(4).ToString('s')
$timer = $definition.Triggers.Create(1)
$timer.StartBoundary = $start.AddMinutes(5).ToString('s')
$timer.Repetition.Interval = 'PT15M'
$login = $definition.Triggers.Create(9)
$login.UserId = $tools.identity
$login.Delay = 'PT1M'
$registered = $folder.RegisterTaskDefinition($name, $definition, 2, $tools.identity, $null, 3)
$registered | Select-Object Name,Enabled,NextRunTime
