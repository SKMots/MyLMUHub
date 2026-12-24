using System.IO;
using System.Net.Http;
using MyLMUHub.Core;

namespace MyLMUHub.App;

/// <summary>Polls the game's local web API (http://localhost:6397) for what shared memory does not have: the weather forecast (every 10 s), aero / suspension
/// damage (every 2 s, the repair screen) and the track map
/// (once per track, retried every 30 s until it works). Read-only GETs, only while the game has a session. NOT VERIFIED LIVE YET: the last answers are saved to
/// %AppData%\MyLMUHub\webapi\weather.json / trackmap.json so their shape can be checked; Status (shown small in the forecast widget) says what happened.</summary>
public sealed class GameWebApi : IDisposable
{
    readonly HttpClient http = new() { BaseAddress = new Uri("http://localhost:6397/"), Timeout = TimeSpan.FromSeconds(3) };
    readonly CancellationTokenSource cts = new();
    readonly string dumpDir;
    volatile int sessionId = -1;
    volatile string track = ""; volatile bool driving;
    public volatile List<ForecastNode> Nodes;
    public volatile string Status = "waiting for a session";
    /// <summary>The game's map: for which track, and its paths (null = not (yet) available).</summary>
    public volatile string MapTrack;
    public volatile List<double[][]> MapPaths;
    /// <summary>The repair screen: your team's car (also while a team-mate drives it), its damage and tyres (DamageParse.ParseCar); null = not known.
    /// The data pump uses it only when the car you watch IS that car (RepairCar.Is).</summary>
    public volatile RepairCar Repair;
    /// <summary>The set length of the event's race in minutes (-1 = not known): "only share team events" needs it. Asked at a new session, then every 60 s.</summary>
    public double RaceMinutes = -1;

    public GameWebApi(string appDir) { dumpDir = Path.Combine(appDir, "webapi"); }

    /// <summary>Called by the data pump: the current session (-1 = none, nothing is polled), track, and whether you drive.</summary>
    public void SetSession(int id, string trackName = "", bool playerDriving = false) { sessionId = id; track = trackName ?? ""; driving = playerDriving; }

    public void Start() => _ = Task.Run(Loop);

    async Task Loop()
    {
        string lastRaw = null, lastRepair = null; DateTime nextMap = DateTime.MinValue, nextWeather = DateTime.MinValue, nextEvent = DateTime.MinValue; int eventSes = -2;
        while (!cts.IsCancellationRequested)
        {
            int ses = sessionId; string tr = track;
            if (ses < 0) { Nodes = null; Status = "waiting for a session"; Repair = null; RaceMinutes = -1; }
            else
            {
                if (DateTime.UtcNow >= nextWeather) try                                            // the forecast: every 10 s
                {
                    nextWeather = DateTime.UtcNow.AddSeconds(10);
                    string raw = await http.GetStringAsync("rest/sessions/weather", cts.Token);
                    if (raw != lastRaw) { lastRaw = raw; await Dump("weather.json", raw); }
                    var f = Forecast.Parse(raw, ses);
                    Nodes = f; Status = f == null ? "game API answered, forecast not found (see webapi\\weather.json)" : "";
                }
                catch (OperationCanceledException) when (cts.IsCancellationRequested) { break; }
                catch (Exception ex) { Nodes = null; Status = "game API not reachable: " + ex.GetType().Name; }

                try                                                                                 // the repair screen (your team's car), every 2 s in a session
                {
                    string raw = await http.GetStringAsync("rest/garage/UIScreen/RepairAndRefuel", cts.Token);
                    if (raw != lastRepair) { lastRepair = raw; await Dump("repair.json", raw); }
                    Repair = DamageParse.ParseCar(raw);
                }
                catch (OperationCanceledException) when (cts.IsCancellationRequested) { break; }
                catch (Exception) { Repair = null; }

                if (ses != eventSes || DateTime.UtcNow >= nextEvent)                                // the event: at a new session, then every 60 s
                {
                    eventSes = ses; nextEvent = DateTime.UtcNow.AddSeconds(60);
                    try { RaceMinutes = EventParse.RaceMinutes(await http.GetStringAsync("rest/sessions/getSessionsInfoForEvent", cts.Token)); }
                    catch (Exception) when (!cts.IsCancellationRequested) { RaceMinutes = -1; }
                    catch (OperationCanceledException) { break; }
                }

                if (tr.Length > 0 && MapTrack != tr && DateTime.UtcNow >= nextMap)          // the track map: once per track
                {
                    nextMap = DateTime.UtcNow.AddSeconds(30);
                    try
                    {
                        string raw = await http.GetStringAsync("rest/watch/trackmap", cts.Token);
                        await Dump("trackmap.json", raw);
                        var p = TrackMapParse.Parse(raw);
                        if (p != null) { MapPaths = p; MapTrack = tr; }
                    }
                    catch (OperationCanceledException) when (cts.IsCancellationRequested) { break; }
                    catch (Exception) { }                                                       // not there: the map is learned from driving
                }
            }
            try { await Task.Delay(2_000, cts.Token); } catch (OperationCanceledException) { break; }
        }
    }

    async Task Dump(string name, string raw)
    {
        try { var f = Path.Combine(dumpDir, name); Directory.CreateDirectory(Path.GetDirectoryName(f)); await File.WriteAllTextAsync(f, raw); } catch (Exception) { }
    }

    public void Dispose() { cts.Cancel(); http.Dispose(); }
}
