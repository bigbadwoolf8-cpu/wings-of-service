# Steam setup

The game is ready to ship on Steam. These are the steps on the Steamworks side.

## Achievements

Create these achievements in Steamworks. The API name is what the game unlocks.

| API name | Name | Description |
|---|---|---|
| FIRST_SORTIE | First sortie | Complete any sortie. |
| WINGS | Wings | Finish flight training and join a squadron. |
| FIRST_KILL | Splash one | Shoot down an enemy aircraft. |
| ACE | Ace | Shoot down 5 enemy aircraft in total. |
| DOUBLE_ACE | Double ace | Shoot down 10 enemy aircraft in total. |
| HELO_HUNTER | Rotor down | Shoot down an attack helicopter. |
| TRAP | Trap | Land on a carrier and catch a wire. |
| NIGHT_TRAP | Night trap | Catch a wire on a carrier at night. |
| OK_THREE | OK three-wire | Catch the target wire on a carrier. |
| SUPERSONIC | Through the barrier | Fly faster than sound. |
| MACH2 | Mach 2 | Fly at twice the speed of sound. |
| LOW_FAST | Below the radar | Fly below 30 m above the ground at over 900 km/h for 10 seconds. |
| CONVOY | Road closed | Stop a convoy on an interdiction mission. |
| SINKER | Sink them | Complete a maritime strike. |
| SEAD | Wild Weasel | Complete a SEAD mission. |
| DEEP | Deep strike | Complete a deep strike. |
| SURVIVOR | Brought her home | Complete a sortie with more than half the aircraft damaged. |
| OP_WON | Ceasefire | Win an operation in the dynamic campaign. |
| CENTURION | Centurion | Fly 100 squadron missions in one career. |
| PAINTER | Nose art | Paint your own aircraft in the paint shop. |
| PHOTOGRAPHER | Say cheese | Save a picture in photo mode. |
| REPLAY | Debrief tape | Watch the replay of a sortie. |
| ALL_NATIONS | Four flags | Fly for each of the four nations. |
| LAN | Wingman wanted | Fly a multiplayer sortie on the network. |

## Starting through Steam

Put a file named `steam_appid.txt` with the app ID next to `Wings of Service.exe`. The game then starts the Steam API (achievements, overlay) through `steamworks.js`. Without the file the game runs as it does now.

Install the bridge before building a Steam build: `npm install steamworks.js`.

## Steam Cloud

Careers, settings and achievements are saved as JSON files in one folder:

`%APPDATA%\Wings of Service\saves`

In Steamworks, under Steam Cloud, Auto-Cloud: root `WinAppDataRoaming`, subdirectory `Wings of Service/saves`, pattern `*.json`, recursive off.

## Updates outside Steam

The game checks the newest GitHub release of `bigbadwoolf8-cpu/wings-of-service` at start. A release needs a tag such as `v4.0.1` and an asset whose name matches `Setup*.exe`. The game offers to download and run it. The repository must be public for the check to work without a token. Steam builds can switch it off in Settings, Gameplay, or ship with `updates` set to `off`.
## Store assets

The `steam` folder holds everything for the store page:

- `steam/STORE.md`: short description, the "About this game" text, system requirements and tags.
- `steam/achievements/`: an icon for every achievement above, at 256 px and at 64 px in colour and greyed out (for the locked state).
- `steam/screenshots/`: in-game shots at 1920×1080 taken in photo mode, with the HUD hidden.
- `steam/capsules/`: header, small, main and vertical capsules and the library hero.

## Internet play

The game connects players directly. The host's router has to forward TCP port 47812, and the game asks it to by UPnP when "Open to friends on the internet" is ticked. Where that fails, `server/relay.js` is a small relay that any machine with a public address can run (`node relay.js`, TCP 47813). It is installed with the game in `resources\server`.
