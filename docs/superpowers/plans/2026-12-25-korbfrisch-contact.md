# Contact Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Customers reach the shop by form, WhatsApp, Telegram, phone or email from every page.

**Approved:** 25 December 2026 in the chat, with placeholder links until the real accounts exist.

**Architecture:** Messages are saved first and then announced through the same queue as order alerts. The admin panel has an inbox.

**Tech Stack:** as in `CLAUDE.md`, no new dependencies

## Rules

- The form needs a name, a phone number or email address, and a message
- Alerts about messages contain only a link, never the name, contact or text
- Placeholder links go to the WhatsApp and Telegram start pages, never to a made-up number or name, because it could belong to someone. The page says that they are placeholders. They only exist in the demo
- "Send on WhatsApp" and "Send on Telegram" save the message first and then open the chat with the customer's own text
- The contact form always works, so the contact page always exists
- No bot takes orders in WhatsApp or Telegram. Orders agreed in a chat are entered with "Add order", now also with the source "Telegram chat"
- Messages can be deleted, also for data protection

## Review Focus

1. Spam and floods through the form.
2. A failed alert about a message is as visible as one about an order.
3. After opening the shop, no placeholder is left.

## Tasks

- [x] API: `messages`, alerts, inbox, Telegram name, order source
- [x] Web: contact page with form and buttons, links on all pages, inbox, admin fields
- [x] Browser tests, accessibility, all checks, documents, pull request
