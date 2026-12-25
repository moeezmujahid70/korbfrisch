# Dark Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Shop and admin panel have a dark look that is still recognisably Korbfrisch.

**Requested:** 25 December 2026 in the chat.

**Architecture:** Every colour is a token in `web/app/globals.css`, so the dark look only replaces token values. The device setting decides until someone chooses. The choice is a cookie, so the server sends the right look at once and nothing flashes.

## Colours

| Token | Light | Dark | Used for |
|---|---|---|---|
| cream | `#fbf5e8` | `#1b121d` | Page |
| white, as background | `#ffffff` | `#291c2c` | Cards, fields, bars |
| sand | `#f3ead8` | `#382a3b` | Photo placeholder, finished orders |
| line | `#ede1cb` | `#463549` | Borders of cards |
| field | `#8a7a87` | `#9a86a0` | Borders of fields |
| ink | `#261a28` | `#f6eee4` | Text |
| muted | `#5e5060` | `#c6b6c6` | Less important text |
| aubergine, as text and border | `#4b1e4e` | `#e9c6e8` | Headings, links |
| aubergine, as background | `#4b1e4e` | `#7b3b7f` | Main buttons |
| footer | `#4b1e4e` | `#120b14` | Footer |
| lilac | `#f4e9f2` | `#3f2943` | Highlights |
| saffron-soft, saffron-ink | `#fdecc0`, `#573900` | `#3b2b0d`, `#fbd88a` | Notices |

Saffron, WhatsApp green, Telegram blue and white text on coloured buttons stay the same.

## Rules

- New colours always need both values. Text needs a contrast of 4.5, borders of fields 3
- Printing always uses the light look

## Tasks

- [x] Contrast test for both looks, tokens, switch, cookie
- [x] Every page checked in the dark look, print, documents, pull request
