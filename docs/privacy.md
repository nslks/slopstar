# Privacy and recovery

## What stays where

| Data | Place | Removed |
| --- | --- | --- |
| Songs and their entries | Data volume | When you delete the song |
| Volumes and switches | Data volume | With the volume |
| Recognition models | Data volume, `cache/` | With the volume |
| Unfinished files of a song | Data volume, `temporary/` | When preparation ends or the song is deleted |
| Voices | Memory of the browser, at most 43 ms per microphone | At once |
| Names, microphone choice | Memory of the page | When the tab closes or reloads |
| Phones | Name and voice go directly to the browser of the game. Redis holds the connection descriptions with local addresses, without names | After a minute. The random guest ID stays up to 12 hours |
| Points, sung pitch | Memory of the page | When you leave the results |

The page sends no names, sound, pitch or points to the application. It uses no cookies and no browser storage. Nothing reports usage to anyone.

SlopStar contacts YouTube for titles and videos that you add, and the model hosts Hugging Face and Meta once for the recognition models. Menus and prepared songs work without internet.

The game answers on this computer only. Compose publishes its port on `127.0.0.1`, Redis has no port, and the application refuses requests for other host names or from other websites. Everyone who uses this computer can use the library, because there is no login.

Only if you start the [service for phones](phones.md), the network can reach one more port. It serves the page to join and nothing else.

## How it is checked

`make e2e` plays rounds in three browsers with simulated singers and inspects all requests and the browser storage. Afterwards it searches the data folder and the log of the application for the name of a singer.

On 2026-12-31 the running installation was reached through `127.0.0.1` and refused connections through the LAN address of the same computer. See [the installation](deployment.md#check-that-it-is-local).

## When something goes wrong

| Situation | What happens | What you can do |
| --- | --- | --- |
| Tab closed or reloaded during a round | The round is gone, songs and volumes stay | Start again. Another tab can take over at once |
| Browser crashed or computer slept | Another tab waits for up to 15 seconds | Wait |
| Microphone unplugged | The round pauses, points stay | Reconnect it or continue without the singer |
| Phone locked, closed or out of reach | The round pauses after about three seconds, points stay | Unlock it, join again with the same name or continue without the singer |
| Application restarted during a round | The media stop once their buffer ends | Reload the page |
| Worker or computer restarted during preparation | The song continues with the stages that are left | Nothing |
| YouTube or the network fails | Three automatic retries within about 6 minutes | Use Try again later |
| Not enough memory for a model | Three automatic retries, then an explanation | Give Docker more memory. 4 GB are enough if nothing else runs |
| Less than 6 GB of free space | Preparation stops before the download | Free some space, then use Try again |
| Damaged volume settings | The defaults apply | Change any volume to repair them |
| Damaged or missing song files | The song cannot be played, the game continues | Delete the song and add it again |
| Invalid link, long video, private video | An explanation, nothing is stored of the video | Choose another one |
