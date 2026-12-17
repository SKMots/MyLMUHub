<p align="center"><img src="docs/images/logo.png" width="128" alt="My LMU Hub logo"></p>

<h1 align="center">My LMU Hub</h1>

<p align="center"><b>A free pitwall dashboard and personal stats hub for Le Mans Ultimate.</b><br>
One Windows app, no SimHub, no install. Made for endurance racers, and for watching your team-mate drive.</p>

<p align="center"><a href="https://github.com/SKMots/MyLMUHub/releases/latest"><b>Download the latest release</b></a></p>

---

![Race Control](docs/images/race-control.png)

## Contents
- [Race Control: the live dashboard](#race-control-the-live-dashboard)
- [Make it your own](#make-it-your-own)
- [Race Control settings in the hub](#race-control-settings-in-the-hub)
- [The Hub](#the-hub)
- [Strategy](#strategy)
- [Team and online](#team-and-online)
- [Settings](#settings)
- [Guest mode and your result files](#guest-mode-and-your-result-files)
- [Everything else](#everything-else)
- [Getting started](#getting-started)

## Race Control: the live dashboard
A full-screen dashboard for a second monitor, built from widgets. Open it on this PC or on a tablet, phone or second PC at home.

| Widget | What it shows |
|---|---|
| **Leaderboard** | One class at a time: position, driver, car logo, tyres, virtual energy %, sectors S1-S3, best, last, 5-lap average, pit stops, laps, interval and the last-lap difference, and a badge for penalties to serve (drive-through, stop-and-go, +seconds). Your car stays in the middle. You choose the number of rows, a class, and whether P1 is always shown. More leaderboards can show the other classes. |
| **Ahead / Behind** | The car in front and behind: gap, last lap, and arrows that turn green or red as you gain or lose. |
| **Top bar** | Position, race time / laps left, last / best / current / estimated lap, a live delta and sectors. |
| **Car** | Brake bias, TC, TC slip, TC cut, ABS and engine map. |
| **Fuel & virtual energy** | What's left, estimated laps, 5-lap average and last lap, and how much fuel / energy to add at the stop. **Live VE goal:** like the in-game MFD, it works out whether the VE you have left lasts the laps you aim for this stint at your average, and says **PUSH +x%**, **ON TARGET** or **LIFT x%**, with laps done / laps aimed for. The laps a stint come from the hub's Race Control page for this track, the plan you picked, or a number you type; change them by a lap while you drive with a key or wheel button. |
| **Tyres** | Each tyre's pressure, temperature and wear, plus brakes, in the units you choose. |
| **Damage** | A GT car seen from above with each body part and tyre coloured by its damage, plus aero, body and suspension with bars. The classic panel is still an option. |
| **Track map** | Learns each track by itself: cars as dots in their class colours, your car highlighted, a legend. **Flags:** a green / yellow flag box, the yellow stretch glowing on the map, and full-course yellows. |
| **Weather forecast** | Each forecast point as its own card, its background showing the weather coming (sun, clouds, rain, storm), with rain chance and temperature. The classic rows are still an option. |
| **Track condition** | Track and air temperature, coloured from cold to hot, and the surface: dry, damp or wet, and whether it's raining. |
| **Best lap ever** | Your best lap on this track and car, from all your sessions, with sectors, this session's best and the last lap. It updates the moment you beat it. |
| **Relative** | The cars around you on the road, with the gap in seconds, from the game's own timing (as the in-game relative). |
| **Race prediction** | Where everyone will finish, from each car's real race pace (cut laps and out-laps don't count), the stops they still need, and the time a pit stop costs in this race. |
| **Twitch chat** | Your channel's chat, with emotes and the viewer count. |

**Spectator mode:** when you're not in the car (you're watching your team-mate), the whole dashboard follows their car. **SPECTATE** picks any car.
When that team-mate uses My LMU Hub too (same team), the dashboard shows **their own live numbers**: exact tyres, fuel, virtual energy and damage, which the
game doesn't give a spectator. A **LIVE: name** tag in the corner says so; without it (no team, or a team-mate without the app) it works as before.

## Make it your own
Press **E** and you're in edit mode:
- **Moving and sizing:** drag, resize, push or swap widgets; they snap to each other and the edges. **Auto align** tidies up, and **Reset layout** starts over.
- **Per-widget settings:** colours, font, text size, opacity, what it shows, and **Float on top** (lies over the others).
- **Themes:** Calm, Lime, Teal, Daylight and Navy, and car logos in one colour or full colour.
- **Views:** several named views ("Race", "Qualifying", ...). Switch between them with keyboard shortcuts that work while the game has focus, or with buttons on your wheel or button box.
- **Any screen shape:** on 16:9, 4:3, ultrawide or super ultrawide your dashboard shows as you made it, scaled to fit the window; switching between a window and full screen never changes it. A portrait monitor gets
  its own arrangement, laid out from your main layout the first time; what you change there stays for that screen only.
- **More screens:** another window per view, or a view on another device.
- **Sharing:** export and import layouts, e.g. to pass one to a friend.

## Race Control settings in the hub
The **Race Control** tab in the hub has the dashboard's settings in one place, so you don't need edit mode for them: **Open dashboard**, your
**laps a stint per track** for the fuel widget's live VE goal (the track you're on is read from the game; pick one by hand when you're not in it), the **theme** and text size, which
**view** the dashboard shows (plus export / import) and **spectate**; folded under **Advanced**: **hotkeys** for views (a named view, next or previous) and for the stint laps + / − (keys or wheel buttons; they keep working in the game too) and **network access**. An open dashboard follows
your changes right away. Edit mode (E) in the dashboard keeps only what is done on the dashboard itself: placing widgets, their colours, views.

![Race Control settings](docs/images/racecontrol.png)

## The Hub
The menu is grouped by what you do: **Drive** (Race Control), **Analyse** (Sessions, Race Pace, Improve), **Plan** (Endurance plan, Live)
and **Team**; your name (top right) is **Settings**. A group with more pages opens a panel with a line on what each page is for. On the first start, Home shows
**Get started** (your driver names, your result files, your team), ticked off by itself. A **?** next to terms like race pace level, virtual energy or stint
explains them in plain words. Pages keep the same layout between tabs, and grey placeholders stand in while your results are read.

| | |
|---|---|
| ![Home](docs/images/home.png) | ![Race Pace](docs/images/race-pace.png) |
| **Home** | **Race Pace** |

**Home**
- The live session (track, session, class position, time left).
- **Last 7 days:** most driven track, your biggest race-pace and best-lap gains, per track and class.
- Your recent sessions, with the one you're driving marked LIVE; one click opens it on Sessions.
- While you drive: **Open your live laps** (the lap viewer follows your session and adds every lap you finish).

**Sessions** (new in V4): every session you drove, newest first, with filters for class and type. Open one to see its best lap, optimal lap, race pace,
consistency and result, a chart and table of every lap (and why it does or doesn't count for your pace), and buttons to Race Pace and the lap viewer.
At the bottom, **Manage result files**: hide sessions someone else drove, give them to a guest, or delete them.

![Sessions: every session you drove](docs/images/sessions.png)

**Lap viewer** (new in V4): every recorded lap of a session, with speed, throttle, brake, gear and the time gap traced over the lap, next to a map you can
zoom and drag. **Compare with** nothing (the default), your fastest lap on this track, another lap, a team-mate's fastest lap or a lap file from a friend,
and both laps are laid over each other on the traces and the map. Move over the traces or drag the bar to move both cars round the track. **Turn by turn**
zooms into one turn: both lines with their braking points, what the other lap does differently, and one thing to try next session. The map draws the real
road (the game's own centre line and track width), so you see where you turn in, hit the apex and run out. **Save lap as file** to send a lap to a friend.

![Lap viewer: turn by turn against your fastest lap](docs/images/lap-viewer.png)

**Race Pace:** your personal pace sheet, read from the game's own result files, so every session you ever drove counts from the first start.
- **Your level** per class against the community "alien" lap times: race pace and qualifying pace, in categories from Alien to Offline.
- **Speed progress** over time, against the alien times or the class best.
- **Every track** with its best lap, optimal lap (your best sectors), race pace (no pit, out or incident laps) and category. A page per track shows progress there, the alien reference and your cars.
- **Filters:** class, race / qualifying / all sessions, game version, period, and how slow a lap may be before it's left out.

**Improve** shows what to work on next, in two tabs. Filter by class, and search or pick a track and layout. **Measure against** (new in V4): your
theoretical best, your fastest team-mate or the alien sheet, with the 3 turns where you lose the most and links straight into the lap viewer for each.

![Improve: what to work on](docs/images/improve.png)

*What to work on:*
- **Your next session focus:** your biggest opportunity in plain words, e.g. "Work on sector 2 at Bahrain: your usual S2 is 0.684 s slower than your best.
  It was your weakest sector in 5 of your last 5 sessions; the biggest loss is at Turns 9-10". The map shows only that sector in colour.
- **Weakness ranking:** tracks by what there is to find per lap, every sector by what you lose there and how much it varies, and the weaknesses that keep coming back.
- **Tracks behind your level**, and stale tracks (not driven for a while).
- **Time left on the table:** your best lap against your optimal lap, and your race pace against your best lap (consistency).

*Track study:* one track and car on a big map that follows the real track, timed live while you drive.
- **Turn by turn:** the lap is split corner by corner (from braking for a corner to braking for the next one), with the circuit's official turn numbers, coloured by where you lose time or vary most. Your weak spots are the three turns that cost you the most.
- **Tips from your fastest lap:** click a spot and see how your fastest lap drove it against how you usually do, e.g. "Brake 8 m earlier", "Carry 3 km/h more through the slowest point", "6 km/h better exit".
- **Theoretical best:** your best time on every ~600 m stretch added up, a lap you can really reach.
- **Driving lines:** compare two lines on the map: your best lap, your optimal lap (your best pieces put together) or any of your last 50 laps. You see where each one brakes, its slowest speed and where it's back on full throttle, side by side.
- Scroll to zoom in, drag to move.

![Improve: Track study with tips from your fastest lap](docs/images/potential.png)

## Strategy
![Strategy](docs/images/strategy.png)

**Endurance planner:**
- **Plans:** several of them, each with its event (track, class, car, race length in time or laps, planned green flag).
- **Start from sessions you drove:** tick one or more races or practice sessions and say how you drove each (normal, saving VE, or mixed). It reads
  your pace, VE use and tyre wear per lap from them together, leaving out pit, out and incident laps and early stops for damage, and works out **what
  lifting costs you** from a normal and a saving session. The **suggested strategy** shows every stint length with the VE per lap it allows, how much
  more you'd have to save, the lap time, the stops and the laps in the race, and marks the best: until it knows what lifting costs, the best without
  extra lifting, and for each lifting option how cheap lifting must be to be worth it. **Plan this** fills the plan in one click.
- **Stints:** from laps or virtual energy per lap, start energy, spare laps, and the time lost to a pit stop, a tyre change and a driver swap.
  **Fill from my result files** takes your real numbers. A last stint that doesn't need a full refill can **save** (fill only what it needs) or **push**.
- **Tyres:** change every N stints or by wear, with the sets available and the compound.
- **Drivers:** driving order, lap time, most stints in a row, and most / least drive time each.
- **Your own data per lap:** while you drive, each lap keeps the VE it used and the tyre wear left (the game's online result files have neither).

**Live:** a live race-pace screen for the race you're in, with the plan you pick; your plan itself is never changed.
- **Status bar:** **YOU CAN PUSH**, **ON TARGET** or **LIFT** (the VE you have left against the laps to the planned stop at this stint's average, so one lap a bit over doesn't turn it red), when to pit, and the pit stop in **your local time**, so you know when to be at the computer.
- **This stint:** last lap, stint average and fastest lap, VE per lap and left, top speed, and every lap.
- **Damage: repair?** The top speed on the longest straight, taken every lap at a point where you're still flat out. When it drops, it shows how much, since which lap, the lap time it costs (the same driver before and after) and whether a repair at the next stop earns its time back. It works while spectating too, when the game doesn't show a team-mate's damage.
- **Drivers in this race:** stints, laps, drive time, average and fastest lap, VE per lap.
- **Changes to the plan:** the rest of the race for other stint lengths (VE per lap allowed, push or lift, stops, laps at the finish), the best marked. **Use this** follows one of them live.
- **The race:** stints done turn green; the rest is planned again from now with each driver's real lap times, slower on used tyres (how much is measured from the race), up to the real end: the leader's line after the time, then yours.

![Live strategy](docs/images/live.png)

## Team and online
Everything online is **optional and off until you log in**. Click **Offline** in the top bar, **Log in with Discord**, confirm in the browser, and the pill says **Online**.
Log out and nothing is sent any more. Your login key stays in the app, encrypted on your PC. What is sent, and what never is, is listed on
[mylmuhub.com/sends](https://mylmuhub.com/sends/).

**Teams**
- A team is made on the website (**Me / Team**) or in the app (Team tab): you get an invite link, members join with it and have a role (owner, engineer, driver).
- **Overview:** the team's pace on the last race's track, who joined, the team's races. Click a member for their tracks, cars and race pace.
- **Team races:** the app finds your endurance events in your result files and adds them to your team, each once. Click one for its **review**
  (stints, stops, tyres, drivers, what worked, what if).
- **Race pace:** everyone's pace per track, one class at a time; a track you never raced together still shows what each of you drives there.
- **Live:** when a team-mate is racing, the Team tab shows their position, lap times, stint, virtual energy and fuel, and the car with every body part coloured by its
  damage. A summary goes out every 30 s; the full numbers only while someone is watching (every 2 s). Nothing is stored: it fades when they stop.
  You choose what you share in **Settings**.
- **Spectating:** pick a team-mate and the dashboard follows their car with their own live numbers (exact tyres, fuel, virtual energy, damage).
- When someone leaves a team their personal data goes; the races they drove with the team stay.

**Online laps and the leaderboard**
- Your fastest valid dry lap per track, car and game version goes online (Settings: switch it off any time, and *Make my laps public* is your choice).
- In the lap viewer, the **Leaderboard** drawer shows the best laps of everyone, by class, game version and car. Click a row to lay that lap over yours.
  The website has the same board; times only, no files, and a **Report** button for anything wrong.
- **Share:** send one lap, or a whole session, as a link. Whoever opens it sees the traces and the map. **Settings > Online** lists your links; **Stop sharing** ends them.

**Website and phone**
The website, **app.mylmuhub.com**, is made for phones and computers. Log in with Discord.
- **Me:** your level per class, personal bests, last sessions and race pace against the alien times. **Team:** your teams, members and races.
- **Live:** appears when a team-mate is driving, with position, laps, stint, virtual energy, fuel and the car. **Leaderboard** and **Shared** links too.
- **Settings:** your devices (sign one out any time), what you share, your name, **export** all your data and **delete** your account.
- The website only looks; changes are made in the desktop app (you can leave or make a team on the website).

![Team](docs/images/team.png)

## Settings
Click your name in the top right: your **driver names** and results folder, **Online** (log in with Discord, your teams, what you share, your shared links, your devices), **guest mode**, the **hub theme**
and **Windows**: **start with Windows** (on by default: quietly in the tray, no window, so it reads the game, keeps your team up to date and shares your live
data from the first lap) and **closing the window**: quit the app, or keep it running in the tray (next to the clock: it keeps reading the game, sharing your
live data and listening to your hotkeys; click its icon to open it again, right-click to quit).

![Settings](docs/images/settings.png)

## Guest mode and your result files
- **Guest mode** (Settings): a friend drives on your rig, on your account. Turn guest mode on with their name: they see their own data while they're there, and none of it mixes into your statistics. Their profile is kept: next time click **Drive again** and their data carries on. Or delete all of it in one click (files go to the Recycle Bin).
- **Manage result files** (bottom of Sessions): every result file with your laps. Tick the sessions someone else drove while guest mode was off, then hide them from your data, give them to a guest, take them back, restore them, or delete them.

## Everything else
- **Live and automatic:** Race Pace, Home, Improve and the best lap ever follow the session you're driving, without a restart.
- **Lap recorder (new in V4):** while you drive, every lap is kept on your PC with its line, speed, throttle, brake, steering, gear, RPM and the track width (about 30 readings a second). Settings shows what it records and what it costs. Your fastest lap per track and car is shared with your team (with race pace sharing on).
- **Light on your PC:** the game's data is read straight from LMU's shared memory, with no SimHub or plugins. Only what changed is sent and redrawn, and nothing animates continuously.
- **Your names:** several driver names for yourself (the game shows them slightly differently sometimes), and your team-mates' names for spectator mode.
- **Network access:** the dashboard on other devices at home, on private networks only, after one Windows permission. Each view has its own address.
- **Hub look:** a calm dark blue-grey, or light mode (Settings). The dashboard widgets keep their own themes.
- **Updates itself:** when a new version is out, the hub shows an update button with everything new since your version. Click the version number (top right) to look now. It downloads, checks and restarts; your settings and layouts stay.

## Getting started
1. Download **`MyLMUHub.exe`** from the [latest release](https://github.com/SKMots/MyLMUHub/releases/latest). Put it in a folder of your own, such as Documents\MyLMUHub (not Program Files: it updates itself there).
2. Start it. The hub opens. Click your name in the top right and enter your driver name(s) **exactly as in the game**.
3. Start Le Mans Ultimate and join a session. Click **Race Control**, then **Open dashboard**, and drag the window to your second monitor; **FULL SCREEN** (bottom right) or **F11** makes it full screen.

Needs Windows 10 or 11 with the Microsoft Edge WebView2 Runtime (already on Windows 11 and most Windows 10 PCs).
Settings live in `%AppData%\MyLMUHub`.

**Shortcuts:**
- **E** edits the layout.
- **F11** or the **FULL SCREEN** button (bottom right of the dashboard, next to HUB and SPECTATE) toggles full screen.
- **F12** opens the developer tools.

## Build it yourself
Requirements: Windows and the [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0).

```powershell
# run from source (needs the game running)
dotnet run --project src/MyLMUHub.App
# or build the single exe, like the releases
dotnet publish src/MyLMUHub.App/MyLMUHub.App.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeAllContentForSelfExtract=true -p:DebugType=none -o dist
```

A self-built exe doesn't update itself. **No .NET at all?** Open `src/MyLMUHub.App/wwwroot/index.html` in Chrome or Edge to see the dashboard on demo data; keys **1-5** switch the scenario.

### How it's put together
- **`MyLMUHub.Core`** (C#, no UI): reads the game's shared memory and turns it into numbers: standings, gaps, stints, pace and flags.
- **`MyLMUHub.App`** (WPF + WebView2): the windows, a small local web server with a WebSocket, auto-update and settings.
- **`wwwroot`** (plain JavaScript, no build step, no npm): every page and widget. All text formatting lives in `js/format.js`.
- The online service (website, teams, leaderboard) is a separate, private project; the app works fully without it.

"MyLMUHub" is the internal code name from the first version.

## Ideas, bugs and contributions
Ideas are very welcome: that's why this project is open source. Open an [issue](https://github.com/SKMots/MyLMUHub/issues) for a bug or a feature idea.
Pull requests are welcome too. Please keep them focused and keep the app light on CPU.

## Credits and notes
- Car-make logos are trademarks of their respective owners and are only used to identify the cars. The full-colour set comes from the open
  [car-logos-dataset](https://github.com/filippofilip95/car-logos-dataset).
- Reference lap times come from the community LMU laptimes sheet by Ohne Speed.
- Weather icons are based on [TinyPedal](https://github.com/s-victor/TinyPedal) (CC BY-SA 4.0).
- How to read the penalty types from the game was learned from [irdashies](https://github.com/tariknz/irdashies) (MIT).
- The driver names in the demo data are made up.
- Not affiliated with or endorsed by Studio 397 or Le Mans Ultimate. The game's SDK headers are not included.

## License
[MIT](LICENSE)
