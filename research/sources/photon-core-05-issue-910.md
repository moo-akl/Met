Source: https://github.com/komoot/photon/issues/910
Title: Performance issue over the last 2 weeks · Issue #910 · komoot/photon
Fetched: 2026-12-08T15:54:16.755Z

[Skip to content](https://github.com/komoot/photon/issues/910#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/komoot/photon/issues/910) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/komoot/photon/issues/910) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/komoot/photon/issues/910) to refresh your session.Dismiss alert

{{ message }}

# Performance issue over the last 2 weeks\#910

[New issue](https://github.com/login?return_to=https://github.com/komoot/photon/issues/910)

Copy link

[New issue](https://github.com/login?return_to=https://github.com/komoot/photon/issues/910)

Copy link

Closed

Closed

[Performance issue over the last 2 weeks](https://github.com/komoot/photon/issues/910#top)#910

Copy link

## Description

[![@TomClqncy](https://avatars.githubusercontent.com/u/10931458?u=b918b6e7651b7bbea2e39025ee26e2403edd73e5&v=4&size=48)](https://github.com/TomClqncy)

[TomClqncy](https://github.com/TomClqncy)

opened [on Jun 11, 2025on Jun 11, 2025](https://github.com/komoot/photon/issues/910#issue-3137263623)

Issue body actions

Hi all,

Over the last 2 weeks (and particularly today), we noticed some performance issues (from different web browsers and calling the API directly)

when using the service, from seconds to almost a few minutes.

Have you noticed such issues? Is there a status page somewhere?

Thanks

## Activity

1. ### mtmailcommentedon Jun 11, 2025onJun 11, 2025



[![@mtmail](https://avatars.githubusercontent.com/u/3727288?u=106ca0331712a43453bcc9e9a58ca456db70d3e9&v=4&size=48)](https://github.com/mtmail)





[mtmail](https://github.com/mtmail)



[on Jun 11, 2025on Jun 11, 2025](https://github.com/komoot/photon/issues/910#issuecomment-2963525624)













Contributor



More actions

















While the OpenStreetMap organization has a full prometheus/grafana setup for their servers, the photon demo server is run separately. No status page or graphs yet. (Also no uptime or performance guarantees [https://github.com/komoot/photon?tab=readme-ov-file#demo-server](https://github.com/komoot/photon?tab=readme-ov-file#demo-server)).



The demo server sadly gets crawled massively regularly and sometimes the basic automatic IP blocking doesn't work, for example [#883](https://github.com/komoot/photon/issues/883) , [#891](https://github.com/komoot/photon/issues/891) The disadvantage of running a free API on the internet.

2. ### lonviacommentedon Jun 11, 2025onJun 11, 2025



[![@lonvia](https://avatars.githubusercontent.com/u/1447941?u=e5b000c58097135389f568872113992e47cfd52f&v=4&size=48)](https://github.com/lonvia)





[lonvia](https://github.com/lonvia)



[on Jun 11, 2025on Jun 11, 2025](https://github.com/komoot/photon/issues/910#issuecomment-2963883717)













Collaborator



More actions

















It all worked fairly well until using botnets somehow went from being a shady criminal thing to being the goto tool for everybody.



Heavy blocking in place now. If you use scripts or libraries, make absolutely sure you use a custom user agent. No stock library user agents and absolutely **no faking of browser user agents**! If you are using Photon from a browser, chances are that soon only requests with a valid referer will work. I'm aware that this is inconvenient but still better than no service at all.









👍React with 👍1Reacted by Stephan

3. [![](https://avatars.githubusercontent.com/u/1447941?s=64&u=e5b000c58097135389f568872113992e47cfd52f&v=4)lonvia](https://github.com/lonvia)

closed this as [completed](https://github.com/komoot/photon/issues?q=is%3Aissue%20state%3Aclosed%20archived%3Afalse%20reason%3Acompleted) [on Jun 11, 2025on Jun 11, 2025](https://github.com/komoot/photon/issues/910#event-18100412065)

4. ### TomClqncycommentedon Jun 12, 2025onJun 12, 2025



[![@TomClqncy](https://avatars.githubusercontent.com/u/10931458?u=b918b6e7651b7bbea2e39025ee26e2403edd73e5&v=4&size=48)](https://github.com/TomClqncy)





[TomClqncy](https://github.com/TomClqncy)



[on Jun 12, 2025on Jun 12, 2025](https://github.com/komoot/photon/issues/910#issuecomment-2965503824)













Author



More actions

















Ok thanks for feedback.


I btw [@mtmail](https://github.com/mtmail) work for Grafana Labs :) and I created a Synthetic test every 5 min from Paris and Francfort to test the response time. It indeed varies significantly....

![Image](https://private-user-images.githubusercontent.com/10931458/454284186-a0120ee7-6437-439c-b78c-6ccf426be350.png?jwt=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJnaXRodWIuY29tIiwiYXVkIjoicmF3LmdpdGh1YnVzZXJjb250ZW50LmNvbSIsImtleSI6ImtleTUiLCJleHAiOjE3OTY3NDU1NTQsIm5iZiI6MTc5Njc0NTI1NCwicGF0aCI6Ii8xMDkzMTQ1OC80NTQyODQxODYtYTAxMjBlZTctNjQzNy00MzljLWI3OGMtNmNjZjQyNmJlMzUwLnBuZz9YLUFtei1BbGdvcml0aG09QVdTNC1ITUFDLVNIQTI1NiZYLUFtei1DcmVkZW50aWFsPUFLSUFWQ09EWUxTQTUzUFFLNFpBJTJGMjAyNjEyMDglMkZ1cy1lYXN0LTElMkZzMyUyRmF3czRfcmVxdWVzdCZYLUFtei1EYXRlPTIwMjYxMjA4VDE1NTQxNFomWC1BbXotRXhwaXJlcz0zMDAmWC1BbXotU2lnbmF0dXJlPWMxZWYwNjRjMzU5NDM2OWY3MzVmNWI5YmY1YzgzM2E5M2UwZGM4ZWMzZGM0ZDhhYTAwNTVkMWY2YjgwMDE5ODEmWC1BbXotU2lnbmVkSGVhZGVycz1ob3N0JnJlc3BvbnNlLWNvbnRlbnQtdHlwZT1pbWFnZSUyRnBuZyJ9.ZkJNig0fPMqVfOnSnXKgGFmwfdV84pMLTxGGrTSLayM)


[Sign up for free](https://github.com/signup?return_to=https://github.com/komoot/photon/issues/910)**to join this conversation on GitHub.** Already have an account?[Sign in to comment](https://github.com/login?return_to=https://github.com/komoot/photon/issues/910)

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

[![@lonvia](https://avatars.githubusercontent.com/u/1447941?s=64&u=e5b000c58097135389f568872113992e47cfd52f&v=4)](https://github.com/lonvia)[![@mtmail](https://avatars.githubusercontent.com/u/3727288?s=64&u=106ca0331712a43453bcc9e9a58ca456db70d3e9&v=4)](https://github.com/mtmail)[![@TomClqncy](https://avatars.githubusercontent.com/u/10931458?s=64&u=b918b6e7651b7bbea2e39025ee26e2403edd73e5&v=4)](https://github.com/TomClqncy)

## Issue actions

- ![](https://github.githubassets.com/assets/github-copilot-app-light-15ad5534265eeacd.svg)Open in GitHub Copilot app

You can’t perform that action at this time.