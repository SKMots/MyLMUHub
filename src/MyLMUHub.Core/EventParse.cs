using System.Text.Json;

namespace MyLMUHub.Core;

/// <summary>The event the player is in, from the game's web API (verified live 2026-10-28, offline practice).</summary>
public static class EventParse
{
    /// <summary>rest/sessions/getSessionsInfoForEvent -> the race's set length in minutes (also known in practice); -1 = not known.</summary>
    public static double RaceMinutes(string json)
    {
        try
        {
            using var d = JsonDocument.Parse(json ?? "");
            foreach (var s in d.RootElement.GetProperty("scheduledSessions").EnumerateArray())
                if (s.TryGetProperty("name", out var n) && string.Equals(n.GetString(), "RACE", StringComparison.OrdinalIgnoreCase) && s.TryGetProperty("lengthTime", out var l) && l.ValueKind == JsonValueKind.Number) return l.GetDouble();
        }
        catch (Exception) { }
        return -1;
    }
}
