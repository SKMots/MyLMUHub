using System.IO;
using System.Text.Json;
using MyLMUHub.Core;

namespace MyLMUHub.App;

public sealed class WindowPlacement
{
    public double Left { get; set; } = 100;
    public double Top { get; set; } = 100;
    public double Width { get; set; } = 1280;
    public double Height { get; set; } = 720;
    public bool Maximized { get; set; }
    public bool Fullscreen { get; set; }
}

public sealed class AppSettings
{
    /// <summary>Driver names of you and your team-mate as the leaderboard shows them (part of the name is enough). Whoever is driving your car is the highlighted car
    /// while you are not in it. When you are in the car the game flags it itself.</summary>
    public List<string> FocusNames { get; set; } = new() { "YOUR DRIVER NAME", "PARTNER DRIVER NAME" };
    public int Port { get; set; } = 8765;
    /// <summary>The Race Control (dashboard) window.</summary>
    public WindowPlacement Window { get; set; } = new();
    /// <summary>The hub (home / Race Pace) window.</summary>
    public WindowPlacement HubWindow { get; set; } = new() { Width = 1440, Height = 900 };
    /// <summary>Race Pace: your driver names in the results files (empty = found automatically: the name in most files).</summary>
    public List<string> MyNames { get; set; } = new();
    /// <summary>Race Pace: the game's results folder (empty = found through Steam).</summary>
    public string ResultsFolder { get; set; } = "";
    /// <summary>Network access: the pages also on http://&lt;this PC's address&gt;:Port/ for other PCs / tablets at home (LanAccess.cs). Off by default.</summary>
    public bool LanAccess { get; set; }
    /// <summary>Extra Race Control windows, one per view (opened from the NETWORK panel): where each was.</summary>
    public Dictionary<string, WindowPlacement> ViewWindows { get; set; } = new();
    /// <summary>Guest mode (Guests.cs): who else drove on this PC and when. A friend drives under YOUR game account, so his laps carry your name: only the time tells.</summary>
    public List<GuestPeriod> Guests { get; set; } = new();
    /// <summary>My sessions page: result files left out of your data (someone else drove and the app was not on guest mode). Names of files in the results folder.</summary>
    public List<string> IgnoredFiles { get; set; } = new();
    /// <summary>My sessions page: result files given to a guest by hand (file name -> guest name): his, whatever the time.</summary>
    public Dictionary<string, string> FileOwners { get; set; } = new();
    /// <summary>Closing the last window: true = the app keeps running in the taskbar's notification area (Tray.cs), false = the app quits. A new user gets true
    /// (so no lap is missed), SettingsStore.Load; a settings file from before 5.0.4: AfterUpdate.</summary>
    public bool CloseToTray { get; set; }
    /// <summary>Start with Windows, quietly in the tray (Startup.cs): on by default.</summary>
    public bool StartWithWindows { get; set; } = true;
    /// <summary>Home shows the welcome (Discord login or stay offline): true on the very first start, false once it is answered, null = a file from before 5.0.4 (AfterUpdate).</summary>
    public bool? NewUser { get; set; }
    /// <summary>The welcome is for somebody who had the app already (other words, no Get started steps).</summary>
    public bool Upgraded { get; set; }

    /// <summary>The first start of 5.0.4 or newer for somebody who had the app (owner 2026-12-24): not logged in = the welcome once, and closing the window keeps the app
    /// running. Logged in = nothing changes. Never again after that: a choice made later stays. True = changed, save it.</summary>
    public bool AfterUpdate(bool online)
    {
        if (NewUser != null) return false;
        NewUser = Upgraded = !online; if (!online) CloseToTray = true;
        return true;
    }
}

/// <summary>A guest's time at the wheel: From .. To (unix s; To 0 = guest mode is on now).</summary>
public sealed class GuestPeriod
{
    public string Name { get; set; } = "";
    public long From { get; set; }
    public long To { get; set; }
}

public static class AppPaths
{
    static readonly Lazy<string> dir = new(Init);
    public static string Dir
    {
        get { var d = dir.Value; Directory.CreateDirectory(d); return d; }
    }
    /// <summary>%AppData%\MyLMUHub. The app was called LMU Hub (%AppData%\LMUHub; a dev build briefly used "mylmu") and before that LmuPitwall: the first start under the new name moves the newest
    /// old folder over (settings, layouts, plans, tracks, segments, the Race Pace cache, the page's own storage); if it cannot be moved (a file in use, e.g. an old
    /// copy still running) it is copied (what can be read) and the old one stays.</summary>
    static string Init()
    {
        string root = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        if (Channel.Dev) return InitDev(root);
        string now = Path.Combine(root, "MyLMUHub");
        string old = new[] { "mylmu", "LMUHub", "LmuPitwall" }.Select(n => Path.Combine(root, n)).FirstOrDefault(Directory.Exists);
        if (!Directory.Exists(now) && old != null)
        {
            try { Directory.Move(old, now); }
            catch (Exception) { Copy(old, now); }
        }
        return now;
    }
    /// <summary>The DEV app (Channel.cs): %AppData%\MyLMUHub-Dev. Its first start copies the main app's data once (settings, layouts, plans, tracks, the
    /// Race Pace and segment caches, recorded laps), so it starts with real data; never the online login (online.json: the DEV app logs in on staging),
    /// the team cache, the browser's own storage (webview) or logs. After that the two never touch each other's folder.</summary>
    static string InitDev(string root)
    {
        string dev = Path.Combine(root, Channel.Id), main = Path.Combine(root, "MyLMUHub");
        if (Directory.Exists(dev) || !Directory.Exists(main)) return dev;
        var skip = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "online.json", "team.json", "race-live.json", "webview", "logs" };
        Directory.CreateDirectory(dev);
        foreach (var f in Directory.EnumerateFiles(main)) if (!skip.Contains(Path.GetFileName(f))) { try { File.Copy(f, Path.Combine(dev, Path.GetFileName(f)), false); } catch (Exception) { } }
        foreach (var d in Directory.EnumerateDirectories(main)) if (!skip.Contains(Path.GetFileName(d))) { try { Copy(d, Path.Combine(dev, Path.GetFileName(d))); } catch (Exception) { } }
        return dev;
    }
    static void Copy(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var f in Directory.EnumerateFiles(from)) { try { File.Copy(f, Path.Combine(to, Path.GetFileName(f)), false); } catch (Exception) { } }
        foreach (var d in Directory.EnumerateDirectories(from)) { try { Copy(d, Path.Combine(to, Path.GetFileName(d))); } catch (Exception) { } }
    }
    public static string Settings => Path.Combine(Dir, "settings.json");
    public static string Layout => Path.Combine(Dir, "layout.json");
    public static string Spectate => Path.Combine(Dir, "spectate.json");
    public static string Strategy => Path.Combine(Dir, "strategy.json");      // the strategy planner's plans
    public static string StrategyLive => Path.Combine(Dir, "strategy-live.json");   // the Live strategy page: which plan, its options, the VE target now
    public static string HotkeyStatus => Path.Combine(Dir, "hotkey-status.json");  // the hotkeys Windows refused (another program has them): the dashboard writes, the hub shows
    public static string StintLaps => Path.Combine(Dir, "stintlaps.json");    // laps a stint per track (hub Race Control page; the fuel widget's live VE goal): { "Bahrain (wec)": 26 }
    public static string RaceLog => Path.Combine(Dir, "race-live.json");      // the followed car's stints in the current race (StintTracker)
}

/// <summary>Learned track outlines, one file per track (%AppData%\MyLMUHub\tracks\&lt;track&gt;.json), so the map is there straight away next time.</summary>
public static class TrackStore
{
    static string PathFor(string track)
    {
        string safe = string.Concat((track ?? "").Select(ch => Path.GetInvalidFileNameChars().Contains(ch) ? '_' : ch)).Trim();
        return Path.Combine(AppPaths.Dir, "tracks", (safe.Length > 0 ? safe : "unknown") + ".json");
    }
    /// <summary>The saved outline (TrackMap.SaveJson form), null = none.</summary>
    public static string Load(string track)
    {
        try { var p = PathFor(track); if (File.Exists(p)) return File.ReadAllText(p); } catch (Exception) { }
        return null;
    }
    /// <summary>The tracks with a saved outline (their names as the game gives them).</summary>
    public static List<string> Names()
    {
        try { var d = Path.Combine(AppPaths.Dir, "tracks"); return Directory.Exists(d) ? Directory.GetFiles(d, "*.json").Select(f => Path.GetFileNameWithoutExtension(f)).OrderBy(n => n).ToList() : new(); }
        catch (Exception) { return new(); }
    }
    public static void Save(string track, string json)
    {
        try { var p = PathFor(track); SafeFile.WriteAllText(p, json); } catch (Exception) { }
    }
}

/// <summary>The spectate picker's choice, kept in its own file (spectate.json) so saving the window placement never overwrites it. No file = automatic.</summary>
public static class SpectateStore
{
    static readonly JsonSerializerOptions Opt = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, PropertyNameCaseInsensitive = true };

    public static SpectateTarget Load()
    {
        try { if (File.Exists(AppPaths.Spectate)) return JsonSerializer.Deserialize<SpectateTarget>(File.ReadAllText(AppPaths.Spectate), Opt); }
        catch (Exception) { }
        return null;
    }
    public static void Save(SpectateTarget t)
    {
        try { if (t == null) File.Delete(AppPaths.Spectate); else SafeFile.WriteAllText(AppPaths.Spectate, JsonSerializer.Serialize(t, Opt)); } catch (Exception) { }
    }
}

public static class SettingsStore
{
    static readonly JsonSerializerOptions Opt = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase, PropertyNameCaseInsensitive = true };

    public static AppSettings Load()
    {
        // a broken file must not stop the app: it is kept as settings.json.bad and the app starts with defaults; one that cannot be opened is left alone (no saving this run)
        bool first = !File.Exists(AppPaths.Settings);
        try { if (SafeFile.Read(AppPaths.Settings, Parse) is { } saved) return saved; }
        catch (Exception) { unread = true; }
        var s = new AppSettings { NewUser = first, CloseToTray = first }; Save(s); return s;
    }
    /// <summary>The file as it is now, null = not readable (e.g. half edited by hand): nothing is changed.</summary>
    public static AppSettings Peek() { try { return Parse(File.ReadAllText(AppPaths.Settings)); } catch (Exception) { return null; } }
    static AppSettings Parse(string t) => JsonSerializer.Deserialize<AppSettings>(t, Opt);
    static bool unread;
    static readonly object Gate = new();
    public static void Save(AppSettings s)
    {
        if (unread) return;
        lock (Gate) { try { SafeFile.WriteAllText(AppPaths.Settings, JsonSerializer.Serialize(s, Opt)); } catch (Exception) { } }   // windows and the Race Pace page save from different threads
    }
    public static DateTime Stamp() => File.Exists(AppPaths.Settings) ? File.GetLastWriteTimeUtc(AppPaths.Settings) : DateTime.MinValue;
}
