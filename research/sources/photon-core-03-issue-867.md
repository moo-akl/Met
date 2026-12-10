Source: https://github.com/komoot/photon/issues/867
Title: Photon Public API Is Down · Issue #867 · komoot/photon
Fetched: 2026-12-08T15:54:03.402Z

[Skip to content](https://github.com/komoot/photon/issues/867#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/komoot/photon/issues/867) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/komoot/photon/issues/867) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/komoot/photon/issues/867) to refresh your session.Dismiss alert

{{ message }}

# Photon Public API Is Down\#867

[New issue](https://github.com/login?return_to=https://github.com/komoot/photon/issues/867)

Copy link

[New issue](https://github.com/login?return_to=https://github.com/komoot/photon/issues/867)

Copy link

Closed

Closed

[Photon Public API Is Down](https://github.com/komoot/photon/issues/867#top)#867

Copy link

## Description

[![@taibeled](https://avatars.githubusercontent.com/u/179261820?v=4&size=48)](https://github.com/taibeled)

[taibeled](https://github.com/taibeled)

opened [on Feb 12, 2025on Feb 12, 2025](https://github.com/komoot/photon/issues/867#issue-2849476100)

Last edited by taibeled

Issue body actions

Whenever I try to use the Photon Public API, it loads for 30 to 60 seconds and then throws a 404 error. This occurs when I am using the API directly and even on the example site. Specifically, this is returned:

```
<html>
<head><title>404 Not Found</title></head>
<body>
<center><h1>404 Not Found</h1></center>
<hr><center>nginx/1.22.1</center>
</body>
</html>
```

## Activity

1. [![](https://avatars.githubusercontent.com/u/179261820?s=64&v=4)taibeled](https://github.com/taibeled)

changed the title~~\[-\]Photon API Is Down\[/-\]~~\[+\]Photon Public API Is Down\[/+\] [on Feb 12, 2025on Feb 12, 2025](https://github.com/komoot/photon/issues/867#event-16288257382)

2. ### lonviacommentedon Feb 13, 2025onFeb 13, 2025



[![@lonvia](https://avatars.githubusercontent.com/u/1447941?u=e5b000c58097135389f568872113992e47cfd52f&v=4&size=48)](https://github.com/lonvia)





[lonvia](https://github.com/lonvia)



[on Feb 13, 2025on Feb 13, 2025](https://github.com/komoot/photon/issues/867#issuecomment-2655907030)













Collaborator



More actions

















There is an issue with `/reverse` request being unusually slow. Combined with the fact that some Ruby application was sending a massive amount of requests, the server got completely blocked.



I've banned the Ruby application now, which might help a bit but requests will still be slow while I'm investigating why responses are so slow.









👍React with 👍3Reacted by Sherif, Bryan and wowimnick

3. ### lonviacommentedon Feb 13, 2025onFeb 13, 2025



[![@lonvia](https://avatars.githubusercontent.com/u/1447941?u=e5b000c58097135389f568872113992e47cfd52f&v=4&size=48)](https://github.com/lonvia)





[lonvia](https://github.com/lonvia)



[on Feb 13, 2025on Feb 13, 2025](https://github.com/komoot/photon/issues/867#issuecomment-2657187732)













Collaborator



More actions

















Finally found the culprit. The service should be back now.



Turned out to be a malformed forward geocoding request. I've blocked the offending requests and reallowed back everybody who might have gotten blocked. I leave the more restrictive rate limits in place.



I still need to investigate closer what exactly caused the server to end up with 100% CPU usage. There might be an issue with the web server library we use. More to come in a separate issue.









❤️React with ❤️3Reacted by Sherif, wowimnick and taibeled

4. [![](https://avatars.githubusercontent.com/u/1447941?s=64&u=e5b000c58097135389f568872113992e47cfd52f&v=4)lonvia](https://github.com/lonvia)

closed this as [completed](https://github.com/komoot/photon/issues?q=is%3Aissue%20state%3Aclosed%20archived%3Afalse%20reason%3Acompleted) [on Feb 13, 2025on Feb 13, 2025](https://github.com/komoot/photon/issues/867#event-16299722361)

5. ### sherikoviccommentedon Feb 13, 2025onFeb 13, 2025



[![@sherikovic](https://avatars.githubusercontent.com/u/130923568?u=8aa5e487693e50e6b80a77b12611166fe4ceb94a&v=4&size=48)](https://github.com/sherikovic)





[sherikovic](https://github.com/sherikovic)



[on Feb 13, 2025on Feb 13, 2025](https://github.com/komoot/photon/issues/867#issuecomment-2657489869)

















More actions

















[@lonvia](https://github.com/lonvia) Thank you!

6. ### lonviacommentedon Feb 14, 2025onFeb 14, 2025



[![@lonvia](https://avatars.githubusercontent.com/u/1447941?u=e5b000c58097135389f568872113992e47cfd52f&v=4&size=48)](https://github.com/lonvia)





[lonvia](https://github.com/lonvia)



[on Feb 14, 2025on Feb 14, 2025](https://github.com/komoot/photon/issues/867#issuecomment-2658963861)













Collaborator



More actions

















Some more background information, in case this is useful for people running their own public Photon instances:



The demo server runs Photon behind a nginx server, which reverse proxies the requests. The nginx configuration is pretty standard, mostly using nginx' defaults. Keep-alive is disabled for the outside clients and for connections between nginx and Photon\[1\].



The problematic client was sending its HTTP request as forward proxy requests. That's not nice but something nginx can in general handle. It will just pretend it is a normal HTTP request and fix the GET request accordingly before forwarding to Photon. So far so good. This particular client was also sending a header 'Proxy-Connection: keep-alive' with the requests. As header forwarding is enabled by default in nginx, it dutifully forwarded this header and added its own 'Connection: close' as well. Those conflicting headers cause some miscommunication, slowing everything down to a crawl. Removing the offending header in nginx, solved the problem. It doesn't look like there is anything we can do on the Photon side to prevent people running into this issue.



\[1\] When you run an open geocoding service, then keep-alive for outside clients is a bad idea because clients doing massive bulk geocoding will end up starving everybody else. Keep-alive between nginx and Photon might make more sense but nginx disables this by default.


[Sign up for free](https://github.com/signup?return_to=https://github.com/komoot/photon/issues/867)**to join this conversation on GitHub.** Already have an account?[Sign in to comment](https://github.com/login?return_to=https://github.com/komoot/photon/issues/867)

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

[![@lonvia](https://avatars.githubusercontent.com/u/1447941?s=64&u=e5b000c58097135389f568872113992e47cfd52f&v=4)](https://github.com/lonvia)[![@sherikovic](https://avatars.githubusercontent.com/u/130923568?s=64&u=8aa5e487693e50e6b80a77b12611166fe4ceb94a&v=4)](https://github.com/sherikovic)[![@taibeled](https://avatars.githubusercontent.com/u/179261820?s=64&v=4)](https://github.com/taibeled)

## Issue actions

- ![](https://github.githubassets.com/assets/github-copilot-app-light-15ad5534265eeacd.svg)Open in GitHub Copilot app

You can’t perform that action at this time.