using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace MyLMUHub.Core;

/// <summary>The app's Discord login against the online service (ONLINE-SERVICE-PLAN 5): the app keeps a random secret, the browser only ever sees its
/// SHA-256, and the app trades the secret for its device key by polling. Pure, so it is tested (OnlineLoginTests).</summary>
public static class OnlineLogin
{
    /// <summary>64 hex characters (256 random bits).</summary>
    public static string NewSecret() => Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();

    /// <summary>The value the server matches the secret against: lowercase hex SHA-256 of the secret's UTF-8.</summary>
    public static string Challenge(string secret) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(secret))).ToLowerInvariant();

    /// <summary>The page the system browser opens: server/auth/app?c=challenge&amp;pc=this PC's name.</summary>
    public static string BrowserUrl(string server, string secret, string pc) =>
        server.TrimEnd('/') + "/auth/app?c=" + Challenge(secret) + "&pc=" + Uri.EscapeDataString(pc ?? "");

    /// <summary>A pasted team join link (https://.../j/CODE) or the bare code -> the code (letters, digits, - and _ only: it goes into the server path); null = not one.</summary>
    public static string LinkCode(string s)
    {
        s = (s ?? "").Trim().TrimEnd('/'); s = s[(s.LastIndexOf('/') + 1)..];
        return s.Length is > 0 and <= 64 && s.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_') ? s : null;
    }
}

/// <summary>Writes a file so a crash or a full disk never leaves it half written (audit item 3): a temp file next to it, then a swap.</summary>
public static class SafeFile
{
    public static void WriteAllText(string path, string text)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path)));
        string tmp = path + ".tmp";
        File.WriteAllText(tmp, text);
        File.Move(tmp, path, true);                                                           // a rename on the same disk: the old file or the new one, never half
    }
}
