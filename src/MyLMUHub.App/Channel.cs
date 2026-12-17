using System.Reflection;

namespace MyLMUHub.App;

/// <summary>Main app or DEV app (owner 2026-12-17). release.ps1 builds the main app (-p:Channel=main); every other build (dist\, dotnet run,
/// release.ps1 -Dev for friends) is the DEV app: its own exe name and icon (csproj), data folder, port, online server (staging), start-with-Windows
/// entry and update channel (GitHub pre-releases "dev-..."), so both can run side by side and the DEV one never touches the main one's data.</summary>
public static class Channel
{
    public static readonly bool Dev = Assembly.GetExecutingAssembly().GetCustomAttributes<AssemblyMetadataAttribute>()
        .FirstOrDefault(a => a.Key == "Channel")?.Value != "main";

    public static string Name => Dev ? "My LMU Hub DEV" : "My LMU Hub";
    /// <summary>The folder in %AppData% and the start-with-Windows entry's name.</summary>
    public static string Id => Dev ? "MyLMUHub-Dev" : "MyLMUHub";
    public static string Exe => Id + ".exe";
    /// <summary>The window / exe icon (a WPF resource, csproj).</summary>
    public static string Icon => Dev ? "app-dev.ico" : "app.ico";
    public const int MainPort = 8765, DevPort = 8766;
    /// <summary>The online service: the DEV app logs in and tests on staging, the main app uses the real one.</summary>
    public static string Server => Dev ? "https://staging.mylmuhub.com" : "https://app.mylmuhub.com";
}
