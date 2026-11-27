# AEROFLOW Firebase-connected frontend

## Before publishing
1. Open `script.js`.
2. Replace `PASTE_YOUR_API_KEY`, `PASTE_YOUR_MESSAGING_SENDER_ID`, and `PASTE_YOUR_APP_ID` with the exact values from Firebase Console > Project settings > Your apps > Config.
3. Confirm `databaseURL` matches the URL shown in Realtime Database.
4. Commit the updated files to your GitHub repository.

## Firebase setup
- Enable Authentication > Email/Password.
- Create your administrator user in Authentication > Users.
- In Realtime Database > Rules, use rules restricted to your administrator UID.
- Do not use public read/write rules.

## Database paths expected
- `sensors/temperature`
- `sensors/humidity`
- `sensors/airVelocity`
- `ventilation/command`
- `ventilation/mode`
- `ventilation/actualState`
- `devices/master/lastSeen` (Unix epoch milliseconds, updated by ESP8266 every 5 seconds)
- `devices/master/name` (controller name)

The page reads these paths and writes only `ventilation/command` and `ventilation/mode` when the administrator uses the controls. This installation uses one ESP8266 master controller; the DHT22 is directly connected to it, not a separate slave node. The website marks the controller ONLINE when its `lastSeen` heartbeat is no older than 15 seconds, otherwise OFFLINE.

## Important
This frontend uses Firebase's browser module SDK from Google's CDN. It does not require npm or a build tool. Keep your Firebase Realtime Database rules locked to authenticated users. Never publish an administrator password or private service-account credentials.


Controls write directly to the child paths `ventilation/command` and
`ventilation/mode`. This matches Firebase Realtime Database rules that grant
write access to those child nodes without requiring write access to the
`ventilation` parent object.


Brand assets supplied by the project owner:
- logo-amihan.svg
- fan.svg
- Lucidity-Condensed.ttf

The dashboard uses the supplied Lucidity Condensed font for headings and restores the AMIHAN teal/aqua visual theme. Chart creation uses independent Chart.js configuration objects to avoid structuredClone failing on callback functions.
