# Financial reports page redesign

**Why:** the page listed many figures without telling the doctor what changed or what needs action.

**Approaches:** (1) a page that tells the story: summary, action, detail - *approved*; (2) restyle the
existing five tabs - quicker, but information stays scattered; (3) accounting statement - good on paper,
dry for daily use.

## Design
- Three tabs: Summary, Outstanding, Activity log. Period and clinic apply to Summary and Activity.
- Summary: net = collections - expenses, each compared with the preceding period of equal length; one plain
  sentence on the main change; collection rate, average visit, outstanding, value lost to no-shows and
  cancellations; items needing action; trend; expense categories; services; clinics; dental (dental only).
- Outstanding: every open balance to date, regardless of the chosen period, grouped by patient id, oldest
  first, each visit linked. Visits with no patient id are never merged by name.
- Activity log: patient search, type filter, count and total. No total across mixed types.
- A4 print report and CSV.
- Dental plan payments stay outside net (they may duplicate an appointment payment), with a notice.

## Non-goals
Editing older expenses here; cash/card split (not recorded on appointments); mobile app screen changes.

## Builder's calls
- The shared mobile calculation gains fields only; existing figures keep their meaning.
- Prior figures come from running the same report on the preceding period.
- No percentage when the earlier figure is zero or negative; the difference is shown instead.

## Addition: recording expenses (requested 2026-12-24)
- "Add expense" opens a form: amount, category, date (today or earlier), clinic or general, optional note.
- Saves to the same `expenses` collection the assistant app writes; the page updates without reloading.
- Undo right after saving. A refused or offline save says plainly that nothing was recorded.
