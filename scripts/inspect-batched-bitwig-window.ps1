[CmdletBinding()]
param([int]$ProcessId,[ValidateSet('Capture','Settings','Escape','Click','SearchDevice','SaveAs')][string]$Action='Capture',[int]$X=-1,[int]$Y=-1,[ValidateSet('EQ+','Compressor')][string]$DeviceName,[Parameter(Mandatory=$true)][string]$OutputPath)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
if(-not('BitwigOwnedWindow' -as [type])){Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class BitwigOwnedWindow {
 [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left,Top,Right,Bottom; }
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h,out Rect r);
 [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h,IntPtr dc,uint flags);
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")] public static extern void mouse_event(uint flags,uint x,uint y,uint data,UIntPtr extra);
 [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window,out uint processId);
 [DllImport("user32.dll")] public static extern bool SetPhysicalCursorPos(int x,int y);
 public static void ClickPhysical(IntPtr window,int x,int y) {
  var prior=SetThreadDpiAwarenessContext(new IntPtr(-4));
  try { Rect r; if(!GetWindowRect(window,out r)||x<0||y<0||x>=r.Right-r.Left||y>=r.Bottom-r.Top)throw new InvalidOperationException("Invalid physical window point");
   if(!SetPhysicalCursorPos(r.Left+x,r.Top+y))throw new InvalidOperationException("Cursor placement failed");
   mouse_event(2,0,0,0,UIntPtr.Zero);mouse_event(4,0,0,0,UIntPtr.Zero);
  } finally {SetThreadDpiAwarenessContext(prior);}
 }
}
'@
}
$taskProcess=Get-Process -Id $ProcessId -ErrorAction Stop
[void][BitwigOwnedWindow]::SetThreadDpiAwarenessContext([IntPtr]::new(-4))
if($taskProcess.ProcessName -ne 'BitwigStudioApp' -or $taskProcess.MainWindowHandle -eq [IntPtr]::Zero){throw 'Kein eindeutig identifiziertes Bitwig-Fenster'}
$taskHandle=$taskProcess.MainWindowHandle
$taskInitialForegroundPid=[uint32]0
[void][BitwigOwnedWindow]::GetWindowThreadProcessId([BitwigOwnedWindow]::GetForegroundWindow(),[ref]$taskInitialForegroundPid)
if($taskInitialForegroundPid -ne $ProcessId){[void][BitwigOwnedWindow]::SetForegroundWindow($taskHandle)}
Start-Sleep -Milliseconds 150
function Assert-TaskForeground {
 $taskForegroundPid=[uint32]0
 [void][BitwigOwnedWindow]::GetWindowThreadProcessId([BitwigOwnedWindow]::GetForegroundWindow(),[ref]$taskForegroundPid)
 if($taskForegroundPid -ne $ProcessId){throw 'Kein Bitwig-Fenster/Popup im Vordergrund; keine Eingabe oder Aufnahme'}
}
Assert-TaskForeground
if($Action -ne 'Capture'){
 Assert-TaskForeground
 if($Action -eq 'Click'){
  [void][BitwigOwnedWindow]::SetThreadDpiAwarenessContext([IntPtr]::new(-4))
  $taskClickRect=New-Object BitwigOwnedWindow+Rect
  if(![BitwigOwnedWindow]::GetWindowRect($taskHandle,[ref]$taskClickRect) -or $X -lt 0 -or $Y -lt 0 -or $X -ge ($taskClickRect.Right-$taskClickRect.Left) -or $Y -ge ($taskClickRect.Bottom-$taskClickRect.Top)){throw ('Ungültiges Fenster-Klickziel; Breite='+($taskClickRect.Right-$taskClickRect.Left)+' Höhe='+($taskClickRect.Bottom-$taskClickRect.Top))}
  [BitwigOwnedWindow]::ClickPhysical($taskHandle,$X,$Y)
 }elseif($Action -eq 'SearchDevice'){
  if(!$DeviceName){throw 'Expliziter Gerätename fehlt'}
  [BitwigOwnedWindow]::ClickPhysical($taskHandle,$X,$Y)
  Assert-TaskForeground
  [Windows.Forms.SendKeys]::SendWait('^a')
  [Windows.Forms.SendKeys]::SendWait($(if($DeviceName -eq 'EQ+'){'EQ{+}'}else{'Compressor'}))
 }elseif($Action -eq 'SaveAs'){[Windows.Forms.SendKeys]::SendWait('^+s')}
 elseif($Action -eq 'Settings'){[Windows.Forms.SendKeys]::SendWait('^,')}else{[Windows.Forms.SendKeys]::SendWait('{ESC}')}
 Start-Sleep -Milliseconds 600
}
$taskRect=New-Object BitwigOwnedWindow+Rect
[void][BitwigOwnedWindow]::SetThreadDpiAwarenessContext([IntPtr]::new(-4))
if(![BitwigOwnedWindow]::GetWindowRect($taskHandle,[ref]$taskRect)){throw 'Fenstergeometrie unbekannt'}
$taskWidth=$taskRect.Right-$taskRect.Left;$taskHeight=$taskRect.Bottom-$taskRect.Top
if($taskWidth -lt 200 -or $taskHeight -lt 200 -or $taskWidth -gt 5000 -or $taskHeight -gt 5000){throw 'Unerwartete Fenstergröße'}
$taskBitmap=[Drawing.Bitmap]::new($taskWidth,$taskHeight);$taskGraphics=[Drawing.Graphics]::FromImage($taskBitmap)
try{
 $taskGraphics.CopyFromScreen($taskRect.Left,$taskRect.Top,0,0,[Drawing.Size]::new($taskWidth,$taskHeight))
 $taskBitmap.Save($OutputPath,[Drawing.Imaging.ImageFormat]::Png)
}finally{$taskGraphics.Dispose();$taskBitmap.Dispose()}
[ordered]@{path=$OutputPath;targetProcessId=$taskProcess.Id;windowOnly=$true;action=$Action;width=$taskWidth;height=$taskHeight}|ConvertTo-Json -Compress
