using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using System.Windows.Forms;

// A small tray host for the local server. Only a child started here is stopped on exit.
internal static class Launcher {
    const string Url = "http://127.0.0.1:8765";
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Data = Path.GetFullPath(Path.Combine(Root, "data"));
    static Process server;

    static void PrivateDataDirectory() {
        var dir = Directory.CreateDirectory(Data);
        if ((dir.Attributes & FileAttributes.ReparsePoint) != 0)
            throw new Exception("Choose a local data directory, not a link.");
        var acl = new DirectorySecurity();
        acl.SetAccessRuleProtection(true, false);
        var owner = WindowsIdentity.GetCurrent().User;
        var ids = new[]{ owner, new SecurityIdentifier(WellKnownSidType.LocalSystemSid,null),
                               new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid,null) };
        foreach (var id in ids)
            acl.AddAccessRule(new FileSystemAccessRule(id,FileSystemRights.FullControl,
                InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit,
                PropagationFlags.None,AccessControlType.Allow));
        dir.SetAccessControl(acl);
    }

    static bool Ready() {
        try {
            var request = (HttpWebRequest)WebRequest.Create(Url + "/api/health");
            request.Proxy = null;
            request.AllowAutoRedirect = false;
            request.Timeout = 500;
            using (var response = request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream()))
            using (var sha = SHA256.Create()) {
                var obj = new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(reader.ReadToEnd());
                string digest = BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(Data.ToLowerInvariant()))).Replace("-", "").ToLowerInvariant();
                return obj.ContainsKey("workspace") && digest == Convert.ToString(obj["workspace"]);
            }
        } catch { return false; }
    }

    static void Open() {
        foreach (var baseDir in new[]{Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles)}) {
            string edge = Path.Combine(baseDir, @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(edge)) { Process.Start(edge, "--app=" + Url.Replace("127.0.0.1", "localhost")); return; }
        }
        Process.Start(new ProcessStartInfo(Url.Replace("127.0.0.1", "localhost")){UseShellExecute=true});
    }

    [STAThread] static void Main() {
        Application.EnableVisualStyles();
        try {
            PrivateDataDirectory();
            if (Ready()) { Open(); return; }
            var runtime = Path.Combine(Root, @"runtime\python.exe");
            if (!File.Exists(runtime)) runtime = Path.Combine(Root, @"dist\Daybook\runtime\python.exe");
            if (!File.Exists(runtime)) throw new Exception("Extract the entire Windows package before starting Daybook.");
            var info = new ProcessStartInfo(runtime, "-E -s -m daybook") {WorkingDirectory=Root, UseShellExecute=false, CreateNoWindow=true};
            info.EnvironmentVariables["HOST"]="127.0.0.1";
            info.EnvironmentVariables["PORT"]="8765";
            info.EnvironmentVariables["DAYBOOK_DATA"]=Data;
            info.EnvironmentVariables.Remove("BITUNIX_BASE");
            info.EnvironmentVariables.Remove("DAYBOOK_ALLOWED_HOSTS");
            server = Process.Start(info);
            for (int i=0; i<100 && !server.HasExited && !Ready(); i++) Thread.Sleep(100);
            if (server.HasExited || !Ready()) throw new Exception("Could not start Daybook. Port 8765 may already be in use, or the data folder may be read-only.");
            using (var appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath))
            using (var tray = new NotifyIcon()) {
                tray.Icon=appIcon ?? SystemIcons.Application;
                tray.Text="Daybook";
                tray.ContextMenuStrip=new ContextMenuStrip();
                tray.ContextMenuStrip.Items.Add("Open Daybook",null,(s,e)=>Open());
                tray.ContextMenuStrip.Items.Add("Exit Daybook",null,(s,e)=>Application.Exit());
                tray.DoubleClick+=(s,e)=>Open();
                tray.Visible=true;
                Open();
                Application.Run();
                tray.Visible=false;
            }
        } catch (Exception ex) {MessageBox.Show(ex.Message, "Daybook", MessageBoxButtons.OK,MessageBoxIcon.Warning);}
        finally { if(server!=null && !server.HasExited) {server.Kill();server.WaitForExit();} }
    }
}
