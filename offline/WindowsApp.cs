using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Forms;

// This launcher contains the complete offline app. It does not download code,
// change file associations, create shortcuts, or require administrator rights.
public static class WindowsApp
{
    public static string AppId { get { return AppInfo.Id; } }
    public static string AppName { get { return AppInfo.Name; } }

    [STAThread]
    private static void Main()
    {
        try
        {
            string directory = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                            "ZurukichiKobo", "Apps", AppInfo.Id);
            string entryPoint;
            using (var mutex = new Mutex(false, @"Local\ZurukichiKobo." + AppInfo.Id))
            {
                bool held = false;
                try
                {
                    try { held = mutex.WaitOne(TimeSpan.FromSeconds(30)); }
                    catch (AbandonedMutexException) { held = true; }
                    if (!held) throw new IOException("別の起動処理が終わってから、もう一度開いてください。");
                    entryPoint = PrepareFiles(directory);
                }
                finally { if (held) mutex.ReleaseMutex(); }
            }
            Process.Start(CreateBrowserStartInfo(entryPoint));
        }
        catch (Exception error)
        {
            MessageBox.Show("アプリを開けませんでした。\n\n" + error.Message,
                            AppInfo.Name, MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }

    // Kept separate so extraction can be tested without opening a browser or
    // writing to the developer's actual application-data directory.
    public static string PrepareFiles(string directory)
    {
        string root = Path.GetFullPath(directory);
        using (Stream payload = Assembly.GetExecutingAssembly().GetManifestResourceStream("AppPayload.zip"))
        {
            if (payload == null) throw new InvalidDataException("アプリのデータが見つかりません。保存し直してください。");
            using (var zip = new ZipArchive(payload, ZipArchiveMode.Read))
            {
                // Validate all paths before writing any files.
                foreach (var entry in zip.Entries) ResolveEntry(root, entry.FullName);
                EnsureDirectory(root);
                foreach (var entry in zip.Entries)
                {
                    string destination = ResolveEntry(root, entry.FullName);
                    if (entry.FullName.EndsWith("/")) { EnsureDirectory(destination); continue; }
                    EnsureDirectory(Path.GetDirectoryName(destination));
                    RejectLink(destination);
                    byte[] expected;
                    using (var source = entry.Open())
                    using (var bytes = new MemoryStream())
                    {
                        source.CopyTo(bytes);
                        expected = bytes.ToArray();
                    }
                    if (File.Exists(destination) && SameContent(destination, expected)) continue;
                    string temporary = destination + "." + Guid.NewGuid().ToString("N") + ".tmp";
                    try
                    {
                        File.WriteAllBytes(temporary, expected);
                        if (File.Exists(destination)) File.Replace(temporary, destination, null);
                        else File.Move(temporary, destination);
                    }
                    finally { if (File.Exists(temporary)) File.Delete(temporary); }
                }
            }
        }
        string index = Path.Combine(root, "index.html");
        if (!File.Exists(index)) throw new InvalidDataException("アプリの起動ファイルが見つかりません。");
        return index;
    }

    public static string ResolveEntry(string root, string relative)
    {
        if (String.IsNullOrEmpty(relative) || Path.IsPathRooted(relative) || relative.IndexOf(':') >= 0)
            throw new InvalidDataException("アプリ内のファイル名が正しくありません。");
        string prefix = Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        string target = Path.GetFullPath(Path.Combine(prefix, relative.Replace('/', Path.DirectorySeparatorChar)));
        if (!target.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("アプリ内の保存先が正しくありません。");
        return target;
    }

    private static void RejectLink(string path)
    {
        if ((File.Exists(path) || Directory.Exists(path)) &&
            (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new IOException("保存先にリンクがあるため、アプリを準備できません。");
    }

    private static void EnsureDirectory(string directory)
    {
        string parent = Path.GetDirectoryName(directory);
        if (!String.IsNullOrEmpty(parent)) EnsureDirectory(parent);
        RejectLink(directory);
        Directory.CreateDirectory(directory);
    }

    private static bool SameContent(string filename, byte[] expected)
    {
        if (new FileInfo(filename).Length != expected.Length) return false;
        using (var sha = SHA256.Create())
        using (var existing = File.OpenRead(filename))
            return Convert.ToBase64String(sha.ComputeHash(existing)) == Convert.ToBase64String(sha.ComputeHash(expected));
    }

    public static ProcessStartInfo CreateBrowserStartInfo(string entryPoint)
    {
        // Prefer an installed supported browser, even if .html is associated
        // with an editor. No command shell or command concatenation is used.
        foreach (var root in new[] {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData) })
        {
            foreach (var relative in new[] { @"Microsoft\Edge\Application\msedge.exe", @"Google\Chrome\Application\chrome.exe" })
            {
                string browser = Path.Combine(root, relative);
                if (File.Exists(browser)) return new ProcessStartInfo(browser, "\"" + new Uri(entryPoint).AbsoluteUri + "\"")
                    { UseShellExecute = false };
            }
        }
        return new ProcessStartInfo(entryPoint) { UseShellExecute = true };
    }
}
