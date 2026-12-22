using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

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

/// <summary>Writes a file so a crash or a full disk never leaves it half written (audit item 3): a temp file next to it, then a swap. Reads one so that a
/// file that cannot be read is never saved over: a broken one is kept as (name).bad.</summary>
public static class SafeFile
{
    static readonly object Gate = new();                                                      // two writers of one file would share its .tmp
    public static void WriteAllText(string path, string text) => WriteAllBytes(path, new UTF8Encoding(false).GetBytes(text));
    public static void WriteAllBytes(string path, byte[] data)
    {
        lock (Gate)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path)));
            string tmp = path + ".tmp";
            try
            {
                using (var fs = File.Create(tmp)) { fs.Write(data); fs.Flush(true); }           // really on the disk before the swap (power loss)
                Move(tmp, path, true);                                                        // a rename on the same disk: the old file or the new one, never half
            }
            catch (Exception) { try { File.Delete(tmp); } catch (Exception) { } throw; }
        }
    }

    /// <summary>The parsed file; null = there is none, or it is broken (then moved to (name).bad). Throws when it exists but cannot be opened: do not save over it.</summary>
    public static T Read<T>(string path, Func<string, T> parse) where T : class
    {
        string text;
        for (int k = 0; ; k++)
            try { if (!File.Exists(path)) return null; text = File.ReadAllText(path); break; }
            catch (IOException) when (k < 5) { Thread.Sleep(50); }                              // in use for a moment (virus scanner, backup)
        try { if (parse(text) is { } v) return v; } catch (JsonException) { }
        Move(path, path + ".bad", true); return null;
    }

    /// <summary>The app's update: target -> old, fresh -> target. When the second step fails the old one is put back, so there is always a program to start.</summary>
    public static void SwapIn(string target, string fresh, string old)
    {
        File.Delete(old);
        Move(target, old, false);
        try { Move(fresh, target, false); }
        catch (Exception) { Move(old, target, false); throw; }
    }

    static void Move(string from, string to, bool overwrite)
    {
        for (int k = 0; ; k++)
            try { File.Move(from, to, overwrite); return; }
            catch (Exception e) when (k < 5 && e is IOException and not FileNotFoundException or UnauthorizedAccessException && k < 5) { Thread.Sleep(50); }
    }
}
