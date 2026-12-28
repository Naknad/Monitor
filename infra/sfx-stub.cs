// SPDX-License-Identifier: AGPL-3.0-only
// Self-extracting stub for the Monitor installers (compiled by build-installers.ps1
// with the .NET Framework csc.exe). The payload zip is appended after this exe with
// a 16-byte footer: [int64 zipLength][magic "MNSFX001"]. On run it extracts the
// payload to %LOCALAPPDATA%\<Subdir> and launches <Launcher> from there, so the files
// survive elevation and any temp cleanup. Placeholders are replaced at build time.
using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Text;

static class Sfx
{
    const string Subdir = "__SUBDIR__";
    const string Launcher = "__LAUNCHER__";
    const string Magic = "MNSFX001";

    static int Main()
    {
        try
        {
            string exe = System.Reflection.Assembly.GetExecutingAssembly().Location;
            byte[] all = File.ReadAllBytes(exe);
            if (all.Length < 16) return Fail("payload missing");
            int footer = all.Length - 16;
            if (Encoding.ASCII.GetString(all, footer + 8, 8) != Magic) return Fail("payload footer not found");
            long len = BitConverter.ToInt64(all, footer);
            int start = (int)(footer - len);
            if (start < 0 || len <= 0) return Fail("bad payload length");

            string dest = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Subdir);
            Directory.CreateDirectory(dest);
            using (var ms = new MemoryStream(all, start, (int)len))
            using (var zip = new ZipArchive(ms, ZipArchiveMode.Read))
            {
                foreach (var entry in zip.Entries)
                {
                    string target = Path.GetFullPath(Path.Combine(dest, entry.FullName));
                    if (!target.StartsWith(dest, StringComparison.OrdinalIgnoreCase)) continue;
                    if (string.IsNullOrEmpty(entry.Name)) { Directory.CreateDirectory(target); continue; }
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    using (var src = entry.Open())
                    using (var dst = File.Create(target)) src.CopyTo(dst);
                }
            }

            var psi = new ProcessStartInfo
            {
                FileName = "cmd.exe",
                Arguments = "/c \"" + Path.Combine(dest, Launcher) + "\"",
                WorkingDirectory = dest,
                UseShellExecute = true
            };
            Process.Start(psi);
            return 0;
        }
        catch (Exception ex)
        {
            return Fail(ex.Message);
        }
    }

    static int Fail(string message)
    {
        Console.Error.WriteLine("Monitor setup: " + message);
        Console.Error.WriteLine("Press Enter to exit.");
        Console.ReadLine();
        return 1;
    }
}
