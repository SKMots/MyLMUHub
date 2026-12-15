using System;
using System.Net;

namespace MyLMUHub.Core;

/// <summary>Who may talk to the app's local web server (audit item 2). Without this any website open in a browser could change your layout,
/// strategy or sessions through http://localhost, and with network access on a DNS-rebinding site could reach the team key.</summary>
public static class RequestGuard
{
    /// <summary>host = the request's Host name (no port); hostPort = "host:port" as sent; origin = the Origin header or null;
    /// writes = a non-GET request or a WebSocket. Returns false when the request must be refused.</summary>
    public static bool Allowed(string host, string hostPort, string origin, bool writes, string machineName)
    {
        // DNS rebinding always arrives with the attacker's NAME as Host; an IP or this PC's own name cannot be a foreign site
        bool hostOk = host.Equals("localhost", StringComparison.OrdinalIgnoreCase) || IPAddress.TryParse(host.Trim('[', ']'), out _)
                      || host.Equals(machineName, StringComparison.OrdinalIgnoreCase);
        if (!hostOk) return false;
        if (!writes || string.IsNullOrEmpty(origin)) return true;              // no Origin = not a browser page (e.g. the second app instance)
        return Uri.TryCreate(origin, UriKind.Absolute, out var o) && o.Authority.Equals(hostPort, StringComparison.OrdinalIgnoreCase);
    }
}
