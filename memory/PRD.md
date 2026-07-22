# Break Point — Gaming Center Admin Dashboard

## Original Problem Statement
Create a website for my gaming center. I have 1 pool table, 1 snooker table, 1 foosball table, 2 PS5, 5 RC crawlers, 6 RC drift cars, 4 RC construction vehicles. Create a dashboard page with analysis, I need a page to see incomes and expenses, also need a booking calendar for each activity. I should also be able to add income and expenses, add maintenance works, keep a calendar to remind me stuff, able to download reports as excel sheet.

## User Choices
- Auth: JWT-based owner login (single account)
- Currency: INR (₹)
- Center name: Break Point
- Booking fields: customer name, phone, duration, price
- Reminders: In-app dashboard reminders only

## Persona
Single owner/operator of an indie gaming lounge who needs a private admin dashboard to run the day-to-day.

## Architecture
- Backend: FastAPI + Motor (MongoDB), JWT auth via httpOnly cookie + Bearer token, openpyxl for Excel export
- Frontend: React 19 + React Router, Shadcn UI (Tabs, Calendar, Dialog, Select, Toaster), Recharts, date-fns, axios
- Design: Dark Command Center theme — Obsidian base (#0A0A0E), Cyber Yellow (#EAB308) primary, Electric Blue (#3B82F6) secondary, Outfit heading + IBM Plex Sans body

## What's Been Implemented (2026-02)
- Owner login page with JWT (owner@breakpoint.com / breakpoint123)
- Dashboard: 6 KPI cards (income/expense/profit month, bookings, maintenance, reminders) + 6-month income vs expense line chart + popular activities bar chart + revenue-by-activity grid
- Bookings: tab per activity (pool, snooker, foosball, ps5×2, rc_crawler×5, rc_drift×6, rc_construction×4), week-view calendar with prev/next navigation, unit selector for multi-unit activities, CRUD dialog
- Finances: income/expense CRUD, category dropdowns, filter tabs (all/income/expense), running totals card, transaction table with delete
- Maintenance: task cards with status (pending/in_progress/completed), Start/Complete buttons, cost tracking
- Reminders: interactive shadcn calendar (day cells with reminders bolded yellow) + per-day list with checkbox toggle + upcoming list
- Reports: Excel export (.xlsx via openpyxl) with kind selector (all/transactions/bookings/maintenance) and date range filter
- Sidebar shell with all navigation + logout

## Core Requirements (static)
- Single-user admin auth
- All API routes under /api prefix
- INR currency throughout
- Activities: fixed inventory (see server.py ACTIVITIES dict)
- Excel export must be downloadable

## Prioritized Backlog

### P0 (done)
- Auth, all 6 pages, Excel export

### P1 (deferred)
- Booking conflict detection (prevent double-booking same unit at same time)
- Edit booking / edit transaction dialogs (currently only create + delete)
- Auto-create income transaction when booking marked completed
- Recurring reminders (weekly/monthly repeats)

### P2 (nice to have)
- Customer directory (auto-populate from phone number)
- Loyalty / membership tracking
- Multi-user (staff accounts) + audit log
- SMS/WhatsApp booking confirmations
- Dark/light theme toggle

## Test Credentials
See `/app/memory/test_credentials.md`
