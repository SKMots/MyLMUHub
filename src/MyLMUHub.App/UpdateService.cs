using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using MyLMUHub.Core;

namespace MyLMUHub.App;

/// <summary>Updates from the public GitHub repo's releases (made by release.ps1). Only a release build knows the repo (built in by release.ps1 as assembly
/// metadata "UpdateRepo"); a normal (dev / self-built) build has none and never checks. Checks 15 s after start and every 3 hours; the page
/// (/api/update) shows the button. Install: download the exe next to this one, check size + SHA-256 (in the release text), rename the running exe to
/// .old (Windows allows that), put the new one in its place (keeping this exe's file name), start it (it waits until this one has closed) and close.
/// Up to v1.0.6 the app was "LMU Hub" and updated from the private repo SKMots/LMUHub-Releases with a key; release.ps1 still puts each release there
/// too (asset LMUHub.exe) so those copies find their way here.</summary>
public sealed class UpdateService : IDisposable
{
    const string Asset = "MyLMUHub.exe", OldAsset = "LMUHub.exe";                  // the exe in a release (older releases: LMUHub.exe)
    // the DEV app (Channel.cs) updates only from pre-releases tagged v<x.y.z.N>-dev with MyLMUHub-Dev.exe (release.ps1 -Dev); the main app reads /releases/latest (never a pre-release)
    static readonly string[] Wanted = Channel.Dev ? new[] { "MyLMUHub-Dev.exe" } : new[] { Asset, OldAsset };
    readonly string repo;
    readonly HttpClient http = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromMinutes(30) };
    readonly Timer timer;
    readonly object gate = new();
    long assetId, assetSize; string sha;

    public static string Current { get; } = (Assembly.GetExecutingAssembly().GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion ?? "0.0.0").Split('+')[0];
    public bool Enabled => repo.Length > 0;
    public string State { get; private set; } = "idle";      // off | idle | checking | none | available | downloading | ready | installed | error
    public string Latest { get; private set; } = "";
    public string Notes { get; private set; } = "";
    public string Error { get; private set; } = "";
    public double Progress { get; private set; }             // 0..1 while downloading
    /// <summary>Called (on any thread) once the new exe is in place: close the app.</summary>
    public Action Restart { get; set; }

    public UpdateService()
    {
        var asm = Assembly.GetExecutingAssembly();
        repo = asm.GetCustomAttributes<AssemblyMetadataAttribute>().FirstOrDefault(a => a.Key == "UpdateRepo")?.Value ?? "";
        if (!Regex.IsMatch(repo, @"^[\w.-]+/[\w.-]+$")) repo = "";
        if (!Enabled) { State = "off"; return; }
        http.DefaultRequestHeaders.UserAgent.ParseAdd("MyLMUHub/" + Current);
        timer = new Timer(_ => _ = Tick(), null, TimeSpan.FromSeconds(15), TimeSpan.FromHours(3));
    }

    // a new version installs itself when the app starts; one that comes out while the app is open only gets the button
    bool starting = true; int tries;
    async Task Tick()
    {
        await Check();
        if (!starting) return;
        if (State == "error" && ++tries < 5) { timer.Change(TimeSpan.FromMinutes(1), TimeSpan.FromHours(3)); return; }   // started with Windows: no network yet
        starting = false;
        if (AutoInstall(Environment.GetCommandLineArgs(), GameRunning())) Install(auto: true);
    }

    /// <summary>Not right after an update (a release with a wrong version number would loop), never while the game runs.</summary>
    public static bool AutoInstall(string[] args, bool gameRunning) => !gameRunning && !args.Contains("--after-update");

    static bool GameRunning()
    {
        var p = Process.GetProcessesByName("Le Mans Ultimate");
        foreach (var x in p) x.Dispose();
        return p.Length > 0;
    }

    public object Info() => new { enabled = Enabled, dev = Channel.Dev, current = Current, state = State, latest = Latest, notes = Notes, error = Error, progress = Math.Round(Progress, 3) };

    // a public repo: no key (GitHub allows 60 calls an hour per address without one; this makes 2 every 3 hours)
    static HttpRequestMessage Api(string url, string accept = "application/vnd.github+json")
    {
        var m = new HttpRequestMessage(HttpMethod.Get, url);
        m.Headers.Accept.ParseAdd(accept); m.Headers.Add("X-GitHub-Api-Version", "2022-11-28");
        return m;
    }

    public async Task Check()
    {
        if (!Enabled) return;
        lock (gate) { if (State is "checking" or "downloading" or "ready" or "installed") return; State = "checking"; }
        try
        {
            using var r = await http.SendAsync(Api(Channel.Dev ? $"https://api.github.com/repos/{repo}/releases?per_page=30" : $"https://api.github.com/repos/{repo}/releases/latest"));
            if (r.StatusCode == HttpStatusCode.NotFound) { State = "none"; return; }       // no release yet
            if (!r.IsSuccessStatusCode) throw new Exception("GitHub answered " + (int)r.StatusCode + (r.StatusCode == HttpStatusCode.Forbidden ? " (too many checks from this address: it tries again later)" : ""));
            using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
            var root = Channel.Dev ? NewestDev(doc.RootElement) : doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) { State = "none"; return; }               // no dev pre-release yet
            string tag = (root.GetProperty("tag_name").GetString() ?? "").Replace("-dev", ""), body = root.TryGetProperty("body", out var b) ? b.GetString() ?? "" : "";
            Latest = tag.TrimStart('v', 'V');
            var m = Regex.Match(body, @"sha256:\s*([0-9a-fA-F]{64})"); sha = m.Success ? m.Groups[1].Value.ToLowerInvariant() : null;
            Notes = Regex.Replace(body, @"\s*sha256:\s*[0-9a-fA-F]{64}\s*", "").Trim();
            assetId = 0;
            foreach (string want in Wanted)
            {
                foreach (var a in root.GetProperty("assets").EnumerateArray())
                    if (string.Equals(a.GetProperty("name").GetString(), want, StringComparison.OrdinalIgnoreCase)) { assetId = a.GetProperty("id").GetInt64(); assetSize = a.GetProperty("size").GetInt64(); }
                if (assetId != 0) break;
            }
            if (!Channel.Dev && Newer(Latest, Current)) Notes = await AllNotes();                               // every version since yours, not only the newest
            Error = "";
            State = assetId != 0 && sha != null && Newer(Latest, Current) ? "available" : "none";
        }
        catch (Exception ex) { Error = ex.Message; State = "error"; }
    }

    /// <summary>The release notes of every version newer than this one, newest first ("v1.0.3: ..."); on a problem: the newest one's (already in Notes).</summary>
    async Task<string> AllNotes()
    {
        try
        {
            using var r = await http.SendAsync(Api($"https://api.github.com/repos/{repo}/releases?per_page=100"));
            if (!r.IsSuccessStatusCode) return Notes;
            using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
            var list = new List<(Version V, string Text)>();
            foreach (var rel in doc.RootElement.EnumerateArray())
            {
                if (rel.TryGetProperty("draft", out var d) && d.GetBoolean()) continue;
                string tag = (rel.GetProperty("tag_name").GetString() ?? "").TrimStart('v', 'V'), body = rel.TryGetProperty("body", out var b) ? b.GetString() ?? "" : "";
                if (!Version.TryParse(tag, out var v) || !Newer(tag, Current)) continue;
                list.Add((v, "v" + tag + ": " + Regex.Replace(body, @"\s*sha256:\s*[0-9a-fA-F]{64}\s*", "").Trim()));
            }
            return list.Count == 0 ? Notes : string.Join("\n\n", list.OrderByDescending(x => x.V).Select(x => x.Text));
        }
        catch (Exception) { return Notes; }
    }

    /// <summary>The newest dev pre-release (tag v<x.y.z.N>-dev) in a /releases list; default when there is none.</summary>
    public static JsonElement NewestDev(JsonElement list)
    {
        JsonElement best = default; Version bv = null;
        foreach (var rel in list.EnumerateArray())
        {
            var m = Regex.Match(rel.GetProperty("tag_name").GetString() ?? "", @"^v(\d+\.\d+\.\d+\.\d+)-dev$");
            if (!m.Success || (rel.TryGetProperty("draft", out var d) && d.GetBoolean()) || !(rel.TryGetProperty("prerelease", out var p) && p.GetBoolean())) continue;
            var v = Version.Parse(m.Groups[1].Value); if (bv == null || v > bv) { bv = v; best = rel; }
        }
        return best;
    }

    public static bool Newer(string a, string b) => Version.TryParse(a, out var x) && Version.TryParse(b, out var y) && x > y;

    /// <summary>Download, check, swap and restart. Runs in the background; State / Progress tell the page how far it is.</summary>
    public void Install(bool auto = false)
    {
        lock (gate) { if (State != "available") return; State = "downloading"; Progress = 0; }
        _ = Task.Run(async () =>
        {
            string exe = Environment.ProcessPath, dir = Path.GetDirectoryName(exe), part = exe + ".new";
            try
            {
                // the asset: GitHub answers with a redirect to its file store
                using var first = await http.SendAsync(Api($"https://api.github.com/repos/{repo}/releases/assets/{assetId}", "application/octet-stream"), HttpCompletionOption.ResponseHeadersRead);
                HttpResponseMessage r = first;
                if ((int)first.StatusCode is >= 300 and < 400 && first.Headers.Location != null)
                    r = await http.GetAsync(first.Headers.Location, HttpCompletionOption.ResponseHeadersRead);
                if (!r.IsSuccessStatusCode) throw new Exception("download failed (" + (int)r.StatusCode + ")");
                using (var src = await r.Content.ReadAsStreamAsync())
                using (var dst = File.Create(part))
                using (var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256))
                {
                    var buf = new byte[1 << 16]; long got = 0; int n;
                    while ((n = await src.ReadAsync(buf).AsTask().WaitAsync(TimeSpan.FromSeconds(60))) > 0) { await dst.WriteAsync(buf.AsMemory(0, n)); hash.AppendData(buf, 0, n); got += n; Progress = assetSize > 0 ? (double)got / assetSize : 0; }
                    if (got != assetSize) throw new Exception("download incomplete");
                    if (Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant() != sha) throw new Exception("download damaged (checksum)");
                }
                if (r != first) r.Dispose();
                SafeFile.SwapIn(exe, part, exe + ".old");                                    // fails = this exe is back in its place
                if (auto && GameRunning()) { State = "installed"; return; }                  // the game started meanwhile: used at the next start
                State = "ready";
                var psi = new ProcessStartInfo(exe) { UseShellExecute = false, WorkingDirectory = dir };            // the same start options, minus an earlier --after-update
                var a = Environment.GetCommandLineArgs().Skip(1).ToList(); int w = a.IndexOf("--after-update"); if (w >= 0) a.RemoveRange(w, Math.Min(2, a.Count - w));
                a.ForEach(psi.ArgumentList.Add); psi.ArgumentList.Add("--after-update"); psi.ArgumentList.Add(Environment.ProcessId.ToString());
                Process.Start(psi);
                Restart?.Invoke();
            }
            catch (Exception ex)
            {
                try { if (File.Exists(part)) File.Delete(part); } catch (Exception) { }
                Error = ex is UnauthorizedAccessException ? "no permission to replace the exe in " + dir + " (move " + Path.GetFileName(exe) + " to a folder of your own, e.g. Documents)" : ex.Message;
                State = "error";
            }
        });
    }

    /// <summary>At start: wait for the previous copy to close (after an update), then remove its old exe.</summary>
    public static void AfterStart(string[] args)
    {
        int i = Array.IndexOf(args, "--after-update");
        if (i >= 0 && i + 1 < args.Length && int.TryParse(args[i + 1], out int pid))
            try { using var p = Process.GetProcessById(pid); p.WaitForExit(20000); } catch (Exception) { }
        string old = Environment.ProcessPath + ".old";
        for (int k = 0; k < 10 && File.Exists(old); k++) { try { File.Delete(old); } catch (Exception) { Thread.Sleep(500); } }
    }

    public void Dispose() { timer?.Dispose(); http.Dispose(); }
}
