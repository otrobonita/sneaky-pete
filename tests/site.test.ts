// The public site is static: every page, asset and media slot must resolve without a build step.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ROOT } from './helpers.js';

const filmUrl = 'https://cdn-media.otrobonita.com/videos/the-biography-of-sneaky-pete_small.mp4';
const podcastUrl = 'https://cdn-media.otrobonita.com/audio/podcasts/sneaky-pete/Sneaky_Pete_Catches_AI_Code_Vulnerabilities.m4a';
const pages = [
  'index.html',
  'how-it-works.html',
  'checks.html',
  'film.html',
  'film-transcript.html',
  'podcast.html',
  'podcast-transcript.html',
  'evidence.html',
];

function siteFile(path: string): string {
  return join(ROOT, 'site', path);
}

function html(path: string): string {
  return readFileSync(siteFile(path), 'utf8');
}

function localLinks(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/\b(?:href|src|poster)="([^"]+)"/g)) {
    const target = match[1] ?? '';
    if (target === '' || target.startsWith('#') || /^[a-z]+:/i.test(target)) continue;
    if (target.startsWith('/sneaky-pete/')) {
      found.push(target.slice('/sneaky-pete/'.length));
      continue;
    }
    found.push(target.split(/[?#]/)[0] ?? '');
  }
  return [...new Set(found)];
}

describe('the public documentation site', () => {
  it('has every page and resolves every local link or asset', () => {
    for (const page of pages) {
      assert.ok(existsSync(siteFile(page)), page);
      const text = html(page);
      assert.match(text, /<html lang="en">/);
      assert.match(text, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
      assert.match(text, /class="skip-link" href="#main"/);
      assert.match(text, /<main id="main">/);
      for (const target of localLinks(text)) {
        assert.ok(existsSync(siteFile(target)), `${page}: ${target}`);
      }
      const allLinks = [...text.matchAll(/\b(?:href|src)="(https?:[^"]+)"/g)].map((match) => match[1] ?? '');
      for (const link of allLinks) assert.ok(link.startsWith('https://'), `${page}: insecure link ${link}`);
    }
    assert.ok(existsSync(siteFile('404.html')));
    assert.ok(existsSync(siteFile('styles.css')) === false);
    assert.ok(existsSync(siteFile('assets/site.css')));
  });

  it('keeps the code block readable on the prose page with a stronger selector than inline code', () => {
    const css = readFileSync(siteFile('assets/site.css'), 'utf8');
    assert.match(css, /\.prose pre code,\s*\npre code \{\s*\n\s*padding: 0;[\s\S]*?background: transparent;[\s\S]*?color: inherit;/);
    assert.match(html('evidence.html'), /<pre><code>git clone/);
  });

  it('provides the supplied logo, real poster frame and video-ready hero and film page', () => {
    const logo = readFileSync(siteFile('assets/logo.webp'));
    assert.ok(logo.length > 10_000);
    assert.equal(logo.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(logo.subarray(8, 12).toString('ascii'), 'WEBP');
    const poster = readFileSync(siteFile('assets/biography-poster.webp'));
    assert.ok(poster.length > 10_000);
    assert.equal(poster.subarray(8, 12).toString('ascii'), 'WEBP');

    const home = html('index.html');
    assert.ok(home.includes(filmUrl));
    assert.match(home, /class="hero-media"/);
    assert.match(home, /<video controls preload="none"[^>]+poster="assets\/biography-poster\.webp"/);

    assert.doesNotMatch(readFileSync(siteFile('assets/site.css'), 'utf8'), /box-shadow\s*:/);

    const film = html('film.html');
    assert.ok(film.includes(filmUrl));
    assert.match(film, /<video id="biography-film" controls preload="metadata"[^>]+poster="assets\/biography-poster\.webp"/);
    assert.match(film, /<track kind="captions" src="media\/the-biography-of-sneaky-pete\.en\.vtt" srclang="en"/);
    assert.ok(film.includes('film-transcript.html'));
  });

  it('embeds the podcast directly and keeps a clear placeholder home for its transcript', () => {
    const podcast = html('podcast.html');
    assert.ok(podcast.includes(podcastUrl));
    assert.match(podcast, /<audio controls preload="metadata"/);
    assert.ok(podcast.includes('podcast-transcript.html'));
    const text = html('podcast-transcript.html');
    assert.match(text, /class="placeholder-note"/);
    assert.match(text, /Transcript in preparation/);
    assert.match(text, /class="transcript-placeholder"/);
  });

  it('marks the film as a draft and credits it', () => {
    const film = html('film.html');
    assert.match(film, /Note: preproduction\./);
    assert.match(film, /<h2 id="credits">Credits<\/h2>/);
    assert.match(film, /make a pull request/);
    assert.match(film, /Pete is a fictional character/);
    assert.match(html('index.html'), /Draft · 4 min 5 sec/);
  });

  it('has film captions in order, inside the running time, with the same words as the transcript', () => {
    const vtt = readFileSync(siteFile('media/the-biography-of-sneaky-pete.en.vtt'), 'utf8');
    assert.match(vtt, /^WEBVTT\n/);
    const seconds = (h = '', m = '', s = ''): number => Number(h) * 3600 + Number(m) * 60 + Number(s);
    const cues = [...vtt.matchAll(/^(\d\d):(\d\d):(\d\d\.\d{3}) --> (\d\d):(\d\d):(\d\d\.\d{3})\n((?:.+\n?)+)/gm)];
    assert.equal(cues.length, vtt.split(' --> ').length - 1);
    assert.ok(cues.length > 40);
    const transcript = html('film-transcript.html').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
    let end = 0;
    for (const cue of cues) {
      const text = (cue[7] ?? '').trim().replace(/\s+/g, ' ');
      const start = seconds(cue[1], cue[2], cue[3]);
      assert.ok(start >= end, text);
      end = seconds(cue[4], cue[5], cue[6]);
      assert.ok(end > start, text);
      assert.ok(transcript.includes(text), text);
    }
    assert.ok(end <= 245.2);
  });

  it('shares the film workflow without a local path, and lists every model file it loads', () => {
    const name = 'the-biography-of-sneaky-pete.workflow.json';
    const text = readFileSync(siteFile(`media/${name}`), 'utf8');
    const workflow = JSON.parse(text) as { nodes: unknown[] };
    assert.ok(workflow.nodes.length > 0);
    assert.doesNotMatch(text, /[A-Za-z]:[\\/]|\/(?:home|Users)\//);
    assert.ok(html('film.html').includes(`media/${name}`));
    const guide = readFileSync(siteFile('media/README.md'), 'utf8');
    const models = [...new Set(text.match(/[\w.-]+\.safetensors/g) ?? [])];
    assert.equal(models.length, 11);
    for (const model of models) assert.ok(guide.includes(`\`${model}\``), model);
  });

  it('lists all 50 catalog entries on the checks page', () => {
    const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog/sneaky-pete-50.json'), 'utf8')) as {
      entries: { id: string; title: string }[];
    };
    const text = html('checks.html');
    for (const entry of catalog.entries) {
      assert.ok(text.includes(entry.id), entry.id);
      assert.ok(text.includes(entry.title.replaceAll('&', '&amp;')), entry.title);
    }
    assert.equal(catalog.entries.length, 50);
  });

  it('deploys only the static site with all action pins at a 40-character commit SHA', () => {
    const workflow = readFileSync(join(ROOT, '.github/workflows/pages.yml'), 'utf8');
    const uses = [...workflow.matchAll(/uses: ([^@\s]+)@([^\s]+)/g)];
    assert.ok(uses.length >= 4);
    for (const [, action, pin] of uses) assert.match(pin ?? '', /^[0-9a-f]{40}$/, action);
    assert.match(workflow, /^\s*path: site\s*$/m);
    assert.match(workflow, /pages: write/);
    assert.match(workflow, /id-token: write/);
    assert.match(workflow, /branches: \[main\]/);
  });
});
