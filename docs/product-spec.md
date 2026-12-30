# SlopStar product specification

Approved product baseline · 2026-12-30 · Product interview Q1–Q90

SlopStar is a browser karaoke game for private gatherings. One shared screen shows a music video, lyrics and pitch targets. One to four players sing the same melody for points. The host can add songs by YouTube URL while another song is playing.

The repository is public. Each installation is independent and private by default. The project targets personal, non-commercial use. The MIT license permits commercial reuse of the code and grants no rights to third-party media.

## 1. Access and sessions

- Support a self-hosted VPS with a dedicated domain and local Docker operation. Internet access is expected. An operator may explicitly disable access protection for a suitably isolated local installation.
- Only the instance owner can generate one-time invitations and revoke authorized browsers. Opening a link shows a confirmation page. Activating it once authorizes that browser across visits. Reuse fails. Clearing browser data or switching browsers requires a new invitation. Anyone holding an unused invitation could claim it first.
- Everyone with full access can change shared settings, manage the library and start a session. No user accounts, shared password or player profiles.
- One active game session per instance. A second full client sees an in-use notice. No parallel rooms, spectators or remote control. Temporary microphone connections remain possible.
- A session can span successive independent rounds. Each round is one full song. Names and microphone assignments carry over within a session. Results never accumulate or persist.

## 2. Library and preparation

- Show Play, Song Library, Add Song and Settings on the main menu. Support all primary screen actions equally by mouse and keyboard.
- Accept only a YouTube video URL. Detect title and artist automatically. Allow correction before adding and later editing. Match duplicates by video ID across URL formats and point to the existing entry. Allow distinct videos of the same song.
- List a new entry immediately. Show queued, processing, ready or failed. Use a progress bar when measurable and a named processing step otherwise. Explain failures and allow retry or deletion. Only ready entries can be selected for play or random selection.
- Prepare songs automatically in the background. Keep the current round playable throughout. Reuse permitted prepared data across sessions. Prefer existing open-source tools where validated. No manual lyrics or note editor.
- Target original-language lyrics with syllable timing, pitch targets with durations, golden notes, synchronized video and independent control of backing music and vocals. Support any language the recognition pipeline can handle. See section 7 before implementing these targets.
- Use a TV-friendly tile grid with thumbnail, artist, title, duration and preparation status. Search title and artist together. Sort by newest addition, artist or title. Start a short preview after about two seconds of focus when supported.
- Anyone with full access may delete an entry after confirmation. Remove associated stored data permanently. Prevent deletion during playback of that song. No trash, favorites, tags or genres.

## 3. Round flow

1. Choose a playable song or use random selection.
2. Enter display names, assign microphones and select difficulty per player. Show a live level meter for each player in the lobby.
3. Start a countdown and play the full song. One player gets solo scoring. Two to four compete simultaneously. No separate mode selector, split duet parts or unscored mode.
4. Allow pause, resume, restart, audio adjustments and abort. No skip action, short versions, playlists or multi-song competition.
5. On completion show rank, name, score, hit rate, golden notes hit and difficulty. Highlight the winner. Offer replay, another song or main menu.
6. Discard results when leaving the results screen. No leaderboards or statistics, including per-song records.

## 4. Scoring and presentation

- Score pitch and timing. Ignore octave differences, lyrics and pronunciation. Humming the correct melody can earn full credit.
- Easy, Normal and Hard differ in pitch tolerance. Score notes according to hits and duration. Golden notes grant bonus points. Maximum points vary by song. Show a percentage hit rate separately.
- Show a target bar for each note, a time cursor, a live sung pitch trace and colored fill on hits. Give each singer a separate lane, name, live score and line-level feedback. Use blue, red, green and yellow in player order. Highlight golden notes and successful hits.
- Maximize video area within permitted player layout rules. With four singers, place two lanes above and two below. Share one syllable-highlighted lyric line and show the next line. Show song progress. Leave lanes empty during instrumental sections without a separate countdown.
- Use an original early-2000s digital jukebox design. Make the song grid the jukebox selector. Suggested details include chrome, illuminated controls, translucent panels and a disc animation on selection. Preserve TV readability. Rendering technology remains open.

## 5. Microphones and audio

- Support mixed USB and smartphone microphones from the first playable release, up to four total. Detect available devices with permission, allow explicit assignment and prevent duplicate assignment. No manual calibration screen or mandatory calibration ritual.
- A temporary QR link lets a phone join only the active session as a microphone. The player enters a name and grants microphone access. Show name, color, connection status, input level, mute and disconnect. Request screen wakefulness where supported. No app installation, lyrics, library access or gameplay controls on the phone.
- Pause automatically on microphone loss. Offer reconnect, remove the player and continue, or abort. Verify phone locking, backgrounding and USB removal. Never record or retain player audio.
- Let players hear their voices live through the main speakers. Test latency, feedback and fair timing across mixed devices. Phone browsers need a secure context for microphone access. Plain HTTP on a LAN IP is insufficient.
- Persist volume settings across restarts. Allow music and effects to be disabled independently. Use original electronic menu music and sounds for navigation, confirmation, countdown, golden notes and victory.

| Control | Default |
| --- | ---: |
| Master | 100% |
| Backing track | 100% |
| Original vocals | 25% |
| Each microphone | 75% |
| Effects | 50% |
| Menu music | 30% |

## 6. Decisions still needed before the relevant implementation

- Define pitch tolerances, duration weighting, golden note selection, hit-rate denominator, ties and ranking across difficulties. Ensure the same performance can be evaluated reproducibly.
- Specify owner setup and recovery, lost sessions and how a host identifies browsers for revocation.
- Validate four simultaneous inputs, phone monitoring latency and secure local phone pairing. Document tested hardware, browsers and network conditions.
- Decide Q79 after the feasibility review. Permanent playback after source removal is desired but unconfirmed. Do not silently substitute a different video or discard a library entry.

## 7. First epic and feasibility gate

The only accepted song source is YouTube. The standard embedded player does not expose separate vocal and backing controls. YouTube restricts media storage, audio separation and overlays. Private hosting does not itself grant permission. A URL alone does not establish a right to retain a playable copy.

The first epic must document the permitted media path and test automatic lyrics, pitch, timing, mixing, synchronization, source removal, recognition quality, VPS resource use and concurrent playback. Use authorized test material. Report each target as demonstrated, blocked or unresolved with evidence and reproducible test conditions. If the combined requirements cannot be met, return the product decision to the owner before building dependent features. Local file import is outside scope.

References include the [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies), [player requirements](https://developers.google.com/youtube/terms/required-minimum-functionality), [player API](https://developers.google.com/youtube/iframe_api_reference) and [browser microphone requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

## 8. Delivery and documentation

Use English for the UI, code, repository documentation and GitHub issues. Publish the source under MIT. Plan automated GitHub Actions builds, versioned public container images on GHCR and documented Docker Compose startup. No application code before architecture review and technical issue refinement.

After product approval, establish the public repository, README, AGENTS.md, glossary, contribution guide, issue and PR templates and linked product, design, gameplay, architecture, development and deployment documentation. Track work in GitHub parent issues and sub-issues with explicit dependencies. Each issue must state context, goal, requirements, acceptance criteria, exclusions, dependencies, tests and relevant documentation links.

Record significant decisions in [Architecture Decision Records](adr/README.md). Discuss architecture after the functional backlog exists. Document the agreed design, refine technical issues and start with the feasibility epic.
