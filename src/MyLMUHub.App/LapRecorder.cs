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
    static string LogFile => Path.Combine(Dir, "recorder-log.txt");
    static readonly JsonSerializerOptions Opt = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    readonly Catalog cat; readonly CancellationTokenSource cts = new(); readonly LapTracer tracer = new();
    MemoryMappedFile mmf; MemoryMappedViewAccessor acc; MemView view;
    int scIdx = -1, teIdx = -1; string sessKey; long sessStart;
    // the minute's numbers for the log and the settings page
    readonly Stopwatch work = new(); long reads, freshAtMin; DateTime minStart = DateTime.UtcNow; TimeSpan cpuAtMin = Process.GetCurrentProcess().TotalProcessorTime;
    volatile object status = new { driving = false };
    public bool Driving { get; private set; }
    public int Saved { get; private set; }
    public object LastLap { get; private set; }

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
            if (!on) { Driving = false; tracer.Reset(); }
            work.Stop();
            Minute();
            // driving: every 33 ms (on a schedule, so the rate holds); else once a second (no game, menus, spectating: next to nothing)
            var now = DateTime.UtcNow; next = on ? (next.AddMilliseconds(33) < now ? now : next.AddMilliseconds(33)) : now.AddSeconds(1);
            if (cts.Token.WaitHandle.WaitOne(next - now > TimeSpan.Zero ? next - now : TimeSpan.Zero)) break;
        }
        Close();
    }


    bool Tick()
    {
        if (view == null && !Open()) return false;
        if (!Alive()) { Close(); return false; }                        // see LiveSource: a held map outlives the game
        var v = view; reads++;
        var se = cat.Session; var vs = cat.VehScoring; var te = cat.Telem;
        int n = (int)v.Num(se["mNumVehicles"], se.Base + se["mNumVehicles"].Offset);
        if (n <= 0 || n > cat.MaxVehicles) return false;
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
        if (key != sessKey) { sessKey = key; sessStart = DateTimeOffset.UtcNow.ToUnixTimeSeconds() - (long)Math.Max(0, et); tracer.Reset(); }   // when the session began (wall clock)
        var s = new TraceSample
        {
            Et = T(v, "mElapsedTime", teIdx), LapStart = T(v, "mLapStartET", teIdx), Lap = (int)T(v, "mLapNumber", teIdx),
            X = T(v, "mPos.x", teIdx), Z = T(v, "mPos.z", teIdx),
            Speed = Math.Sqrt(Sq(T(v, "mLocalVel.x", teIdx)) + Sq(T(v, "mLocalVel.y", teIdx)) + Sq(T(v, "mLocalVel.z", teIdx))),
            Thr = T(v, "mUnfilteredThrottle", teIdx), Brk = T(v, "mUnfilteredBrake", teIdx), Steer = T(v, "mUnfilteredSteering", teIdx),
            Gear = (int)T(v, "mGear", teIdx), Rpm = T(v, "mEngineRPM", teIdx),
            Invalid = T(v, "mLapInvalidated", teIdx) != 0, InPits = v.Num(vs["mInPits"], sc + vs["mInPits"].Offset) != 0,
        };
        var lap = tracer.Add(s, v.Num(se["mLapDist"], se.Base + se["mLapDist"].Offset));
        if (lap != null)
        {
            string car = v.Str(te["mVehicleModel"], Te(teIdx, "mVehicleModel")).Trim(); if (car.Length == 0) car = v.Str(vs["mVehicleName"], sc + vs["mVehicleName"].Offset).Trim();
            Save(lap, track, car, v.Str(vs["mVehicleClass"], sc + vs["mVehicleClass"].Offset).Trim(), v.Str(vs["mDriverName"], sc + vs["mDriverName"].Offset).Trim(), sid);
        }
        return true;
    }

    static double Sq(double a) => a * a;
    long Te(int i, string f) => cat.Telem.Base + (long)i * cat.Telem.Stride + cat.Telem[f].Offset;
    double T(MemView v, string f, int i) => v.Num(cat.Telem[f], Te(i, f));

    /// <summary>A lap file: what, where, when, and the channels stored as differences (LapTracer.Delta), gzip.</summary>
    void Save(TraceLap l, string track, string car, string cls, string driver, int session)
    {
        try
        {
            string dir = Path.Combine(Dir, Safe(track + "__" + car)); Directory.CreateDirectory(dir);
            long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var o = new
            {
                v = 1, track, car, cls, driver, session, sessionStart = sessStart, at = now, lap = l.Lap, time = l.Time, valid = l.Valid, pit = l.Pit, step = l.Step, length = l.Length, n = l.Count,
                ch = new { t = LapTracer.Delta(l.T), x = LapTracer.Delta(l.X), z = LapTracer.Delta(l.Z), v = LapTracer.Delta(l.V), thr = LapTracer.Delta(l.Thr), brk = LapTracer.Delta(l.Brk),
                           str = LapTracer.Delta(l.Str), gear = LapTracer.Delta(l.Gear), rpm = LapTracer.Delta(l.Rpm) },
            };
            string f = Path.Combine(dir, now + ".json.gz");
            using (var fs = File.Create(f)) using (var gz = new GZipStream(fs, CompressionLevel.Optimal)) JsonSerializer.Serialize(gz, o, Opt);
            Saved++;
            LastLap = new { track, car, lap = l.Lap, time = l.Time, valid = l.Valid, pit = l.Pit, points = l.Count, kb = Math.Round(new FileInfo(f).Length / 1024.0, 1) };
        }
        catch (Exception) { }
    }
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
    void Close() { try { acc?.Dispose(); } catch { } try { mmf?.Dispose(); } catch { } acc = null; mmf = null; view = null; scIdx = teIdx = -1; game?.Dispose(); game = null; }

    /// <summary>/api/laps: driving now, laps saved this run, the last lap, last minute's rates and CPU, laps on disk and their size.</summary>
    public object Info()
    {
        int files = 0; long bytes = 0;
        try { if (Directory.Exists(Dir)) foreach (var f in Directory.EnumerateFiles(Dir, "*.json.gz", SearchOption.AllDirectories)) { files++; bytes += new FileInfo(f).Length; } } catch (Exception) { }
        return new { driving = Driving, saved = Saved, last = LastLap, minute = status, files, mb = Math.Round(bytes / 1048576.0, 2) };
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
