# Pops up a message (and beeps) on this PC when the overnight run on the celure server reports a problem or finishes.
# Run hidden:  powershell -NoProfile -WindowStyle Hidden -File watch_alerts.ps1
Add-Type -AssemblyName PresentationFramework
$seen = ""
while ($true) {
    $text = (ssh -o ConnectTimeout=15 -o BatchMode=yes celure "cat ~/seizurelens/ALERT.txt 2>/dev/null; test -f ~/seizurelens/night.done && echo __FINISHED__" 2>$null | Out-String).Trim()
    if ($text -and $text -ne $seen) {
        $seen = $text
        $title = if ($text -match "FAILED|failed|less than|could not") { "SeizureLens night run: ERROR" } elseif ($text -match "__FINISHED__") { "SeizureLens night run: finished" } else { "SeizureLens night run: note" }
        [console]::beep(900, 500)
        [void][System.Windows.MessageBox]::Show($text.Substring(0, [Math]::Min(1200, $text.Length)), $title)
    }
    Start-Sleep -Seconds 120
}
