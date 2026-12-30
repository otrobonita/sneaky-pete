# Media slots

The public site is video- and podcast-ready. The media files themselves are not stored in this repository: the small film and the podcast episode are served from the project's media domain, so a check-out stays small and the film can be replaced without changing the site.

| Slot | Where it appears | Source or destination |
| :--- | :--- | :--- |
| Film | `index.html` hero and `film.html` | `https://cdn-media.otrobonita.com/videos/the-biography-of-sneaky-pete_small.mp4` |
| Film poster | `assets/biography-poster.webp` | a frame from the supplied film at 00:00:03 |
| Film captions | `media/the-biography-of-sneaky-pete.en.vtt` | English cues, timed to draft v01 |
| Film transcript | `film-transcript.html` | timecoded transcript of draft v01 |
| Podcast | `podcast.html` | `https://cdn-media.otrobonita.com/audio/podcasts/sneaky-pete/Sneaky_Pete_Catches_AI_Code_Vulnerabilities.m4a` |
| Podcast transcript | `podcast-transcript.html` | placeholder page; replace the body with the transcript |

The logo is `assets/logo.webp`, rendered from the owner's `sneaky-pete-logo-badge-color.webp`.

The captions and the film transcript follow the cut that is on the media domain now. When a new cut replaces it, update the cue times, the transcript and the running time together. The two texts use the same words. Keep the video and audio links on the media domain rather than adding the files to Git.
