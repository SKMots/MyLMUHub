using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.IO.MemoryMappedFiles;
using System.Text.Json;
using MyLMUHub.Core;

namespace MyLMUHub.App;

/// <summary>V4 lap recorder: while YOU drive (the game flags your car), reads only your car's telemetry about 30 times a second (its own read-only view of
/// the shared memory, apart from the 10 Hz DataPump) and saves every lap driven from line to line (LapTracer) to %AppData%\MyLMUHub\laps\(track__car)\
/// (unix ms).json.gz, kept for good. Not driving (spectating, menus, no game): it looks once a second. laps\recorder-log.txt gets a line a minute
/// while the game runs: readings and game updates per second and what the recorder and the whole app cost in CPU (owner: measure before calling it light).</summary>
public sealed class LapRecorder : IDisposable
{
    public static string Dir => Path.Combine(AppPaths.Dir, "laps");
    public static string OthersDir => Path.Combine(AppPaths.Dir, "laps-others");      // V4.4: laps of other drivers (lap files, team-mates' laps); never counted as yours
    static string LogFile => Path.Combine(Dir, "recorder-log.txt");
    static readonly JsonSerializerOptions Opt = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    readonly Catalog cat; readonly CancellationTokenSource cts = new(); readonly LapTracer tracer = new();
    MemoryMappedFile mmf; MemoryMappedViewAccessor acc; MemView view;
    int scIdx = -1, teIdx = -1; string sessKey; long sessStart;
    volatile string curFolder; volatile int curLaps;                                     // the session you are in: its lap folder (after the first lap) and laps saved
    // the minute's numbers for the log and the settings page
    readonly Stopwatch work = new(); long reads, freshAtMin; DateTime minStart = DateTime.UtcNow; TimeSpan cpuAtMin = Process.GetCurrentProcess().TotalProcessorTime;
    volatile object status = new { driving = false };
    public bool Driving { get; private set; }
    public int Saved { get; private set; }
    public object LastLap { get; private set; }
    /// <summary>B7: the track's wetness now (mAvgPathWetness 0..1; -1 = no game). A lap is dry when its wettest moment is at most DryMax (to be checked live).</summary>
    public double WetNow { get; private set; } = -1;
    public const double DryMax = 0.02;
    double wetMax = -1, LastWet = -1;
    Ended ended;                                                                         // the lap that just ended, until the game says whether it counts
    sealed record Ended(TraceLap Lap, string Track, string Car, string Cls, string Driver, int Session, double Wet, long At, double Line);

    public LapRecorder(Catalog catalog) { cat = catalog; }
    public void Start() => new Thread(Loop) { IsBackground = true, Name = "lap recorder" }.Start();

    void Loop()
    {
        var next = DateTime.UtcNow;
        while (true)
        {
            work.Start();
            bool on;
            try { on = Tick(); } catch (Exception) { Close(); on = false; }
            if (!on) { SaveEnded(); Driving = false; tracer.Reset(); }
            work.Stop();
            Minute();
            // driving: every 33 ms (on a schedule, so the rate holds); else once a second (no game, menus, spectating: next to nothing)
            var now = DateTime.UtcNow; next = on ? (next.AddMilliseconds(33) < now ? now : next.AddMilliseconds(33)) : now.AddSeconds(1);
            if (cts.Token.WaitHandle.WaitOne(next - now > TimeSpan.Zero ? next - now : TimeSpan.Zero)) break;
        }
        SaveEnded(); Close();
    }


    bool Tick()
    {
        if (view == null && !Open()) return false;
        if (!Alive()) { Close(); return false; }                        // see LiveSource: a held map outlives the game
        var v = view; reads++;
        var se = cat.Session; var vs = cat.VehScoring; var te = cat.Telem;
        int n = (int)v.Num(se["mNumVehicles"], se.Base + se["mNumVehicles"].Offset);
        if (n <= 0 || n > cat.MaxVehicles) return false;
        WetNow = v.Num(se["mAvgPathWetness"], se.Base + se["mAvgPathWetness"].Offset);              // B7: also while spectating (the status line on Settings)
        if (scIdx < 0 || scIdx >= n || v.Num(vs["mIsPlayer"], vs.Base + (long)scIdx * vs.Stride + vs["mIsPlayer"].Offset) == 0)
        {
            scIdx = -1;
            for (int i = 0; i < n; i++) if (v.Num(vs["mIsPlayer"], vs.Base + (long)i * vs.Stride + vs["mIsPlayer"].Offset) != 0) { scIdx = i; break; }
            if (scIdx < 0) return false;                                                          // nobody's car is yours: spectating or in the menus
        }
        long sc = vs.Base + (long)scIdx * vs.Stride;
        int slot = (int)v.Num(vs["mID"], sc + vs["mID"].Offset);
        if (teIdx < 0 || T(v, "mID", teIdx) != slot)
        {
            int active = Math.Min((int)v.Num(cat.TelemHeader["activeVehicles"], cat.TelemHeader.Base + cat.TelemHeader["activeVehicles"].Offset), cat.MaxVehicles);
            teIdx = -1; for (int i = 0; i < active; i++) if ((int)T(v, "mID", i) == slot) { teIdx = i; break; }
            if (teIdx < 0) return false;
        }
        Driving = true;
        double et = v.Num(se["mCurrentET"], se.Base + se["mCurrentET"].Offset);
        int sid = (int)v.Num(se["mSession"], se.Base + se["mSession"].Offset);
        string track = v.Str(se["mTrackName"], se.Base + se["mTrackName"].Offset).Trim();
        string key = sid + "|" + track;
        if (key != sessKey) { SaveEnded(); sessKey = key; sessStart = DateTimeOffset.UtcNow.ToUnixTimeSeconds() - (long)Math.Max(0, et); tracer.Reset(); curFolder = null; curLaps = 0; wetMax = -1; }   // when the session began (wall clock)
        var s = new TraceSample
        {
            Et = T(v, "mElapsedTime", teIdx), LapStart = T(v, "mLapStartET", teIdx), Lap = (int)T(v, "mLapNumber", teIdx),
            X = T(v, "mPos.x", teIdx), Z = T(v, "mPos.z", teIdx),
            Speed = Math.Sqrt(Sq(T(v, "mLocalVel.x", teIdx)) + Sq(T(v, "mLocalVel.y", teIdx)) + Sq(T(v, "mLocalVel.z", teIdx))),
            Thr = T(v, "mUnfilteredThrottle", teIdx), Brk = T(v, "mUnfilteredBrake", teIdx), Steer = T(v, "mUnfilteredSteering", teIdx),
            Gear = (int)T(v, "mGear", teIdx), Rpm = T(v, "mEngineRPM", teIdx),
            Lat = v.Num(vs["mPathLateral"], sc + vs["mPathLateral"].Offset), Edge = v.Num(vs["mTrackEdge"], sc + vs["mTrackEdge"].Offset),   // the game's own track width (V4.6: the road on the map)
            Invalid = T(v, "mLapInvalidated", teIdx) != 0, InPits = v.Num(vs["mInPits"], sc + vs["mInPits"].Offset) != 0,
        };
        if (WetNow >= 0 && WetNow <= 1) wetMax = Math.Max(wetMax, WetNow);                       // the wettest moment of the lap: a drying track still counts as wet
        var lap = tracer.Add(s,v.Num(se["mLapDist"], se.Base + se["mLapDist"].Offset));
        if (ended != null)
        {
            double last = v.Num(vs["mLastLapTime"], sc + vs["mLastLapTime"].Offset); bool? counted = LapTracer.Counted(ended.Lap.Time, last, s.Et - ended.Line);
            if (counted == false && ended.Lap.Valid)
            {
                ended.Lap.Valid = false;
                Note(FormattableString.Invariant($"lap {ended.Lap.Lap} ({ended.Lap.Time:0.000}) marked as not counting: the game gave it no time (its last lap time {last:0.000}, count flag {v.Num(vs["mCountLapFlag"], sc + vs["mCountLapFlag"].Offset)})"));
            }
            if (counted != null) SaveEnded();
        }
        if (tracer.Why != null) { Note("not saved: " + tracer.Why); tracer.Why = null; }
        if (lap != null)
        {
            string car = v.Str(te["mVehicleModel"], Te(teIdx, "mVehicleModel")).Trim(); if (car.Length == 0) car = v.Str(vs["mVehicleName"], sc + vs["mVehicleName"].Offset).Trim();
            SaveEnded(); ended = new(lap, track, car, v.Str(vs["mVehicleClass"], sc + vs["mVehicleClass"].Offset).Trim(), v.Str(vs["mDriverName"], sc + vs["mDriverName"].Offset).Trim(), sid, wetMax, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), s.LapStart); wetMax = WetNow;
        }
        return true;
    }

    static double Sq(double a) => a * a;
    long Te(int i, string f) => cat.Telem.Base + (long)i * cat.Telem.Stride + cat.Telem[f].Offset;
    double T(MemView v, string f, int i) => v.Num(cat.Telem[f], Te(i, f));

    /// <summary>A lap file: what, where, when, and the channels stored as differences (LapTracer.Delta), gzip.</summary>
    void SaveEnded()
    {
        if (ended == null) return;
        var (l, track, car, cls, driver, session, wet, now, _) = ended; ended = null;
        try
        {
            string dir = Path.Combine(Dir, Safe(track + "__" + car)); Directory.CreateDirectory(dir);
            var o = new
            {
                v = 1, track, car, cls, driver, session, sessionStart = sessStart, at = now, wet = Math.Round(wet, 3), lap = l.Lap, time = l.Time, valid = l.Valid, pit = l.Pit, step = l.Step, length = l.Length, n = l.Count,
                ch = new { t = LapTracer.Delta(l.T), x = LapTracer.Delta(l.X), z = LapTracer.Delta(l.Z), v = LapTracer.Delta(l.V), thr = LapTracer.Delta(l.Thr), brk = LapTracer.Delta(l.Brk),
                           str = LapTracer.Delta(l.Str), gear = LapTracer.Delta(l.Gear), rpm = LapTracer.Delta(l.Rpm), lat = LapTracer.Delta(l.Lat), edge = LapTracer.Delta(l.Edge) },
            };
            string f = Path.Combine(dir, sessStart + "-" + now + (l.Valid ? "" : "-x") + ".json.gz");   // the name says the session (its start) and whether the lap was valid: listing needs no unzip
            using var ms = new MemoryStream(); using (var gz = new GZipStream(ms, CompressionLevel.Optimal, true)) JsonSerializer.Serialize(gz, o, Opt);
            SafeFile.WriteAllBytes(f, ms.ToArray());
            Saved++; curFolder = Path.GetFileName(dir); curLaps++; LastWet = wet;
            LastLap = new { track, car, lap = l.Lap, time = l.Time, valid = l.Valid, pit = l.Pit, wet = Math.Round(LastWet, 3), points = l.Count, kb = Math.Round(new FileInfo(f).Length / 1024.0, 1) };
        }
        catch (Exception ex) { Note("not saved: " + ex.GetType().Name + ": " + ex.Message); }
    }
    /// <summary>One line in laps\recorder-log.txt (why a lap was not kept).</summary>
    static void Note(string t) { try { Directory.CreateDirectory(Dir); File.AppendAllText(LogFile, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + t + "\n"); } catch (Exception) { } }
    static string Safe(string s) => new string(s.Select(ch => char.IsLetterOrDigit(ch) || ch == '_' ? ch : '-').ToArray());

    // once a minute: a log line (while the game runs) and the numbers for the settings page
    void Minute()
    {
        var now = DateTime.UtcNow; double secs = (now - minStart).TotalSeconds;
        if (secs < 60) return;
        using var me = Process.GetCurrentProcess(); var cpu = me.TotalProcessorTime; int cores = Environment.ProcessorCount;
        double appPct = (cpu - cpuAtMin).TotalSeconds / secs / cores * 100, recPct = work.Elapsed.TotalSeconds / secs / cores * 100;
        double rps = reads / secs, gps = (tracer.Fresh - freshAtMin) / secs;
        status = new { driving = Driving, readsPerSec = Math.Round(rps, 1), gameUpdatesPerSec = Math.Round(gps, 1), recorderCpuPct = Math.Round(recPct, 3), appCpuPct = Math.Round(appPct, 2), cores };
        if (view != null)
            try
            {
                Directory.CreateDirectory(Dir);
                var lines = File.Exists(LogFile) ? File.ReadAllLines(LogFile).TakeLast(3000).ToList() : new List<string>();
                lines.Add($"{DateTime.Now:yyyy-MM-dd HH:mm} {(Driving ? "driving" : "not driving")} reads/s {rps:0.0} game updates/s {gps:0.0} recorder CPU {recPct:0.000}% app CPU {appPct:0.00}% ({cores} cores) laps saved {Saved}");
                File.WriteAllLines(LogFile, lines);
            }
            catch (Exception) { }
        minStart = now; cpuAtMin = cpu; work.Reset(); reads = 0; freshAtMin = tracer.Fresh;
    }

    bool Open()
    {
        if (DateTime.UtcNow < nextOpen) return false;
        nextOpen = DateTime.UtcNow.AddSeconds(2);
        try { mmf = MemoryMappedFile.OpenExisting(cat.MapName, MemoryMappedFileRights.Read); }      // fails at once while the game is not running (cheap)
        catch (Exception) { Close(); return false; }
        var p = Process.GetProcessesByName("Le Mans Ultimate");                                 // the map exists: is the game really there (once; then only HasExited)
        game = p.FirstOrDefault(); foreach (var x in p.Skip(1)) x.Dispose();
        if (game == null) { Close(); return false; }
        try { acc = mmf.CreateViewAccessor(0, cat.MapSize, MemoryMappedFileAccess.Read); view = new AccessorView(acc); return true; }
        catch (Exception) { Close(); return false; }
    }
    DateTime nextOpen, nextCheck; Process game; bool aliveSlow = true;
    // the game still runs: its process handle (cheap); a game run as administrator refuses that: then by name every 2 s
    bool Alive()
    {
        try { return game != null && !game.HasExited; }
        catch (Exception)
        {
            if (DateTime.UtcNow >= nextCheck) { nextCheck = DateTime.UtcNow.AddSeconds(2); var p = Process.GetProcessesByName("Le Mans Ultimate"); aliveSlow = p.Length > 0; foreach (var x in p) x.Dispose(); }
            return aliveSlow;
        }
    }
    void Close() { WetNow = -1; try { acc?.Dispose(); } catch { } try { mmf?.Dispose(); } catch { } acc = null; mmf = null; view = null; scIdx = teIdx = -1; game?.Dispose(); game = null; }

    /// <summary>/api/laps: driving now, laps saved this run, the last lap, last minute's rates and CPU, laps on disk and their size.</summary>
    public object Info(double gameVersion = 0, int lapsSent = 0)
    {
        int files = 0; long bytes = 0;
        try { if (Directory.Exists(Dir)) foreach (var f in Directory.EnumerateFiles(Dir, "*.json.gz", SearchOption.AllDirectories)) { files++; bytes += new FileInfo(f).Length; } } catch (Exception) { }
        return new { driving = Driving, saved = Saved, last = LastLap, minute = status, files, mb = Math.Round(bytes / 1048576.0, 2), wetNow = Math.Round(WetNow, 3), dryMax = DryMax, gameVersion, lapsSent };   // B7 status line
    }
    /// <summary>/api/laps?live=1 (cheap, polled while you drive): driving now, and the session you are in: its start, lap folder (after the first lap), laps saved.</summary>
    public object Live() => new { driving = Driving, current = sessKey == null ? null : new { start = sessStart, folder = curFolder, laps = curLaps } };

    /// <summary>/api/laps?list=1: the recorded laps per session: [{ start (unix s, the session's start), laps, valid, track (folder name) }]. Files from the
    /// first test build (named by the time only) have no session: left out.</summary>
    public static object List()
    {
        var by = new Dictionary<string, (long Start, int Laps, int Valid, string Track)>();
        try
        {
            if (Directory.Exists(Dir))
                foreach (var f in Directory.EnumerateFiles(Dir, "*.json.gz", SearchOption.AllDirectories))
                {
                    var p = Path.GetFileName(f).Split('-', '.'); if (p.Length < 3 || !long.TryParse(p[0], out long st) || !long.TryParse(p[1], out _)) continue;
                    string track = Path.GetFileName(Path.GetDirectoryName(f)), k = track + "|" + st;
                    by.TryGetValue(k, out var e); by[k] = (st, e.Laps + 1, e.Valid + (p[2] == "x" ? 0 : 1), track);
                }
        }
        catch (Exception) { }
        return by.Values.OrderByDescending(e => e.Start).Select(e => new { start = e.Start, laps = e.Laps, valid = e.Valid, track = e.Track }).ToList();
    }

    // the lap files' headers (what / when / time / valid), read once per file (files never change)
    sealed record Head(string Track, string Car, string Cls, string Driver, long Start, long At, int Lap, double Time, bool Valid, bool Pit, double Length, double Wet);
    static readonly System.Collections.Concurrent.ConcurrentDictionary<string, Head> heads = new();
    static Head HeadOf(string f) => heads.GetOrAdd(f, p =>
    {
        try
        {
            using var fs = File.OpenRead(p); using var gz = new GZipStream(fs, CompressionMode.Decompress); using var doc = JsonDocument.Parse(gz);
            var r = doc.RootElement;
            string S(string k) => r.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : "";
            double N(string k) => r.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : -1;
            bool B(string k) => r.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.True;
            return new Head(S("track"), S("car"), S("cls"), S("driver"), (long)N("sessionStart"), (long)N("at"), (int)N("lap"), N("time"), B("valid"), B("pit"), N("length"), N("wet"));   // wet -1 = a lap from before B7 (taken as dry, owner 2026-12-16)
        }
        catch (Exception) { return null; }
    });
    // a folder / lap file name from a page: a plain name inside laps\ only
    static string FolderPath(string folder, bool others = false) => !string.IsNullOrEmpty(folder) && folder == Path.GetFileName(folder) && folder != ".." ? Path.Combine(others ? OthersDir : Dir, folder) : null;

    /// <summary>/api/laps?folder=(track__car)[&amp;session=(start)]: the laps in that folder (of that session only), in time order:
    /// [{ id (file name), start, at, lap, time, valid, pit, track, car, driver, length, wet (0..1, -1 = not known) }].</summary>
    public static object Laps(string folder, long session)
    {
        string dir = FolderPath(folder); if (dir == null || !Directory.Exists(dir)) return Array.Empty<object>();
        var list = new List<object>();
        foreach (var f in Directory.EnumerateFiles(dir, "*.json.gz").OrderBy(x => x, StringComparer.Ordinal))
        {
            var h = HeadOf(f); if (h == null || (session > 0 && h.Start != session)) continue;
            list.Add(new { id = Path.GetFileName(f), start = h.Start, at = h.At, lap = h.Lap, time = h.Time, valid = h.Valid, pit = h.Pit, track = h.Track, car = h.Car, driver = h.Driver, length = h.Length, wet = h.Wet });
        }
        return list;
    }

    /// <summary>V4.6 /api/laps?road=(folder): the real road of that folder's track (TrackRoad: the game's centre line + the widths seen in your latest 60 laps on
    /// that track, any car), { l, r, game } or null (no game centre line saved for the track yet). Kept until a lap is added.</summary>
    public static object Road(string folder)
    {
        string dir = FolderPath(folder); if (dir == null || !Directory.Exists(dir)) return null;
        var first = Directory.EnumerateFiles(dir, "*.json.gz").Select(HeadOf).FirstOrDefault(h => h != null); if (first == null) return null;
        string pre = Safe(first.Track + "__");
        var files = Directory.EnumerateDirectories(Dir).Where(d => Path.GetFileName(d).StartsWith(pre, StringComparison.Ordinal))
            .SelectMany(d => Directory.EnumerateFiles(d, "*.json.gz")).OrderByDescending(f => Path.GetFileName(f), StringComparer.Ordinal).Take(60).ToList();
        string key = first.Track + "|" + files.Count + "|" + files.FirstOrDefault();
        if (roads.TryGetValue(first.Track, out var c) && c.Key == key) return c.Road;
        double[][] centre = null;
        try
        {
            var saved = TrackStore.Load(first.Track); if (saved == null) return null;
            using var doc = JsonDocument.Parse(saved);
            if (doc.RootElement.GetProperty("source").GetString() != "game") return null;              // a learned outline is not the game's centre line
            centre = doc.RootElement.GetProperty("paths").EnumerateArray().Select(p => p.EnumerateArray().Where(q => q.ValueKind == JsonValueKind.Array)
                .Select(q => new[] { q[0].GetDouble(), q[1].GetDouble() }).ToArray()).OrderByDescending(p => p.Length).First();   // the longest path = the track (not the pit lane)
        }
        catch (Exception) { return null; }
        var laps = new List<TrackRoad.Lap>();
        foreach (var f in files)
        {
            try
            {
                using var fs = File.OpenRead(f); using var gz = new GZipStream(fs, CompressionMode.Decompress); using var doc = JsonDocument.Parse(gz);
                var ch = doc.RootElement.GetProperty("ch");
                int[] Get(string k) => ch.TryGetProperty(k, out var a) ? LapTracer.Undelta(a.EnumerateArray().Select(e => e.GetInt32()).ToArray()) : null;
                laps.Add(new TrackRoad.Lap(Get("x"), Get("z"), Get("lat"), Get("edge")));
            }
            catch (Exception) { }
        }
        var r = TrackRoad.Build(centre, laps); object o = r == null ? null : new { l = r.L, r = r.R, game = r.Game };
        roads[first.Track] = (key, o); return o;
    }
    static readonly System.Collections.Concurrent.ConcurrentDictionary<string, (string Key, object Road)> roads = new();

    /// <summary>/api/laps?folder=&amp;id=: one lap file as it is stored (channels as differences, LapTracer.Undelta), unzipped; null = none.</summary>
    public static string Lap(string folder, string id, bool others = false)
    {
        string dir = FolderPath(folder, others); if (dir == null || string.IsNullOrEmpty(id) || id != Path.GetFileName(id) || !id.EndsWith(".json.gz")) return null;
        string f = Path.Combine(dir, id); if (!File.Exists(f)) return null;
        try { using var fs = File.OpenRead(f); using var gz = new GZipStream(fs, CompressionMode.Decompress); using var r = new StreamReader(gz); return r.ReadToEnd(); }
        catch (Exception) { return null; }
    }

    /// <summary>V4.4: someone else's lap (a lap file, or a team-mate's lap from the server: from = "file" / "team"), checked and cleaned (LapFile.Clean), kept in
    /// laps-others\(track__car)\(at)-(hash)-(from).json.gz. The same lap twice = one file. Returns { folder, id, track, car, driver, time } or { error }.</summary>
    public static object Import(byte[] data, string from)
    {
        var (gz, info, err) = LapFile.Clean(data); if (gz == null) return new { error = err };
        string dir = Path.Combine(OthersDir, Safe(info.Track + "__" + info.Car)); Directory.CreateDirectory(dir);
        string hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(gz))[..12].ToLowerInvariant();
        var old = Directory.EnumerateFiles(dir, "*-" + hash + "-*.json.gz").FirstOrDefault();
        if (old == null && from is "team" or "online")                                        // a team-mate's / online driver's new fastest lap replaces their older one
            foreach (var t in Directory.EnumerateFiles(dir, "*-" + from + ".json.gz")) { var h = HeadOf(t); if (h != null && h.Driver == info.Driver && h.Car == info.Car) { try { File.Delete(t); } catch (IOException) { } } }
        string f = old ?? Path.Combine(dir, info.At + "-" + hash + "-" + (from is "team" or "online" ? from : "file") + ".json.gz");
        if (old == null) SafeFile.WriteAllBytes(f, gz);
        return new { folder = Path.GetFileName(dir), id = Path.GetFileName(f), track = info.Track, car = info.Car, driver = info.Driver, time = info.Time };
    }

    /// <summary>/api/laps?others=(track): the other drivers' laps on this track (any car): [{ folder, id, driver, car, time, at, src (file / team) }].</summary>
    public static object Others(string track)
    {
        var list = new List<object>();
        try
        {
            if (Directory.Exists(OthersDir))
                foreach (var f in Directory.EnumerateFiles(OthersDir, "*.json.gz", SearchOption.AllDirectories))
                {
                    var h = HeadOf(f); if (h == null || h.Track != track) continue;
                    list.Add(new { folder = Path.GetFileName(Path.GetDirectoryName(f)), id = Path.GetFileName(f), driver = h.Driver, car = h.Car, time = h.Time, at = h.At, length = h.Length,
                                   src = f.EndsWith("-team.json.gz") ? "team" : f.EndsWith("-online.json.gz") ? "online" : "file" });
                }
        }
        catch (Exception) { }
        return list;
    }

    /// <summary>V4.4: your fastest valid lap (not a pit lap) per track + car folder: what the team server gets (TeamClient).</summary>
    /// B7: per track + car folder AND game version (verOf: the session's start in unix s -> version, 0 = not known yet: skipped) your fastest lap that is valid,
    /// not a pit lap and dry (wettest moment at most DryMax; laps from before B7 have no wetness and count as dry). What goes online (TeamClient.SendLaps).
    public static List<(string Folder, string Id, double Ver, double Time)> Bests(Func<long, double> verOf)
    {
        var best = new Dictionary<(string, double), (string Id, double Time)>();
        var l = new List<(string, string, double, double)>();
        try
        {
            if (Directory.Exists(Dir))
                foreach (var d in Directory.EnumerateDirectories(Dir))
                {
                    best.Clear();
                    foreach (var f in Directory.EnumerateFiles(d, "*.json.gz"))
                    {
                        if (f.EndsWith("-x.json.gz")) continue;
                        var h = HeadOf(f); if (h == null || !h.Valid || h.Pit || !(h.Time > 10) || h.Wet > DryMax) continue;
                        double ver = verOf(h.Start > 0 ? h.Start : h.At / 1000); if (!(ver > 0)) continue;
                        if (!best.TryGetValue((d, ver), out var b) || h.Time < b.Time) best[(d, ver)] = (Path.GetFileName(f), h.Time);
                    }
                    foreach (var (k, b) in best) l.Add((Path.GetFileName(d), b.Id, k.Item2, b.Time));
                }
        }
        catch (Exception) { }
        return l;
    }
    public static byte[] Raw(string folder, string id) { string dir = FolderPath(folder); return dir == null || id != Path.GetFileName(id) ? null : File.ReadAllBytes(Path.Combine(dir, id)); }

    /// <summary>V4.4: one of your laps as a file to send to a friend (the lap file as it is), on the desktop. Returns its path, null = no such lap.</summary>
    public static string Export(string folder, string id)
    {
        string dir = FolderPath(folder); if (dir == null || string.IsNullOrEmpty(id) || id != Path.GetFileName(id) || !id.EndsWith(".json.gz")) return null;
        string f = Path.Combine(dir, id); var h = HeadOf(f); if (h == null) return null;
        string t = TimeSpan.FromSeconds(h.Time).ToString(@"m\.ss\.fff");
        string name = Safe($"{h.Track} {h.Car} {h.Driver} {t}").Trim('-') + ".lmulap";
        string to = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), name);
        File.Copy(f, to, true); return to;
    }

    /// <summary>The test package: every lap file + the log + this app's version, zipped onto the desktop. Returns the zip's path.</summary>
    public static string Package(string version)
    {
        Directory.CreateDirectory(Dir);
        File.WriteAllText(Path.Combine(Dir, "about.txt"), $"My LMU Hub {version}\r\nmade {DateTime.Now:yyyy-MM-dd HH:mm}\r\n{Environment.ProcessorCount} cores, {Environment.OSVersion}\r\n");
        string desk = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        string zip = Path.Combine(desk, $"MyLMUHub-laps-{DateTime.Now:yyyyMMdd-HHmm}.zip");
        if (File.Exists(zip)) File.Delete(zip);
        ZipFile.CreateFromDirectory(Dir, zip, CompressionLevel.Optimal, false);
        return zip;
    }

    public void Dispose() => cts.Cancel();
}
