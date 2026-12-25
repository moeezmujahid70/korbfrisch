# Account Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Customers who log in find all their orders, see the current one first, and can keep several addresses.

**Approved:** 25 December 2026 in the chat. Passwords and Google login stay out.

**Architecture:** Builds on the customer login. Earlier guest orders are linked at login. Further addresses are a JSON list on the customer, so they are saved and deleted together with the account.

## Rules

- Only a login with a code links orders by email address, because the code proves that the address is theirs. Capitals do not matter
- An order that belongs to an account never moves to another one
- A linked order never shows the name, phone or address typed into it and does not fill in the account
- After deleting an account, logging in with the same address finds the orders again. The privacy draft says so
- The main address stays where it is. Up to 5 further ones have an optional name, for example "Work"
- Changing details without sending the further addresses leaves them as they are
- Choosing an address in the order form fills in address and room. Both can still be changed for this order
- Current orders are new, confirmed or packed with a delivery day from today on, Berlin time. All others are earlier ones, three are shown at first

## Tasks

- [x] API: link orders at login, `customers.addresses`
- [x] Web: order lists, address fields, choice in the order form
- [x] Privacy draft, documents, browser tests at 360 and 1280 px, all checks
