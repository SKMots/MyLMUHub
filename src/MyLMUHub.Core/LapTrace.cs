namespace MyLMUHub.Core;

/// <summary>One reading of your car for the lap recorder (V4): the game's telemetry clock, lap, position, speed and inputs.</summary>
public struct TraceSample
{
    public double Et, LapStart, X, Z, Speed, Thr, Brk, Steer, Rpm, Lat, Edge;   // Et / LapStart: telemetry clock (s); Speed m/s; Thr / Brk 0..1; Steer -1..1; Lat / Edge m (the game's mPathLateral / mTrackEdge, V4.6)
    public int Lap, Gear;
    public bool Invalid, InPits;
}

/// <summary>A recorded lap: every channel at the same distances (Step metres apart, from the line), whole numbers.
/// T ms into the lap, X / Z decimetres, V 0.1 km/h, Thr / Brk / Str 0.1 % (steering -1000..1000), Gear, Rpm, Lat / Edge decimetres (the game's side distance and track edge).</summary>
public sealed class TraceLap
{
    public int Lap { get; set; }
    public double Time { get; set; }
    public bool Valid { get; set; }
    public bool Pit { get; set; }
    public double Step { get; set; }
    public double Length { get; set; }
    public int[] T { get; set; }
    public int[] X { get; set; }
    public int[] Z { get; set; }
    public int[] V { get; set; }
    public int[] Thr { get; set; }
    public int[] Brk { get; set; }
    public int[] Str { get; set; }
    public int[] Gear { get; set; }
    public int[] Rpm { get; set; }
    public int[] Lat { get; set; }
    public int[] Edge { get; set; }
    public int Count => T?.Length ?? 0;
}

/// <summary>Builds laps from readings (about 30 a second). The distance is the speed added up over time, scaled to the track length at the end of the
/// lap, then every channel is read off every Step metres, so two laps line up by distance. Only a lap driven from line to line without a break is kept
/// (a reading every second at least; not out of the garage); a lap that touched the pits is kept but marked Pit; Valid = the game did not
/// invalidate it (LapRecorder also marks a lap the game gave no time: Counted).</summary>
public sealed class LapTracer
{
    public const double Step = 2.0;
    readonly List<double> d = new(), t = new(), x = new(), z = new(), v = new(), thr = new(), brk = new(), str = new(), rpm = new(), lat = new(), edge = new();
    readonly List<int> gear = new();
    int lap = int.MinValue; double lapStart, prevEt = -1, prevSpeed, dist; bool whole, invalid, pit;

    /// <summary>Readings where the game's clock moved on (the game's own update rate shows in how often that happens).</summary>
    public long Fresh { get; private set; }
    /// <summary>Why the lap that just ended was not kept (null = kept, or no lap ended): the app writes it to its recorder log (a diagnostic for "it does not save my laps").</summary>
    public string Why { get; set; }

    /// <summary>Call with every reading; trackLength = the session's lap length (m). A finished lap, else null.</summary>
    public TraceLap Add(in TraceSample s, double trackLength)
    {
        if (s.Et == prevEt) return null;                                                     // the game has not moved on since the last reading
        Fresh++;
        TraceLap done = null;
        if (s.LapStart < 0) { Reset(); return null; }                                         // in the garage
        if (s.Lap != lap)
        {
            if (lap != int.MinValue) Why = !whole ? "lap " + lap + " not whole (joined part way round, or a gap in the game's data)" : s.Lap != lap + 1 ? "lap number jumped " + lap + " to " + s.Lap : !(s.LapStart > lapStart) ? FormattableString.Invariant($"lap {lap}: the game's lap start did not move on (lap start {lapStart:0.000} -> {s.LapStart:0.000}, clock {prevEt:0.000} -> {s.Et:0.000})") : s.Et - prevEt > 1.0 ? "lap " + lap + ": a gap of " + Math.Round(s.Et - prevEt, 1) + " s at the line" : null;
            if (lap != int.MinValue && whole && s.Lap == lap + 1 && s.LapStart > lapStart && s.Et - prevEt <= 1.0)
            {
                bool cut = CutAtLine(s.LapStart - lapStart);
                double atLine = dist + (prevSpeed + s.Speed) / 2 * (s.LapStart - prevEt);            // the last point: at the line itself (the time = the lap time)
                if (!cut && atLine > d[^1]) { d.Add(atLine); t.Add(s.LapStart - lapStart); Put(s); }
                done = Finish(s.LapStart - lapStart, trackLength); if (done == null) Why = "lap " + lap + ": " + finishWhy;
            }
            Start(s);
        }
        else if (prevEt < 0 || s.Et - prevEt > 1.0 || s.Et < prevEt) whole = false;          // a gap (paused, alt-tabbed, rewound): this lap does not line up
        else dist += (prevSpeed + s.Speed) / 2 * (s.Et - prevEt);
        prevEt = s.Et; prevSpeed = s.Speed;
        if (s.Invalid) invalid = true; if (s.InPits) pit = true;
        if (d.Count == 0 || dist > d[^1])                                                      // only forwards (standing still adds nothing)
        {
            d.Add(dist); t.Add(s.Et - lapStart); Put(s);
        }
        return done;
    }
    // the game can give the old lap number for a reading or so after the line: those readings are not this lap's, the first of them becomes the point at the line
    bool CutAtLine(double time)
    {
        int i = t.FindIndex(v => v >= time); if (i < 0) return false;
        if (i > 0) d[i] = d[i - 1] + (d[i] - d[i - 1]) * (time - t[i - 1]) / (t[i] - t[i - 1]);
        t[i] = time; int n = i + 1, k = t.Count - n;
        foreach (var c in new[] { d, t, x, z, v, thr, brk, str, rpm, lat, edge }) c.RemoveRange(n, k);
        gear.RemoveRange(n, k); return true;
    }

    /// <summary>Did the game count this lap? Its own time for your last lap (mLastLapTime) becomes this lap's time a moment after the line; a lap it does not count never gets
    /// one. waited = seconds on the game's clock since the line. null = not known yet.
    /// shortcut: an uncounted lap within 0.01 s of the lap before still counts, needs a lap counter check if that ever shows up.</summary>
    public static bool? Counted(double time, double last, double waited) => Math.Abs(last - time) <= 0.01 ? true : waited >= 2 ? false : null;

    void Put(in TraceSample s) { x.Add(s.X); z.Add(s.Z); v.Add(s.Speed * 3.6); thr.Add(s.Thr); brk.Add(s.Brk); str.Add(s.Steer); rpm.Add(s.Rpm); gear.Add(s.Gear); lat.Add(s.Lat); edge.Add(s.Edge); }

    public void Reset() { lap = int.MinValue; prevEt = -1; Clear(); }
    void Clear() { d.Clear(); t.Clear(); x.Clear(); z.Clear(); v.Clear(); thr.Clear(); brk.Clear(); str.Clear(); rpm.Clear(); gear.Clear(); lat.Clear(); edge.Clear(); dist = 0; invalid = pit = false; }

    void Start(in TraceSample s)
    {
        Clear(); lap = s.Lap; lapStart = s.LapStart;
        whole = s.Et - s.LapStart < 0.5;                                                     // seen from the line (not joined half way round)
    }

    string finishWhy;
    TraceLap Finish(double time, double length)
    {
        if (d.Count < 20 || !(d[^1] > 100)) { finishWhy = "only " + d.Count + " points, " + Math.Round(d.Count > 0 ? d[^1] : 0) + " m"; return null; }
        if (length > 0 && d[^1] / length < 0.85) { finishWhy = "only " + Math.Round(d[^1]) + " m of a " + Math.Round(length) + " m track"; return null; }                                // much shorter than the track: not a whole lap (a tester's 2.5 km "lap" of 3.9 km)
        double scale = length > 0 && d[^1] / length is > 0.85 and < 1.15 ? length / d[^1] : 1;   // the added-up distance is a little off: stretch to the track
        double L = d[^1] * scale; int n = (int)(L / Step + 1e-6) + 1;
        var o = new TraceLap { Lap = lap, Time = Math.Round(time, 3), Valid = !invalid, Pit = pit, Step = Step, Length = Math.Round(L, 1),
            T = new int[n], X = new int[n], Z = new int[n], V = new int[n], Thr = new int[n], Brk = new int[n], Str = new int[n], Gear = new int[n], Rpm = new int[n], Lat = new int[n], Edge = new int[n] };
        int j = 0;
        for (int i = 0; i < n; i++)
        {
            double at = i * Step / scale;
            while (j < d.Count - 2 && d[j + 1] < at) j++;
            double f = d[j + 1] > d[j] ? Math.Clamp((at - d[j]) / (d[j + 1] - d[j]), 0, 1) : 0;
            double M(List<double> c) => c[j] + (c[j + 1] - c[j]) * f;
            o.T[i] = (int)Math.Round(M(t) * 1000); o.X[i] = (int)Math.Round(M(x) * 10); o.Z[i] = (int)Math.Round(M(z) * 10); o.V[i] = (int)Math.Round(M(v) * 10);
            o.Thr[i] = (int)Math.Round(M(thr) * 1000); o.Brk[i] = (int)Math.Round(M(brk) * 1000); o.Str[i] = (int)Math.Round(M(str) * 1000);
            o.Rpm[i] = (int)Math.Round(M(rpm)); o.Lat[i] = (int)Math.Round(M(lat) * 10); o.Edge[i] = (int)Math.Round(M(edge) * 10); o.Gear[i] = f < 0.5 ? gear[j] : gear[j + 1];
        }
        return o;
    }

    /// <summary>For storing: each value minus the one before (small numbers pack much smaller). Decode = running sum.</summary>
    public static int[] Delta(int[] a) { var r = new int[a.Length]; for (int i = 0; i < a.Length; i++) r[i] = i == 0 ? a[0] : a[i] - a[i - 1]; return r; }
    public static int[] Undelta(int[] a) { var r = new int[a.Length]; for (int i = 0; i < a.Length; i++) r[i] = i == 0 ? a[0] : r[i - 1] + a[i]; return r; }
}
