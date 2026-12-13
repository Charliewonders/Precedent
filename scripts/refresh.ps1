# Daily refresh: list new Solana pools from CoinGecko, read the price history of pools old
# enough to have an outcome, then repack data/corpus.json. Safe to re-run; it resumes.
# Run by the Windows task "Precedent daily refresh" (see README). Logs to data/refresh.log.
# SAMPLE: share of new pools whose history is read. 0.1 keeps a day near 9,000 CoinGecko
# calls (about 44,000 new pools a day, each read at 2 and 3 days old). The 0.1 set is part of
# the 0.5 set the first backfill used, so nothing read before goes to waste.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not $env:SAMPLE) { $env:SAMPLE = "0.1" }
$log = Join-Path $root "data\refresh.log"
function Write-Log($msg) { "$((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss'))Z $msg" | Out-File -FilePath $log -Append -Encoding ascii }
Write-Log "refresh started (sample $env:SAMPLE)"
# cmd does the redirection so the log stays plain text (PowerShell 5.1 would write UTF-16).
cmd /c "npm run backfill >> data\refresh.log 2>&1"
if ($LASTEXITCODE -ne 0) { Write-Log "refresh FAILED: backfill exited with $LASTEXITCODE"; exit 1 }
cmd /c "npm run corpus >> data\refresh.log 2>&1"
if ($LASTEXITCODE -ne 0) { Write-Log "refresh FAILED: corpus exited with $LASTEXITCODE"; exit 1 }
cmd /c "npm run hero >> data\refresh.log 2>&1"
if ($LASTEXITCODE -ne 0) { Write-Log "refresh FAILED: hero exited with $LASTEXITCODE"; exit 1 }
Write-Log "refresh done"
