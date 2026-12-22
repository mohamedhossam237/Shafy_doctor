# Voice Session and Shafy Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Record a visit as reviewed, speaker-labelled text with a patient-words report, and let Ask Shafy propose clinic actions the doctor confirms.

**Architecture:** Pure logic lives in `lib/session/*` and `lib/agent/*` and is tested with `node --test`. Two server paths call Fanar (`/api/visit-session`, and an agent branch in `/api/ask-shafy`). All writes run in the browser after confirmation, with the doctor's own Firestore permissions.

**Tech Stack:** Next.js 15 pages router, MUI 7, Firebase 12, Web Speech API, Fanar. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-22-voice-session-and-agent-design.md`

## Global Constraints

- Recognition language `ar-EG`; no audio file is recorded or stored.
- Recording needs the consent box; consent time is saved.
- Drafts live on the device for 24 hours at most.
- The report is generated only after the doctor confirms the speakers.
- Report items must cite a line spoken by the patient or companion.
- Session data is stored in `reports.sessionRecord`; no new collections.
- The server never writes. At most 5 agent rounds; last 6 messages; at most 10 records per tool result.
- Dates are Africa/Cairo. Past and taken slots are refused.
- Every AI-made write carries `aiAction { type, confirmedBy, at }`.
- Nothing is committed unless the user asks.

## Review Focus

- Recognition stops after silence: the session restarts and keeps the unfinished phrase (Task 1).
- Android repeats growing final results: the phrase is replaced, not duplicated (Task 1).
- "أيوه" as an answer: the quote carries the doctor's question (Task 2).
- Two patients with the same name: a choice is shown, never a booking (Task 4).
- "ضيف حساسية": the new value is added to the old one, not written over it (Task 4).

### Task 1: Listening engine and draft store
**Files:** Create `lib/session/listener.js`, `lib/session/draft.js`; Test `tests/session.test.mjs`
**Produces:** `createSessionListener({ Recognition, lang, growingFinals, onPhrase, onReplaceLast, onInterim, onStatus }) -> { start(), stop(): Promise }`; `saveDraft(storage, uid, apptId, draft)`, `loadDraft(storage, uid, apptId, now)`, `clearDraft(storage, uid, apptId)`
- [ ] Tests: restart after `onend`; no restart after `stop()`; interim kept on end; `not-allowed` and `network` stop with a status; five instant ends stop with `stalled`; growing finals replace; draft expires after 24h
- [ ] Implement, then `node --test tests/session.test.mjs` passes

### Task 2: Speakers and patient report
**Files:** Create `lib/session/report.js`, `lib/askShafy/firebaseServer.js`, `pages/api/visit-session.js`; Modify `pages/api/ask-shafy.js` (move the auth and Firestore helpers out), `lib/askShafy/aiChat.js` (`model`, `tools` options); Test `tests/session.test.mjs`
**Produces:** `labelSpeakers(phrases, chat)`, `buildReport(phrases, chat)`, `validateReport(raw, phrases)`, `complaintText(report)`
- [ ] Tests: labels never change text; bad labels become `unclear`; items citing doctor lines or missing lines are dropped; quotes come from the transcript; short answers carry the question
- [ ] Implement and pass

### Task 3: Session UI
**Files:** Create `components/clinic/SessionRecorder.js`, `components/clinic/SessionReportView.js`; Modify `components/clinic/DictationButton.js`, `pages/visit/[id].js`, `components/reports/ReportViewDialog.js`, `pages/patient-reports/[id].js`
- [ ] Recorder stays mounted across visit steps; dictation and session are exclusive; finishing the visit with an open session is blocked
- [ ] Record saved in `sessionRecord`, draft cleared after the save, shown in both report views

### Task 4: Agent core
**Files:** Create `lib/agent/values.js`, `lib/agent/tools.js`, `lib/agent/run.js`; Test `tests/agent.test.mjs`
**Produces:** `wantsAction(message, history)`, `runAgent({ message, history, selectedPatientId, now, callModel, data }) -> { handled, text, proposals, choices }`, `checkArgs(type, args, now)`
- [ ] Tests: invented ids refused; ambiguity gives choices; past and taken slots refused; Arabic digits and "بكرة" parsed; add keeps old values; five-round limit; completed appointments cannot be cancelled
- [ ] Implement and pass

### Task 5: Confirm and execute
**Files:** Create `lib/agent/payloads.js`, `lib/agent/execute.js`, `components/AskShafy/ActionCard.js`; Modify `pages/api/ask-shafy.js`, `components/AskShafy/AskShafyChat.js`; Test `tests/agent.test.mjs`
- [ ] Tests: payload shapes match existing pages; creates use the proposal id, so a repeat cannot duplicate
- [ ] Cards support confirm, edit and cancel; state survives a refresh

### Task 6: Verify
- [ ] `node --test tests/*.test.mjs`, eslint on changed files, `next build`
- [ ] Live Fanar command set and report on synthetic data
- [ ] Browser check with a temporary harness page, removed afterwards
