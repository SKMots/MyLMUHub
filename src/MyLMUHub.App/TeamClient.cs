using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using MyLMUHub.Core;

namespace MyLMUHub.App;

/// <summary>The Team page's side of the online service (/api/v2 teams, REDESIGN-PLAN 9 step B5; replaced the v1 team server + team.json). The hub's Team page
/// asks for an action by name (/api/team?op=..., DashServer: only on this PC, only with the page's own header); this class makes the matching request through
/// OnlineClient (the same server and device key as the login: offline = no call). Race results are built here from the game's results file (the same
/// reading as the Review tab), so what is sent is only the numbers and names the server accepts.</summary>
public sealed class TeamClient
{
    readonly PaceService pace;
    readonly OnlineClient online;
    static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    public TeamClient(PaceService pace, OnlineClient online)
    {
        this.pace = pace; this.online = online;
        // the team races in your result files, sent by themselves: 20 s after the start, every 10 minutes, and right after you make or join a team
        timer = new Timer(_ => Sync(), null, TimeSpan.FromSeconds(20), TimeSpan.FromMinutes(10));
    }
    readonly Timer timer;
    readonly HashSet<string> fetchedLaps = new();                                         // team-mates' laps fetched this run (lap id | time)
    void Sync() { if (online.IsOnline) { _ = Suggest(true); _ = SendLaps(); } }

    /// <summary>B7: your fastest valid dry lap per track + car + game version goes online, once per new best (the server keeps one per track + car + version and
    /// tells which is faster). The version comes from your results files (LapFile.VersionAt); only the newest two versions are sent, so a first upload stays
    /// small (~100 laps x ~20 KB). Sent cleaned, without your in-game name or the session's start (the lap's own date and time stay: owner 2026-12-16).
    /// The server takes 60 an hour: the rest goes in the next rounds (every 10 minutes).</summary>
    int sendingLaps;
    async Task SendLaps()
    {
        if (Interlocked.Exchange(ref sendingLaps, 1) == 1) return;
        try
        {
            var vers = (pace?.Sessions() ?? new List<PaceSession>()).Where(s => s.Version > 0).Select(s => (s.Time, s.Version)).ToList();
            var newest = vers.Select(v => v.Version).Distinct().OrderByDescending(v => v).Take(2).ToHashSet();
            foreach (var b in LapRecorder.Bests(t => LapFile.VersionAt(t, vers)).Where(b => newest.Contains(b.Ver)).OrderByDescending(b => b.Ver))
            {
                string k = "v2|" + b.Folder + "|" + b.Ver;   // "v2": the server refused every lap until its speed check was fixed (2026-12-17): all bests go once more if (online.SentLap(k) == b.Id) continue;
                byte[] raw; try { raw = LapRecorder.Raw(b.Folder, b.Id); } catch (IOException) { continue; }
                var (gz, _, _) = LapFile.Clean(raw, b.Ver, ""); if (gz == null || gz.Length > 160 * 1024) continue;
                var (c, body) = await Call(HttpMethod.Post, "/api/v2/me/laps", new { lap = Convert.ToBase64String(gz) });
                if (c == 200) { online.MarkSent(k, b.Id); LapsSent++; continue; }
                if (c == 400) { online.MarkSent(k, b.Id); RefusedLog(b.Folder, body); continue; }                             // refused for good (an odd lap): not again
                return;                                                                           // too many this hour / storage full / server short of space / offline: next round
            }
        }
        catch (Exception) { }
        finally { Volatile.Write(ref sendingLaps, 0); }
    }
    /// <summary>A lap the server refused for good goes to laps\upload-log.txt (it used to vanish without a trace).</summary>
    static void RefusedLog(string folder, string body)
    { try { File.AppendAllText(Path.Combine(LapRecorder.Dir, "upload-log.txt"), DateTime.Now.ToString("yyyy-MM-dd HH:mm") + " refused " + folder + ": " + (body is { Length: > 200 } ? body[..200] : body) + "\n"); } catch (Exception) { } }
    /// <summary>Laps sent since the app started (the Settings status line).</summary>
    public static int LapsSent;
    Task<(int Code, string Body)> Call(HttpMethod m, string path, object body = null) => online.Call(m, path, body);

    static JsonNode Parse(string body) { try { return JsonNode.Parse(body); } catch (Exception) { return null; } }
    static string S(JsonNode n, string k) => n?[k] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;
    static double D(JsonNode n, string k) => n?[k] is JsonValue v && v.TryGetValue<double>(out var d) && double.IsFinite(d) ? d : 0;
    static long L(JsonNode n, string k) => n?[k] is JsonValue v && v.TryGetValue<long>(out var l) ? l : n?[k] is JsonValue v2 && v2.TryGetValue<double>(out var d) ? (long)d : -1;
    static bool? B(JsonNode n, string k) => n?[k] is JsonValue v && v.TryGetValue<bool>(out var b) ? b : null;

    /// <summary>v2 gives "manager" + "label" (driver | engineer | none); the pages read one roles list: ["manager", "driver"].</summary>
    static void AddRoles(JsonNode list)
    {
        foreach (var x in list as JsonArray ?? new JsonArray())
            if (x is JsonObject o)
            {
                var r = new JsonArray(); if (B(o, "manager") == true) r.Add("manager");
                foreach (var w in (S(o, "label") ?? "").Split(',')) if (w is "driver" or "engineer") r.Add(w);        // the label can hold both: "driver,engineer"
                o["roles"] = r;
            }
    }

    /// <summary>One action of the Team page. body = the page's JSON (small). -> (HTTP code, JSON for the page)</summary>
    public async Task<(int, string)> Do(string op, string body)
    {
        var b = Parse(string.IsNullOrEmpty(body) ? "{}" : body) ?? new JsonObject();
        long team = L(b, "team"), user = L(b, "user"), id = L(b, "id");
        string T = "/api/v2/teams/" + team;
        switch (op)
        {
            case "status":
            {
                if (!online.IsOnline) return (200, JsonSerializer.Serialize(new { connected = false, member = false, liveShare = online.LiveShare }));
                var (c, r) = await Call(HttpMethod.Get, "/api/v2/teams");
                var teams = c == 200 ? Parse(r) as JsonArray : null; AddRoles(teams);
                return (200, JsonSerializer.Serialize(new { connected = true, reachable = teams != null, member = teams != null, me = new { teams }, liveShare = online.LiveShare, sharePace = online.SharePace }));
            }
            case "create": { var r = await Call(HttpMethod.Post, "/api/v2/teams", new { name = S(b, "name") }); if (r.Code == 200) Sync(); return r; }
            case "joinLook":
            case "join":
            {
                var code = OnlineLogin.LinkCode(S(b, "link")); if (code == null) return (400, "{\"error\":\"that is not a team link\"}");
                var r = await Call(op == "join" ? HttpMethod.Post : HttpMethod.Get, "/api/v2/join/" + code);
                if (op == "join" && r.Code == 200) Sync();
                return r;
            }
            // one team: its members (with roles), join mode, link on/off, and for managers the join asks
            case "team":
            {
                if (team <= 0) return (400, "{}");
                var (c, r) = await Call(HttpMethod.Get, T); if (c != 200) return (c, r);
                var t = Parse(r); AddRoles(t?["members"]); return (200, t?.ToJsonString() ?? "{}");
            }
            case "members":                                                                    // the Strategy page: the members only
            {
                var (c, r) = team > 0 ? await Do("team", body) : (400, "{}");
                return c == 200 ? (200, Parse(r)?["members"]?.ToJsonString() ?? "[]") : (c, r);
            }
            case "renameTeam": return team > 0 ? await Call(HttpMethod.Post, T + "/name", new { name = S(b, "name") }) : (400, "{}");
            case "joinMode": return team > 0 ? await Call(HttpMethod.Post, T + "/join-mode", new { join = S(b, "join") }) : (400, "{}");
            case "link": return team > 0 ? await Call(HttpMethod.Post, T + "/link") : (400, "{}");
            case "linkOff": return team > 0 ? await Call(HttpMethod.Delete, T + "/link") : (400, "{}");
            case "answer": return team > 0 && user > 0 ? await Call(HttpMethod.Post, T + $"/asks/{user}/" + (B(b, "accept") == true ? "accept" : "decline")) : (400, "{}");
            case "member":                                                                     // manager on/off (managers) and the Driver / Engineer label
            {
                if (team <= 0 || user <= 0) return (400, "{}");
                string label = S(b, "label"); bool? mgr = B(b, "manager");
                return await Call(HttpMethod.Post, T + "/members/" + user, new { manager = mgr, label });
            }
            case "owner": return team > 0 && user > 0 ? await Call(HttpMethod.Post, T + "/owner", new { user }) : (400, "{}");   // hand the team over (the owner only)
            case "remove": return team > 0 && user > 0 ? await Call(HttpMethod.Delete, T + "/members/" + user) : (400, "{}");   // leave (yourself) or remove (a manager)
            // the team logo (managers set / remove it; the server keeps a PNG rebuilt from its pixels only); "logo" = the picture for the page (base64, PNG only)
            case "setLogo": return team > 0 ? await Call(HttpMethod.Post, T + "/logo", new { png = S(b, "png") }) : (400, "{}");
            case "removeLogo": return team > 0 ? await Call(HttpMethod.Delete, T + "/logo") : (400, "{}");
            case "logo":
            {
                var bytes = team > 0 ? await online.Bytes(T + "/logo", 300_000) : null;
                bool png = bytes != null && bytes.Length > 8 && bytes[0] == 137 && bytes[1] == 80 && bytes[2] == 78 && bytes[3] == 71;   // a PNG, nothing else goes to the page
                return png ? (200, JsonSerializer.Serialize(new { png = Convert.ToBase64String(bytes) })) : (404, "{}");
            }
            case "results": return team > 0 ? await Call(HttpMethod.Get, T + "/results") : (400, "{}");
            case "result": return team > 0 && id > 0 ? await Call(HttpMethod.Get, T + "/results/" + id) : (400, "{}");
            case "deleteResult": return team > 0 && id > 0 ? await Call(HttpMethod.Delete, T + "/results/" + id) : (400, "{}");
            case "send":
            {
                if (team <= 0) return (400, "{}");
                var res = BuildResult(pace?.RaceSummary(S(b, "file"))); if (res == null) return (404, "{\"error\":\"no race with your car in that file\"}");
                return await Call(HttpMethod.Post, T + "/results", res);
            }
            case "suggest": return (200, JsonSerializer.Serialize(await Suggest(false), Web));
            // team pace: v2 gives one sheet per member [{user, name, me, rows}]; the pages read one row per track + car with its member on it
            case "pace":
            {
                var (c, r) = team > 0 ? await Call(HttpMethod.Get, T + "/pace") : (400, "{}"); if (c != 200) return (c, r);
                var flat = new JsonArray();
                foreach (var sh in Parse(r) as JsonArray ?? new JsonArray())
                    foreach (var row in sh?["rows"] as JsonArray ?? new JsonArray())
                        if (row is JsonObject o) { var x = (JsonObject)o.DeepClone(); x["user"] = L(sh, "user"); x["name"] = S(sh, "name"); x["me"] = B(sh, "me") == true; flat.Add(x); }
                return (200, flat.ToJsonString());
            }
            // my race pace sheet (per track + car from my result files): ONE sheet for all my teams; "share" (Settings > Online) = my teams see it
            case "sharePace":
            {
                if (b["rows"] is not JsonArray rows || rows.Count > 400) return (400, "{}");
                return await Call(HttpMethod.Post, "/api/v2/me/pace", new { share = online.SharePace, rows = rows.Select(r => new
                {
                    track = S(r, "track"), car = S(r, "car"), cls = S(r, "cls") ?? "", best = D(r, "best"), optimal = D(r, "optimal"), pace = D(r, "pace"), sd = D(r, "sd"),
                    clean = (int)Math.Max(0, L(r, "clean")), laps = (int)Math.Max(0, L(r, "laps")), last = L(r, "last"),
                    refPace = D(r, "refPace"), refHot = D(r, "refHot")
                }).ToArray() });
            }
            case "live": return online.IsOnline ? await Call(HttpMethod.Get, "/api/v2/live") : (200, "[]");          // team-mates driving now: summaries (B9)
            case "liveOne": return online.IsOnline && user > 0 ? await Call(HttpMethod.Get, "/api/v2/live/" + user) : (404, "{}");   // watching one: full data, switches their app to 2 s
            case "teamLaps":                                                                    // B7: the lap viewer opens a track: team-mates' fastest laps there, fetched into laps-others
            {
                string track = S(b, "track"); if (string.IsNullOrEmpty(track) || !online.IsOnline) return (200, "{\"got\":0}");
                var (mc, mb) = await Call(HttpMethod.Get, "/api/v2/teams"); if (mc != 200) return (200, "{\"got\":0}");
                int got = 0;
                foreach (var t in Parse(mb) as JsonArray ?? new JsonArray())
                {
                    var (lc, lb) = await Call(HttpMethod.Get, $"/api/v2/teams/{L(t, "id")}/laps?track={Uri.EscapeDataString(track)}"); if (lc != 200) continue;
                    foreach (var e in Parse(lb) as JsonArray ?? new JsonArray())
                    {
                        if (B(e, "me") == true) continue;
                        string k = L(e, "id") + "|" + D(e, "time"); lock (fetchedLaps) if (!fetchedLaps.Add(k)) continue;       // the same lap in two teams / asked again: once
                        var gz = await online.Bytes($"/api/v2/laps/{L(e, "id")}/file", 300_000);
                        var named = gz == null ? null : LapFile.Clean(gz, 0, S(e, "name") ?? "").Gz;    // the file has no name: the team-mate's display name goes in
                        if (named == null) { lock (fetchedLaps) fetchedLaps.Remove(k); continue; }
                        try { LapRecorder.Import(named, "team"); got++; } catch (Exception) { }
                    }
                }
                return (200, "{\"got\":" + got + "}");
            }
            case "liveShare":
            {
                var v = S(b, "value"); if (v is "events" or "all" or "off") { online.LiveShare = v; if (v == "off") StopLive(); }
                return (200, JsonSerializer.Serialize(new { value = online.LiveShare }));
            }
            case "preview": { var res = BuildResult(pace?.RaceSummary(S(b, "file"))); return res == null ? (404, "{}") : (200, JsonSerializer.Serialize(res, Web)); }
            default: return (404, "{\"error\":\"unknown action\"}");
        }
    }

    /// <summary>A race of your car (results file) as the team server takes it: track, when, length, the car's result, each driver's laps / best / average of
    /// clean laps, the stints. Key = SHA-256 of the race (track, layout, start), the car and the day: a team-mate sending the same race from their own file
    /// gives the same key (counted once).</summary>
    public static object BuildResult(PaceService.RaceSum d, string keyAs = null)
    {
        if (d == null) return null;
        var laps = d.Laps;
        double Avg(IEnumerable<double> ts) { var l = ts.ToList(); if (l.Count == 0) return 0; var med = l.OrderBy(x => x).ElementAt(l.Count / 2); var ok = l.Where(x => x <= med * 1.07).ToList(); return ok.Count == 0 ? 0 : Math.Round(ok.Average(), 3); }
        var clean = laps.Where(l => !l.Pit && l.T > 0 && l.N > 1).ToList();
        var drivers = laps.Select(l => l.Driver).Where(n => n.Length > 0).Distinct().Take(8).Select(n => new
        {
            name = n, laps = laps.Count(l => l.Driver == n),
            best = clean.Where(l => l.Driver == n).Select(l => l.T).DefaultIfEmpty(0).Min(), avg = Avg(clean.Where(l => l.Driver == n).Select(l => l.T))
        }).ToArray();
        // stints: split after each pit lap (the in-lap)
        var stints = new List<object>(); var cur = new List<PaceService.RaceLap>();
        void Flush() { if (cur.Count == 0) return; var c = cur.Where(l => !l.Pit && l.T > 0).Select(l => l.T).ToList(); stints.Add(new { driver = cur.GroupBy(l => l.Driver).OrderByDescending(g => g.Count()).First().Key, laps = cur.Count, avg = Avg(c), best = c.DefaultIfEmpty(0).Min() }); cur = new List<PaceService.RaceLap>(); }
        // a stint also ends where the driver changes (a file without its pit laps marked: two drivers are two stints)
        for (int i = 0; i < laps.Count; i++) { var l = laps[i]; cur.Add(l); bool swap = i + 1 < laps.Count && l.Driver.Length > 0 && laps[i + 1].Driver.Length > 0 && laps[i + 1].Driver != l.Driver; if ((l.Pit && cur.Count > 1) || swap) Flush(); }
        Flush();
        var rkey = keyAs ?? RaceId(d);
        // every lap (the team race review, like the Review tab): [lap, time, pit, driver index, VE used, VE left, tyre left %, race clock] + tyre left per wheel; -1 = not known
        var names = drivers.Select(x => x.name).ToList();
        static double R3(double v) => double.IsFinite(v) && v >= 0 ? Math.Round(v, 3) : -1;
        var lapRows = laps.Take(2000).Select(l =>
        {
            var row = new List<double> { l.N, l.T > 0 && l.T <= 7200 ? Math.Round(l.T, 3) : -1, l.Pit ? 1 : 0, names.IndexOf(l.Driver), l.Ve > 0 && l.Ve <= 100 ? R3(l.Ve) : -1,
                l.VeLeft >= 0 && l.VeLeft <= 100 ? R3(l.VeLeft) : -1, l.Wear >= 0 && l.Wear <= 100 ? R3(l.Wear) : -1, l.Et >= 0 && l.Et <= 1_000_000 ? R3(l.Et) : -1 };
            if (l.Wheels is { Length: 4 } w && w.All(x => x >= 0 && x <= 1)) row.AddRange(w.Select(x => Math.Round(x, 3)));
            return row.ToArray();
        }).ToArray();
        return new
        {
            key = rkey, track = Clip(d.Track, 80), date = d.Time, length = d.Length > 0 ? d.Length : laps.Count, lengthKind = d.Length > 0 ? "time" : "laps",
            car = Clip(d.CarType, 80), cls = Clip(d.Cls, 30), entry = Clip(d.Vehicle, 80), teamName = Clip(d.TeamName, 80), pos = Math.Clamp(d.Pos, 0, 200), classPos = Math.Clamp(d.ClassPos, 0, 200),
            cars = Math.Clamp(d.Cars, 0, 200), classCars = Math.Clamp(d.ClassCars, 0, 200), laps = laps.Count, best = d.Best > 0 ? Math.Round(d.Best, 3) : 0,
            finish = Clip(d.Finish, 30), finishTime = d.FinishTime > 0 && d.FinishTime <= 7 * 86400 ? Math.Round(d.FinishTime, 3) : 0, lapRows, drivers = drivers.Select(x => new { name = Clip(x.name, 60), x.laps, best = Math.Round(x.best, 3), x.avg }).ToArray(), stints = stints.Take(60).ToArray()
        };
    }
    // a race's id for the team: the same in every team-mate's result files (owner 2026-11-16: a new member's races must not come twice): the race key (track,
    // layout, the race start on the server's session clock), the car entry and its team. Not the session date in the file: it differs between two PCs (a
    // 24 h race joined on another day). OldRaceId = the id up to v2.2.3-dev (with that date): races sent with it are recognised and not sent again.
    public static string RaceId(PaceService.RaceSum d) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes("v2|" + d.RaceKey + "|" + d.Vehicle + "|" + d.TeamName))).ToLowerInvariant();
    public static string OldRaceId(PaceService.RaceSum d) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(d.RaceKey + "|" + DateTimeOffset.FromUnixTimeSeconds(d.Time).UtcDateTime.ToString("yyyy-MM-dd") + "|" + d.Vehicle))).ToLowerInvariant();

    // ---- which team was a race for? (owner 2026-11-16: "it should see this one is for team A, that one for team B") ----
    // Per team, the clues: the car's team name in the results file contains the team's name; the same car team name as races sent to the team before (not
    // the car entry: a personal "Custom Team #397" livery is used for several teams); a
    // team-mate in the car (a member's name, or a driver of the team's earlier races). Races of the last 60 days, 10 laps or more. A team with "send by
    // itself" on gets a race recognised for it alone (or clearly ahead), not yet there, not marked "not a team race". Only SPECIAL EVENTS (RaceResults
    // ResultSession.Special) are matched: a daily race in the team livery is not a team race.
    readonly Dictionary<string, PaceService.RaceSum> sums = new(); readonly SemaphoreSlim busy = new(1, 1);
    static string Norm(string s) => new string((s ?? "").ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());
    static string NameKey(string s) => string.Join(" ", (s ?? "").ToLowerInvariant().Split(new[] { ' ', '.', '-', '_' }, StringSplitOptions.RemoveEmptyEntries).OrderBy(x => x));
    public static List<string> Clues(PaceService.RaceSum d, string teamName, IEnumerable<string> entries, IEnumerable<string> people, ICollection<string> myNames)
    {
        var why = new List<string>(); string tn = Norm(teamName);
        if (tn.Length >= 3 && (Norm(d.TeamName).Contains(tn) || Norm(d.Vehicle).Contains(tn))) why.Add("team name \"" + (string.IsNullOrEmpty(d.TeamName) ? d.Vehicle : d.TeamName) + "\"");
        var en = Norm(d.TeamName); if (en.Length > 0 && Norm(d.Vehicle) != en && entries.Any(e => Norm(e) == en)) why.Add("same team as earlier team races");
        var mine = new HashSet<string>(myNames.Select(NameKey)); var ppl = new HashSet<string>(people.Select(NameKey));
        var mates = d.Laps.Select(l => l.Driver).Where(n => n.Length > 0).Distinct().Where(n => !mine.Contains(NameKey(n)) && ppl.Contains(NameKey(n))).ToList();
        if (mates.Count > 0) why.Add("with " + string.Join(", ", mates));
        return why;
    }
    static readonly object NoData = new { races = Array.Empty<object>(), teams = Array.Empty<object>() };
    async Task<object> Suggest(bool autoOnly)
    {
        if (!online.IsOnline || pace == null) return NoData;
        await busy.WaitAsync();
        try
        {
            var (mc, mb) = await Call(HttpMethod.Get, "/api/v2/teams"); if (mc != 200) return NoData;
            var teams = (Parse(mb) as JsonArray ?? new JsonArray()).Select(t => (Id: L(t, "id"), Name: S(t, "name"))).Where(t => t.Id > 0).ToList();
            var info = new List<(long Id, string Name, Dictionary<string, bool> Keys, List<string> Entries, List<string> People)>();
            foreach (var t in teams)
            {
                var (rc, rb) = await Call(HttpMethod.Get, $"/api/v2/teams/{t.Id}/results"); var (pc, pb) = await Call(HttpMethod.Get, $"/api/v2/teams/{t.Id}");
                var res = rc == 200 ? Parse(rb) as JsonArray ?? new JsonArray() : new JsonArray();
                var keys = new Dictionary<string, bool>();                                          // key -> sent with its laps
                foreach (var x in res) { var k = S(x?["result"], "key"); if (k != null) keys[k] = x?["laps"] is JsonValue lv && lv.TryGetValue<bool>(out var hl) && hl; }
                var entries = res.Select(x => S(x?["result"], "teamName")).Where(e => !string.IsNullOrEmpty(e)).ToList();   // the car team names of earlier team races
                var people = res.SelectMany(x => (x?["result"]?["drivers"] as JsonArray ?? new JsonArray()).Select(d => S(d, "name"))).Where(n => n != null).ToList();
                if (pc == 200) people.AddRange((Parse(pb)?["members"] as JsonArray ?? new JsonArray()).Select(m => S(m, "name")).Where(n => n != null));
                info.Add((t.Id, t.Name, keys, entries, people));
            }
            long since = DateTimeOffset.UtcNow.ToUnixTimeSeconds() - 60 * 86400;
            var races = (pace.Sessions() ?? new List<PaceSession>()).Where(s => s.Type == "Race" && !s.Live && s.Time >= since && s.Laps.Count >= 10)
                .GroupBy(s => s.RaceKey.Length > 0 ? s.RaceKey : s.File).Select(g => g.OrderByDescending(s => s.Laps.Count).First()).OrderByDescending(s => s.Time).Take(40).ToList();
            var outList = new List<object>();
            foreach (var s in races)
            {
                if (!sums.TryGetValue(s.File, out var d)) { d = pace.RaceSummary(s.File); if (d == null) continue; sums[s.File] = d; }
                var id = RaceId(d); var oldId = OldRaceId(d);
                string KeyIn((long Id, string Name, Dictionary<string, bool> Keys, List<string> Entries, List<string> People) t) => t.Keys.ContainsKey(id) ? id : t.Keys.ContainsKey(oldId) ? oldId : null;
                var sentTo = info.Where(t => KeyIn(t) != null).Select(t => t.Id).ToList();
                // already there without its laps (an older app): the laps are added (the same key: no second entry)
                foreach (var t in info) { var k = KeyIn(t); if (k != null && !t.Keys[k] && d.Complete && d.Laps.Count > 0) { var (lc, _) = await Call(HttpMethod.Post, $"/api/v2/teams/{t.Id}/results", BuildResult(d, k)); if (lc == 200) t.Keys[k] = true; } }
                // only special events are team races (owner 2026-11-16: a daily race in the team livery is not); solo or with team-mates
                var cands = !d.Special ? new List<(long team, string name, List<string> why)>().Select(c => new { c.team, c.name, c.why }).ToList()
                    : info.Select(t => new { team = t.Id, name = t.Name, why = Clues(d, t.Name, t.Entries, t.People, pace.Names) }).Where(c => c.why.Count > 0).OrderByDescending(c => c.why.Count).ToList();
                bool clear = cands.Count == 1 || (cands.Count > 1 && cands[0].why.Count > cands[1].why.Count);
                string status = sentTo.Count > 0 ? "sent" : !d.Special ? "daily" : cands.Count == 0 ? "unknown" : !clear ? "unclear" : !d.Complete ? "incomplete" : "new";
                if (status == "new")
                {
                    var (sc, _) = await Call(HttpMethod.Post, $"/api/v2/teams/{cands[0].team}/results", BuildResult(d));
                    if (sc == 200) { sentTo.Add(cands[0].team); info.First(t => t.Id == cands[0].team).Keys[id] = true; status = "sent now"; }
                }
                if (autoOnly) continue;
                if (!d.Special) continue;                                                               // daily races: not team races, not listed
                outList.Add(new { file = s.File, id, status, special = d.Special, complete = d.Complete, track = d.Track, date = d.Time, laps = d.Laps.Count, classPos = d.ClassPos, classCars = d.ClassCars, cls = d.Cls, car = d.CarType,
                    teamName = d.TeamName, entry = d.Vehicle, drivers = d.Laps.Select(l => l.Driver).Where(n => n.Length > 0).Distinct().ToArray(), sentTo, candidates = cands });
            }
            return new { races = outList, teams = info.Select(t => new { id = t.Id, name = t.Name, share = online.SharePace }) };
        }
        finally { busy.Release(); }
    }

    // ---- live sessions v2 (B9, owner 2026-12-17; ONLINE-SERVICE-PLAN 16.4): while you drive, a SUMMARY (track, car, lap, position) goes to your teams every 30 s;
    // only when the answer says a team-mate watches, the full car + top bar + laps go every 2 s. While you spectate a team-mate whose app does the same,
    // the dashboard shows THEIR numbers (exact tyres, fuel, VE, damage) - spectating them counts as watching. Share: "events" (sessions of an event with a
    // race of 2 h or more), "all", "off" (Settings > Online). Nothing is sent while Online is off.
    DateTime liveSent = DateTime.MinValue, livePolled = DateTime.MinValue, oneAsked = DateTime.MinValue; volatile bool liveBusy, livePolling, oneBusy, liveOn, liveWatched;
    volatile JsonArray liveList = new(); volatile JsonObject liveOne;
    readonly Dictionary<string, (long At, CarView Car, TopBarView Top)> liveCars = new();
    static readonly JsonSerializerOptions LiveOpt = new(JsonSerializerDefaults.Web);
    string LiveShare => online.LiveShare;
    // this session's laps of your car (the Team tab's live view: stints and laps, like a team race): the top bar's lap counter going up = a lap done;
    // [lap, time, in the pits during it 0/1, VE used, VE left at the line]; a new session / car starts over
    string lapKey = ""; int lapSeen = -1, lapsSent = -1; bool lapPit; DateTime lapsSentAt = DateTime.MinValue; readonly List<double[]> liveLaps = new();
    void CollectLap(string key, CarView car, TopBarView top)
    {
        if (car == null || top == null) return;
        if (key != lapKey) { lapKey = key; lapSeen = top.Lap; lapPit = car.InPits; lapsSent = -1; lock (liveLaps) liveLaps.Clear(); return; }
        if (car.InPits) lapPit = true;
        if (top.Lap > lapSeen && lapSeen > 0)
        {
            lock (liveLaps) { liveLaps.Add(new[] { top.Lap - 1, top.Last > 0 ? Math.Round(top.Last, 3) : -1, lapPit ? 1 : 0, car.Ve.Last > 0 ? Math.Round(car.Ve.Last, 2) : -1, car.Ve.Now >= 0 ? Math.Round(car.Ve.Now, 2) : -1 }); if (liveLaps.Count > 400) liveLaps.RemoveAt(0); }
            lapPit = car.InPits;
        }
        lapSeen = top.Lap;
    }
    /// <summary>The pump, while YOU drive: a summary every 30 s, or everything every 2 s while watched (never two sends at once).</summary>
    public void PushLive(string track, int session, string entry, string driver, double eventMinutes, object car, object top)
    {
        var cv = car as CarView; var tv = top as TopBarView;
        CollectLap(track + "|" + session + "|" + entry, cv, tv);
        if (!online.IsOnline || LiveShare == "off" || (LiveShare == "events" && !(eventMinutes >= 120))) { StopLive(); return; }
        if (liveBusy || (DateTime.UtcNow - liveSent).TotalSeconds < (liveWatched ? 2 : 30)) return;
        liveBusy = true; liveSent = DateTime.UtcNow; liveOn = true;
        bool full = liveWatched;
        // full: the laps only when one was added (or every 30 s): the server keeps them in between (a 24 h race: ~350 laps, not every 2 s)
        double[][] laps = null;
        if (full) lock (liveLaps) if (liveLaps.Count != lapsSent || (DateTime.UtcNow - lapsSentAt).TotalSeconds > 30) { laps = liveLaps.ToArray(); lapsSent = liveLaps.Count; lapsSentAt = DateTime.UtcNow; }
        if (!full) lapsSent = -1;                                                               // the next watched send carries them all
        var sum = new { lap = tv?.Lap ?? 0, classPos = tv?.ClassPos ?? 0, overall = tv?.Overall ?? 0, timeLeft = tv != null ? Math.Round(tv.TimeLeft) : -1, model = cv?.Model ?? "", inPits = cv?.InPits ?? false };
        var body = new { track, session, entry, driver, eventMinutes = eventMinutes > 0 ? Math.Round(eventMinutes, 1) : 0, sum, car = full ? car : null, top = full ? top : null, laps };
        _ = Task.Run(async () =>
        {
            try { var (c, b) = await Call(HttpMethod.Post, "/api/v2/live", body); if (c == 200) liveWatched = B(Parse(b), "watched") == true; }
            finally { liveBusy = false; }
        });
    }
    /// <summary>Not driving any more: your live data off the server at once (else it fades out after 75 s).</summary>
    public void StopLive()
    {
        if (!liveOn) return;
        liveOn = false; liveWatched = false; liveSent = DateTime.MinValue;
        _ = Task.Run(async () => { try { await Call(HttpMethod.Delete, "/api/v2/live"); } catch (Exception) { } });
    }
    // team-mates driving now: summaries, every 30 s (the list is not watching)
    void PollLive()
    {
        if (livePolling || !online.IsOnline || (DateTime.UtcNow - livePolled).TotalSeconds < 30) return;
        livePolling = true; livePolled = DateTime.UtcNow;
        _ = Task.Run(async () =>
        {
            try { var (c, b) = await Call(HttpMethod.Get, "/api/v2/live"); liveList = c == 200 && Parse(b) is JsonArray a ? a : new JsonArray(); }
            finally { livePolling = false; }
        });
    }
    // watching one team-mate: their full data, every 2 s (this is what switches their app to 2 s)
    void WatchLive(long user)
    {
        if (oneBusy || (DateTime.UtcNow - oneAsked).TotalSeconds < 2) return;
        oneBusy = true; oneAsked = DateTime.UtcNow;
        _ = Task.Run(async () =>
        {
            try { var (c, b) = await Call(HttpMethod.Get, "/api/v2/live/" + user); liveOne = c == 200 ? Parse(b) as JsonObject : null; }
            finally { oneBusy = false; }
        });
    }
    /// <summary>The pump, while you SPECTATE: a team-mate's live numbers for this car (same track + entry, at most 10 s old), else null (the game's own).</summary>
    public (CarView Car, TopBarView Top)? LiveFor(string track, string entry)
    {
        if (!online.IsOnline || string.IsNullOrEmpty(entry)) return null;
        PollLive();
        var mate = liveList.OfType<JsonObject>().FirstOrDefault(o => B(o, "me") != true && S(o, "entry") == entry && S(o, "track") == track);
        if (mate == null) return null;
        long user = L(mate, "user"); WatchLive(user);
        var o = liveOne; if (o == null || L(o, "user") != user || S(o, "entry") != entry) return null;
        long at = L(o, "fullAt"); if (at <= 0 || DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() - at > 10_000) return null;   // no full data yet (up to 30 s) or stale
        lock (liveCars)
        {
            if (liveCars.TryGetValue(entry, out var c) && c.At == at) return (c.Car, c.Top);
            try
            {
                var car = o["car"].Deserialize<CarView>(LiveOpt); var top = o["top"].Deserialize<TopBarView>(LiveOpt);
                if (car == null || top == null) return null;
                car.LiveFrom = S(o, "name") ?? "team-mate";
                liveCars[entry] = (at, car, top); return (car, top);
            }
            catch (Exception) { return null; }
        }
    }

    static string Clip(string s, int n) => string.IsNullOrEmpty(s) ? "" : s.Length <= n ? s : s[..n];
}
