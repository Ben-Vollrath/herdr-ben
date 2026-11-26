# herdr-ben: better-alerts' Windows notifier. One argument: base64 of UTF-8 JSON
# { app, title, tab, message, terminal, tag } (base64 so no quoting can break it).
# Posts a Windows toast under Herdr's Start-menu app ID (`app`: Herdr's name and icon).
# A click opens herdr-alerts:focus?t=<terminal>, the per-user link handler install.sh
# registers (open.vbs): it focuses that agent and brings Herdr forward.
param([Parameter(Mandatory = $true)][string]$Data)
$ErrorActionPreference = 'Stop'
$d = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Data)) | ConvertFrom-Json

[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]

function X([string]$s) { [Security.SecurityElement]::Escape($s) }
$lines = @($d.title, $d.tab, $d.message) | Where-Object { $_ } | ForEach-Object { "<text>$(X $_)</text>" }
$launch = X ('herdr-alerts:focus?t=' + [Uri]::EscapeDataString([string]$d.terminal))
$xml = "<toast activationType=`"protocol`" launch=`"$launch`"><visual><binding template=`"ToastGeneric`">$($lines -join '')</binding></visual></toast>"

$doc = New-Object Windows.Data.Xml.Dom.XmlDocument
$doc.LoadXml($xml)
$toast = New-Object Windows.UI.Notifications.ToastNotification $doc
# One agent's alerts replace each other in the Action Center instead of piling up.
$toast.Group = 'herdr'
$toast.Tag = ([string]$d.tag).Substring(0, [Math]::Min(64, ([string]$d.tag).Length))
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($d.app).Show($toast)
