# Sneaky Pete website

This folder is a plain static site. It has no build step, no external fonts, no trackers and no runtime JavaScript. GitHub Pages publishes the folder as-is through `.github/workflows/pages.yml`.

## Preview locally

From the repository root, serve the folder with any static server. For example:

```text
python -m http.server 8080 --directory site
```

Then open `http://localhost:8080/`.

## Deploy

On a push to `main` that touches `site/` or the workflow, the `Deploy site` workflow configures Pages, uploads `site/` as the artifact and deploys it. The first deployment also needs the repository's Pages source set to **GitHub Actions** in its Settings → Pages panel.

The expected project URL is `https://otrobonita.github.io/sneaky-pete/`.

## Pages

- `index.html` — decision-maker landing page with the hero film slot.
- `how-it-works.html` — problem, the three lanes and how to read a report.
- `checks.html` — all 50 entries, generated from `catalog/sneaky-pete-50.json`.
- `film.html` — the draft film with poster, WebVTT captions, transcript link, the workflow file, an invitation to contribute and credits.
- `film-transcript.html` — the timecoded film transcript.
- `podcast.html` — the podcast episode with an audio player and download link.
- `podcast-transcript.html` — podcast transcript page, ready for the text.
- `evidence.html` — the verification register, reproducible checks and honest limits.
- `404.html` — a simple not-found page for project pages.

Media stays on the project's media domain; see [media/README.md](./media/README.md) for every slot, its current source and how to keep the captions and transcripts current.

## Regenerate the catalog page

`checks.html` is committed as static HTML. If the catalog changes, regenerate its family sections from `catalog/sneaky-pete-50.json`. The page has no script or runtime fetch, so it remains readable without JavaScript.
