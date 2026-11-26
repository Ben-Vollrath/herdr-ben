' herdr-ben: the handler of herdr-alerts: links (registered per user by install.sh,
' HKCU\Software\Classes\herdr-alerts), opened when a better-alerts toast is clicked.
' herdr-alerts:focus?t=<terminal> focuses that agent and brings Herdr forward. Any
' page could open such a link, so the terminal must look like one and nothing else runs.
Option Explicit
Dim uri, t, re, sh, herdr
If WScript.Arguments.Count < 1 Then WScript.Quit 1
uri = WScript.Arguments(0)
If LCase(Left(uri, 21)) <> "herdr-alerts:focus?t=" Then WScript.Quit 1
t = Unescape(Mid(uri, 22))
Set re = New RegExp
re.Pattern = "^[A-Za-z0-9_.\-]{1,64}(/[A-Za-z0-9_.\-]{1,64})?$"
If Not re.Test(t) Then WScript.Quit 1

Set sh = CreateObject("WScript.Shell")
herdr = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Programs\herdr-app\herdr-app.exe"
' Window style 0: hidden; True: wait, so Herdr has switched before it's brought forward.
sh.Run """" & herdr & """ do agent.focus ""{\""terminal\"":\""" & t & "\""}""", 0, True
sh.AppActivate "Herdr"
