Source: https://github.com/komoot/photon/issues/976
Title: Connection refused (blocked?) · Issue #976 · komoot/photon
Fetched: 2026-12-08T15:54:09.389Z

[Skip to content](https://github.com/komoot/photon/issues/976#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/komoot/photon/issues/976) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/komoot/photon/issues/976) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/komoot/photon/issues/976) to refresh your session.Dismiss alert

{{ message }}

# Connection refused (blocked?)\#976

[New issue](https://github.com/login?return_to=https://github.com/komoot/photon/issues/976)

Copy link

[New issue](https://github.com/login?return_to=https://github.com/komoot/photon/issues/976)

Copy link

Closed

Closed

[Connection refused (blocked?)](https://github.com/komoot/photon/issues/976#top)#976

Copy link

## Description

[![@diogotcorreia](https://avatars.githubusercontent.com/u/7467891?u=6058ebed2172723836267378e8c112ecb30883ff&v=4&size=48)](https://github.com/diogotcorreia)

[diogotcorreia](https://github.com/diogotcorreia)

opened [on Nov 25, 2025on Nov 26, 2025](https://github.com/komoot/photon/issues/976#issue-3665388785)

Issue body actions

Hey,

I believe I might have been blocked from photon.komoot.io, since I cannot access it anymore from my server:

```
❯ curl https://photon.komoot.io -v
* Host photon.komoot.io:443 was resolved.
* IPv6: (none)
* IPv4: 116.202.51.114
*   Trying 116.202.51.114:443...
* connect to 116.202.51.114 port 443 from 192.168.1.3 port 59532 failed: Connection refused
* Failed to connect to photon.komoot.io port 443 after 59 ms: Could not connect to server
* closing connection #0
curl: (7) Failed to connect to photon.komoot.io port 443 after 59 ms: Could not connect to server
```

I'm using [Dawarich](https://github.com/Freika/dawarich/) (I'm sure you've heard of it since I know it has caused problems before), which I believe now has some kind of rate limit for photon, so I'm unsure if something went wrong.

I have disabled reverse geocoding on Dawarich for now. Would it be possible to have my IP unblocked?

If you have insight into what might have caused the block I'd appreciate it, so I can try to fix it.

My IP can be obtaining by checking the DNS record of `world [dot] hera [dot] diogotc [dot] com`.

Thanks for hosting this and sorry for the trouble!

## Activity

1. ### lonviacommentedon Nov 26, 2025onNov 26, 2025



[![@lonvia](https://avatars.githubusercontent.com/u/1447941?u=e5b000c58097135389f568872113992e47cfd52f&v=4&size=48)](https://github.com/lonvia)





[lonvia](https://github.com/lonvia)



[on Nov 26, 2025on Nov 26, 2025](https://github.com/komoot/photon/issues/976#issuecomment-3580302663)













Collaborator



More actions

















You've run into an automatic block meant to distribute our limited resources a bit more evenly. Dawarich is still a massive user on the server. I've excluded it for now. The block will go away automatically after a while.









👍React with 👍1Reacted by Diogo Correia

2. [![](https://avatars.githubusercontent.com/u/1447941?s=64&u=e5b000c58097135389f568872113992e47cfd52f&v=4)lonvia](https://github.com/lonvia)

closed this as [completed](https://github.com/komoot/photon/issues?q=is%3Aissue%20state%3Aclosed%20archived%3Afalse%20reason%3Acompleted) [on Nov 26, 2025on Nov 26, 2025](https://github.com/komoot/photon/issues/976#event-21190037910)


[Sign up for free](https://github.com/signup?return_to=https://github.com/komoot/photon/issues/976)**to join this conversation on GitHub.** Already have an account?[Sign in to comment](https://github.com/login?return_to=https://github.com/komoot/photon/issues/976)

## Metadata

## Metadata

### Assignees

No one assigned

### Labels

No labels

No labels

### Type

No type

### Projects

No projects

### Milestone

No milestone

### Relationships

None yet

### Development

No branches or pull requests

### Participants

[![@lonvia](https://avatars.githubusercontent.com/u/1447941?s=64&u=e5b000c58097135389f568872113992e47cfd52f&v=4)](https://github.com/lonvia)[![@diogotcorreia](https://avatars.githubusercontent.com/u/7467891?s=64&u=6058ebed2172723836267378e8c112ecb30883ff&v=4)](https://github.com/diogotcorreia)

## Issue actions

- ![](https://github.githubassets.com/assets/github-copilot-app-light-15ad5534265eeacd.svg)Open in GitHub Copilot app

You can’t perform that action at this time.