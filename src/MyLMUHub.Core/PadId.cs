namespace MyLMUHub.Core;

/// <summary>The id of a game controller in a hotkey ("VVVV-PPPP", a second identical one "#2"): the lowest number no connected one has, so a wheel that is
/// unplugged and plugged in again gets its own id back and its buttons keep working.</summary>
public static class PadId
{
    public static string Free(string vidPid, IEnumerable<string> used)
    {
        var taken = used.ToHashSet(); string id = vidPid;
        for (int n = 2; taken.Contains(id); n++) id = vidPid + "#" + n;
        return id;
    }
}
