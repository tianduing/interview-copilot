$ErrorActionPreference = 'Stop'

$taskName = 'Interview Copilot Local Service'
$startScript = Join-Path $PSScriptRoot 'start-local.ps1'
$serverEntry = Join-Path (Split-Path -Parent $PSScriptRoot) 'dist-server\server\index.js'

if (-not (Test-Path -LiteralPath $serverEntry)) {
  throw "Production build not found. Run npm run build before installing autostart."
}

$powershellPath = Join-Path $PSHOME 'powershell.exe'
$actionArguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$startScript`""
$action = New-ScheduledTaskAction -Execute $powershellPath -Argument $actionArguments
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -RestartCount 5 `
  -RestartInterval (New-TimeSpan -Minutes 1)
$principal = New-ScheduledTaskPrincipal `
  -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) `
  -LogonType Interactive `
  -RunLevel Limited

Register-ScheduledTask `
  -TaskName $taskName `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Principal $principal `
  -Description 'Starts the local Interview Copilot web app and keeps personal data on E:\InterviewCopilotData.' `
  -Force | Out-Null

Write-Output "Installed scheduled task: $taskName"
