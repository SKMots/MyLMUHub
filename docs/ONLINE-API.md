# What My LMU Hub sends to the online service

The desktop app is fully offline unless **Online** is switched on (log in with Discord: **Offline** at the top right, or in Settings). Online off = the app makes **no** calls to the service.
Online on = only the calls below, to `https://app.mylmuhub.com` (the product site `mylmuhub.com` is the same server). The server code is private
(it keeps accounts and the leaderboard fair); this page and the app's own source (`OnlineClient`) are the full list of what leaves your PC.
The plain-words version for players is on https://mylmuhub.com/sends/ ; what the server keeps is on https://mylmuhub.com/privacy/ .

## Login
- `GET /auth/app?c=<sha256 of a random secret>&pc=<PC name>` opened in your browser (Discord login, then you confirm "Log in the app on <PC>").
- `POST /api/v2/auth/app/poll {secret}` -> a device key. The server keeps only its hash; the app keeps the key in `%AppData%\MyLMUHub`.
- Every later call sends the key as a bearer token. The User-Agent is `MyLMUHub/<app version>`: the server keeps the version per device. `POST /api/v2/logout` signs this device out; `GET/DELETE /api/v2/devices[/id]` list / sign out devices.

## Sent automatically (Online on)
| Call | Body | When |
|---|---|---|
| `POST /api/v2/me/laps` | one lap file (gzip, base64): track, car, class, game version, wet/dry, trace of speed / throttle / brake / gear / x,z. **Driver name and exact start time are removed first.** | your fastest valid dry lap per track + car + game version, when you beat it |
| `POST /api/v2/me/pace` | per track + car: race pace, best lap, laps (numbers only) | after your pace sheet changes |
| `POST /api/v2/me/public {public}` | the "Fastest laps" switch in Settings | on login and when you change it |
| `POST /api/v2/me/name {name}` | your display name | when you change it in Settings |

## Sent only when you click
| Call | What |
|---|---|
| `POST /api/v2/me/shares {laps:[...]}` | **Share lap / session**: those valid laps (1-60, one track and car), kept 3 days. `DELETE /api/v2/me/shares/{id}` = Stop sharing. |
| `POST /api/v2/teams/{id}/results` | a team race's results + lap rows, once per race, to a team you belong to |
| `POST /api/v2/laps/{id}/report {reason}` | Report on a leaderboard row (one of 4 reasons) |
| `POST /api/v2/teams`, `POST /api/v2/join/{code}`, team settings | team management |

## Read only (nothing of yours is sent)
`GET /api/v2/me`, `/me/laps`, `/me/pace`, `/me/shares`, `/me/export`, `/teams`, `/teams/{id}/laps|pace|results`, `/laps/{id}/file` (a leaderboard / team lap you
clicked), `/leaderboard`, `/leaderboard/tracks`, `/community` (the project's Discord link).
Public, no login: `GET /api/v2/public/board[/tracks]` (the website's leaderboard: names, cars, times), `GET /api/v2/s/{code}` and its file (a share link).

## Live
`POST /api/v2/live` while you drive (Online on, "Live sessions" in Settings not off): every 30 s a SUMMARY (track, session, car entry, driver name, lap,
position, time left). The answer says whether a team-mate watches you; only then, every 2 s, the full data too: car (tyres, damage, energy, fuel, settings),
top bar (lap times) and this session's laps. `DELETE /api/v2/live` when you stop. The server holds it in memory only (gone 75 s after the last send) and
shows it only to people who share a team with you. `GET /api/v2/live` (team-mates driving: summaries) and `GET /api/v2/live/{id}` (watching one of them)
send nothing of yours.

## Never sent
Your game folder, screenshots, other files, your Windows user name, strategy plans, layouts, settings, recorded laps other than those above.
