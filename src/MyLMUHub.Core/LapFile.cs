using System.IO;
using System.IO.Compression;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace MyLMUHub.Core;

/// <summary>V4.4: a lap file from someone else (a friend's file, a team-mate's lap from the team server) is untrusted. Clean() reads it with limits, checks
/// its shape (the lap recorder's format, v 1) and writes a new file with only the known fields, so nothing else in it ever reaches the page or the disk.</summary>
public static class LapFile
{
    public sealed record Info(string Track, string Car, string Cls, string Driver, double Time, long At, double Length, int N, double Ver, double Wet, int Session);
    const int MaxIn = 4 << 20, MaxOut = 32 << 20, MaxN = 50000;
    static readonly string[] Need = { "t", "x", "z", "v", "thr", "brk" }, Optional = { "str", "gear", "rpm", "lat", "edge" };

    /// <summary>What still has to go online: the bests whose lap file is not the one sent last for that folder + game version (sent = key -> file, "" = none),
    /// newest version first. Key "v2": the server refused every lap until its speed check was fixed (2026-12-17): all bests went once more.</summary>
    public static IEnumerable<(string Key, string Folder, string Id, double Ver)> Unsent(IEnumerable<(string Folder, string Id, double Ver, double Time)> bests, Func<string, string> sent) =>
        bests.OrderByDescending(b => b.Ver).Select(b => ("v2|" + b.Folder + "|" + b.Ver, b.Folder, b.Id, b.Ver)).Where(b => sent(b.Item1) != b.Id);

    /// <summary>B7: ver = the game version to write in (0 = keep the file's), driver = the name to write in (null = keep the file's, "" = none: uploads).
    /// ver (game version, 0 = unknown), wet (highest track wetness in the lap 0..1, -1 = unknown) and session (the game's session number, -1 = unknown) pass through.</summary>
    public static (byte[] Gz, Info Info, string Error) Clean(byte[] gz, double ver = 0, string driver = null)
    {
        if (gz == null || gz.Length < 18 || gz.Length > MaxIn) return (null, null, "not a lap file (size)");
        if (gz[0] != 0x1f || gz[1] != 0x8b) return (null, null, "not a lap file");
        JsonNode root;
        try
        {
            using var gs = new GZipStream(new MemoryStream(gz), CompressionMode.Decompress);
            var buf = new MemoryStream(); var b = new byte[81920]; int r;
            while ((r = gs.Read(b, 0, b.Length)) > 0) { buf.Write(b, 0, r); if (buf.Length > MaxOut) return (null, null, "lap file too big"); }
            root = JsonNode.Parse(buf.ToArray());
        }
        catch (Exception) { return (null, null, "not a lap file (unreadable)"); }
        if (root is not JsonObject o) return (null, null, "not a lap file");
        if (Num(o, "v") != 1) return (null, null, "lap file of an unknown version");
        string track = Str(o, "track", 100), car = Str(o, "car", 100), cls = Str(o, "cls", 40) ?? "";
        driver = driver == null ? Str(o, "driver", 60) ?? "" : driver.Length > 60 ? driver[..60] : driver;
        if (!(ver > 0 && ver < 100)) { ver = Num(o, "ver"); if (!(ver > 0 && ver < 100)) ver = 0; }
        double wet = Num(o, "wet"), sess = Num(o, "session"); if (!(wet >= 0 && wet <= 1)) wet = -1; if (!(sess >= 0 && sess <= 20)) sess = -1;
        double time = Num(o, "time"), step = Num(o, "step"), length = Num(o, "length"), n = Num(o, "n"), at = Num(o, "at");
        if (string.IsNullOrWhiteSpace(track) || string.IsNullOrWhiteSpace(car)) return (null, null, "lap file without a track or car");
        if (!(time > 10 && time < 3600) || !(step >= 0.5 && step <= 20) || !(length > 200 && length < 50000) || !(n >= 20 && n <= MaxN) || n != Math.Floor(n))
            return (null, null, "lap file with impossible numbers");
        if (o["ch"] is not JsonObject ch) return (null, null, "lap file without channels");
        var outCh = new JsonObject();
        foreach (var k in Need.Concat(Optional))
        {
            if (ch[k] is not JsonArray a) { if (Need.Contains(k)) return (null, null, "lap file without " + k); continue; }
            if (a.Count != (int)n) return (null, null, "lap file channel " + k + " has the wrong length");
            var c = new JsonArray();
            foreach (var x in a) { if (x is not JsonValue jv || !jv.TryGetValue<double>(out var d) || !double.IsFinite(d) || Math.Abs(d) > 1e9) return (null, null, "lap file channel " + k + " is not numbers"); c.Add(d == Math.Floor(d) && Math.Abs(d) < 1e15 ? (JsonNode)(long)d : d); }
            outCh[k] = c;
        }
        var clean = new JsonObject
        {
            ["v"] = 1, ["track"] = track, ["car"] = car, ["cls"] = cls, ["driver"] = driver, ["at"] = at > 0 ? (long)at : 0, ["lap"] = (int)Math.Max(0, Num(o, "lap")), ["time"] = time,
            ["valid"] = o["valid"] is JsonValue vv && vv.TryGetValue<bool>(out var vb) && vb, ["pit"] = false, ["ver"] = ver, ["wet"] = wet, ["session"] = (int)sess, ["step"] = step, ["length"] = length, ["n"] = (int)n, ["ch"] = outCh,
        };
        var ms = new MemoryStream();
        using (var w = new GZipStream(ms, CompressionLevel.Optimal, true)) JsonSerializer.Serialize(w, clean);
        return (ms.ToArray(), new Info(track, car, cls, driver, time, at > 0 ? (long)at : 0, length, (int)n, ver, wet, (int)sess), null);
    }

    /// <summary>B7: the game version of a lap from its session's start (unix s): the version of your results file nearest in time (sessions = (start, version),
    /// any order). 0 = not known yet: no results files, or the lap is more than 2 h newer than the newest file (its own file is not written yet, and right
    /// after a game update the older file would give the old version).</summary>
    public static double VersionAt(long sessionStart, IEnumerable<(long Time, double Ver)> sessions)
    {
        double best = 0; long gap = long.MaxValue, newest = long.MinValue;
        foreach (var (t, v) in sessions) { if (!(v > 0)) continue; newest = Math.Max(newest, t); long g = Math.Abs(t - sessionStart); if (g < gap) { gap = g; best = v; } }
        return best > 0 && sessionStart > newest + 7200 ? 0 : best;
    }
    static double Num(JsonObject o, string k) => o[k] is JsonValue v && v.TryGetValue<double>(out var d) && double.IsFinite(d) ? d : double.NaN;
    static string Str(JsonObject o, string k, int max) => o[k] is JsonValue v && v.TryGetValue<string>(out var s) ? (s.Length > max ? s[..max] : s).Replace("\0", "") : null;
}
