# Study Planner

Final project for Team #1383 — Carter Hennessey (cfh1029) & Christian Dow (cjd1258).

A study planner for students: enter your classes, assignments, and exam dates,
and it makes a day-by-day study schedule that works backward from your
deadlines. It warns you when a week is going to be overloaded.

## How to run

No build step and no dependencies — plain HTML/CSS/JS.

Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server 8000
```

Then visit <http://localhost:8000/>.

## What the MVP does

- Add assignments with a name, course, deadline, and estimated hours.
- Builds a day-by-day plan that spreads each assignment's hours evenly over
  the days from today back from its deadline.
- Keeps a configurable number of buffer days free before each deadline.
- Warns when any Monday-to-Sunday week exceeds a configurable hours cap.
- Warns about assignments that are past due or have almost no room left.
- Saves everything to localStorage, so the plan survives a refresh.

## Scheduling algorithm (v1)

For each assignment, the planner walks backward from the deadline (minus the
buffer days) toward today and divides the estimated hours evenly across the
days it is allowed to work on that assignment. Each day's total is shown in
the schedule table, and each week is checked against the weekly cap.

This is deliberately simple. Known next steps (tracked as follow-up work):

- Smarter spreading so work is not crammed right before deadlines
- Syllabus import that pulls due dates out of messy syllabus text
- Calendar view and Google Calendar export
- Server-side persistence and accounts (possibly on our Lab 13 VPS)

## Tests

The scheduling logic has a dependency-free smoke test:

```
node test/smoke-test.js
```

## Project layout

```
index.html        page structure: forms, assignment list, warnings, schedule
style.css         styling (no framework)
app.js            state, persistence, scheduling, and rendering logic
test/smoke-test.js  node smoke test for the scheduling logic
```
