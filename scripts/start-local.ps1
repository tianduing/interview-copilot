$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$serverEntry = Join-Path $projectRoot 'dist-server\server\index.js'

if (-not (Test-Path -LiteralPath $serverEntry)) {
  throw "Production build not found: $serverEntry. Run npm run build first."
}

if (-not $env:INTERVIEW_COPILOT_STORAGE_ROOT) {
  $env:INTERVIEW_COPILOT_STORAGE_ROOT = 'E:\InterviewCopilotData'
}

$nodePath = (Get-Command node -ErrorAction Stop).Source
Set-Location -LiteralPath $projectRoot
& $nodePath $serverEntry
exit $LASTEXITCODE
