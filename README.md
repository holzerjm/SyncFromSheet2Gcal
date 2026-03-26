# SyncFromSheet2Gcal

Automatically sync event data from a Google Spreadsheet to a Google Calendar using Google Apps Script. Events are created, updated, and deleted in the calendar based on spreadsheet changes — with support for multi-user editing.

## How It Works

The script reads rows from your spreadsheet, filters them by **Engagement Type** and **Commitment Status**, and publishes qualifying events to a Google Calendar. It uses content hashing to detect changes and stored event IDs to support updates and deletes without creating duplicates.

### Filtering Rules

Only rows matching **both** of these criteria are published:

**Engagement Type** (Column E) must be one of:
- Hackathon
- Social Event
- Conference
- Meetup

**Commitment Status** (Column H) must be one of:
- Committed
- Prioritized
- Early engagement

If a previously synced row is edited so it no longer meets these criteria, the corresponding calendar event is automatically deleted.

### Calendar Event Format

**Title:** `Engagement Type: Event Name (Person on Point)`

**Description body:**
```
Event Name: ...
Date: ...
Person on Point: ...
Engagement Type: ...
Role: ...
Partner Involved: ...
Commitment Status: ...
Event Website: ...
Description: ...
Venue: ...
Event Contact: ...
```

## Spreadsheet Column Mapping

| Column | Field              | Required |
|--------|--------------------|----------|
| B      | Event Name         | Yes      |
| C      | Date               | Yes      |
| D      | Person on Point    | No       |
| E      | Engagement Type    | Yes (filter) |
| F      | Role               | No       |
| G      | Partner Involved   | No       |
| H      | Commitment Status  | Yes (filter) |
| O      | Event Website      | No       |
| P      | Description        | No       |
| Q      | Venue              | No       |
| R      | Event Contact      | No       |
| Z      | Sync Status        | Auto-managed |
| AA     | Event ID           | Auto-managed |
| AB     | Row Hash           | Auto-managed |

> Columns Z, AA, and AB are managed by the script. Do not edit them manually.

## Setup Instructions

### 1. Get Your Calendar ID

1. Open [Google Calendar](https://calendar.google.com)
2. Click the three dots next to the target calendar → **Settings and sharing**
3. Scroll to **Integrate calendar** → copy the **Calendar ID**
   - It looks like: `abc123...@group.calendar.google.com`
   - For your primary calendar, use `primary`

### 2. Add the Script to Your Spreadsheet

1. Open your Google Spreadsheet
2. Go to **Extensions → Apps Script**
3. Delete any default code in the editor
4. Copy the entire contents of `CalendarSync.gs` and paste it in
5. Replace `YOUR_CALENDAR_ID_HERE@group.calendar.google.com` on line 2 with your actual Calendar ID

### 3. Add Tracking Headers

Add the following headers to your spreadsheet:
- **Column Z (Row 1):** `Sync Status`
- **Column AA (Row 1):** `Event ID`
- **Column AB (Row 1):** `Row Hash`

You can hide columns AA and AB if you prefer — they're only used internally by the script.

### 4. Install Triggers

1. In the Apps Script editor, select `installTriggers` from the function dropdown (top toolbar)
2. Click **Run**
3. You will be prompted to authorize the script — click through the permissions:
   - **Google Sheets** (read/write spreadsheet data)
   - **Google Calendar** (create/edit/delete events)
4. A confirmation dialog will appear once triggers are installed

This installs two triggers:
- **onEdit trigger** — syncs instantly when *you* (the installing user) make edits
- **Time-based trigger** — runs every 5 minutes to catch edits by *other* users

### 5. Run Initial Sync

1. Select `syncEventsToCalendar` from the function dropdown
2. Click **Run**
3. All qualifying rows will be synced to the calendar
4. Column Z will show `Synced` for each published row

## Usage

### Day-to-Day

Once installed, the sync is fully automatic:
- **Edit a row** → calendar event updates within seconds (your edits) or 5 minutes (other users' edits)
- **Change Engagement Type or Commitment Status** to a non-qualifying value → calendar event is deleted
- **Add a new row** that meets the filter criteria → new calendar event is created

### Force Re-sync a Row

Clear the value in **Column Z** (Sync Status) for that row. The next sync cycle will re-process it.

### Force Re-sync All Rows

1. Select all cells in Column Z (below the header) and delete them
2. Run `syncEventsToCalendar` manually from the Apps Script editor

### Check Sync Logs

In the Apps Script editor, go to **Executions** (left sidebar) to see logs showing how many events were created, updated, deleted, or skipped on each run.

## Customization

### Change the Sync Interval

Edit the `installTriggers()` function — change `.everyMinutes(5)` to `.everyMinutes(10)`, `.everyMinutes(15)`, etc. Then re-run `installTriggers()`.

### Add or Remove Engagement Types / Commitment Statuses

Edit the arrays at the top of the script:

```javascript
const VALID_ENGAGEMENT_TYPES = ['Hackathon', 'Social Event', 'Conference', 'Meetup'];
const VALID_COMMITMENT_STATUSES = ['Committed', 'Prioritized', 'Early engagement'];
```

### Change Column Positions

If your spreadsheet layout differs, update the column index references in `syncEventsToCalendar()`. Column indices are 0-based in the `row[]` array (Column A = `row[0]`, Column B = `row[1]`, etc.).

### Change Tracking Columns

Update the constants at the top:

```javascript
const SYNCED_COL = 26;    // Column Z (1-based)
const EVENT_ID_COL = 27;  // Column AA
const HASH_COL = 28;      // Column AB
```

## Troubleshooting

| Problem | Solution |
|---------|----------|
| "Calendar not found" error | Double-check the `CALENDAR_ID` value. Make sure the Google account running the script has edit access to the calendar. |
| Events not syncing for other users' edits | Ensure the time-based trigger is installed — check **Triggers** in the Apps Script sidebar. |
| "Invalid date" in Column Z | The date in Column C couldn't be parsed. Use a standard date format (e.g., `2026-03-15` or `March 15, 2026`). |
| Duplicate events appearing | Check if Column AA (Event ID) was accidentally cleared. Run a manual sync after clearing Column Z to re-establish tracking. |
| Script authorization error | Re-run `installTriggers()` and re-authorize when prompted. |

## Permissions Required

The script needs access to:
- **Google Sheets** — read event data, write sync status
- **Google Calendar** — create, update, and delete events

These permissions are requested when you first run the script.

## License

MIT
