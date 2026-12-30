<p align="center"><img src="docs/images/logo.png" width="128" alt="My LMU Hub logo"></p>

<h1 align="center">My LMU Hub</h1>

<p align="center"><b>See where your lap loses time, and follow your race on a second screen. Free, for Le Mans Ultimate.</b><br>
One Windows app, no SimHub, no install. Made for endurance racers, and for watching your team-mate drive.</p>

<p align="center"><a href="https://github.com/SKMots/MyLMUHub/releases/latest"><b>Download the latest release</b></a> · <a href="https://mylmuhub.com/"><b>Website: mylmuhub.com</b></a> · <a href="https://mylmuhub.com/dashboard/try/">Try the dashboard in your browser</a></p>

![Lap viewer](docs/images/lap-viewer.png)

## What you get
- **Lap viewer:** every lap you drive records itself. Lay it over your fastest lap, or another driver's, and see turn by turn where the time goes.
- **Race Control:** a live dashboard for a second monitor, built from widgets you move and resize.
- **Sessions and Tracks:** every session you drove, and your level on each track against the fastest drivers.
- **Strategy:** an endurance planner, and a live screen that follows the plan during the race.
- **Team and online (optional):** teams, a live view of your team-mate's car, an online leaderboard, and a website for your phone.

It reads the game's shared memory and your result files. It is light on CPU: only what changed is redrawn, and nothing animates all the time.

## The lap viewer: where does the time go?
Drive with the app open; there is nothing to press. Afterwards, open a lap:

- **Turn by turn:** what each turn costs you, the biggest differences there, and one thing to try next. The orange button takes you to the turn that costs the most.
- **Graphs and map:** time difference, speed, throttle, brake and gear under each other, next to both lines on the track.
- **Compare with anyone:** your fastest lap, any other lap of yours, a team-mate's, a driver on the online leaderboard, or a lap file from a friend.
- **Live laps:** while you drive, each lap you finish appears by itself, and the turn you were looking at stays open.

No laps yet? The app has an example lap you can open right away.

## Race Control: the live dashboard
![Race Control](docs/images/race-control.png)

Open it on this PC, or on a tablet, phone or second PC at home.

| Widget | Shows |
|---|---|
| **Leaderboard** | One class at a time: position, driver, tyres, virtual energy, sectors, best / last / 5-lap average, pit stops, interval, penalties |
| **Ahead / Behind**, **Relative** | The cars around you, with gaps and whether you gain or lose |
| **Top bar** | Position, time or laps left, last / best / current lap, live delta |
| **Fuel & virtual energy** | What's left, estimated laps, what to add at the stop, and a live goal: **PUSH**, **ON TARGET** or **LIFT** |
| **Tyres**, **Car**, **Damage** | Pressure, temperature, wear, brake bias, TC, ABS, and a car seen from above coloured by its damage |
| **Track map**, **Flags** | Learns each track by itself; cars in class colours; yellow stretches glow |
| **Weather**, **Track condition** | The forecast as cards (under each other or side by side), track and air temperature, dry / damp / wet |
| **Best lap ever**, **Race prediction** | Your best on this track and car; where everyone will finish from real race pace |
| **Twitch chat** | Your channel's chat, with emotes |

**Spectating:** when you're not in the car, the whole dashboard follows another car. If that team-mate also uses My LMU Hub, you see their exact tyres, fuel, energy and damage.

**Make it yours:** press **E** to move, resize and style widgets, pick a theme (Calm, Lime, Teal, Daylight, Navy), and keep several named **views** ("Race", "Qualifying") you can switch with keys or wheel buttons. It fits any screen shape. The **Race Control** tab in the hub holds the same settings without edit mode.

![Race Control settings](docs/images/racecontrol.png)

## Home, Sessions and Tracks
Your results are read from the game's own result files, so every session you ever drove counts from the first start.

![Home](docs/images/home.png)

- **Home:** your last session with the turn that cost you the most, how much faster you got, your team, and your recent sessions.
- **Sessions:** every session, newest first, with its best lap, race pace and result, and a bar per lap. Click a recorded lap or a turn to open it in the lap viewer.
- **Tracks:** your level per class against the community's lap time sheet (Alien to Offline), your race pace per session, the turns that cost you the most, and your place on the leaderboard.

![Tracks](docs/images/tracks.png)

## Strategy
- **Make the plan:** pick the track and the race length, and the app fills in the plan from your newest sessions there: your pace, energy use, tyre wear and pit stop. The questions (race, sessions to learn from, energy, drivers, tyres, last stint) are on the left, the stints big next to them. Click a stint to change its driver, laps or tyres, and compare five stint lengths with the best one marked.
- **During the race:** follows the race you're in with the plan you pick: when to pit, whether to push or lift, the rest of the race planned again from now with real lap times. With damage it shows the top speed and time you lose, the extra pit time, and whether a repair pays off.

![Strategy: make the plan](docs/images/strategy.png)

![Strategy: during the race](docs/images/live.png)

## Team and online
Everything online is **optional and off until you log in** (in the welcome window, or later with **Offline** at the top right). Log out and nothing is sent. What is and isn't sent is listed on [mylmuhub.com/sends](https://mylmuhub.com/sends/).

- **Teams:** make one on the website or in the app, share the invite link. Members get roles (owner, engineer, driver). The Team page opens on your last race together, or on the team-mate who is driving now. Click a race for its stints, laps, stops and what-if, a driver for their pace against yours, or a track for who is the fastest there. The app finds your team races in your result files by itself.
- **Live:** when a team-mate is racing, see their position, laps, stint, virtual energy, fuel and car damage. Nothing is stored.
- **Leaderboard and sharing:** your fastest valid dry lap per track, car and game version can go online (you choose). Tracks shows your place, **Compare** puts your lap next to another driver's, and you can share a lap or a session as a link.
- **Website** (app.mylmuhub.com): the same on your phone: your stats, your teams, who is driving now, your devices, export or delete all your data.

![Team](docs/images/team.png)

![A team-mate racing, live](docs/images/team-live.png)

## Getting started
1. Download **`MyLMUHub.exe`** from the [latest release](https://github.com/SKMots/MyLMUHub/releases/latest). Put it in your own folder, such as Documents\MyLMUHub (not Program Files: it updates itself).
2. Start it. Log in with Discord or stay offline, then pick your driver name on Home.
3. Drive a few laps with the app open, then open your first lap from **Sessions**.
4. For the live dashboard: click **Race Control**, then **Open dashboard**, and drag it to your second monitor.

Needs Windows 10 or 11 with the Microsoft Edge WebView2 Runtime (already on most PCs). Settings live in `%AppData%\MyLMUHub`.

**Keys:** **E** edits the layout, **F11** is full screen, **F12** opens the developer tools.

Also: **guest mode** (a friend drives on your account without mixing into your stats), **start with Windows** (quietly in the tray, so it records from the first lap), and **updates itself** when it starts (never while the game runs), with a list of what is new.

## Build it yourself
Needs Windows and the [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0).

```powershell
# run from source (needs the game running)
dotnet run --project src/MyLMUHub.App
# or build the single exe, like the releases
dotnet publish src/MyLMUHub.App/MyLMUHub.App.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeAllContentForSelfExtract=true -p:DebugType=none -o dist
```

A self-built exe doesn't update itself. Without .NET, open `src/MyLMUHub.App/wwwroot/index.html` in Chrome or Edge to see the dashboard on demo data (keys **1-5** switch the scenario).

- **`MyLMUHub.Core`** (C#, no UI): reads the game's shared memory and turns it into numbers: standings, gaps, stints, pace, flags.
- **`MyLMUHub.App`** (WPF + WebView2): the windows, a small local web server, auto-update and settings.
- **`wwwroot`** (plain JavaScript, no build step): every page and widget.
- The online service (website, teams, leaderboard) is a separate project; the app works fully without it. How the app talks to it: [docs/ONLINE-API.md](docs/ONLINE-API.md).

## Ideas, bugs and contributions
Open an [issue](https://github.com/SKMots/MyLMUHub/issues) for a bug or an idea. Pull requests are welcome: please keep them focused and keep the app light on CPU.

## Credits and notes
- Car-make logos are trademarks of their owners and only identify the cars. The full-colour set comes from the open [car-logos-dataset](https://github.com/filippofilip95/car-logos-dataset).
- Reference lap times come from the community LMU laptimes sheet by Ohne Speed.
- Weather icons are based on [TinyPedal](https://github.com/s-victor/TinyPedal) (CC BY-SA 4.0). Penalty types were learned from [irdashies](https://github.com/tariknz/irdashies) (MIT).
- The driver names and results in the pictures and demo data are made up.
- Not affiliated with or endorsed by Studio 397 or Le Mans Ultimate. The game's SDK headers are not included.

## License
[MIT](LICENSE)
