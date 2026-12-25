# Customer Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Customers can log in with a code by email, so their details are filled in and past orders are listed. Ordering as a guest stays the default.

**Approved:** 25 December 2026 in the chat, including the choice of email codes over passwords, SMS and Google.

**Architecture:** Login and signup are the same step: whoever enters the right code has an account. Sessions work like the admin login, with their own cookie and tables. Everything about accounts is hidden while no email service is set up, so this can be released before the domain exists.

**Tech Stack:** as in `CLAUDE.md`, no new dependencies

## Rules

- Code: 6 digits, valid for 10 minutes, 5 tries, one per email address at a time, only its hash is saved
- A new code after 60 seconds at the earliest, at most 5 an hour per address, 30 an hour per IP address (a dorm shares one), 100 an hour in total
- Session: 90 days, HttpOnly cookie `kf_customer`, only its hash is saved
- An order belongs to the account it was placed from. The guest order just placed can be added with its secret code
- The secret code of an order never reveals name, phone or address, also not through an account
- The first order fills in empty account details. Later orders do not change them
- Deleting the account removes details, sessions and the link to orders. The orders stay for bookkeeping
- Logging out clears what the browser remembers about the person
- Never log email addresses or codes

## Review Focus

1. Nobody sees or takes over orders or details of another person.
2. Guessing codes, also with many parallel tries, does not work.
3. A shared phone or computer keeps nothing after logging out.
4. Guests notice no difference, also when the email service is down.

## Tasks

- [ ] API: `customers`, `customer_sessions`, `login_codes`, `orders.customer_id`; `/api/account`
- [ ] Web: `/login`, `/account`, checkout, confirmation, header, footer, privacy draft, FAQ
- [ ] Browser tests with a fake email service, accessibility, all checks, documents, pull request
