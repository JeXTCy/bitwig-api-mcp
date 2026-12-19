[CmdletBinding()]
param([Parameter(Mandatory=$true)][int]$ProcessId)
$ErrorActionPreference='Stop'
$taskProcess=Get-Process -Id $ProcessId -ErrorAction Stop
if($taskProcess.ProcessName -ne 'BitwigStudioApp'){throw 'Kein identifizierter Bitwig-Prozess'}
Add-Type -TypeDefinition @'
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class BitwigWindowInventory {
 public delegate bool Callback(IntPtr hwnd,IntPtr extra);
 [StructLayout(LayoutKind.Sequential)] public struct Rect{public int Left,Top,Right,Bottom;}
 [DllImport("user32.dll")]static extern bool EnumWindows(Callback fn,IntPtr extra);
 [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out Rect r);
 public sealed class Window{public long Handle;public string Title,Class;public int Left,Top,Width,Height;}
 public static Window[] Read(uint pid){var list=new List<Window>();EnumWindows((h,x)=>{uint p;GetWindowThreadProcessId(h,out p);if(p==pid&&IsWindowVisible(h)){var title=new StringBuilder(512);var cls=new StringBuilder(128);GetWindowText(h,title,512);GetClassName(h,cls,128);Rect r;GetWindowRect(h,out r);list.Add(new Window{Handle=h.ToInt64(),Title=title.ToString(),Class=cls.ToString(),Left=r.Left,Top=r.Top,Width=r.Right-r.Left,Height=r.Bottom-r.Top});}return true;},IntPtr.Zero);return list.ToArray();}
}
'@
[BitwigWindowInventory]::Read([uint32]$ProcessId)|ConvertTo-Json -Depth 3
