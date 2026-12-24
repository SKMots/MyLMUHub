using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using MyLMUHub.Core;

namespace MyLMUHub.App;

/// <summary>Online (REDESIGN-PLAN 9, step B3): log in with Discord through the system browser, keep the device key, the sharing switches. Online = this PC has
/// a device key; offline (the default) = no key and NO call to the service at all. The key never reaches a page: it lives in %AppData%\MyLMUHub\online.json,
/// encrypted for your Windows account (DPAPI), written through a temp file (SafeFile). The pages ask for actions by name (/api/online?op=..., DashServer:
/// this PC only, with the page's own header).</summary>
public sealed class OnlineClient
{
    public static string Server => Channel.Server;                                          // DEV app: staging (Channel.cs)
    public const string Community = "https://discord.gg/56QSkJaJvt";   // the community Discord (built in: works offline)

    sealed class Saved
    {
        public string Key { get; set; } = "";              // DPAPI, base64
        public string Name { get; set; } = "";             // your display name, for the top bar without a call
        public bool SharePace { get; set; } = true;        // share my race pace with my teams (stored; used from B5)
        public bool SharePublic { get; set; } = true;      // my fastest laps on the public leaderboard (ONLINE-SERVICE-PLAN 14.4: on by default; used from B7)
        public string LiveShare { get; set; } = "all";     // my live sessions to my teams: all | events (2 h+ races) | off (moved here from team.json in B5)
        public Dictionary<string, string> SentLaps { get; set; } = new();   // B7: lap folder + "|" + game version -> the lap file sent (sent once per new best)
        public Dictionary<long, string> ShareCodes { get; set; } = new();   // B8b: my share links (server id -> code; the server keeps only the code's hash)
    }
    Saved opts = new();
    string key = "";
    readonly string file;
    readonly HttpClient http = new() { Timeout = TimeSpan.FromSeconds(12) };
    readonly HttpClient slow = new() { Timeout = TimeSpan.FromMinutes(2) };          // B8b: a shared session is up to 2 MB
    static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    volatile string note = "";                              // the login: "waiting" (browser open), "expired", or why it failed
    CancellationTokenSource login;

    public bool IsOnline => key.Length > 0;
    public bool SharePace => opts.SharePace;
    public string LiveShare { get => opts.LiveShare is "events" or "off" ? opts.LiveShare : "all"; set { opts.LiveShare = value; Save(); } }

    public OnlineClient(string dir = null)
    {
        file = Path.Combine(dir ?? AppPaths.Dir, "online.json");
        try
        {
            if (SafeFile.Read(file, t => JsonSerializer.Deserialize<Saved>(t)) is { } saved)       // waits when the file is in use for a moment, so you are not logged out
            {
                opts = saved;
                key = opts.Key.Length == 0 ? "" : Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(opts.Key), null, DataProtectionScope.CurrentUser));
            }
        }
        catch (Exception) { key = ""; }                                                       // unreadable (another Windows user, a broken file): offline
        var me = "MyLMUHub/" + UpdateService.Current; http.DefaultRequestHeaders.UserAgent.ParseAdd(me); slow.DefaultRequestHeaders.UserAgent.ParseAdd(me);   // the version: shown on the owner's admin page
    }

    readonly object gate = new();
    void Save()
    {
        lock (gate)
        {
            opts.Key = key.Length == 0 ? "" : Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(key), null, DataProtectionScope.CurrentUser));
            try { SafeFile.WriteAllText(file, JsonSerializer.Serialize(opts)); } catch (Exception) { }
        }
    }
    void Forget() { key = ""; opts.Name = ""; lock (gate) { opts.SentLaps.Clear(); opts.ShareCodes.Clear(); } lock (etags) etags.Clear(); Save(); }   // another account may log in next: send its laps again
    /// <summary>B7: the lap file last sent for this folder + version ("" = none).</summary>
    public string SentLap(string k) { lock (gate) return opts.SentLaps.TryGetValue(k, out var v) ? v : ""; }
    public void MarkSent(string k, string id) { lock (gate) opts.SentLaps[k] = id; Save(); }

    // GET answers kept with their ETag: the next GET of the same path sends If-None-Match, a 304 gives the kept answer (lists are asked every 10 minutes)
    readonly Dictionary<string, (string Tag, string Body)> etags = new();
    HttpRequestMessage Req(HttpMethod m, string path)
    {
        var req = new HttpRequestMessage(m, Server + path);
        req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", key);
        return req;
    }
    /// <summary>One call to the online service with this PC's key (also used by TeamClient). Offline = no call.</summary>
    public async Task<(int Code, string Body)> Call(HttpMethod m, string path, object body = null, bool big = false)
    {
        if (key.Length == 0) return (409, "{\"error\":\"not online\"}");                     // offline: nothing leaves this PC
        var req = Req(m, path);
        (string Tag, string Body) kept = default;
        if (m == HttpMethod.Get) lock (etags) if (etags.TryGetValue(path, out kept)) req.Headers.TryAddWithoutValidation("If-None-Match", kept.Tag);
        if (body != null) req.Content = new StringContent(JsonSerializer.Serialize(body, Web), Encoding.UTF8, "application/json");
        try
        {
            using var res = await (big ? slow : http).SendAsync(req);
            var text = await res.Content.ReadAsStringAsync();
            if (res.StatusCode == System.Net.HttpStatusCode.Unauthorized) Forget();          // signed out elsewhere (Your devices, the website): offline here too
            if (res.StatusCode == System.Net.HttpStatusCode.NotModified && kept.Body != null) return (200, kept.Body);
            if (text.Length > 1_000_000) return (502, "{\"error\":\"answer too big\"}");
            if (m == HttpMethod.Get && res.IsSuccessStatusCode && res.Headers.ETag != null) lock (etags) etags[path] = (res.Headers.ETag.ToString(), text);
            return ((int)res.StatusCode, text.Length == 0 ? "{}" : text);
        }
        catch (Exception) { return (502, "{\"error\":\"cannot reach the online service\"}"); }
    }
    /// <summary>A file (the team logo) with this PC's key; null = none, not reachable or bigger than max.</summary>
    public async Task<byte[]> Bytes(string path, int max)
    {
        if (key.Length == 0) return null;
        try
        {
            using var res = await http.SendAsync(Req(HttpMethod.Get, path));
            if (!res.IsSuccessStatusCode || res.Content.Headers.ContentLength > max) return null;
            var b = await res.Content.ReadAsByteArrayAsync(); return b.Length <= max ? b : null;
        }
        catch (Exception) { return null; }
    }

    static JsonNode Parse(string body) { try { return JsonNode.Parse(body); } catch (Exception) { return null; } }
    static string S(JsonNode n, string k) => n?[k] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;
    static bool? B(JsonNode n, string k) => n?[k] is JsonValue v && v.TryGetValue<bool>(out var b) ? b : null;
    static void Open(string url) => System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(url) { UseShellExecute = true });

    string Status() => JsonSerializer.Serialize(new { online = IsOnline, name = opts.Name, waiting = note == "waiting", note = note == "waiting" ? "" : note,
        sharePace = opts.SharePace, sharePublic = opts.SharePublic, community = Community, server = Server.Replace("https://", "") });

    /// <summary>One action of a page. body = the page's JSON (small). -> (HTTP code, JSON for the page)</summary>
    public async Task<(int, string)> Do(string op, string body)
    {
        var b = Parse(string.IsNullOrEmpty(body) ? "{}" : body) ?? new JsonObject();
        switch (op)
        {
            case "status": return (200, Status());                                           // local only: drawn on every page, so never a call
            case "community":
                try
                {
                    string link = Community;                                                   // the owner can change the invite on the server (admin page); built-in when offline / unreachable
                    if (IsOnline && (await Call(HttpMethod.Get, "/api/v2/community")) is (200, var cb) && S(Parse(cb), "link") is string l
                        && (l.StartsWith("https://discord.gg/", StringComparison.Ordinal) || l.StartsWith("https://discord.com/invite/", StringComparison.Ordinal)) && l.Length < 100) link = l;
                    Open(link); return (200, "{\"ok\":true}"); } catch (Exception) { return (500, "{\"error\":\"could not open the browser\"}"); }
            case "login":
            {
                if (IsOnline) return (200, Status());
                login?.Cancel(); login = new CancellationTokenSource();
                string secret = OnlineLogin.NewSecret();
                try { Open(OnlineLogin.BrowserUrl(Server, secret, Environment.MachineName)); }
                catch (Exception) { return (500, "{\"error\":\"could not open the browser\"}"); }
                note = "waiting"; _ = Poll(secret, login.Token);
                return (200, Status());
            }
            case "cancel": login?.Cancel(); note = ""; return (200, Status());
            case "logout":
            {
                if (IsOnline) await Call(HttpMethod.Post, "/api/v2/logout", new { });          // revoke this device's key on the server; offline here whatever it answers
                Forget(); return (200, Status());
            }
            case "me":
            {
                var r = await Call(HttpMethod.Get, "/api/v2/me");
                var n = r.Code == 200 ? S(Parse(r.Body), "name") : null; if (n != null && n != opts.Name) { opts.Name = n; Save(); }
                return r;
            }
            case "name":
            {
                var r = await Call(HttpMethod.Post, "/api/v2/me/name", new { name = S(b, "name") });
                if (r.Code == 200) await Do("me", null);                                       // the name as the server keeps it
                return r;
            }
            case "board":                                                                      // B8.3: the online leaderboard of a track (the page's filters; the server picks defaults)
            {
                string track = S(b, "track"); if (string.IsNullOrEmpty(track) || track.Length > 100) return (400, "{\"error\":\"track\"}");
                string q = "?track=" + Uri.EscapeDataString(track);
                if (b["ver"] is JsonValue vv && vv.TryGetValue<double>(out var ver) && ver > 0) q += "&ver=" + ver.ToString(System.Globalization.CultureInfo.InvariantCulture);
                if (S(b, "cls") is { Length: > 0 and < 60 } cls) q += "&cls=" + Uri.EscapeDataString(cls);
                if (S(b, "car") is { Length: > 0 and < 100 } car) q += "&car=" + Uri.EscapeDataString(car);
                return await Call(HttpMethod.Get, "/api/v2/leaderboard" + q);
            }
            case "boardTracks": return await Call(HttpMethod.Get, "/api/v2/leaderboard/tracks");   // the tracks with laps, by the game's own names (Tracks page: board.js)
            case "boardLap":                                                                   // a row clicked: the lap file -> cleaned -> laps-others (like a team-mate's lap) -> { folder, id } for lap B
            {
                long id = b["id"] is JsonValue iv && iv.TryGetValue<long>(out var il) ? il : 0; if (id <= 0) return (400, "{}");
                var gz = await Bytes($"/api/v2/laps/{id}/file", 300_000); if (gz == null) return (502, "{\"error\":\"could not download this lap\"}");
                var (named, _, err) = LapFile.Clean(gz, 0, S(b, "name") ?? "");                // the file has no name: the display name goes in
                if (named == null) return (502, JsonSerializer.Serialize(new { error = err ?? "not a lap file" }));
                return (200, JsonSerializer.Serialize(LapRecorder.Import(named, "online"), Web));
            }
            case "report":
            {
                long id = b["id"] is JsonValue iv && iv.TryGetValue<long>(out var il) ? il : 0; if (id <= 0) return (400, "{}");
                return await Call(HttpMethod.Post, $"/api/v2/laps/{id}/report", new { reason = S(b, "reason") });
            }
            case "shareLaps":                                                                  // B8b: laps of one folder -> a link anyone can open for 3 days
            {
                string folder = S(b, "folder");
                if (string.IsNullOrEmpty(folder) || b["ids"] is not JsonArray ids || ids.Count is 0 or > 60) return (400, "{\"error\":\"no laps\"}");
                var laps = new List<string>();
                foreach (var n in ids)
                {
                    byte[] raw; try { raw = n is JsonValue v && v.TryGetValue<string>(out var id) ? LapRecorder.Raw(folder, id) : null; } catch (Exception) { raw = null; }
                    var (gz, _, err) = raw == null ? (null, null, "lap not found") : LapFile.Clean(raw, 0, "");   // no driver name, no session start (4.6)
                    if (gz == null) return (400, JsonSerializer.Serialize(new { error = err }));
                    laps.Add(Convert.ToBase64String(gz));
                }
                var r = await Call(HttpMethod.Post, "/api/v2/me/shares", new { laps }, big: true);
                if (r.Code != 200 || Parse(r.Body) is not JsonObject o || S(o, "code") is not string code || o["id"]?.GetValue<long>() is not long sid) return r;
                lock (gate) opts.ShareCodes[sid] = code; Save();
                return (200, JsonSerializer.Serialize(new { link = Server + "/s/" + code, expires = o["expires"]?.GetValue<long>() ?? 0 }));
            }
            case "shares":                                                                     // B8b: my active links, with the link where this PC made it
            {
                var r = await Call(HttpMethod.Get, "/api/v2/me/shares");
                if (r.Code != 200 || Parse(r.Body) is not JsonArray list) return r;
                var live = new HashSet<long>();
                lock (gate)
                {
                    foreach (var x in list)
                    {
                        long id = x?["id"]?.GetValue<long>() ?? 0; live.Add(id);
                        x!["link"] = opts.ShareCodes.TryGetValue(id, out var c) ? Server + "/s/" + c : null;
                    }
                    foreach (var id in opts.ShareCodes.Keys.Where(k => !live.Contains(k)).ToList()) opts.ShareCodes.Remove(id);   // expired or stopped elsewhere
                }
                Save(); return (200, list.ToJsonString());
            }
            case "unshare":
            {
                long id = b["id"] is JsonValue iv && iv.TryGetValue<long>(out var il) ? il : 0; if (id <= 0) return (400, "{}");
                var r = await Call(HttpMethod.Delete, "/api/v2/me/shares/" + id);
                if (r.Code is 200 or 404) { lock (gate) opts.ShareCodes.Remove(id); Save(); }
                return r;
            }
            case "devices": return await Call(HttpMethod.Get, "/api/v2/devices");
            case "deviceOut":
            {
                long id = b["id"] is JsonValue v && v.TryGetValue<long>(out var l) ? l : 0;
                return id > 0 ? await Call(HttpMethod.Delete, "/api/v2/devices/" + id) : (400, "{}");
            }
            case "share":
            {
                bool was = opts.SharePace, wasPub = opts.SharePublic;
                if (B(b, "pace") is bool p) opts.SharePace = p;
                if (B(b, "public") is bool pub) opts.SharePublic = pub;
                Save();
                if (wasPub != opts.SharePublic) await SendPublic();                              // B8.3: off = my laps leave the public lists at once
                if (was != opts.SharePace && IsOnline)                                          // the share flag of my pace sheet on the server: my teams see it or not
                {
                    var (c, mine) = await Call(HttpMethod.Get, "/api/v2/me/pace");
                    if (c == 200 && Parse(mine)?["rows"] is JsonArray rows && rows.Count > 0) await Call(HttpMethod.Post, "/api/v2/me/pace", new { rows, share = opts.SharePace });
                }
                return (200, Status());
            }
            default: return (404, "{\"error\":\"unknown action\"}");
        }
    }

    /// <summary>B8.3: my public-leaderboard switch to the server (login + when changed). A failure is not retried: it goes again at the next login / change.</summary>
    Task SendPublic() => IsOnline ? Call(HttpMethod.Post, "/api/v2/me/public", new { @public = opts.SharePublic }) : Task.CompletedTask;

    /// <summary>Every 2 s: is the browser login done? 202 = not yet, 200 = { key, name } (once), 404 = expired / unknown. Gives up after 5 minutes like the server.</summary>
    async Task Poll(string secret, CancellationToken stop)
    {
        var until = DateTime.UtcNow.AddMinutes(5.5);
        while (!stop.IsCancellationRequested && DateTime.UtcNow < until)
        {
            try { await Task.Delay(2000, stop); } catch (TaskCanceledException) { return; }
            try
            {
                using var res = await http.PostAsync(Server + "/api/v2/auth/app/poll", new StringContent(JsonSerializer.Serialize(new { secret }), Encoding.UTF8, "application/json"), stop);
                int code = (int)res.StatusCode;
                if (code == 202 || code == 429) continue;
                if (code == 404) { note = "expired"; return; }
                if (code != 200) continue;                                                     // a hiccup on the way: ask again
                var j = Parse(await res.Content.ReadAsStringAsync(stop));
                var k = S(j, "key");
                if (k == null || !k.StartsWith("mlh2_", StringComparison.Ordinal) || k.Length > 200) { note = "unexpected answer from the server"; return; }
                if (stop.IsCancellationRequested) return;
                key = k; opts.Name = S(j, "name") ?? ""; Save(); note = ""; await SendPublic(); return;   // the switch may have been changed while offline
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { return; }
            catch (Exception) { }                                                              // no network for a moment: ask again
        }
        if (!stop.IsCancellationRequested) note = "expired";
    }
}
