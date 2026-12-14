namespace MyLMUHub.Core;

/// <summary>V4.6: the real road for the lap viewer's map. The centre line is the game's own (its web API track map, a point every ~5 m, saved per track);
/// the width at each centre point comes from the game's track edge (mTrackEdge: centre to the edge on the side your car is on, recorded with every lap
/// since V4.6, side from mPathLateral) and, where the game's edge was never seen, from how far laps went out from the centre (+1.5 m, at least 5 m).
/// One side never seen = the other side mirrored; no width at all = taken from the neighbours. All in metres, world x / z.</summary>
public static class TrackRoad
{
    /// <summary>One lap's points (decimetres, as stored); Lat / Edge = the game's mPathLateral / mTrackEdge (decimetres), null on laps from before V4.6.</summary>
    public sealed record Lap(int[] X, int[] Z, int[] Lat, int[] Edge);

    /// <summary>The road: its left and right edge as points (L[k] / R[k] beside centre point k) and how much of it came from the game's edges (0..1).</summary>
    public sealed record Road(double[][] L, double[][] R, double Game);

    public static Road Build(double[][] centre, IEnumerable<Lap> laps)
    {
        int m = centre?.Length ?? 0; if (m < 20) return null;
        var nx = new double[m]; var nz = new double[m];
        for (int k = 0; k < m; k++)                                                   // the normal at every centre point: "left" of the direction the points run
        {
            var a = centre[(k - 1 + m) % m]; var b = centre[(k + 1) % m];
            double tx = b[0] - a[0], tz = b[1] - a[1], l = Math.Sqrt(tx * tx + tz * tz); if (l < 1e-6) l = 1;
            nx[k] = -tz / l; nz[k] = tx / l;
        }
        var gameL = new List<double>[m]; var gameR = new List<double>[m]; var outL = new double[m]; var outR = new double[m];
        foreach (var lap in laps)
        {
            int n = lap.X.Length; if (n < 20 || lap.Z.Length != n) continue;
            bool game = lap.Lat != null && lap.Edge != null && lap.Lat.Length == n && lap.Edge.Length == n;
            var k = new int[n]; var off = new double[n]; int cur = -1;
            for (int i = 0; i < n; i++)                                               // nearest centre point: everywhere once, then near the last one (laps run forwards)
            {
                double px = lap.X[i] / 10.0, pz = lap.Z[i] / 10.0, best = double.MaxValue; int bk = -1;
                int from = cur < 0 ? 0 : cur - 40, to = cur < 0 ? m - 1 : cur + 40;
                for (int j = from; j <= to; j++) { int q = ((j % m) + m) % m; double dx = px - centre[q][0], dz = pz - centre[q][1], d = dx * dx + dz * dz; if (d < best) { best = d; bk = q; } }
                if (best > 60 * 60) { k[i] = -1; cur = -1; continue; }                   // far off the track (pit lane, a wrong map): not used
                cur = bk; k[i] = bk; off[i] = (px - centre[bk][0]) * nx[bk] + (pz - centre[bk][1]) * nz[bk];
                if (off[i] > outL[bk]) outL[bk] = off[i]; if (-off[i] > outR[bk]) outR[bk] = -off[i];
            }
            if (!game) continue;
            double agree = 0; for (int i = 0; i < n; i++) if (k[i] >= 0) agree += off[i] * lap.Lat[i];   // which way the game counts its sideways distance
            if (agree == 0) continue;
            for (int i = 0; i < n; i++)
            {
                double lat = lap.Lat[i] / 10.0 * Math.Sign(agree), edge = Math.Abs(lap.Edge[i] / 10.0);
                if (k[i] < 0 || Math.Abs(lat) < 1 || edge < 2 || edge > 40) continue;   // near the centre the side is unsure; impossible widths are not used
                var list = lat > 0 ? (gameL[k[i]] ??= new()) : (gameR[k[i]] ??= new()); list.Add(edge);
            }
        }
        int seen = 0;
        double? Side(List<double> g, double o) { if (g != null) { seen++; g.Sort(); return g[g.Count / 2]; } return o > 0 ? Math.Max(o + 1.5, 5) : null; }   // laps only: at least 5 m (a 10 m road)
        var wl = new double?[m]; var wr = new double?[m];
        for (int k = 0; k < m; k++) { wl[k] = Side(gameL[k], outL[k]); wr[k] = Side(gameR[k], outR[k]); }
        for (int k = 0; k < m; k++) { wl[k] ??= wr[k]; wr[k] ??= wl[k]; }          // one side never seen: mirror the other
        var L = Smooth(Fill(wl)); var R = Smooth(Fill(wr));
        if (L == null) return null;
        var pl = new double[m][]; var pr = new double[m][];
        for (int k = 0; k < m; k++)
        {
            pl[k] = new[] { Math.Round(centre[k][0] + nx[k] * L[k], 1), Math.Round(centre[k][1] + nz[k] * L[k], 1) };
            pr[k] = new[] { Math.Round(centre[k][0] - nx[k] * R[k], 1), Math.Round(centre[k][1] - nz[k] * R[k], 1) };
        }
        return new Road(pl, pr, Math.Round(seen / (2.0 * m), 2));
    }

    // gaps (null) filled in a straight line between the known neighbours round the loop; nothing known = null
    static double[] Fill(double?[] w)
    {
        int m = w.Length; var known = Enumerable.Range(0, m).Where(i => w[i].HasValue).ToList(); if (known.Count == 0) return null;
        var o = new double[m];
        for (int i = 0; i < m; i++)
        {
            if (w[i].HasValue) { o[i] = w[i].Value; continue; }
            int a = i, b = i, da = 0, db = 0;
            while (!w[a].HasValue) { a = (a - 1 + m) % m; da++; }
            while (!w[b].HasValue) { b = (b + 1) % m; db++; }
            o[i] = w[a].Value + (w[b].Value - w[a].Value) * da / (da + db);
        }
        return o;
    }

    // a moving average over 7 points (~35 m) so the edge does not wobble
    static double[] Smooth(double[] w)
    {
        if (w == null) return null; int m = w.Length; var o = new double[m];
        for (int i = 0; i < m; i++) { double s = 0; for (int j = -3; j <= 3; j++) s += w[((i + j) % m + m) % m]; o[i] = s / 7; }
        return o;
    }
}
