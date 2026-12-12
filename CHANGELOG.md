# Changelog

All notable changes to Telos are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [3.14.0] — 2026-12-11

### Fixed
- **A finished year now keeps the scores it finished with.** Every habit-style goal was scored by looking back over the last few weeks or months from *today*, which is right while a year is running and wrong the moment it ends: come back to 2026 in July 2027 and its scoring window had slid entirely past the end of December, so a 3x/week goal you kept all year read 0% and an Avoid goal you broke every week read 100%. Each year's goals are now read as of that year's own end, so looking back at a past year shows what it actually was. This is recomputed rather than filed away, so correcting a day in a finished year still works and still moves its score.
- **A goal from a finished year no longer nags.** "You're behind pace — log something today" has nobody to tell in a year that's over, but a goal that ended short of its target kept saying it indefinitely, including in the daily summary notification and the bell, for any past year whose deadline markers you had ever switched on by hand. Pace reminders now stop at the end of the year they belong to. A deadline you actually missed still shows as missed — that one doesn't expire.
- **Day-count goals no longer keep climbing after their year is over.** Logging a day in 2027 against a 2026 goal counted toward the 2026 total. Days logged after a year ends no longer count toward it.
- **Exporting a past year as Markdown printed the decayed scores**, for the same reason the screen did. It now prints the year's own final scores.
- **Tapping a weekday when setting up a weekly goal yanked the dialog back up to the title field.** The dialog focuses the title the moment it opens, and tapping a button in it deliberately doesn't steal that focus — so the on-screen keyboard stays up while you edit. The side effect was that focus stayed on a text field that had scrolled out of view, and the browser kept scrolling it back into view every time the day row re-rendered, i.e. on every day you tapped. The day you tap now takes focus itself. The day row also no longer disappears mid-selection on a brand-new goal: tapping a day commits the title you had already typed, and committing used to collapse the whole type picker.
- **Fix a day on a percentage goal in a past year offered only the current year.** The date field opened on today with a range of this January through today, so there was no reachable date anywhere inside the year the goal actually belonged to, and the one snapshot you could record landed outside it. It now spans the goal's own year — all twelve months for a past year, 1 January through today for the current one, and never a future date. The day-chip strip that weekly, monthly, Avoid and day-count goals use was already year-bounded and is unchanged.
- **A past year's analytics agreed with nothing.** The charts already stopped at 31 December, but the headline percentage above them, its trend deltas and the Score page's explanation were all still measured from today — so the number, the breakdown meant to explain it and the chart underneath told three different stories. They now all read as of the year's end.

### Changed
- **The last few days of December no longer count against a week-based goal's final score.** A week-scored goal freezes at the year's last complete Sunday rather than at 31 December, because the leftover stub (1–6 days) is the single heaviest-weighted period in the score — a 3x/week goal frozen on a Thursday would otherwise keep a 0-of-3 week as its permanent last word. Those days still count normally while the year is actually running; a score can therefore shift slightly as the year turns, with nothing logged.
- **Holding the progress bar on a finished year's goal logs that year's last day**, not today — the row is showing that year's final window, so writing into the current one would have read as a tap that did nothing.
- **Internal, no visible change:** the rule for "what date should this year's goals be read at" lives in one place (`app/utils/as-of.js`), the same way deadline visibility already does, rather than being re-derived at each of the ~30 places that score a goal.

---

## [3.13.1] — 2026-11-22

### Fixed
- **Tapping a goal under the bell, or using a move toast's Go to, now actually lands you on the goal.** Both already navigated to the right year, but a separate scroll-position memory — the one that puts you back where you were when you swipe between years — was overriding it a moment later, so you'd land back wherever you'd last scrolled to in that year instead of on the goal itself, often leaving it below the fold. The two no longer fight: a jump to a specific goal now wins.
- **The highlight that marks the goal or item you jumped to was easy to miss, for two reasons.** It used to start the instant the screen began scrolling, so by the time the row actually came into view the highlight had already faded — it now waits for the scroll to finish first. It was also getting clipped by the row above or below it, and used a colour that could read as low-contrast against the background — it now sits above neighbouring rows and flashes a colour that's always dark against a light background and light against a dark one.

---

## [3.13.0] — 2026-11-20

### Added
- **Toasts now say which goal, item or list they are about.** A confirmation that read "Goal saved" left you to work out *which* goal — most of the time obvious, but not when you had just moved something, or had two similar goals open in the same sitting. Every toast that acts on one thing now names it: "“Read 24 books…year” goal saved", "“Tulips” moved to Wishlist", "“Gift ideas” list archived", "2026 reflection saved". Long titles are shortened from the middle, keeping the start and the end, so two goals that differ only in their last word still read as different. The Undo button stays where it was, on the right.
- Bulk actions name a count instead, since they cannot name one item: "2 items moved to Other", rather than the misleading singular they borrowed before.
- **Moving or copying something now offers to take you to it, and to undo it.** A move can send a goal into a different year, or an item into a list you are not looking at — the confirmation told you it had happened and left you to navigate there yourself. There is now a **Go to** button beside Undo that lands you on the destination and briefly highlights what arrived, the same way tapping a row in the Upcoming list already does. It appears when moving or copying a goal, when sending an item to a list, when promoting an item into a goal, when turning a goal into a list item, and when an item shared from another Telos lands in a list you picked. Undo stays on the right, where it has always been; Go to sits to its left. Sending something to several lists at once offers no Go to, since there is no single place to go — only the Undo. Four of those flows had no Undo at all before: moving or copying an item, promoting one into a goal, turning a goal into an item, and receiving a shared item. They all have one now, so every move and copy in the app can be reversed from its own confirmation.

### Changed
- **Internal, no visible change:** the move/copy confirmation is built in one place (`app/utils/move-toast.js`) rather than assembled at each of the five call sites, so "Undo always last" is a property of the helper instead of a convention five handlers each have to remember.
- **Internal: Socle 1.6.0 → 1.7.1.** Toasts can now carry two actions rather than one (`actions: [...]`), which is what Go to above is built on — the window a toast stays open for widens to six seconds when it has two, since there are two decisions to read. The library also fixed the toast-width bug described below, so the app's own workaround for it is gone again. 1.7.1 on top is a library-side test-coverage release with no app-facing change — the built bundle is byte-identical.

### Fixed
- **Both buttons on a toast now meet the minimum touch size.** They measured 24px tall against the app's own 40px minimum — tolerable for a lone Undo, less so with two targets side by side where one of them reverses what just happened. The tappable area is now 40px without the toast itself growing or the gap between the two shrinking.
- **The confirmation after moving an item or a goal was never actually visible.** Both dialogs close themselves the moment you confirm a move, and closing raised a second toast — "Item saved", "Goal saved" — that replaced the move confirmation immediately. Only one toast shows at a time, so what you saw was the generic save message, not where the thing went. The move confirmation now survives the close, which is what makes its Go to and Undo reachable at all. This was pre-existing and easy to miss: both messages look similar enough in passing that the substitution read as normal.
- **A toast can now use the width of the screen it is on.** Toasts were being centred in a way that quietly limited them to half the viewport, whatever width the app asked for: on a 375px phone that left about 103px for the message — roughly twelve characters — so a longer one was clipped mid-sentence, taking the part that said what had happened. They now span up to 90% of the screen and wrap to a second line if needed, which is what makes naming the thing acted on readable at all.

---

## [3.12.0] — 2026-11-11

### Added
- **You can now clear a goal's progress as you copy or move it.** Copying a goal has always brought everything with it, including the days you had logged and the percentages you had recorded — fine when shuffling a goal between sections of the same year, misleading when carrying it into a new one, where last year's log says nothing true about this year. The destination screen now has a **Clear progress** switch that lands the goal with an empty record and keeps everything that defines it: its title, note, tags, colour, deadline, type, times-per-week target and reminder days. It serves both buttons, Move and Copy alike. It starts off every time you open the screen — never remembered from last time — and once you pick a different year, a line underneath names the year whose log would otherwise come along.
- **The same switch appears on a goal shared to you from another Telos.** A goal arriving from someone else's install carries their log, which describes their year rather than yours, so the year-and-section screen offers the same choice before anything is added.
- **Moving or copying a goal can now be undone.** Moving it back used to be the way to reverse it; a move that also cleared the log had nothing to move back. The toast now carries an Undo, like every other action here that can lose something.

### Changed
- **Internal: Socle 1.3.1 → 1.6.0.** The library's `[hidden]` rule dropped the `!important` that had been masking a specificity question, so hiding an element now depends on how its own styles select it: a plain class rule still loses to `hidden` as intended, but an id rule setting `display` beats it. Six controls across the goal dialog, the item dialog and the list picker were styled that way and would have shown through while hidden — each now carries an explicit guard, with a new browser-level test (`tests/e2e/hidden-attribute-guards.spec.js`) asserting the rendered result rather than the guards' presence, so a future change to the mechanism fails loudly instead of leaking a stray button into the UI. No shipped release was affected. The library's gesture changes in this range touch only `Gestures.attach`, which this app does not use — the mixin every row is built on is unchanged.
- **Internal, no visible change:** the switch-row styling used by the export sheet, the move screen and the shared-goal screen now lives in one place (`app/utils/option-row.js`) instead of three copies, and every switch in the app gained a keyboard focus ring in the process.

---

## [3.11.3] — 2026-11-09

### Fixed
- **Goals you add to a new Group are saved as you pick them.** If you had typed a title, the group was only created when that field lost focus — so the members you had just picked were held nowhere but the open dialog until then. They are now saved the moment you pick them.
- **A Group you set up before naming it survives a reload.** Tapping Group and picking members before typing a title left that membership with nowhere to go at all, since a goal cannot be saved without a name — a reload, or the phone closing the app, took the type and every member with it. It is now kept as a recoverable draft, the same way an unfinished title, note or tag already was, and you are offered it again the next time you add a goal to that section. A draft's target, start date and reminder days are kept the same way.

---

## [3.11.2] — 2026-11-07

### Fixed
- **Cycling a list item's status no longer wipes its note, link and tags.** Tapping the status badge — or triple-tapping the row — saved the item with only its title and its new status, blanking the three fields it was not handed. Every tap did it, so one pass from Open to Done cost the note you had written, the link you had saved and every tag on the item. Its deadline and colour were never affected. Items emptied this way before this release cannot be recovered inside the app — restore them from a backup export if you have one.

---

## [3.11.1] — 2026-11-06

### Fixed
- **"To date" and Avoid goals due today or tomorrow now actually show up.** Both types sit at 100% during normal use — a To-date goal because its span has run, an Avoid goal because staying inside your weekly allowance *is* 100% — and anything at 100% was treated as finished, so their deadlines were switched off. A To-date goal due today showed no calendar marker, never matched the Week filter pill, and never reached the Upcoming view, the bell badge or the daily digest. The longer the span, the wider the blind spot: a year-long To-date goal went quiet for its last two days, a two-year one for its last four.
- **Weekly and monthly goals that are behind on pace now match the date filter pills.** A goal falling behind its times-per-week or scheduled days is marked urgent on its row, but the filters read only the deadline you had typed in — so a goal that was due today, due tomorrow or overdue purely from pace, with no deadline set, could only be found under "None". Overdue and Week now find it. "None" still means "no deadline set", so such a goal appears under both.
- **A To-date goal past its date stays finished rather than turning overdue.** Reaching the date is the whole point of the type, so it is due, then done — never late, and never shown in solid red. The same holds for an Avoid goal whose deadline has passed: the window you committed to has ended, and an Avoid goal's real failure signal is its weekly allowance, which is unaffected.
- **A healthy Avoid goal with a deadline shows that deadline on its Overview.** The "due this week" line under the date was hidden for any Avoid goal inside its allowance, which is to say nearly all of them — it only ever appeared on a week you were also over.

---

## [3.11.0] — 2026-10-12

### Added
- **A new "Group" goal type** — a goal whose progress is the weighted average of other goals'. "Ship the book" over "Outline", "First draft" and "Edit and publish", and its percentage moves whenever any of those do. Members can live in **any year**, so a multi-year goal can sit above one yearly goal per year.
- **Each member carries a weight**, set with the same ±1 stepper the times-per-week and times-per-month rows already use. An untouched weight reads as a quiet "×1", so a plain average looks like a plain average and only the members you have deliberately weighted stand out.
- **Members are picked from a new goal picker**, grouped by year and showing each goal's current percentage. Anything that would create a loop is left out of the list rather than offered and rejected — and a group may hold another group, nested as deep as you like.
- **The group's row has no glyph, just the bar and a count of what it is made of.** Every other type's token is something you tap or drag to record progress, and a group has nothing to record — so it shows "3 goals" where a To-date goal shows its days remaining.
- **A group's row is read-only.** You cannot drag or arrow it to a percentage, because the number is its members' and nothing else — editing it would have nowhere to go. You can still reorder it, open it, and give it a deadline like any other goal.
- **Overview charts the group's evolution**, with the progress line, the sparkline, the month and quarter comparisons and the pace projection. None of it is stored: a group's value on any past day is worked out from its members as they were that day, so the curve reaches back as far as they do and corrects itself if you fix a member's own history. One honest limit — a Percentage member counts only from its first recorded value, so early on a group may be averaging fewer members than it has.

### Changed
- **The group's Overview leaves out the expected-pace line.** For every other type that dashed line is a pace you set; a group goes wherever its members go, so drawing one would invent a target nobody chose. In its place is a **member breakdown** — every member, its weight and its own percentage — which is what actually explains the number above it.
- **Groups get Overview only.** Score plots a rolling average per period and a group has no period; Streaks needs logged days. Activity is left out on purpose and will stay out: its cards answer "which days did you act on this", and a group is never the thing you act on — its members are. Every goal type also drifts on its own as time passes, so even "the day the number moved" would mean nothing here. For a group's activity, open its members' own Activity tabs.
- **Sharing a group to another Telos install sends it as a Percentage goal** holding its last computed value. Its members point at goals that exist only in your copy, so neither they nor the chart drawn from them can travel.
- **The Consistency chart moved from Overview to the Score tab**, for Weekly, Monthly and Avoid goals — the only three types that have either, and you could never see one without the other. On Score it reads in the right order: the grid above is the window your score counts, the bars below are the longer run of how each period went. Overview is back to one chart, like every other type.
- **The bottom bar is 5px shorter.** It is chrome rather than content, so matching a goal row's height exactly gave it more presence than it earns. Everything that reserves space above it — the pages and the toast — tracks the new height automatically.
- **Both pickers behave like the lists they say they are on a keyboard.** The goal picker and the list picker were one Tab stop per row, so reaching the buttons underneath meant tabbing past every option. They now take a single stop for the whole list, with Up/Down to move inside it and Home/End to jump to either end — and reopening one lands on your existing selection rather than back at the top. Enter and Space still select, exactly as before.


### Fixed
- **Analytics tabs no longer open part-scrolled.** Opening a tab for the first time inherited however far you had scrolled the previous one, so a long Overview could drop you into the middle of a shorter Activity page — or past its end. Each tab now starts at the top, keeps its own position while you move between tabs, and starts fresh the next time you open the goal. Charts behave the same way: they open showing the current period, hold wherever you drag them, and re-anchor on a fresh open.
- **Reopening a goal starts at the top of the page again.** It used to come back wherever the last visit had scrolled to, because the reset ran while the sheet was still hidden and had nothing to reset.

---

## [3.10.0] — 2026-10-08

### Added
- **A new "Day count" goal type** — mark days done toward one flat total, like "50 cold plunges this year". Unlike Weekly or Monthly there's no per-period target to keep up with and nothing resets: a day logged in January counts exactly as much as today's, and the percentage is simply days done over the total.
- **Its row carries a diamond showing how many days you've done.** Tap it to log today, the same single tap the weekly dot already takes — the outline around it fills in once today is logged. Holding anywhere on the row still works too.
- **Day-count goals get the Overview, Activity and Streaks analytics tabs.** Score is left out: it plots a rolling average across periods, and this type has no periods.
- **The Progress chart draws the pace of an unbroken run**, starting at your first logged day. It's dash-dot rather than the usual dashed line because it's a reference to read your own slope against, not a pace you're expected to hold — 50 days spread across a year is a perfectly good 50-day goal.

### Changed
- **Fix a day now covers 1 January through today, for every goal type**, growing across the year until it reaches all of it on 31 December. It used to reach back a fixed number of days per type (six weeks for weekly, six months for monthly), which could spill into the *previous* year — and a goal lives inside one year, so a date before 1 January belongs to no goal that can show it.
- **The goal type picker shows every type at once**, three to a row, instead of squeezing them all into one. At six types the labels had started truncating into nonsense, and picking a type is hard when you can't read the options.
- **Avoid's target now reads "Slip-ups allowed per week"** — it was always per-week, but the label didn't say so.

### Fixed
- **A finished day-count goal no longer sends a background reminder about its deadline.** Completed goals are meant to go quiet; the background check couldn't previously tell this type was done.

---

## [3.9.2] — 2026-10-07

### Fixed
- **The actual tab title ("Overview", "Score"…) is back to 13px** — 3.9.1 had corrected the wrong element (the card headings inside each page, like "Consistency", which are meant to stay at their 3.9.0 size) instead of the page/tab title next to the goal name.

---

## [3.9.1] — 2026-10-07

### Fixed
- **Analytics card headings (Score, Activity, Consistency…) are back to their original 13px size.** They'd grown to 16px as part of 3.9.0's Overview restyle, which read too heavy next to the rest of the page.

---

## [3.9.0] — 2026-10-05

### Changed
- **The Streaks tab now only appears on goals where a streak actually means something** — an every-day weekly goal (7×/week) or an Avoid goal. For any other type, "days in a row" either wasn't tracked finely enough to say anything or wasn't what the number was showing in the first place; the tab updates live if you change a goal's type or target.
- **The Overview page leads with the goal's own name**, with the page name ("Overview", "Score"…) trailing it in a smaller, secondary style — the reverse of before. The percentage now sits bigger and centred, with its trend sparkline stacked underneath rather than off to the side.
- **The Consistency chart (how each period went against target) now only shows for goals that have a real per-period target** — weekly, monthly, and Avoid. Percentage goals had always rendered this chart as a flat, empty-looking line, since there's nothing period-by-period for a percentage to measure against.
- **Score dots, squares and heptagons, the Activity calendar's day cells, and the frequency grid's dots have all been resized** for a cleaner, more legible fit — smaller on the Score grid, larger and more spread out on the frequency grid, with slightly rounded corners on the calendar's day cells.
- **Chart bars keep one true width now**, sized as a genuine fraction of the chart's own rendered area rather than a value that could silently drift from flex layout. A goal with only a few real weeks or months of history shows its bars at the same width as one with a full chart's worth — only the quarter view, which is always exactly four bars, stretches to fill the card.
- **Switching tabs inside an open goal keeps your place.** Scroll down into the Activity calendar, hop over to Score, then back — Activity is still scrolled where you left it. Resets the next time you reopen the goal.

### Fixed
- **The Consistency chart no longer reports a sliver of empty scrollable space** past its last bar on some goals — a stray whitespace character in its own markup was being counted as overflow content that didn't actually exist.
- **A period's result label on the Consistency chart no longer collides with its neighbours.** Labels used to sit in one shared row at a fixed height above every bar, which put the chart's highest and lowest values — the two furthest apart — directly on top of each other. Each label now tracks its own bar's height instead.

---

## [3.8.0] — 2026-10-03

### Changed
- **The tab bar runs the full width of the screen now, in square cells.** It was the last rounded thing left on screen — a pill on a grey track with a shadow under it, held 16px in from edges that every row on the page runs flush to. What you tap is unchanged: Years and Lists still take the middle, because they are the only two places the app has, and the bell and the gear still sit at the ends.
- **Every tab is easier to hit.** Tabs went from 40px tall to 56 — the same height as a goal or a list row — and the bell and gear from 40px wide to 56, each now anchored in a screen corner. On a phone with a home indicator the bar fills that strip rather than leaving a band of empty white under the tabs.

### Added
- **Settings has a Close button.** Its switches take effect as you tap them and leave the sheet open, so unlike the year, list and lists menus — where picking anything closes the sheet for you — there was nothing in it that doubled as the way out. Closing meant the drag handle at the top of the sheet, which is the furthest point on it from your thumb.

---

## [3.7.0] — 2026-10-03

### Changed
- **Tags on a goal are shown as coloured pills, the same as tags on a list item.** Goal rows had kept a thin colour bar along the bottom edge from before rows sat flush against each other — against the row below it read as a second divider line rather than as a tag. The colours themselves are unchanged: a tag is the same colour on a goal as it is on a list item.
- **A goal's title now lines up with a list's.** Goal rows sat 6px closer to the drag handle than either kind of list row did.
- **Streaks start at two days.** A single logged day was being listed as a one-day streak, which pushed the real ones down the page. The Streaks tab now shows runs of two days and longer, and says so when there's nothing to show yet.
- **Overdue rows outline their tag pills** so they stay readable against the red. The pill keeps its own colour — the alternative was turning every tag white, which would have thrown away the one thing the colour tells you.

### Added
- **Screen readers now read a row's tags** — on goals and on list items. If tags are switched off for that year or list, they aren't read out either, so what's announced matches what's on screen.

---

## [3.6.0] — 2026-10-01

### Changed
- **Swiping the sheet's drag handle no longer changes pages.** The handle is dismiss-only now. Pages are still reachable three ways — swipe the sheet body, tap the dots, or use the arrow keys. The handle owned both directions, which is what made a flick there leave the browser running an invisible fling (see below); dropping its sideways swipe was the only way to give one direction back.
- **Pinch-zoom works again** on goal and list rows, and inside dialogs and toasts. Every surface with a swipe gesture had been taking both directions away from the browser, which disabled zooming along with them.

### Fixed
- **The first tap straight after a swipe no longer goes missing.** Flicking to change page in a dialog, or swiping the year header, left the browser running a fling with nothing to move — it coasted invisibly for about three quarters of a second and spent your next tap stopping itself. Tapping a second time always worked, which is what made it look random. Swipe surfaces now hand the browser back the direction they don't use and claim only the one they do (Socle 1.3.0).
- **Charts wider than the card can be dragged and flicked sideways.** They were meant to scroll on their own and never did on a touchscreen — the dialog had taken sideways movement away from them, and nothing gave it back. A flick now carries with momentum and settles, and pressing a moving chart stops it. Charts that fit the card still let you swipe across them to change page, as before.
- **Dialogs scroll vertically with native momentum again**, with no dead spot at the start of a drag.

---

## [3.5.0] — 2026-09-28

### Added
- **"To date" goals now show how many days are left**, in a card next to the type. When the date has passed it reads 0 with "date reached" underneath, so a countdown that's finished can't be mistaken for one due today.

### Changed
- **"To date" goals no longer show the change-over-time cards or the pace note.** Their percentage is just the calendar running down, so every one of those readings restated the arithmetic you'd already set up — the projected finish was always the deadline you picked.
- **Avoid goals tell a forgiven slip from a real one by shape, not shade.** A slip inside the allowance is drawn as an outline, one that broke it is filled solid, and a bar or dot holding both is filled to the share that broke it. The two reds were too close to separate at the size the weekday dots are drawn, and no pairing of them worked: pulling them apart made the paler one vanish against the card.
- **The Upcoming list says how much you've already done** — "2 done, 3 missing" rather than a bare "3 missing", which gave no sense of how big the commitment was.
- **Every chart opens on the goal's own period** — week, or month for a monthly goal — instead of each chart picking a different default.
- **Charts stop at a year.** Goals are annual, so the quarter view shows 4 quarters rather than reaching three years back into mostly-empty bars.
- **The calendar and frequency grid now start at 1 January** of the year you're looking at, instead of a rolling window that spilled into the previous year — and a past year shows exactly that year rather than running on to today.
- **The calendar and frequency grid keep their newest column at the right edge.** Early in the year, or on a young goal, they used to sit left with the empty space trailing after "now".
- **Horizontal scrollbars no longer sit on top of the charts** — the calendar's Sunday row and the frequency grid's last weekday had the bar drawn across them.
- **The dialog's own scrollbar no longer overlaps its content**, via Socle 1.2.7.

### Fixed
- **The count-per-timebox chart sat short of the right edge at the Week view, and its labels drifted off the bars they name.** A labelled slot was quietly growing wider than the bar above it, so the labels row ended up wider than the bars row and the newest bar stopped short of "now".
- **Avoid charts drew a mark on weeks with no slips at all** — a slip mark on the best possible week.
- **Changing a chart's timeframe no longer throws keyboard focus to the top of the page.** The whole page was being rebuilt, so the menu you'd just used was replaced by a different one; only the chart is rebuilt now.
- **Switching between the analytics tabs rebuilt the page twice** instead of once.

---

## [3.4.0] — 2026-09-27

### Added
- **Goals now open on their Overview instead of the edit form.** Once a goal is set up there's little left to change in it — today's entry is logged on the row itself — so tapping a goal now shows how it's going, with the edit form one tap away. New goals still open straight into the form.
- **A deadline card on Overview**, next to the type and entry count, showing the date and how close it is ("due this week", "overdue"). Goals with no deadline show nothing.
- **Weekly goals on a set schedule now show their days** under the "3×/week" line, so you can see at a glance that it's Mon/Wed/Fri rather than "three times somewhere in the week".
- **Avoid goals now separate forgiven slips from real ones.** The count-per-timebox bars and the frequency-by-weekday grid split into two colours — within allowance and over it — and the calendar marks a forgiven slip with a dot so it no longer passes as a clean day. The slip count on Overview says how many actually broke the allowance.
- **"vs week" is back in the comparison row**, alongside month and quarter.

### Changed
- **Avoid goals' allowance is now always per week.** The "per 4 weeks" option is gone. Its four-week blocks were counted backwards from whatever date you were looking from, so the same week could count as clean or over depending on when you looked — which is what made the history chart dip on weeks your goal row called clean.
- **A failed week on the Score page now turns the whole cell red**, the same treatment the year view uses for a failed goal, instead of recolouring the mark inside it.
- **Monthly Score boxes now fill around the box** like the monthly dots on your goal row, rather than filling bottom-up.
- **The tab name and goal name stay pinned** to the top of the analytics pages while the charts scroll.
- **A drop in the comparison row now reads red**, matching the green already used for a rise. No change reads plain.
- **The Consistency chart is hidden for "To date" goals**, which have no per-period target to measure against — every bar read 0%.
- **A "To date" goal's Overview now names the date it counts down to**, instead of repeating the words "To date" twice.

### Fixed
- **The Score page was hiding real history.** It only drew whole extra six-week groups, so a goal with twelve weeks behind it showed six. Every period you've actually recorded is now on the page.
- **Avoid goals' history chart no longer counts slips that hadn't happened yet.** Asking what your score was on a past date counted the whole week's slips against only the days elapsed by then, so the line dipped hardest on days when nothing had happened at all — and forgiven slips appeared to cost score. Frequency goals had the same problem in reverse, reading as partly done before anything was logged.
- **The expected-pace line no longer drops at the start of each week.** You can't be behind on the Monday of a week you're going to finish.
- **A percentage goal's progress line now shows values that only lasted a few days.** Setting 10% on 1 May and 100% on 14 May used to draw a flat 100% from May onward — the 10% leg vanished entirely.
- **Editing a deadline, title, or notes now updates the analytics pages.** They kept showing the values from when the dialog was opened.
- **The analytics pages no longer scroll sideways.**
- **Periods from before a goal existed no longer look like missed ones** on the Score page — they're left blank, keeping their space so you can see how many periods count toward the score.

## [3.3.0] — 2026-09-25

### Added
- **You can now set a percentage for a past date.** The same calendar button frequency goals use for "fix a day" now appears on percentage goals: pick a date and enter the value. If nothing was recorded that day it shows the last value carried forward and says so, and a day with its own record can be removed outright — useful if the first value you ever entered was wrong, since that one anchors the whole expected-pace line. It reaches back to 1 January, so goals that predate progress history can have theirs filled in.

### Changed
- **The "expected pace" line for percentage goals now starts where your progress actually did.** It used to assume every goal had been running since 1 January, so a goal started in February looked behind from the day you made it — and the line reset each New Year, which drew a cliff mid-chart. It now runs straight from your first recorded percentage to 100% at the deadline (or 31 December if there isn't one), and shows nothing at all until you've set a percentage for the first time.
- **Countdown goals no longer draw an expected-pace line.** A countdown's progress is driven entirely by the calendar, so the expected line was identical to the achieved one — two lines drawn exactly on top of each other.
- **Charts no longer offer a "Year" timeframe.** A goal lives inside a single year, so yearly buckets could only ever show one meaningful column. Quarter is now the widest view.
- **The Overview comparison row now shows "vs month" and "vs quarter" only.** "vs year" reached back to before the goal existed, so it permanently read "not enough history".

### Fixed
- **Charts no longer draw a flat line along the bottom for periods with no data.** A percentage goal's progress line used to sit at zero for every month before its first recorded value, which read as "you were at 0%" rather than "nothing recorded yet". Both lines now simply start where your data starts.
- **Editing a past percentage no longer changes where the goal stands today.** Recording a value for an earlier date now leaves the goal's current percentage alone, instead of overwriting it with the older figure.

## [3.2.0] — 2026-09-25

### Added
- **A Consistency chart at the end of Overview.** Where the existing chart tracks your *score* over time, this one shows how each individual period actually went. At your goal's own period (a week, or a month for monthly goals) it shows the true figure — go past target and the bar reads above 100% and turns green, with a dashed line marking where 100% sits. At coarser timeframes each period is capped at 100% before averaging, so one big week can't paper over a missed one — the bar answers "how many of my weeks did I hold", not "how much did I do in total". Monthly goals don't offer the weekly timeframe, since no month fits inside a week.
- **Each analytics tab now names itself and the goal it belongs to** — the view name (Overview, Score, Activity, Streaks) on the left, the goal's own name on the right — so it's clear what you're looking at after swiping between tabs.
- **Date labels along the bottom of the completion chart**, and the starting percentage shown above the first point, so you can see where the line began as well as where it is now.

### Changed
- **The "expected pace" line now shows what's still reachable, for weekly, monthly, and Avoid goals.** It used to sit flat at 100%. It now follows your real history up to the start of the scoring window, then traces the score you'd reach by playing perfectly from there — ending at 100% today. That curve is deliberately not a straight line: the score weights recent periods far more heavily, so the first good week is worth about six times the last one.

## [3.1.0] — 2026-09-24

### Added
- **Goal analytics.** Open any saved goal and swipe (or tap the dots at the top, or use the arrow keys) to page through up to four new views alongside the edit form:
  - **Overview** — current percentage with a recent-progress sparkline, how much you've moved versus a month/quarter/year ago, your entry count, and a completion-versus-expected-pace chart. When there's enough momentum to read a trend, it also projects roughly when you'd finish, and says whether that lands before or after your deadline.
  - **Score** — for weekly, monthly, and Avoid goals, a period-by-period breakdown of exactly which weeks or months feed your current score, with the counted window highlighted.
  - **Activity** — a count-per-timebox histogram (week/month/quarter/year), a year-long calendar of logged days, and, for frequency goals, a frequency-by-weekday grid.
  - **Streaks** — your ten longest streaks, most recent first.
  Which views appear depends on the goal type: percentage goals have no Score view, and countdown goals show Overview only. Avoid goals count real slip days rather than clean ones throughout.
- **Percentage goals now keep a history of your progress.** Each time you change a percentage goal's value, Telos records a snapshot for that day, which is what the Overview trend and comparison figures read from. History starts accumulating from this release — existing goals have no back-history, so their trend fills in over time.

### Changed
- **The goal dialog keeps a steady height while you page between tabs**, instead of resizing to fit whichever view you're on.
- Charts that are wider than the screen scroll horizontally on their own; ones that fit don't, so you can swipe across them to change tabs.

### Fixed
- Analytics text and month names follow your chosen language — previously month and quarter labels would have stayed English in French and Catalan.

## [3.0.2] — 2026-09-19

### Changed
- **The notification Settings hint now reads "Notifications fire only when the app is in view."** — clearer than the previous "require the app to be open," which suggested notifications needed a foreground window rather than the tab simply being visible. Translated to French and Catalan as well.

## [3.0.1] — 2026-09-18

### Fixed
- **Swiping a toast away now actually works reliably on a real phone.** The 3.0.0 fix addressed a related but different bug — the swipe gesture itself still failed on real Android touchscreens (it would visually start but almost always snap back without dismissing). It now takes a real, deliberate swipe to dismiss, with a clear spring-back if you don't swipe far enough.

## [3.0.0] — 2026-09-16

### Fixed
- **Swiping a toast to dismiss it now works reliably on fast swipes.** A quick swipe that carried your finger past the toast's own edge could previously leave it stuck on screen. Dismissing now also gives live feedback — the toast follows your finger and fades as it goes, springing back if you don't swipe far enough (Socle 1.0.0).

## [2.22.3] — 2026-09-14

### Changed
- **The notification digest Settings toggle now only shows up on browsers that actually support it** (Chrome and other Chromium-based browsers) — previously it appeared on every browser, including Firefox and Safari, where turning it on silently did nothing. A short note under the toggle also clarifies that Telos needs to be open to receive notifications.

## [2.22.2] — 2026-09-13

### Changed
- **The Android status/notification bar is now always the dark surface colour**, regardless of whether the app itself is in light or dark mode — previously it followed the device's light/dark setting via `prefers-color-scheme`. `manifest.json`'s static `theme_color` fallback was updated to match, so there's still no flash to a different colour once the page's own value takes over.

## [2.22.1] — 2026-09-13

### Fixed
- **The install/splash-screen theme colour no longer flashes the accent blue.** `manifest.json`'s static `theme_color` was set to the app's accent (#5BADE0), but it's only ever visible for the brief moment before the page's own theme-aware `<meta name="theme-color">` tags take over — it now matches `background_color` (#F5F2EE) instead, so that moment is consistent rather than a colour that gets immediately overridden.

## [2.22.0] — 2026-09-13

### Changed
- **Weekly, monthly, and Avoid goal rows now show a bit less history at a glance.** The dot/septagon strip covers the current period plus 2 past ones (was 3 past) — a future analytics view will cover the fuller history in detail, so the row itself only needs a quick recent glance.

### Fixed
- **Screen readers now hear a goal row's recent history, not just today's.** The dot-strip and septagon strip are purely visual (hidden from assistive tech), so their per-period history — which past weeks or months were met, partial, or missed — never reached a screen reader before. It's now folded into the row's own accessible label alongside today's count and status.

## [2.21.0] — 2026-09-13

### Added
- **New goal type: "To date."** A self-advancing progress bar that fills automatically based on how much time has passed toward a deadline — no manual dragging, it just counts up on its own. Pick it from the type picker like any other goal type, set a deadline (the same due-date field every goal already has), and set a start date — type any date you like, or tap "Year start" to quickly fill in January 1st. The row shows the number of days left instead of a percentage.

## [2.20.0] — 2026-09-13

### Added
- **You can now set a "notify after" hour for the due-date digest notification.** In Settings → Notifications, once notifications are on, pick a time (or "Any time," the previous behaviour) and the daily overdue/today/tomorrow summary won't show before that hour. The app still only checks when it's open or resumed, so this delays the first check of the day rather than promising an exact delivery time.

## [2.19.0] — 2026-09-13

### Changed
- **Completing a goal now shows a livelier, more colourful celebration.** The row bursts with a spray of dots that drift outward and gently shift colour as they fade, replacing the previous fixed three-colour confetti.
- **Marking a list item done has a bit more visual flourish.** A few big, soft dots now drift upward near the left of the row alongside the existing colour flash — calmer and slower than a goal's own celebration.
- **Dragging a goal's progress bar to 100% is a little more forgiving.** You no longer need to drag all the way to the bar's very edge to register completion, and a fast flick reaches it sooner than a slow, careful drag.

## [2.18.0] — 2026-09-12

### Added
- **Triple-tap a list item to mark it done (or back to open).** A quick way to complete a task without reaching for the status badge — tap the row three times in a row and it toggles done/open with a small celebration animation. A single tap still opens the item for editing; an accidental double-tap does nothing, so aiming for three and missing never misfires.

## [2.17.1] — 2026-09-12

### Added
- **Archived goals now keep their real overdue/failed status instead of going silent.** An overdue goal you've archived still shows in the Hidden-items list (bell → "N hidden"), labelled "Archived" so you can tell it apart from a goal that's hidden because its year's deadline markers are off. Tapping it jumps to the goal and turns on the Archived filter for you, so the row is actually visible once you land there — its calendar icon and red row still reflect the truth, but only when you've chosen to look (via the Archived filter), matching how archived lists already work.

### Fixed
- **The overdue calendar icon is easier to see in dark mode.** Its pill background is now a near-white shade instead of a near-black one that could blend into a dark row — the same change also removed a thin red outline added earlier this same day that's no longer needed now that the pill itself has enough contrast.

## [2.17.0] — 2026-09-12

### Added
- **Deadline markers for a year now have three levels instead of two: Off, Warn, and Full.** Off is unchanged (nothing shown for that year). Full is the original behaviour — calendar icon, red row, and notifications all active. Warn is new: you still get the calendar icon and notifications, but the row never turns red — a middle ground for a heads-up system without the "failed" consequence. If a year already had a custom setting from before this update, it resets to the default for that year (current year: Full, other years: Off) — you can reselect it from the year menu.

### Changed
- **The red "failed" row indicator now only appears once a goal genuinely can't be caught up this period.** Previously it could turn red just because nothing was logged yet that day, even with plenty of time left — now it stays calm as long as hitting the target is still possible, and only turns red once it truly isn't.
- **Weekly goals scheduled for specific days now track each day on its own.** Missing Monday and then doing extra work later in the week no longer quietly clears the miss — only something done on a day that wasn't already required pays it down.
- **"Avoid" goals' failed indicator now resets each week.** A clean week no longer shows as failed just because an earlier week in the same rolling allowance period went over.
- **The calendar icon and the red row indicator are now independent signals.** A goal can show its calendar icon without its row ever turning red, and the row can turn red even when the icon looks calm — whichever is the more accurate warning for that goal.
- **Goal and list item calendar icons have a new look**: a dark icon for overdue, a solid red icon for due today, and a plain red icon for due tomorrow. The ambiguous orange previously used for "due tomorrow" is gone.
- **Notifications (both in-app and background) no longer mention items due tomorrow.** Only overdue and due-today items are announced; a day with nothing but a "due tomorrow" heads-up produces no notification at all.

## [2.16.0] — 2026-09-07

### Changed
- **Goal, list item, and list rows now sit flush against each other**, separated by a thin divider, instead of each being its own separate rounded card with a gap below it.
- **Tags on list items now show as a few short coloured pills** under the title, instead of a coloured line along the row's bottom edge.
- **A list item's status (Open/Paused/Done/Closed) is now shown as plain bold coloured text** instead of a filled pill badge.
- **Adding a new goal now happens from a small "+" next to each section's heading** (Capstone, Milestones, Wow Moments, Forward Focus), instead of a box that used to appear inline among the goals themselves — the goal list is never interrupted by an "add" row any more.
- **"+ New item" and "+ New list" now appear as the last row of the list itself**, rather than as a separate button below it.

### Fixed
- **An "update available" banner no longer permanently covers the first item in a list.** The list page now reserves space for the banner the same way the Home and Lists pages already did, so the row underneath stays fully visible and scrollable instead of being stuck behind the header.

## [2.15.0] — 2026-09-06

### Fixed
- **Turning off deadline markers for a year now actually stops it from nagging you.** It used to only hide the small calendar icon, while an overdue goal's full red row and its daily notification kept showing up regardless. Both now go quiet together, the same as the icon always did.

### Added
- **Lists can now have their own deadline markers turned off too**, from a new toggle in a list's "⋮" menu — the same on/off control years already had, just per-list instead of per-year, and it silences that list's notifications the same way.
- **A small icon appears next to the filter button whenever a year's or list's deadline markers are off**, so it's never a silent surprise that some items aren't showing.
- **"Hidden items"** — a quieter, second view for anything overdue or due today that's currently tucked away behind a hidden year or list. Reach it from a link at the bottom of the "Upcoming" bell dialog; tapping an item takes you straight to it, without turning its visibility back on. The daily notification also mentions how many items are hidden, and still lets you know even on a day when nothing else needs attention — so a year or list you've silenced never becomes a total dead end.

### Changed
- **The deadline-markers toggle now reads "On"/"Off" instead of "Show"/"Hide"**, in both the year and list menus — since turning it off silences notifications too, not just the on-screen markers.

## [2.14.0] — 2026-09-03

### Changed
- **Weekly, monthly, and Avoid goals now show one extra period in their recent-history dots** — the current period plus the last 3, instead of 2. No change to how the percentage score itself is calculated, just a bit more history visible at a glance.

## [2.13.0] — 2026-09-03

### Added
- **Notifications for overdue, due-today, and due-tomorrow items.** Turn them on from Settings (opt-in, off by default) to get a single daily summary notification — e.g. "3 items need attention" — grouping everything overdue, due today, and due tomorrow across every year and list. Checked whenever you open or return to the app, so it works the same everywhere; on Chrome, an additional best-effort background check can also fire the same summary even while the app is fully closed (no guaranteed timing — the browser decides when, if ever). Tapping the notification opens the app straight to the Upcoming list. Each app install has its own independent on/off setting, so switching browsers or devices doesn't carry the preference along.

### Changed
- **Avoid's "logged today" ring is now dashed**, distinct from weekly/monthly's solid ring — both share the same plain accent colour, but the ring means the opposite thing for Avoid (a slip, not a completion), so it now reads as "the streak broke today" rather than looking like a completed check-in.

## [2.12.0] — 2026-09-03

### Added
- **Scheduled days for weekly goals.** In a weekly goal's editor, pick specific weekdays it should happen on, or tap the "x" chip for a flexible "N times a week, any day" mode instead — a compact `+`/`−` stepper sets the count. Neither mode is required; an untouched goal behaves exactly as before.
- **Weekly and monthly goals now warn ahead of time when they're falling behind pace**, not just after a due date passes: a calendar icon appears on the row, escalating to a full solid-red row when a scheduled day is missed and there's still time to catch up (never once it's truly out of reach). These goals also now show up in the "Upcoming" bell dialog and its badge count, the same as goals and items with a due date.
- **The app now notices when you've left it open overnight.** Urgency icons, full-row-red states, and the Upcoming bell badge used to only update on a reload or the next time you edited something — they now also refresh the moment you reopen the app on a new day.

### Changed
- **Monthly and Avoid goals get the same compact "Nx" count control as the new weekly "x" mode** — a small pill showing the count plus a stacked `+`/`−`, replacing the old wide −/number/+ stepper. Avoid's row now reads "Nx slip-ups allowed [per week]" instead of a separate heading above the stepper.
- **The recent-history dots on weekly, monthly, and Avoid goals now show the last 3 periods instead of 6** — a quick glance at how things are going lately, ahead of a more detailed history view planned for later. The percentage score itself is unchanged, still calculated the same way as before.
- **Avoid's current-week history is quieter**: a missed day is now just an empty cutout (matching every other week) and an upcoming day gets a plain neutral fill, instead of a dotted/bordered outline. The "logged today" ring — for both Avoid and weekly/monthly goals — is now a thinner, plain accent colour instead of red/green, since it only ever meant "logged today," not "good" or "bad."
- **Avoid's Fix-a-day picker now highlights clean days by default**, and logging a slip clears the highlight instead of adding one — the opposite of every other goal type, since a slip is the bad outcome here, not the good one.

### Fixed
- **A scheduled weekly goal's "today" warning icon now clears once you actually log it**, instead of sticking around for the rest of the day.

## [2.11.0] — 2026-08-31

### Added
- **"Upcoming" — a new bell icon in the bottom nav skims everything overdue, due today, or due tomorrow across every year and every list in one place**, instead of hunting through each year's goals or scrolling a filtered list. It only appears when there's something to show, with a count badge (overdue + today) on the bell itself. Tap a row and it takes you straight there — switching to the goal's year and opening it, or opening its list and scrolling to it — rather than just dropping you on a filtered page.

## [2.10.0] — 2026-08-31

### Added
- **Bulk "Clear due dates"** in a list's selection-mode "⋮" menu — clears the due date from every selected item in one step, with an Undo toast if you change your mind.

### Changed
- **Overdue goals and items are now much louder**, not just a small tinted calendar icon: a goal's progress bar swaps its usual fill for a solid red done-portion and a distinct red undone-portion, and an overdue list item's whole row turns solid red. A list containing any overdue item now shows that same red across its whole row on the Lists overview too, not just its small count badge.
- **The year accent-colour picker no longer offers red.** A red year theme made every goal's progress bar look overdue regardless of its actual due date — a new neutral "Stone" swatch takes red's place. Years already set to red keep showing red until you pick a different colour.

## [2.9.3] — 2026-08-31

### Changed
- **Reflection card's average tick now uses one fixed average per aspect, across every year you've reflected on — including the year the card is showing.** Previously it excluded whichever year you were viewing, so the same aspect could show a different "average" depending on which year's card you'd navigated to; now it's a single stable number everywhere.

## [2.9.2] — 2026-08-31

### Changed
- **Reflection summary card redesigned:** the star icon is gone — the aggregate score stands on its own, sized up. Next to it, five small bars show each life aspect's rating for the year, with a tick mark showing how that aspect compares to your average across your other years (once you have more than one year of reflections to compare against).

## [2.9.1] — 2026-08-30

### Changed
- **Internal cleanup, no visible change:** the default accent color's two darker/subtler shades (used when a year has no custom accent set) now read from the same fixed set of colors as the other two, instead of being written out separately. Reduces the chance of the two drifting apart in a future edit.

## [2.9.0] — 2026-08-30

### Added
- **Reflections: a yearly report you can rate and write up**, from a new "Reflection" item in the year menu. Rate five life aspects — People, Health, Wealth, Contribution, Wonder — from 1 to 5 stars each (with a live-updating average as you go), and add a "Highlights" note. A summary card appears at the top of the year page once you've started one, showing the average and the start of your highlights — tap it to reopen and edit. A toggle in the dialog lets you hide that card from the year page without deleting the reflection underneath it. One report per year; reopening always edits the existing one.
- **A year's reflection can now be included in its Markdown export**, via an opt-in "Reflection" checkbox next to Metadata and Notes — off by default, so existing exports are unaffected unless you tick it.

## [2.8.0] — 2026-08-29

### Added
- **Avoid goals can now set their allowance as "per week" (unchanged default) or "per 4 weeks"**, via a small chip sitting right next to the target stepper that names whichever is currently set. "Per 4 weeks" pools the same allowance across a rolling 4-week block instead of refilling it every week, so it takes longer to earn back once spent — including in the weekly septagon strip, which now shows a slip as "over" partway through the block once the pooled allowance runs out, rather than every week looking freshly funded. The stepper's ceiling scales with it too: up to 27 slips for a 4-week allowance (one below the full 28-day block), not the 6-per-week ceiling.

### Changed
- **The septagon strip's clean/within/over states no longer rely on opacity alone**, which was hard to tell apart at a glance (especially the 20%-vs-60% split the 4-week allowance change above just introduced). "Within" now gets a small knockout dot on an otherwise full-strength wedge; "over" drops its fill entirely for a hollow, outlined wedge — reading as "drained/empty" the way an unchecked box reads unchecked. Every wedge (bar the still-transparent "not happened yet" ones) now shares the same thin border, so the strip reads as one consistent shape regardless of the mix of states in it. Still no second hue, just shape and fill doing the work opacity used to.
- **The "slip-ups allowed" field label no longer repeats "per week"/"per 4 weeks"** — that now lives solely on the chip next to it, so the label stays put while the chip's own text names the current setting.

## [2.7.0] — 2026-08-29

### Added
- **Tap the year title to jump to any year 1900–2100**, instead of swiping or tapping prev/next one year at a time. Opens a scrollable grid centred on the year you're currently viewing, with a dot on any year that has a goal or a year photo (tinted with that year's own colour, when it has one). A **Today** button re-centres the grid on the real current year without navigating away from what you're browsing.

### Fixed
- **Swiping or jumping to a year with no photo could flash a broken-image icon for an instant.** The header image was being cleared by setting its `src` to an empty string, which the browser resolves to the page's own URL and briefly tries to decode as an image; it's now cleared by removing the `src` attribute entirely.

## [2.6.0] — 2026-08-28

### Changed
- **"Fix a day" is now an icon-only footer toggle**, sitting between Deadline and Close — same as the Deadline/Due date/Link chips. It no longer unfolds from a labelled row inside the dialog with its own "Fix a day" heading and chevron; tapping the icon directly shows or hides the day-chip strip, with no other change to how backfilling a day works.

## [2.5.3] — 2026-08-28

### Fixed
- **Opening two card-footer fields in a row (e.g. Deadline, then Link) could visibly displace the whole dialog card upward** — extra blank space appearing below the footer buttons, with the drag handle pushed above the visible card. Every reveal/hide was inadvertently scrolling the modal's own outer frame, not just its intended internal scroll region, and that offset had no way to reset itself — so it kept accumulating with each field toggled. The scroll is now aimed only at the modal's actual scrollable region.
- **Closing the Link field on a list item closed the on-screen keyboard instead of keeping it open.** It now moves focus straight to the notes field instead, keeping the keyboard open and retargeted, with the notes field's existing focus outline standing in as the visual cue that something changed.

## [2.5.0] — 2026-08-26

### Added
- **Goals and list items can now be given a decorative colour**, same swipe-right-to-cycle gesture and colour panel already used on lists — a coloured stripe shows down the start edge of the row. Purely organisational; it carries no meaning of its own. Also settable from a swatch row at the top of the goal/item dialog.
- **Weekly and monthly goals now show their numeric target as a small numeral inside the "today" dot** (e.g. a "3" for a 3×/week goal), so the target is visible at a glance without opening the dialog.

### Changed
- **Deadline (goals) and Due date / Link (list items) moved out of the ⋮ overflow menu onto the dialog card itself**, as compact icon-only buttons next to Close. Tapping one reveals the field inline, with a brief highlight and an automatic scroll to bring it into view — collapsed by default, so the dialog stays compact when those fields are unused. Tapping it again to hide the field flashes the notes field instead, showing where the layout settled.
- **Colour swatches now sit above the title in every dialog** (list, goal, item) instead of further down the card.
- **List items no longer swipe-to-complete.** Marking an item done is now solely via its status badge, freeing up the swipe gesture for the new colour-cycle action. Swipe-to-delete is unchanged.
- **In a list's "⋮" menu, the tag-colour toggle now sits above the status toggle** (was below) — reordered by how often each is actually touched.

### Fixed
- **The snap-back animation after a swipe was weaker and slightly slower on list items than on lists and goals.** Aligned the duration and easing so all three feel the same, and list items now also respect reduced-motion the same way the others already did.
- **Revealing a second collapsed field (e.g. opening Due date, then Link) didn't scroll to or highlight the newly-shown field.** The scroll now runs after the card finishes resizing for the new field, instead of racing it.
- **Dialogs could show two independent scrollbars at once** (the modal itself, and its internal content area), letting the header and footer drift out of place during a scroll. The modal now scrolls only in its intended internal region.
- **Tapping the Deadline / Due date toggle button while typing elsewhere in the dialog dismissed the on-screen keyboard.** Revealing the date field no longer moves focus onto it — the keyboard now stays open on whatever field you were actually editing.

## [2.4.0] — 2026-08-19

### Added
- **A fourth goal type: "Avoid", for anti-habits** — "don't eat ice cream" rather than "exercise 3×/week". Unlike every other type, it starts at 100% and drops as you log slip-ups, recovering as clean weeks pass. A weekly allowance (0–6 free slip-ups, default 0) is set the same way weekly/monthly's target is — slips within the allowance cost nothing; going past it costs more, and the cost accelerates the further over you go.
- **A new "septagon" strip replaces the dot-cluster for Avoid goals**: six small 7-sided wedge shapes, one per scored week (oldest → current), plus a larger current-week septagon as the tap target — tap it to log or undo today's slip, same interaction as weekly/monthly's hold-to-log. Each wedge shows that day's state as an opacity of the year's accent colour — full for clean, faded for a forgiven (within-allowance) slip, nearly drained for an over-allowance one, fully transparent for a day in the current week that hasn't happened yet — so the strip never needs a second colour and can't clash with whatever accent colour is set for the year.
- **Fix-a-day works for Avoid goals too**, same 6-week backfill span as weekly, with chips worded as "slipped"/"not slipped" instead of "logged"/"not logged".

### Changed
- **The "Percentage" type-pill label is now "Percent"** — needed to fit four pills across the row at phone width without clipping.
- **Today's dot/ring on weekly and monthly goals shrank slightly** (dot 30→27px, ring 34→31px, monthly's ring corner radius 8→7) so it lines up visually with the new Avoid septagon's current-week token.
- **"Fix a day" for monthly goals now reaches 180 days back, not 120** — matches how far the glance strip itself already shows, so backfilling isn't capped short of what's visible.

### Fixed
- **Avoid goals were letting slips inside the weekly allowance fully cancel out the ones past it.** A week with slips both within and over the allowance now scores the over-allowance ones against the shrinking remainder of the week, so going over always costs something instead of being masked by the free slips already used.
- **Avoid goals could show inflated (or briefly rising) scores.** The still-open current week no longer gets credit for days that haven't happened yet, and continuing to slip can no longer make the displayed percentage go up.

## [2.3.0] — 2026-08-17

### Changed
- **Goal type and target are no longer frozen after creation — including percentage↔frequency.** Switching never destroys data: `tracking` keeps `value`, `target`, and `entries` all present regardless of which type is currently active (`type` is a pure discriminant, not a strict union), so switching away from a type and back recovers exactly what was there before — a percentage goal's progress survives a trip through frequency tracking and back, and a habit's logged entries survive a trip through percentage and back. Only `target` resets to the new type's own default on a switch into weekly/monthly (weekly's and monthly's scales differ enough — 1–7 vs. 1–31 — that carrying over a stale number wouldn't be meaningful); `value` and `entries` are untouched by any switch. Edits on an existing goal commit immediately. A fresh goal still shows the full type picker + target stepper right away, since choosing a type is the point of creating one — but an existing goal shows nothing for it on the main view at all; the current value (e.g. "5×/week") trails the "Change type" ⋮ menu item instead, right-aligned and muted, since this is normally a set-once, rarely-revisited choice that doesn't deserve a permanent row. Tapping that menu item reveals the same picker inline, in the menu-value's place.
- **The frequency-average window is no longer one shared number.** Split into weekly = 6 periods / monthly = 4: a "period" is such a different wall-clock span per type (6 weeks ≈ 1.5 months vs. 6 months) that sharing one count meant a flawless brand-new monthly goal couldn't reach 100% for half a year.
- **The row's glance strip now shows more history than the score counts, for monthly goals** — 6 months of dots even though only the last 4 factor into the percentage. Seeing further back doesn't change what you're judged on, it just gives more context.
- **A long losing streak no longer visually anchors the row.** The glance strip trims its leading run of empty periods, showing only from wherever progress actually starts (or just the current period, if there's none at all) — a fresh restart now reads as a fresh restart instead of dragging a dead streak behind it. Display only; the score is unaffected.
- **"Fix a day" now spans as far back as the score can actually move** — 42 days for weekly, 120 for monthly (up from a flat 14 for both) — with a plain month-label divider inserted wherever the strip crosses a calendar month, and opens scrolled to today rather than the oldest day.
- **"Fix a day" moved out of the overflow menu, inline into the dialog** — used more often than the type/target picker, and now a real expand/collapse toggle (tap to open, tap again to close), with the "Last N weeks/months" heading removed as redundant.
- **Removed the misleading target hint** ("Log N× this week to hit 100%") — wrong given the weighted-average formula (hitting target in the current period alone doesn't reach 100% unless prior periods were also met) and wasn't earning its place even when accurate.
- **On desktop, page content and the bottom nav now cap at a comfortable column width instead of stretching full-bleed** — row-based UI (goal/list rows) reads poorly spread across a wide monitor. Mobile (95% of use) is unaffected.

### Fixed
- **List item tag-strip sat too far right and read a touch heavy.** Tightened its start inset (`--space-10` → `--space-8`) and thickness (3px → 2px).

## [2.1.3] — 2026-08-16

### Fixed
- **Frequency goal rows never showed history dots — only the current-period dot was ever visible.** The 5-dot history strip's container had no CSS layout rule at all, so it defaulted to `display: inline`, under which width and height are ignored by spec on every child dot — they were rendering at zero size the whole time, regardless of whether a period was met, partial, or missed. Confirmed on both mobile and desktop. Fixed by giving the strip its own `display: flex`.

## [2.1.2] — 2026-08-16

### Changed
- **Removed the "Back" button from the goal-dialog's Fix-a-day sheet.** It's dismissible the same way as every other view in the dialog (backdrop tap, Escape), so the button was a second control doing the same thing.

## [2.1.1] — 2026-08-16

### Changed
- **Goal-creation dialog: the Type/target section now sits after Tags**, not right after the title — a small ordering tweak from using the 2.1.0 feature.
- Trimmed two redundant labels in that section: the "Type" heading (the pill group already carries an equivalent accessible name) and the "Times per week/month" heading (the selected pill and the hint sentence below both already say it — kept for screen readers only, not visually).
- The target hint sentence now sits on the same row as the stepper, right-aligned, instead of its own line below.

### Fixed
- **The target stepper's ± buttons and the "Every day" preset chip were sized below this app's minimum touch target** (28px, a size class reserved for minor controls like the copy button — not primary, frequently-tapped ones). Now 40px, caught during an `/a11y` pass.

## [2.1.0] — 2026-08-16

### Added
- **Frequency goals — weekly and monthly habit tracking, alongside the existing percentage goals.** When creating a new goal, a Type selector (Percentage / Weekly / Monthly) picks how it's tracked; Weekly/Monthly reveal a target stepper (1–7 times/week, 1–31 times/month), with "Every day" as a one-tap weekly preset (target = 7). Type is fixed once the goal is created — the selector is replaced by a plain locked label in the edit dialog, since switching a goal's whole tracking shape mid-stream is a bigger decision than this iteration takes on.
- **New row interaction for frequency goals: tap still opens the edit dialog everywhere (unchanged); hold (~0.5s) logs or un-logs *today* — a toggle, not the percentage row's continuous drag.** The row shows a read-only glance strip (last 5 closed periods + today) instead of the percentage row's hidden `%` label: weekly periods render as circles, monthly as soft squares — the only thing on the row that says which unit you're looking at. Logging plays a small tick (reused from the existing done-item treatment — an outline pulse + background wash); the row's full particle-burst celebration is unchanged and now also fires correctly for frequency goals when every period in the glance window is met (percentage value reaching exactly 100% already implies that, no separate detection needed). Arrow-key equivalents (goal row focused, Left/Right) log/un-log the same as holding, for keyboard users.
- **Fixing a missed or mis-logged day** lives in the edit dialog's "⋮" menu → "Fix a day…", tucked away rather than sitting open by default since it's an occasional correction, not a daily action. Opens as an overlay in front of the dialog (mirroring the existing move-to-year sub-view pattern) showing the last 14 days as toggle chips — tap a filled one to remove that day's entry, an empty one to back-fill it.
- Progress for weekly/monthly goals is a **linearly recency-weighted average over the last 6 periods** (current period weighted 6×, oldest tracked period 1×) — documented in `app/utils/tracking.js` and CLAUDE.md's data model section. Weeks are ISO weeks (Monday–Sunday).

### Changed
- **Internal: goal progress storage migrated from a flat `percentage: number` to a `tracking` union** (`{ type: 'percentage', value }` / `{ type: 'weekly'|'monthly', target, entries }`), converted automatically and losslessly for every existing goal on first launch after this update (`app/utils/migrate-goals.js`, via the store's `boot({ migrate })` hook). No visible change for existing percentage goals — same values, same behaviour, just read through `percentValue(goal)` everywhere instead of a raw field.

### Fixed
- **The version number shown in Settings could silently lose its build hash.** `bottom-nav.js` fetched `version.json` with a bare relative path instead of the app's `BASE_PATH`-prefixed one every other request in that file already used — worked by coincidence from the home route, 404'd silently (an existing `.catch` swallowed the error) from a two-segment-deep route like a list page.
- **The Years-tab urgency badge could keep flagging a fully-completed goal as overdue.** Caught while migrating goal storage to `tracking` (above): one read site outside the converted call sites was still checking the old flat `percentage` field, which no longer exists on any goal — a 100%-done goal past its due date stayed stuck showing as overdue in the badge, indefinitely.

## [2.0.0] — 2026-08-16

### Changed
- **Richer goal-completion celebration.** The confetti burst shown when a goal hits 100% now scatters more particles per burst (8 → 12 each) — same white/accent/accent-dark colours already in use, just a denser fan across the existing animation.

## [1.22.4] — 2026-08-12

### Fixed
- **Quick-add (Enter-to-add-next) for new list items could resurrect an already-used draft on the next entry.** The commit-on-blur handler assigned the new item its real id *before* clearing the pending localStorage draft, so the clear call targeted the wrong key and the real `new:<listId>` draft was never actually removed — it kept silently reappearing (pre-filling the form) on every subsequent quick-add entry in that list, even after being restored and saved once already. Reordered so the draft is cleared before the new id is assigned; goal-dialog and list-dialog's equivalent commit-on-blur handlers never had this ordering issue.

### Changed
- **Internal refactor, no user-facing change.** Consolidated the duplicated filter-bar shell (search/clear/expand/panel) across home, lists, and list detail, and the duplicated page-header shell (filter/menu buttons) across lists and list detail, into shared modules. Same events, same visuals — see `ComponentDuplicationReport.md`.

## [1.22.3] — 2026-08-12

### Fixed
- **Editing an existing item, goal, or list could silently lose its note, link, or notes field.** Root cause: the draft-recovery feature (meant to survive the app being killed/backgrounded mid-edit) restored a stale, unsaved draft straight into the open/edit form on reopening a record — including a draft where the note/URL had been accidentally cleared before the app was backgrounded. If you then edited any other field (e.g. just the due date) and closed, that stale blank content silently overwrote the real, already-saved value. Reopening an existing item/goal/list now always shows what's actually saved; a pending draft is only ever applied via an explicit tap on a clearly-highlighted "Restore draft" button in the footer, which can be tapped again to go back to the saved value — so you can compare before deciding. New, not-yet-created entries are unaffected — recovering an in-progress draft there is still automatic, since there's no saved value to protect.

## [1.22.1] — 2026-08-12

### Changed
- **Internal refactor, no user-facing change.** Consolidated duplicated tag-editing UI (goal/item dialogs) and the due-date filter row (home, lists, list detail) into shared components, and unified the deadline/due-date badge so goals and list items can't silently drift apart in behaviour. Same events, same visuals — see `ComponentDuplicationReport.md` for the full rationale.

## [1.22.0] — 2026-08-11

### Added
- **Lists can now be archived.** Open a list, tap the **⋮** menu, then flip the Active/Archived switch — the list drops out of the Lists overview immediately, but stays fully functional (items, colour, and status untouched; still a valid destination for moving, copying, or promoting items). Flip it back to Active to bring it back. A new **Archived** filter chip on the Lists overview reveals archived lists on demand (mirrors how archived goals already work), and a small dot marks an archived list once it's shown.

## [1.21.3] — 2026-08-11

### Fixed
- **`<modal-dialog>` instances carried a prohibited `aria-label`.** Lighthouse's accessibility audit flagged every menu/action-sheet/dialog in the app: the component correctly forwards its host's `aria-label` onto the internal `<dialog>` element (which has an implicit `dialog` role and legitimately supports a label), but left the same attribute sitting on the light-DOM host too — which has no ARIA role of its own, making a name-giving attribute there a spec violation, even though no screen reader user was actually affected (the real accessible name was always correctly present on the inner element). Fixed upstream in Socle 0.15.6→0.15.8 (`modules/modal-dialog/modal-dialog.js` now removes the attribute from the host after forwarding it) and pulled in via `npx socle update`.
- **Page was missing explicit `noindex` guidance for search engines.** Telos is a personal tool, not content meant to be discovered via search — added `<meta name="robots" content="noindex, nofollow">` to `index.html`. (A companion Lighthouse "robots.txt" finding turned out to be about `elforn.github.io`'s domain root, which this repo's deploy doesn't control — the meta tag is the actual fix, since it's per-page and covers every route through the single app shell.)

## [1.21.2] — 2026-08-11

### Fixed
- **LCP image (year header photo) missing `fetchpriority="high"`.** Lighthouse's "LCP request discovery" audit flagged this; the image's `src` is still only assigned after an async IndexedDB blob read (inherent to local-only photo storage, not fixable), but the static attribute still tells the browser to prioritize the fetch once that happens.
- **`version.json` fetched twice on every boot.** `sw-manager`'s update-detection fetch (load-bearing, stays as-is) and `bottom-nav`'s separate fetch — only used to display the buildHash string in Settings — both ran unconditionally at boot. The Settings-only fetch is now deferred to the first time Settings is actually opened, dropping it out of the critical path entirely for sessions that never open it.

## [1.21.1] — 2026-08-03

### Fixed
- **Share Target (both "Share to Telos" and the generic text/URL capture) never actually worked on a real device**, despite passing its automated tests. Root cause, found via on-device testing: `_lib/core/sw.js`'s `fetch` handler checked `mode === 'navigate'` before checking for a Share Target POST — but a real OS share-sheet invocation *is* a top-level navigation, so that branch always won first and silently served the cached app shell without ever reading the share's data. The existing tests never caught this because they POST via an in-page `fetch()` call, which is never `mode: 'navigate'`. Fixed upstream in Socle 0.15.6 (`core/sw.js` — Share Target check now runs first) and pulled in via `npx socle update`. Added a new e2e test (`tests/e2e/sync.spec.js`) that submits a real `<form>` — a genuine top-level navigation, unlike every existing `fetch()`-based test — as the regression guard for this exact bug class; verified it actually fails against the pre-fix ordering before confirming it passes against the fix.
- **404 page's "go to current year" button navigated to a broken URL.** `not-found-page.js` built the target as `` `${BASE_PATH}/${year}` `` — since `BASE_PATH` already carries a trailing slash, this produced a double slash (`/telos//2026`) that the router couldn't match, landing back on the 404 page. One-character fix; the unit test's `BASE_PATH` mock was `''` (no trailing slash), which accidentally canceled the bug out and let it ship — the mock now uses a realistic value (`/telos/`), and a new e2e test clicks the actual button end-to-end.

## [1.21.0] — 2026-08-01

### Added
- **Share text or a link from any app straight into a list.** Telos now appears as a Share Target destination for plain text and URLs shared from any other app on Android Chrome, not just other Telos installs — sharing a webpage, a note, or a block of text lands in a pre-filled, fully editable "Add from text" dialog (the same one used by the existing per-list menu action), then lets you pick which list — existing or new — to add the resulting item(s) to.
- The "Add from text" dialog itself moved from `list-detail-page` into a shared, reusable `<import-text-dialog>` component so both the per-list menu action and the new Share Target landing use the identical dialog.

## [1.20.0] — 2026-08-01

### Added
- **Share to another Telos install.** A new "Share to Telos" action on lists, items, bulk-selected items, goals, and years sends a re-importable copy to someone else's independent Telos install via the native share sheet (or a file download as a fallback) — a one-time handoff, not a sync; each side tracks progress independently from then on.
- **Receiving a share.** Telos now appears as a share target on Android Chrome for files shared from other apps, and still opens shared/imported files directly on desktop. A shared list or year merges straight in; a shared item, group of items, or goal lets you pick which list, or which year and section, to land it in.
- **Share Markdown**, the existing clipboard-copy export for years/lists/selections/items, now also offers the native share sheet where available.

## [1.19.1] — 2026-07-28

### Fixed
- Toggling **Deadline** (goal dialog) or **Due date** / **Link** (item dialog) from the "···" overflow menu now closes the menu — the real use case is turning a field on and going to fill it in, not flipping several toggles in one visit.
- The Lists overview's new "⋮" menu button now sits to the right of the filter icon, matching the order used on the Years and list-detail headers.
- The app-icon badge call (`setAppBadge`/`clearAppBadge`) now properly catches asynchronous rejections and logs them — previously a bare `try/catch` only caught a synchronous throw, so a rejected promise (permission denial, unsupported context, etc.) failed silently with no visible error.

## [1.19.0] — 2026-07-28

### Added
- **Hide the urgency roll-ups from the Lists overview.** A new "⋮" menu on the Lists page has a **Date indicators** Show/Hide toggle — turning it off mutes the coloured roll-up dot on every list card *and* the Lists tab badge in the bottom nav (shown by default). The calendar markers on individual items inside a list are unaffected either way.

## [1.18.0] — 2026-07-28

### Added
- **Filter lists by due date, too.** The Lists overview filter now has the same **Due** row (*Overdue · Week · Month · Later · None*) as the goals and item filters — a list matches if any of its items falls in the selected window(s), so you can jump straight to "which lists need attention this week."

## [1.17.0] — 2026-07-28

### Added
- **Filter by due date.** The goals filter (per year) and each list's filter now have a **Due** row — *Overdue · Week · Month · Later · None* — each with a colour dot matching the deadline markers. Tap any combination to narrow to what's due in that window; **None** finds entries that have no date set. The dated pills follow what you see (open/active entries only), so "Overdue" shows exactly the items wearing the red marker.

## [1.16.0] — 2026-07-28

### Added
- **Deadline & due-date urgency at a glance.** Goals with a deadline, and open/paused list items with a due date, now show a small calendar marker tinted by how soon they're due — grey (later), green (this month), amber (this week), red (today) — and **overdue** entries get a bold filled-red marker so they stand out. Completed, archived, done, and closed entries stay quiet.
- **See where attention is needed without opening anything.** Each list card, and the **Years** and **Lists** tabs in the bottom bar, show a coloured dot for their most-urgent item; when something is due today or overdue it turns red and shows a count. On a supported installed device, the app icon carries that count as a badge too.

### Changed
- Goal deadline markers show for the **current year** by default; for other years they stay hidden until you turn them on from the year menu (**Deadline markers**), the same way tag colours work.
- The **due date** field is now shown by default when adding or editing a list item (the goal *Deadline* and item *Link* fields stay tucked away in the "···" menu as before).

## [1.15.0] — 2026-07-25

### Added
- Bulk-tag your list items. In selection mode, tap the new **Tags** button to add or remove tags across every selected item at once. Tags shared by all selected items show as solid chips; tags on only some show dim — tap a dim one to apply it to the rest, or tap × to remove a tag from all. Changes save as you make them.

### Changed
- The list selection ribbon now shows **Delete · Tags · Status**, with **Move** relocated into the "···" overflow menu next to Extract Markdown.

## [1.14.1] — 2026-07-25

### Fixed
- Dismissing the item "···" overflow menu by tapping the backdrop now reopens the on-screen keyboard on the field you were editing, matching swipe-to-dismiss. Previously the keyboard stayed down after a backdrop tap.

## [1.14.0] — 2026-07-25

### Changed
- Item and goal dialogs reordered: status (items) sits right after the title as a full-width segmented control instead of a pill row further down the form; URL now sits directly under the note; due date/deadline now sits directly above tags — in both dialogs.
- The overflow ("···") menu now shows a divider between its toggle switches (Due date, Link, Deadline) and its plain actions (Move to list, Add to goal, Extract Markdown), so the two groups read as visually distinct.
- Tapping most buttons inside an open item/goal dialog (clear date, copy note, open link, remove tag, archive, etc.) no longer closes the on-screen keyboard on mobile if you were mid-edit elsewhere in the form. Close and Delete still close it, since those end the editing session.

### Fixed
- The tag input field no longer grows taller as tags are added — it now stays the same height as the title field regardless of tag count, with tags scrolling horizontally instead of wrapping.

## [1.13.1] — 2026-07-25

### Changed
- The Due date/Link/Deadline toggles in the "···" overflow menu now show a leading icon and a checkmark when active, so they read clearly as switches rather than one-off actions.
- Footer button padding (Save, Close, Delete, etc.) is now narrower, matching the visual weight of the rest of the dialog.

### Fixed
- The Due date (items) and Deadline (goals) fields are now exactly the same height as the title field — the native date picker no longer stretched the row taller.

## [1.13.0] — 2026-07-25

### Changed
- Due date (items) and Link (items) and Deadline (goals) are now toggled on from the "···" menu instead of pills in the main form — the field appears full width, matching the title field, once turned on. The menu is now reachable while creating a brand-new item or goal, not just after the first save.

### Fixed
- Dialogs (Settings, item/goal editors, action sheets, etc.) no longer pop open on app launch or fail to close — a service-worker-library update briefly broke the underlying `<dialog>` visibility toggle.

## [1.12.0] — 2026-07-24

### Added
- Due dates on list items — set one from the item dialog (behind a collapsed "Due date" toggle, next to the existing Link toggle); overdue items show a small red calendar icon
- Deadlines on goals — same toggle pattern in the goal dialog, labeled "Deadline"; overdue goals (not archived, not yet 100%) show the same icon

### Changed
- Promoting a list item to a goal now carries its tags and due date onto the new goal, instead of dropping them (`tags: []` was previously hardcoded); creating a list item from a goal now carries the goal's tags and deadline the same way
- Goal deadlines are included in the Markdown export, the same way item due dates already were

### Fixed
- Deleting a list no longer leaves its saved filter behind in local storage

## [1.11.0] — 2026-07-24

### Added
- Two shortcuts on the install icon — "Lists" and "This year" (long-press on Android, right-click on desktop)

### Changed
- Typography (Onest) is now bundled with the app instead of loaded from Google Fonts — identical look, but the app now works fully offline with zero external requests, and skips two extra network round-trips on first load
- The install icon now has a dedicated maskable variant, so Android launchers that crop icons into a circle or squircle mask it correctly instead of reusing the regular icon
- The install splash screen background now matches the app's surface color instead of flashing accent blue before the real UI appears

### Fixed
- Automatic recovery from a stuck update (poisoned service-worker cache) now always backs up your data first, the same guarantee the manual "Repair installation" button in Settings already had — previously only the manual path was guaranteed to back up before clearing caches

## [1.10.6] — 2026-07-23

### Added
- A Clear/Revert ⇄ Undo toggle button on item, goal, and list dialogs, and the import-from-text sheet — restoring a draft now shows a way to discard it (or put it back) without retyping

### Fixed
- Drafts for new items, goals, and import-from-text no longer overwrite each other across different lists or years — each draft is now stored under its own key instead of a single shared one, so switching context (e.g. moving from a 2026 goal draft to a 2027 one) no longer silently erases the other
- Draft-recovery snapshots no longer expire after 72h — a draft is kept until it's explicitly cleared or committed
- Tapping the Clear/Revert/Undo button no longer dismisses the on-screen keyboard on mobile

### Changed
- The year header's menu and the export sheet now use the shared bottom-sheet component, closing the last gap in the modal-dialog migration
- Modal padding is consistent across the remaining dialogs (20px on both axes)

## [1.10.5] — 2026-07-22

### Added
- Import-from-text now keeps an unsaved draft per list — dismissing the dialog (Cancel, backdrop, swipe-down, or the app getting backgrounded mid-paste) preserves your typed text, restored the next time you reopen that list's import box

### Changed
- The item and goal "more actions" menus, and the list import-from-text dialog, now use the shared bottom-sheet component — closes the gap noted in 1.10.4; swipe-down-to-dismiss works there too now
- Modal padding is consistent across the app (20px on both axes) instead of varying per dialog
- Draft-recovery snapshots (new item/goal/list entries, and now import-from-text) are kept for 72h instead of 24h

### Fixed
- A CSS cascade bug left extra horizontal padding on the "more actions" menu buttons after the padding cleanup
- The Settings/Import dialog heading no longer carries an unintended top margin from the browser's default heading style, stacking on top of the sheet handle

---

## [1.10.4] — 2026-07-19

### Added
- Swipe down on a bottom-sheet dialog's handle to dismiss it — your content is saved on the way out, same as any other close. The handle is a full-width grab strip at the top of the sheet so it's easy to catch. (Socle 0.13.1)

### Fixed
- Swiping a dialog no longer risks triggering the browser's pull-to-refresh; the gesture is contained to the sheet, and pull-to-refresh on the main page is unaffected

### Note
- The raw menu / bulk-status / import sheets don't yet have the swipe handle — that arrives when they move onto the shared sheet component (planned)

---

## [1.10.3] — 2026-07-18

### Added
- In-progress edits to an **existing** goal, list, or item now also survive a reload, tab switch, or app backgrounding — if you're mid-edit when the page is hidden, reopening that same entry restores your unsaved change. Snapshots are keyed per entry, so one entry's pending edit never leaks into another's
- Closing a new entry that has content but **no title yet** (just a note, tag, or colour) no longer discards it — it's kept and restored next time you open that dialog, until you either give it a title or clear it

### Changed
- Once you close an edited entry, it's committed as before and its recovery snapshot is dropped; the snapshot only exists to recover an entry that was still open when the page was interrupted

## [1.10.2] — 2026-07-18

### Added
- In-progress input in a new goal/list/item dialog now survives a reload, tab switch, or app backgrounding. When the page is hidden with an unsaved new entry, its content is snapshotted and restored the next time you open that dialog — including entries that have only a note, tag, or colour but no title yet. Editing an existing entry commits the focused field on the way out, as before. Nothing is written while you type; the snapshot happens only at the moment the page is hidden

---

## [1.10.1] — 2026-07-18

### Removed
- The "resume unsaved text after a crash or accidental close" draft-recovery feature on new goal/list/item dialogs (`localStorage`-backed, per-keystroke). In every normal path — Enter, the close button, a backdrop tap, or (for items) blurring the title field — the typed content is already saved as the real goal/list/item before the draft would ever matter; the only scenario it protected against was a hard page reload while the dialog was still open, which is being addressed separately

### Fixed
- Removed dead per-dialog listeners that existed solely to write the draft on every keystroke

---

## [1.10.0] — 2026-07-17

### Changed
- Socle updated to 0.12.0 (adds the `reorder` module and a toast rendering fix)
- Drag-to-reorder on goals, lists, and list items now runs on the shared Socle `Reorder` module instead of three hand-rolled copies — same ghost clone, insert line, edge auto-scroll, and keyboard reorder behavior
- Toasts now render above any open dialog (a manual popover), fixing Undo/action buttons being unclickable behind a sheet, and toasts appearing hidden behind a dialog opened right after

### Fixed
- Deleting a list, item, or goal during a rapid create-then-open-next-dialog sequence could show the confirmation toast behind the newly opened sheet, making it invisible until the sheet closed

---

## [1.9.7] — 2026-07-17

### Added
- Creating a goal, list item, or list that an active filter immediately hides now shows an info toast — "…added — hidden by the current filter" — with a **Show** action that clears the filter and scrolls the new entry into view (en, fr, ca)

---

## [1.9.6] — 2026-07-16

### Changed
- Socle updated to 0.11.0
- The three list renderers (goals, lists, list items) now use the library's `syncChildren` reconciliation helper — behaviour unchanged, ~40 lines of duplicated code removed
- Lists page pilots the library's auto-cleanup `listen()`/`watch()` helpers — its manual listener teardown shrinks to only the mid-drag case

---

## [1.9.5] — 2026-07-16

### Added
- Deep links now load the app on GitHub Pages — visiting a URL like `/lists/…` directly (first visit, or after a repair) no longer shows GitHub's 404 page
- The version line in settings now shows the build hash (e.g. "Version 1.9.5 (4efb0fa4)")

### Changed
- Deploys are now gated on the full test suite — a push with failing tests never reaches the live app
- Releases are tagged (`v1.9.5`, …) from now on
- Unit test suite runs roughly twice as fast (shared test workers)

---

## [1.9.4] — 2026-07-16

### Changed
- Deleting a list now names it in the undo toast — "“Groceries” deleted" instead of "List deleted" (en, fr, ca)
- Goals created by promoting a list item now store progress in the same shape as every other goal; a one-time migration cleans up previously promoted goals (no visible change — they keep showing 0% until you set progress)

### Fixed
- CLAUDE.md data model documentation matched a planned design rather than the code — it now describes the actual goal shape, the `closed` item status, list `showStatus`, the tag-visibility store keys, and the fact that theme and locale live in localStorage by design

---

## [1.9.3] — 2026-07-01

### Added
- Archive / Unarchive goals — a button in the goal edit dialog immediately archives or unarchives a goal without closing the dialog; the keyboard stays open on mobile while toggling
- Archived goals are hidden by default and revealed by the new "Archived" filter pill on the Goals page
- A subtle dot appears on archived goal items when the Archived filter is active, so you can see their archived state at a glance
- Duplicate goals — selecting the same year and section in the goal move picker copies the goal in place; Move is disabled for same-destination to make the intent clear
- Duplicate list items — selecting the current list in the item or bulk move picker copies the item(s) in place; Move is disabled when the source list is selected
- Filter carry-over from Lists page — tapping a list while a search is active passes the query to the list detail page, so only matching items are shown on arrival
- Text filter on Goals and List items now matches tags in addition to title and notes — searching for a tag name surfaces all items that carry it

### Fixed
- Swiping on the status badge no longer triggers a status change — a swipe slides the row as intended; tapping the badge still cycles the status
- The current list was not appearing in the item move / copy picker — it is now included so same-list duplication works

---

## [1.9.2] — 2026-06-30

### Changed
- Drag handles (⠿) on goals, list items, and lists are tighter — 2 px trailing padding and a 5 px leading pull-in so the handle sits closer to the row edge without affecting touch target size

### Fixed
- Deleting a list item via the edit dialog showed a competing "Item saved" undo toast alongside the "Item deleted" toast — only the delete toast now appears

---

## [1.9.1] — 2026-06-28

### Added
- "Empty" and "Not empty" filter pills on the Lists page — quickly show only lists with no items, or only lists that have at least one item
- "More filters" expand button label for the filter panel on the Lists page (i18n: en, ca, fr)
- Filter result count announced to screen readers via a live region on all three filter pages (Lists, Goals, List items) — e.g. "3 lists match"
- `aria-controls` attribute on filter expand buttons links them to their panel for better assistive-technology support (all three filter pages)

### Changed
- Tapping anywhere on a tag chip in the goal or item edit dialog now removes the tag — previously only the × button was the target
- Filter panel now stays open when the filter bar is reopened if an active pill filter was set — Goals and List items pages now match the existing Lists page behaviour
- Clearing filters no longer collapses the expanded filter panel — clear resets filter values only; the panel stays where you left it

---

## [1.8.0] — 2026-06-25

### Added
- Markdown highlighting in note and description fields — `*italic*`, `**bold**`, and `# headings` are tinted in colour as you type; the textarea stays plain text so cursor position is always accurate
- Import list items from text — paste or type one item per line in the list detail menu; indent a line to make it a note on the item above
- Swipe left on a toast to dismiss it before it auto-dismisses (Socle 0.9.20)
- Export reminder badge on the gear button and on the Export row in settings — appears when you haven't exported in more than 30 days
- Show / Hide pill group in settings to enable or disable the export reminder badge
- Automatic backup download before any import (merge or replace) — your data is saved to a `.telos` file before changes are applied; a toast confirms the backup

### Changed
- Tapping a status badge on a list item cycles through Open → Paused → Done → Open without opening the edit dialog
- Cancelling the goal or item edit dialog now reverts any unsaved changes — previously typing in a form and then cancelling would leave those values in the field on next open
- List detail page header separator now uses the list's accent colour when one is set — makes it instantly clear which list you're viewing
- Show/Hide status preference for each list is now stored with the list itself — the preference survives a fresh install and is included in export/import
- Header separator is now consistently 3 px across the Goals and Lists pages

### Fixed
- Toast appears above the bottom nav bar so navigation remains usable while a toast is showing
- Repair installation now lands on the app's home screen instead of the current path, which previously 404'd on GitHub Pages after cache clearing

---

## [1.7.0] — 2026-06-23

### Added
- Undo for delete actions — deleting a goal, list item, or entire list now shows an Undo button in the toast; tap within 5 seconds to restore
- Undo for edit saves — saving changes to a goal title/description, list name, or item title/note/URL also offers Undo; tap to revert to the previous values
- When a whole list is deleted from the list detail page, the Undo toast appears on the Lists page after navigation so you can recover without losing context
- Bulk delete also shows an Undo toast that restores all removed items at once
- Status radio buttons in the item edit dialog commit immediately on tap — no Save button needed for status changes
- Colour swatches in the list edit dialog commit immediately on tap — no Save button needed for colour changes

### Changed
- Delete buttons on goals, list items, and lists now act on a single tap — the two-tap "Sure?" confirmation flow has been removed; the Undo toast is the safety net
- Headings removed from goal and list edit dialogs — context is clear from the form fields and the Save button still guards against accidental edits

### Fixed
- Item dialog action sheet animation now respects `prefers-reduced-motion`

---

## [1.6.2] — 2026-06-22

### Added
- Long-press a list item to enter selection mode — tap more items to grow the selection
- Bulk delete all selected items in one tap from the bulk action bar
- Bulk move selected items to one or more other lists — items are removed from the current list
- Bulk copy selected items to one or more other lists — originals stay in the current list
- During bulk move or copy, create a brand-new destination list on the spot without leaving the flow
- Move or copy a single item to other lists directly from the item edit dialog
- Promote a list item to a goal from the item edit dialog — choose a year and section; a new goal is created and the item records where it was promoted
- Tapping "Add to goal" for a year/section the item is already linked to disables the CTA ("Already added")
- Bulk **Status** button — set all selected items to Open, Paused, or Done in one tap via a bottom-sheet
- Bulk **⋮** overflow button — placeholder bottom-sheet for future bulk actions without cluttering the bar layout
- All action icons (trash, drag handle, done/undo, chevrons, pencil, ×, ⋮, ℹ, link) are now crisp SVG paths from the Feather/Lucide icon set — no more emoji or Unicode characters
- Copy button on the description field (goal dialog) and note field (item dialog) — tap the clipboard icon to copy the text; a checkmark confirms for 1.5 seconds

### Changed
- Deselecting the last selected item exits selection mode automatically — no cancel button needed
- Bulk action bar appears above the bottom navigation bar during selection mode
- Bulk action bar redesigned: Copy button removed; Delete is now icon-only (trash); Status and Move are the primary text actions
- Delete buttons on list items and goal items are now icon-only (trash icon) — labels removed to save space, especially in French
- Swipe-reveal delete zone is narrower (60 px instead of 80 px) to match the icon-only button
- Delete list button in the options sheet now spans the full width with an outlined danger border and a separator above it — more visually contained and clearly separated from the status filter
- Tapping the copy button or colour swatches while the keyboard is open no longer dismisses the keyboard on mobile

### Fixed
- Selected list items now show an opaque accent tint — previously the semi-transparent overlay let the done and delete action buttons bleed through visually
- Marking a list item as done no longer briefly hides the bottom navigation bar — the celebration ring now uses `outline` instead of `box-shadow`, avoiding the stacking context that was clipping the nav

---

## [1.5.1] — 2026-06-20

### Added
- Opening a `.telos` file on desktop (Chrome/Edge) launches Telos and shows the import preview dialog — merge or replace as usual

### Changed
- Lists page navigation arrow is now styled with a muted accent tint, making it visually distinct as a navigation action
- Navigating back to the Lists page from a list detail restores your previous scroll position
- Swiping between years (or tapping prev/next) now preserves each year's scroll position — you can compare sections across years by swiping without losing your place
- Tapping the Years pill while already on today's year scrolls to the top; tapping it from a different year navigates to today's year and restores that year's last scroll position
- Per-year accent colour is now scoped to the year view only — the Lists page and navigation bar always use the app's default blue regardless of which year you last visited
- Colour swatch row in the list edit dialog has more breathing room below it

### Fixed
- Vertical alignment of elements in list row items — drag handle dots and navigation chevron are now CSS-drawn (immune to font metric variance), text nudged 1 px down for optical centering

---

## [1.5.0] — 2026-06-20

### Added
- Drag-to-reorder goals within each section — hold-drag the grip handle (⠿) to rearrange, or use the up/down arrow buttons as a keyboard alternative
- Drag-to-reorder lists on the Lists page — same grip-handle interaction

### Changed
- Swipe-to-reveal actions (delete, fail) refined across goal items, list rows, and list detail items — consistent snap behaviour and feel

---

## [1.4.2] — 2026-06-19

### Changed
- Socle updated to 0.9.18 — includes SW update-loop fix and improved sync test reliability

---

## [1.4.1] — 2026-06-19

### Fixed
- Service worker update loop is now detected and automatically repaired — a **Repair** button appears if the app gets stuck in an infinite reload cycle

---

## [1.4.0] — 2026-06-19

### Added
- Sync import now shows a preview of incoming data with conflict resolution — review changes before committing
- List items can have an optional **note** and **URL** — stored per item, shown in the detail view
- **List colour picker** — assign a colour to each list for visual differentiation; shown as a tinted badge
- Swipe-left to delete a list from the Lists page
- Goals can have an optional **description** — add context via the edit dialog; a small `ℹ` indicator appears on the card when set
- Goal dialog: edits auto-save as a draft so changes survive accidental dismissal
- Goal and list-item delete now requires a second tap to confirm, preventing accidental deletions

---

## [1.3.0] — 2026-06-17

### Added
- **Persistent bottom navigation bar** — switch between Years and Lists; includes a settings panel with theme, language, and import/export controls
- **Lists** — create named lists, add items, and manage them independently of any year

### Changed
- Theme and language settings moved from the year-header menu to the bottom nav settings panel
- Edit mode now persists when you navigate between years

### Fixed
- Year-header swipe gesture corrected for reliability after a year change
- Header height standardised across all pages

---

## [1.2.0] — 2026-06-13

### Added
- Appearance menu item (Light / System / Dark) — switch colour scheme from the year-header menu; persists across sessions
- Unit tests for `year-header` — menu open/close, year navigation events, accent colour picker, and theme badge updates
- Socle updated to 0.9.5: esbuild bundle pipeline (single hashed JS file, tokens.css inlined, no loose module files in dist)
- Anti-FOUC inline script in `index.html` applies the correct `data-theme` before first paint

### Changed
- `year-header` `subscribe()` split into focused setup methods for readability
- Locale files (`ca.js`, `fr.js`) standardised to single quotes with escaped apostrophes
- Colour swatch `aria-label` values are now descriptive names ("Sky blue", "Teal") instead of hex codes

### Fixed
- Import confirmation button text now uses `--color-text-inverse` for correct contrast on the accent background
- Photo upload and photo delete errors are now caught and logged instead of failing silently

---

## [1.1.0] — 2026-06-13

### Added
- Per-year accent colour picker — 10-colour palette in the year-header menu; resets to the default blue
- CSS particle burst animation plays when a goal is marked complete

### Changed
- 404 page redesigned to match the app's visual style with a faded "404" motif and accent-coloured CTA button

### Fixed
- Invalid `/:year` URL values (non-numeric, out-of-range) now redirect to the 404 page instead of a broken year view
- `tokens.css` link uses a root-absolute path so deep-URL navigation no longer breaks the stylesheet

---

## [1.0.0] — 2026-06-06

### Added
- Capstone, milestones, wow, and focus goal sections per year
- Progress bar with hold-drag interaction (0–100 %); fail state (−1); swipe-to-reveal delete and fail actions in edit mode
- Year navigation — tap prev/next in the header to move between years
- Year photo — full-bleed header background image per year
- Export / import as `.telos` file via the sync module
- Service worker with offline-first caching
- PWA manifest (installable on Android Chrome and Firefox)
- Deployed to `https://elforn.github.io/telos` via GitHub Actions

### Fixed
- Router base-path handling for GitHub Pages — routes and `navigate()` calls now correctly prefix `/telos/` in the deployed build, derived from `import.meta.url` rather than a DOM query
