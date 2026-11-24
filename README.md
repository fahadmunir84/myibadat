# Myibadat

Build a mobile-friendly, web-based Prayer, Manzil & Duas Tracker portal.



GOAL

A personal tracker where I record my five daily prayers and daily Manzil/Duas, and see weekly and monthly percentages. It must work well on a phone browser.



TECH

- Single-page web app (HTML, CSS, JavaScript; React is fine).

- Data saved in the browser (localStorage or IndexedDB), works offline.

- Export and import data as a JSON backup file.

- Clean, simple, large touch-friendly controls. Light and dark mode.



LAYOUT: TWO TABS

Tab 1 = "Daily" (Prayer, Manzil and Dua)

Tab 2 = "Summary"



TAB 1: DAILY

1. Date selector at the top with previous/next arrows and a calendar picker. Default is today.

2. Prayers section: Fajr, Zuhr, Asr, Maghrib, Isha. Each has a dropdown:

   - With Jamat

   - Without Jamat

   - At home on time

   - At home qaza

   - Missed that day

   Default is "unmarked" (blank), which is different from Missed.

3. One "Makeup" button below the prayers:

   - Opens a list of the 5 prayer names.

   - Choosing a prayer reduces that prayer's Pending Missed by 1 and increases its Makeup Done by 1.

   - Disabled for a prayer whose Pending Missed is 0.

   - Counts only; no date is stored for makeup.

   - Add an "Undo last makeup" option.

4. Manzil and Duas section, daily checkboxes:

   - Morning

   - Evening

   - Supplications Morning

   - Supplications Evening

   - Supplications Travel

   - Supplications Other

5. A "Go to missing week" button that jumps to the oldest week with unmarked days or Pending Missed prayers.

6. A small notes field for the day.



TAB 2: SUMMARY

1. Week / Month toggle with previous/next period arrows.

2. Prayer percentage cards:

   - Prayer % = (With Jamat + Without Jamat + Home on time + Home qaza) ÷ (days × 5) × 100

   - On-time % = (With Jamat + Without Jamat + Home on time) ÷ (days × 5) × 100

   - Jamat % = With Jamat ÷ (days × 5) × 100

   - Per-prayer % for Fajr, Zuhr, Asr, Maghrib, Isha

3. Counts table with one row per prayer plus a total row. Columns: With Jamat, Without Jamat, Home on time, Home qaza, Missed, Makeup, Pending.

4. Makeup is shown separately and does not change the period's percentage.

5. Manzil and Duas section: days ticked per item, for example "Morning 18/30 = 60%". For Travel and Other, show only the count.

6. Simple bar or progress charts for the percentages.

7. A red badge on weeks that have unmarked days or Pending Missed prayers; tapping it opens that week.



LOGIC RULES

- Per prayer: Pending Missed = (days marked Missed) − (Makeup Done), never below 0.

- Total offered = With Jamat + Without Jamat + Home on time + Home qaza + Makeup Done.

- Unmarked days are not counted as Missed, but are flagged as incomplete.

- If I change an old "Missed" day to another option, Missed drops by 1 and Pending adjusts, never below 0. Makeup Done stays as a separate running total.

- "Home qaza" is a late prayer on the same day. "Makeup" repays an earlier missed prayer.

- Days in the current period that are in the future are not counted in the percentages.



DATA MODEL (suggested)

- days: { date, fajr, zuhr, asr, maghrib, isha, manzil flags, notes }

- makeup: { fajr, zuhr, asr, maghrib, isha } running counts



EXTRAS

- Optional password or PIN lock.

- Optional prayer time reminders by city, added later.

- No account or server needed for version 1.



DELIVERABLE

Complete working code, a short usage guide, and sample data so I can test the Summary tab.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://myibadat.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4081daae-6288-45bf-a5f7-160389ee7668).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
