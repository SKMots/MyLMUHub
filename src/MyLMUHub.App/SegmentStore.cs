using System.IO;
using System.Text.Json;
using MyLMUHub.Core;

namespace MyLMUHub.App;

/// <summary>Your segment times (SegmentRecorder) per track + car: %AppData%\MyLMUHub\segments\*.json, one small file each, written once per valid lap.
/// Keeps the last 50 laps, your best ever time in every segment (and when), the best lap's own segments and where the segments are (to draw them),
/// where the sector lines are, and a small summary of every session (the last 100: laps within 5 % of your best lap, per segment their sum, sum of squares
/// and best) so the Improve page can say which places keep costing you time over many sessions.
/// Your best lap's driving line (where the car went, km/h, throttle, brake: SegmentLap.Line) goes to segments\lines\(the same name)\best.json: it gives the maps their shape
/// and the turns. Older versions also kept one file per lap and optimal.json there; those files are left alone.</summary>
public sealed class SegmentStore
{
    /// <summary>best.json: T = when (as in Laps), Line = SegmentLap.Line.</summary>
    public sealed class LineLap { public long T { get; set; } public double Time { get; set; } public double[] Line { get; set; } = Array.Empty<double>(); }
    public sealed class Lap { public long T { get; set; } public double Time { get; set; } public double[] Segs { get; set; } }
    /// <summary>One session on this track + car (a new one after an hour without a lap).</summary>
    public sealed class Sess
    {
        public long Start { get; set; } public long End { get; set; } public int Laps { get; set; }
        public double[] Sum { get; set; } = Array.Empty<double>(); public double[] Sq { get; set; } = Array.Empty<double>(); public double[] Best { get; set; } = Array.Empty<double>();
    }
    public sealed class Record
    {
        public string Track { get; set; } = ""; public string Car { get; set; } = ""; public string Cls { get; set; } = "";
        public int N { get; set; } public double Length { get; set; } public long Updated { get; set; }
        public double[] Best { get; set; } = Array.Empty<double>();          // best ever per segment
        public long[] BestAt { get; set; } = Array.Empty<long>();            // when (unix s)
        public double BestLap { get; set; } = -1; public double[] BestLapSegs { get; set; } = Array.Empty<double>(); public long BestLapAt { get; set; }
        public double[][] Points { get; set; } = Array.Empty<double[]>();    // per segment [x, z start, x, z middle]
        public List<Lap> Laps { get; set; } = new();
        public double[] Sectors { get; set; } = { -1, -1 };                   // where S1 / S2 end (m), -1 = not known
        public List<Sess> Sessions { get; set; } = new();
        /// <summary>Only in /api/segments?key= (never stored here): the shape of the track = your best lap's line as [metres into the lap, x, z,
        /// + km/h, brake %] one after another, so the maps follow the real track and the turns are found (potential-math turns()). null = no line recorded yet.</summary>
        [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] public double[] Shape { get; set; }
    }

    static readonly JsonSerializerOptions Opt = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, PropertyNameCaseInsensitive = true };
    readonly object gate = new();
    /// <summary>The guest driving now (Guests.Current), null = you: a guest's segments are kept in their own folder.</summary>
    public Func<string> Guest { get; set; }
    string Dir => Guest?.Invoke() is string g ? GuestDir(g) : Path.Combine(AppPaths.Dir, "segments");
    public static string GuestDir(string name) => Path.Combine(AppPaths.Dir, "segments", "guest", Guests.Safe(name));
    /// <summary>Changes with every lap stored (the page reloads only then).</summary>
    public int Generation { get; private set; }
    /// <summary>Guest mode switched: another folder now.</summary>
    public void Bump() { lock (gate) Generation++; }

    string FileOf(string track, string car, int n)
    {
        string safe = new string((track + "__" + car + "__" + n).Select(ch => char.IsLetterOrDigit(ch) || ch == '_' ? ch : '-').ToArray());
        return Path.Combine(Dir, safe + ".json");
    }

    public void Add(string track, string car, string cls, SegmentRecorder r, SegmentLap lap)
    {
        if (lap == null || lap.Segs.Length != r.N) return;
        lock (gate)
        {
            try
            {
                Directory.CreateDirectory(Dir);
                string f = FileOf(track, car, r.N);
                var rec = SafeFile.Read(f, t => JsonSerializer.Deserialize<Record>(t, Opt)) ?? new Record { Track = track, Car = car, Cls = cls, N = r.N, Length = r.Length };
                long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                if (rec.Best.Length != r.N) { rec.Best = Enumerable.Repeat(-1.0, r.N).ToArray(); rec.BestAt = new long[r.N]; }
                for (int i = 0; i < r.N; i++) if (rec.Best[i] < 0 || lap.Segs[i] < rec.Best[i]) { rec.Best[i] = lap.Segs[i]; rec.BestAt[i] = now; }
                bool bestLap = rec.BestLap < 0 || lap.Time < rec.BestLap;
                if (bestLap) { rec.BestLap = lap.Time; rec.BestLapSegs = lap.Segs; rec.BestLapAt = now; }
                rec.Laps.Add(new Lap { T = now, Time = lap.Time, Segs = lap.Segs }); if (rec.Laps.Count > 50) rec.Laps.RemoveAt(0);
                rec.Points = r.Points.Select(p => (double[])p.Clone()).ToArray(); rec.Cls = cls; rec.Updated = now;
                if (rec.Sectors == null || rec.Sectors.Length != 2) rec.Sectors = new double[] { -1, -1 };
                for (int i = 0; i < 2; i++) if (r.SectorAt[i] > 0) rec.Sectors[i] = r.SectorAt[i];
                AddToSession(rec, lap, now);
                SafeFile.WriteAllText(f, JsonSerializer.Serialize(rec, Opt));
                if (bestLap && lap.Line.Length >= SegmentRecorder.Stride * 20) SaveBestLine(LinesDir(f), lap, now);
                Generation++;
            }
            catch (Exception) { }
        }
    }

    // a lap more than 5 % slower than your best lap (traffic, a spin) is left out of the session summary, as on the Race Pace page
    static void AddToSession(Record rec, SegmentLap lap, long now)
    {
        rec.Sessions ??= new();
        var s = rec.Sessions.Count > 0 ? rec.Sessions[^1] : null;
        if (s == null || now - s.End > 3600 || s.Sum.Length != rec.N)
        {
            s = new Sess { Start = now, End = now, Sum = new double[rec.N], Sq = new double[rec.N], Best = Enumerable.Repeat(-1.0, rec.N).ToArray() };
            rec.Sessions.Add(s); if (rec.Sessions.Count > 100) rec.Sessions.RemoveAt(0);
        }
        s.End = now;
        if (!(rec.BestLap > 0) || lap.Time > rec.BestLap * 1.05) return;
        s.Laps++;
        for (int i = 0; i < rec.N; i++)
        {
            double v = lap.Segs[i]; s.Sum[i] = Math.Round(s.Sum[i] + v, 3); s.Sq[i] = Math.Round(s.Sq[i] + v * v, 3);
            if (s.Best[i] < 0 || v < s.Best[i]) s.Best[i] = v;
        }
    }

    static string LinesDir(string recFile) => Path.Combine(Path.GetDirectoryName(recFile), "lines", Path.GetFileNameWithoutExtension(recFile));

    static void SaveBestLine(string dir, SegmentLap lap, long now)
    {
        try
        {
            Directory.CreateDirectory(dir);
            SafeFile.WriteAllText(Path.Combine(dir, "best.json"), JsonSerializer.Serialize(new LineLap { T = now, Time = lap.Time, Line = lap.Line }, Opt));
        }
        catch (Exception) { }
    }

    // the best lap's line without the throttle: [d, x, z, km/h, brake %, ...] (null = none)
    static double[] ShapeOf(string dir)
    {
        try
        {
            string bf = Path.Combine(dir, "best.json"); if (!File.Exists(bf)) return null;
            var l = JsonSerializer.Deserialize<LineLap>(File.ReadAllText(bf), Opt)?.Line; int S = SegmentRecorder.Stride;
            if (l == null || l.Length < S * 50) return null;
            var o = new double[l.Length / S * 5];
            for (int i = 0, k = 0; i + S <= l.Length; i += S) { o[k++] = l[i]; o[k++] = l[i + 1]; o[k++] = l[i + 2]; o[k++] = l[i + 3]; o[k++] = l[i + 5]; }
            return o;
        }
        catch (Exception) { return null; }
    }

    static Record Load(string f) { try { return File.Exists(f) ? JsonSerializer.Deserialize<Record>(File.ReadAllText(f), Opt) : null; } catch (Exception) { return null; } }

    /// <summary>/api/segments: { gen, list: [{ key, track, car, cls, n, laps, bestLap, theoretical, updated }] }; with key: that whole record.</summary>
    public object Info(string key)
    {
        lock (gate)
        {
            if (!string.IsNullOrEmpty(key))
            {
                if (key != Path.GetFileName(key) || !key.EndsWith(".json")) return null;
                var rec = Load(Path.Combine(Dir, key)); if (rec != null) rec.Shape = ShapeOf(LinesDir(Path.Combine(Dir, key)));
                return rec;
            }
            var list = new List<object>();
            if (Directory.Exists(Dir))
                foreach (var f in Directory.GetFiles(Dir, "*.json"))
                {
                    var r = Load(f); if (r == null) continue;
                    list.Add(new { key = Path.GetFileName(f), track = r.Track, car = r.Car, cls = r.Cls, n = r.N, laps = r.Laps.Count, bestLap = r.BestLap,
                                   theoretical = r.Best.All(b => b > 0) ? Math.Round(r.Best.Sum(), 3) : -1, updated = r.Updated });
                }
            return new { gen = Generation, list };
        }
    }
}
