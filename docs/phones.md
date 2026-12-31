# Phones as microphones

This feature is optional and experimental. USB microphones remain the better choice, because phones add delay. [ADR 0015](adr/0015-phone-microphones.md) explains the design.

## Set up

Find the address of the computer in your network. On macOS run `ipconfig getifaddr en0`, on Linux `hostname -I`. Then start SlopStar with the service for phones:

```sh
SLOPSTAR_PHONE_HOST=192.168.0.10 docker compose --profile phones up --build --wait
```

The service uses port 4443. `SLOPSTAR_PHONE_PORT` changes it. A firewall on the computer must allow this port and the browser. To stop only this service, run `docker compose --profile phones stop phones`.

## Join

1. Choose a song. In the lobby select **Add phones**.
2. Connect the phone to the same Wi-Fi and scan the code.
3. The phone warns that the connection is not private. The computer made its own certificate, so no authority vouches for it. Continue anyway. Do this only for the address that the screen shows.
4. Enter a name, select **Join as a microphone** and allow the microphone.

The phone takes the next free place, up to four singers in total. Others wait until a place is free. It shows the name, the color, the connection and the level, and it can mute itself or leave. The code ends after 10 minutes or when you close the dialog. Phones that joined stay connected across songs.

If a phone disappears during a song, the round pauses. A short interruption heals by itself. If the page was closed, select **Add phones** in the pause, scan the new code and enter the same name to get the place back.

## Limits

- Keep the page open and the phone unlocked. The page keeps the screen on where the browser allows it.
- You do not hear phone voices through the speakers.
- Networks that isolate devices from each other, such as many guest networks, do not work.

## Measured

Tests in containers on one computer connect two phones in Chromium or Firefox to a game in Chromium, Firefox and WebKit. From a change of the voice until the game shows its level it took 75 to 190 ms in 32 samples with one browser at a time, without growing. The figure includes the smoothing and drawing of the meter. With all three browsers at once on the same computer single values reached 920 ms, so a busy computer matters. None of this says anything about Wi-Fi.

## Not tested yet

No real phone has been connected. These points are open:

- Safari on iOS and Chrome on Android, including the certificate warning and the permission
- Delay, jitter and gaps on real Wi-Fi, and whether the estimated delay is right for scoring
- Locking the screen, calls and switching to another app
- Two phones together with two USB microphones
- Isolated networks and firewalls

To check, join with one phone, sing a verse in tune and compare the hit rate with a USB microphone. Lock the phone during a song. The round must pause within about four seconds.
