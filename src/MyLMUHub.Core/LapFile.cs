using System.IO;
using System.IO.Compression;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace MyLMUHub.Core;

/// <summary>V4.4: a lap file from someone else (a friend's file, a team-mate's lap from the team server) is untrusted. Clean() reads it with limits, checks
/// its shape (the lap recorder's format, v 1) and writes a new file with only the known fields, so nothing else in it ever reaches the page or the disk.</summary>
public static class LapFile
{
    public sealed record Info(string Track, string Car, string Cls, string Driver, double Time, long At, double Length, int N);
    const int MaxIn = 4 << 20, MaxOut = 32 << 20, MaxN = 50000;
    static readonly string[] Need = { "t", "x", "z", "v", "thr", "brk" }, Optional = { "str", "gear", "rpm", "lat", "edge" };

    public static (byte[] Gz, Info Info, string Error) Clean(byte[] gz)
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
        string track = Str(o, "track", 100), car = Str(o, "car", 100), cls = Str(o, "cls", 40) ?? "", driver = Str(o, "driver", 60) ?? "";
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
            ["valid"] = o["valid"] is JsonValue vv && vv.TryGetValue<bool>(out var vb) && vb, ["pit"] = false, ["step"] = step, ["length"] = length, ["n"] = (int)n, ["ch"] = outCh,
        };
        var ms = new MemoryStream();
        using (var w = new GZipStream(ms, CompressionLevel.Optimal, true)) JsonSerializer.Serialize(w, clean);
        return (ms.ToArray(), new Info(track, car, cls, driver, time, at > 0 ? (long)at : 0, length, (int)n), null);
    }
    static double Num(JsonObject o, string k) => o[k] is JsonValue v && v.TryGetValue<double>(out var d) && double.IsFinite(d) ? d : double.NaN;
    static string Str(JsonObject o, string k, int max) => o[k] is JsonValue v && v.TryGetValue<string>(out var s) ? (s.Length > max ? s[..max] : s).Replace("\0", "") : null;
}
