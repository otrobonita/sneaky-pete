# Media slots

The public site is video- and podcast-ready. The media files themselves are not stored in this repository: the small film and the podcast episode are served from the project's media domain, so a check-out stays small and the film can be replaced without changing the site.

| Slot | Where it appears | Source or destination |
| :--- | :--- | :--- |
| Film | `index.html` hero and `film.html` | `https://cdn-media.otrobonita.com/videos/the-biography-of-sneaky-pete_small.mp4` |
| Film poster | `assets/biography-poster.webp` | a frame from the supplied film at 00:00:03 |
| Film captions | `media/the-biography-of-sneaky-pete.en.vtt` | placeholder WebVTT; add English cues here |
| Film transcript | `film-transcript.html` | placeholder page; replace the body with the timecoded transcript |
| Podcast | `podcast.html` | `https://cdn-media.otrobonita.com/audio/podcasts/sneaky-pete/Sneaky_Pete_Catches_AI_Code_Vulnerabilities.m4a` |
| Podcast transcript | `podcast-transcript.html` | placeholder page; replace the body with the transcript |

The logo is `assets/logo.webp`, rendered from the owner's `sneaky-pete-logo-badge-color.webp`.

When captions are ready, replace the NOTE in the WebVTT file with cues and change the track label in `film.html` from "English (in preparation)" to "English". The transcript page should use the same wording as the film, with speaker names and optional time markers. Keep the video and audio links on the media domain rather than adding the files to Git.
