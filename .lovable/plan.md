# Prayer, Manzil & Duas Tracker

## Goal
Build a polished, phone-first personal tracker that works offline after its first visit, stores entries only in the browser, and supports portable JSON backups.

## Plan
1. Replace the template home page with the two-tab Daily and Summary experience, establish the visual tokens, add the theme control, and set route-specific page metadata.
2. Add a tested, browser-safe data layer for daily prayer and Manzil/Dua entries, makeup counts and undo, period calculations, incomplete-week navigation, sample records, and validated import/export.
3. Implement the touch-friendly date picker, prayer selectors, makeup dialog, daily checkboxes and notes, weekly/monthly summaries, counts, progress bars, and attention badges.
4. Add offline caching and a short usage guide; record the local-only architecture in the project guidance.
5. Run focused logic tests, inspect preview diagnostics, and exercise the phone and desktop experience, including a JSON backup round trip.

## Technical details
- Use browser localStorage; no account, server, or external data service.
- Keep makeup as date-free per-prayer counts with an undo history containing only prayer names. Pending missed equals `max(0, missed − makeup done)`.
- Calculate percentages from eligible calendar days through today; exclude future days and keep makeup out of period percentages.
- Offer sample data as an explicit action so it never silently mixes with personal records.
- Cache the app for offline use after its first successful online visit.