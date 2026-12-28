# First Commerce Screens

**Existing church deployment** — [Open the portal](https://first-commerce-screens.long-paper-dd7f.workers.dev). Production uses D1 and private Workers KV. For updates from a clean checkout run `npm ci` then `npm run deploy -- --config wrangler.production.json` after Cloudflare authorization. Keep the existing database and namespace. Skip the new installation steps below. KV changes may take a minute to propagate. Check the Workers Free and KV usage limits in Cloudflare.

Self-hosted church signage. A Cloudflare Worker serves the portal and API, D1 stores configuration, and a private R2 bucket holds uploads. Each Raspberry Pi runs a local cache and a Chromium kiosk. OBS stays connected to Restream. A second output goes to the Pi players over church Wi-Fi via MediaMTX on the Windows OBS computer. Only the live feed depends on that computer.

This is a pilot build. Keep the original Yodeck cards until the rehearsal below succeeds.

## 1. Deploy the portal once

On a trusted computer with Node 24, Git and a browser, clone the GitHub repository, enter the project folder and run these commands in a terminal. Cloudflare login is only for deployment. Enable Workers, workers.dev and R2 on your account first.

```sh
npm ci
npx wrangler login
npx wrangler d1 create commerce-screens
```

Copy the new database UUID over the all-zero database_id in wrangler.jsonc. Keep just one DB binding. If Wrangler offers to change the file automatically, decline and edit that value yourself. Then run

```sh
npx wrangler r2 bucket create commerce-slides
npx wrangler d1 execute commerce-screens --remote --file schema.sql
npm run deploy
npx wrangler secret put SETUP_CODE
```

Enter the one-time setup password at the secret prompt. It is deliberately absent from Git. Prefer a fresh random code if this conversation has been shared. Open the HTTPS workers.dev URL printed by deploy and use **First-time setup**. Enter the code and a different long private password. Once signed in, run `npx wrangler secret delete SETUP_CODE`. The database allows only one initial setup. A new login replaces the previous 12-hour admin session. No ChatGPT account is involved. Save the password in a password manager.

**Cost controls.** Use Workers Free. Check [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [R2](https://developers.cloudflare.com/r2/pricing/) before enabling services. R2 can require billing details and charge overages. There is no hard spend cap in this app. Four players checking every 10 seconds make about 34,560 sync requests per day plus uploads, downloads and admin use. Heartbeat database updates are throttled to roughly every 30 seconds unless status changes. Keep storage well below the free allowance, check usage and set billing alerts. An interrupted upload or leaving before publishing may leave an unused R2 object. Review the bucket before removing anything. Never make it public.

## 2. Prepare displays

1. On **Schedule** check the church time zone, for example America/Chicago. It defaults to the browser's zone. Do not add live windows until the feed is configured.
2. On **Screens** rename the three example screens. Add a fourth when needed. Rotation specifies the image correction. If the TV is mounted clockwise, try counterclockwise correction. Set individual volume, including zero for silent displays. Publish.
3. On **Media** upload licensed local files, at most 90 MB each. Use PNG, JPEG or WebP graphics, 1080p or smaller H.264 MP4, and MP3 audio for compatibility. Wait for uploads to finish and publish. All players cache the entire library. Allow enough free space for it on every card.
4. On **Playlists** add slides, reorder and set still durations. Under **Audio** create a playlist, add uploaded tracks and select **Use on all screens** to share it across existing and future screens. Override **Background audio** per screen or choose **No music** to silence only the background tracks. Videos play muted under the music. The two loops run independently against a shared epoch. Screens sharing an audio playlist synchronize independently of their slides. Normal artwork fits without cropping, with margins when proportions differ. Set the playlist clock here. Publish.
5. Under **Layouts** add service artwork, then drag the clock and 16:9 window. Width controls size. Preview both orientations. Service artwork fills the canvas and may crop. Use the same layout when it fits, or create separate layouts and target individual screens. Check that all elements stay inside the preview. To center a 100% wide window on a 9:16 canvas set left to 0 and top to 34.18%.
6. **Overview** shows last heartbeat on refresh. Live controls publish pending edits too. Allow about 12 seconds plus stream startup for a manual change, longer during downloads. Schedule known transitions in advance. End live temporarily forces normal playback. Resume schedule clears the override. Extend applies to a manual override. To extend a scheduled service use Go live now with the remaining minutes. One override is stored at a time.

## 3. Install each player

Use a spare microSD card. With Raspberry Pi Imager write **Raspberry Pi OS Lite 64-bit Trixie** for Pi 4. Configure a dedicated user, country, Wi-Fi, hostname, correct time zone and SSH key. Use a trusted private network that permits devices to communicate. Connect HDMI before boot. Sign in via SSH.

Copy the player folder from your checkout to the Pi, excluding node_modules and cache. One way from the project root on your computer is

```sh
git archive -o player.tar HEAD player
scp player.tar signage@lobby.local:
ssh signage@lobby.local
tar -xf player.tar
bash player/install.sh
sudo reboot
```

Substitute your username and hostname. Enter the portal origin without a path and the unique token from **Screens → Pair this player**. The installer changes console autologin, screen blanking, browser policies and startup on a dedicated device. No GitHub credentials are needed on the Pi. After initial sync it should boot straight into playback. If HDMI audio is wrong use `wpctl status` and `wpctl set-default ID` as the Pi user.

The kiosk has no on-screen controls. Keep keyboards, touch devices and USB ports inaccessible. Kiosk mode is not physical tamper protection. Secure SSH, restrict physical access and disable unused input devices. Boot messages can appear before Chromium starts. The server restarts via systemd. A launcher monitors browser heartbeats and restarts a stalled kiosk. Troubleshoot with `journalctl -u commerce -f` and `curl http://127.0.0.1:3300/health`. Replacing a token blocks future sync with the old token after publication. It does not erase cached files. Re-provision the Pi with its new token.

## 4. Windows live relay

1. Reserve a LAN IP for the OBS computer. Install [MediaMTX v1.23.0 for Windows](https://github.com/bluenviron/mediamtx/releases/tag/v1.23.0) and FFmpeg with libopus on PATH. Copy streaming/mediamtx.yml beside mediamtx.exe. From PowerShell in that folder run `.\mediamtx.exe .\mediamtx.yml`. Keep it running during services. Optionally use Windows Task Scheduler at login with that working directory.
2. On Windows Firewall allow inbound TCP 8889 and UDP 8189 **only from the Pi addresses** on the private network. Do not port forward. Playback is unauthenticated on those allowed hosts. If the PC advertises a wrong adapter, add `webrtcAdditionalHosts: [192.168.1.42]` with its actual LAN IP to the YAML. Prefer Ethernet for the OBS PC and strong 5 GHz Wi-Fi for the players.
3. Leave the main OBS stream set to Restream. Add an independent local RTMP output with a compatible multiple-output plugin, or use OBS Advanced Output → Recording → Custom Output (FFmpeg) → Output to URL if you do not need the recording slot. Set the full URL to `rtmp://127.0.0.1:1935/input` (or server rtmp://127.0.0.1:1935 and key input). Use FLV, H.264 baseline 720p30, no B-frames, 1-second keyframes and AAC stereo. Start that second output before the service. If using the recording slot enable automatic recording when streaming and rehearse it. The relay copies video and converts audio to Opus. No Restream key goes to the portal.
4. In **Schedule** enter `http://192.168.1.42:8889/service/whep` with the real reserved IP. Add a weekly window or a specific date, local start, duration and layout. First matching rule wins. Publish. Players request the stream at the start and continue regular slides until frames arrive. Startup delay and live latency depend on Wi-Fi and codecs. Remote management works off-site, while video stays on the church network.

## 5. Rehearse before replacing Yodeck

- Check the sample player after a cold boot with no input devices. Verify orientation, audio, clock, and Wi-Fi reconnect. Check a second Pi running the same playlist for drift. Timing is best effort, not sample-accurate. Use one audio source per acoustic area if echoes are audible.
- Start both OBS outputs. Verify Restream separately. Schedule a short window, reboot mid-service, stop and restart OBS, try the manual override and verify the timed return. Measure delay with a stopwatch visible to the camera. Recheck with all four players.
- Disconnect WAN while keeping Wi-Fi up. Confirm cached slides continue and a scheduled local feed still works. After a power loss the Pi 4 needs network time or an external real-time clock for correct scheduling. New edits require cloud connectivity.
- Only move the remaining screens after the pilot passes. Power off and restore the old card to roll back.

## Development and updates

Use Node 24. Run `npm ci`, set a disposable SETUP_CODE in a local .dev.vars file, then run `npx wrangler d1 execute commerce-screens --local --file schema.sql` and `npm run dev`. Local D1 and R2 are isolated. Run `npm test` and `npx wrangler deploy --dry-run`. For local playback run `npm ci` in player and start `node server.js` there with PORTAL and TOKEN environment variables. Open http://127.0.0.1:3300. Normal browsers can block autoplay.

Edit anywhere with Git. Commit the real database ID if desired, never passwords or API tokens. Run `npm run deploy` on an authorized computer to publish portal code. For reviewed player updates copy the updated player folder over SSH, preserve cache, run `npm ci` in that folder and reboot. Content and schedule updates are automatic. Software deployment is manual.

## Test without a Pi

In Screens choose **+ Add browser screen**, assign a playlist and publish. Choose **Open browser screen ↗** on that card. Allow pop-ups for the portal and click inside the new window once for sound. The window shows an upright portrait or landscape display using the same scheduling and playback code as the Pi. With an empty playlist it shows Welcome. Publish edits to update the window within about five seconds. Keep the portal signed in for media access. Close the window to disconnect or remove the card and publish to revoke it.

Select the browser screen as the destination before testing a live override. All screens includes physical displays. Live playback requires a reachable WHEP endpoint and browser permission for local network access. An HTTPS portal may require an HTTPS relay. Browser tests do not exercise the Pi cache or boot process.

### Optional Windows relay installer

The per-user installer in [streaming/windows](streaming/windows) replaces the manual relay installation step. Read the [rehearsal guide](streaming/windows/Read%20me.txt) before use. Run setup between services with OBS closed. It installs no OBS plugin, firewall rule, startup task or service. It leaves Restream and OBS settings alone. To rebuild, run `python build.py` from streaming/windows with Python 3 and NSIS 3 on PATH. The installer needs internet for a checksum-verified FFmpeg download. The generated executable is unsigned.

### Deploy a private preview snapshot

From the Codex project root run `npm run predeploy` and `python rollout/package.py` with the preview data under .wrangler/portal. Treat the resulting ZIP and extracted directory as private. Never commit or share either. The snapshot excludes login details and temporary overrides, rotates screen IDs and fills an empty relay URL with the church LAN endpoint. Extract to a new folder. Use Node 24 LTS and run Deploy.cmd on Windows or `npm ci && node deploy.mjs` on macOS/Linux. Use an account with Workers Free, workers.dev and R2 enabled. Review the account and billing before confirming. For retries use the same folder and account. Keep wrangler.json for future updates. After setting your password run `npx wrangler secret delete SETUP_CODE` from the deployment directory.

### Automatic live layouts

Create one layout for each orientation under Layouts. Select Portrait or Landscape and upload artwork in the same aspect ratio. Move the video by dragging inside it. Pull any corner to resize around the opposite corner. A 16:9 window preserves the full service frame. Legacy layouts initially appear as portrait. Use separate saved layouts for different placements.

Under Screens choose a layout for **When the feed starts** only on participating displays. Publish changes. Off keeps normal playlists and existing schedules. A targeted manual override takes priority, followed by a scheduled window and then the automatic choice. End live suppresses automatic playback for the override duration. The player checks the configured WHEP feed locally. Any incoming video, including rehearsals, triggers automatic screens. Once frames arrive the player pauses background music before raising live volume. When the feed ends or stalls for 3.5 seconds, it returns to the current playlist position. Live audio respects mute and screen volume. No live audio track means silence during live video.

Refresh browser players for new code. Update previously installed Pi player files and reboot before using automatic layouts. The Windows relay permits the Pi player origin by default. The cloud browser player also needs LAN access, browser permission, and the portal origin allowed in MediaMTX webrtcAllowOrigins. HTTPS browsers may require a trusted HTTPS relay. Keep the relay private.

## Windows SD card migration

See [the migration guide](setup/Readme.txt). Run `bash setup/package.sh` from a committed checkout to bundle the tracked player with the wizard. Run `pwsh -File setup/Test.ps1` for simulated backup tests.
