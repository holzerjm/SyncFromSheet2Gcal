// ---- CONFIG ----
const CALENDAR_ID = 'YOUR_CALENDAR_ID_HERE@group.calendar.google.com'; // Replace with your Google Calendar ID
const SYNCED_COL = 26;         // Column Z — sync status
const EVENT_ID_COL = 27;       // Column AA — stores Calendar event ID
const HASH_COL = 28;           // Column AB — stores hash of row data to detect changes
const HEADER_ROW = 1;          // skip header

const VALID_ENGAGEMENT_TYPES = ['Hackathon', 'Social Event', 'Conference', 'Meetup'];
const VALID_COMMITMENT_STATUSES = ['Committed', 'Prioritized', 'Early engagement'];

// ---- HASH UTILITY ----
// Creates a simple hash of columns B-H and O-R to detect if row data changed
function computeRowHash(row) {
  const relevant = [row[1], row[2], row[3], row[4], row[5], row[6], row[7],
                    row[14], row[15], row[16], row[17]];
  const raw = relevant.map(v => String(v)).join('|');
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, raw)
    .map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0'))
    .join('');
}

// ---- MAIN SYNC FUNCTION ----
function syncEventsToCalendar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheets()[0]; // Always use the first sheet (works in time-based triggers)
  const data = sheet.getDataRange().getValues();
  const calendar = CalendarApp.getCalendarById(CALENDAR_ID);

  if (!calendar) {
    Logger.log('Calendar not found. Check CALENDAR_ID.');
    return;
  }

  let created = 0, updated = 0, deleted = 0, skipped = 0;

  for (let i = HEADER_ROW; i < data.length; i++) {
    const row = data[i];
    const eventName        = String(row[1] || '').trim();  // B
    const dateValue        = row[2];                        // C
    const personOnPoint    = String(row[3] || '').trim();   // D
    const engagementType   = String(row[4] || '').trim();   // E
    const role             = String(row[5] || '').trim();   // F
    const partnerInvolved  = String(row[6] || '').trim();   // G
    const commitmentStatus = String(row[7] || '').trim();   // H
    const eventWebsite     = String(row[14] || '').trim();  // O
    const eventDescription = String(row[15] || '').trim();  // P
    const venue            = String(row[16] || '').trim();  // Q
    const eventContact     = String(row[17] || '').trim();  // R
    const syncStatus       = String(row[25] || '').trim();  // Z
    const storedEventId    = String(row[26] || '').trim();  // AA
    const storedHash       = String(row[27] || '').trim();  // AB

    const rowNum = i + 1;
    const currentHash = computeRowHash(row);

    const meetsFilters =
      VALID_ENGAGEMENT_TYPES.includes(engagementType) &&
      VALID_COMMITMENT_STATUSES.includes(commitmentStatus) &&
      eventName && dateValue;

    // ---- DELETE: row no longer qualifies but has a synced event ----
    if (!meetsFilters && storedEventId) {
      try {
        const existingEvent = calendar.getEventById(storedEventId);
        if (existingEvent) existingEvent.deleteEvent();
        deleted++;
      } catch (e) {
        Logger.log(`Row ${rowNum}: failed to delete event — ${e.message}`);
      }
      sheet.getRange(rowNum, SYNCED_COL).setValue('');
      sheet.getRange(rowNum, EVENT_ID_COL).setValue('');
      sheet.getRange(rowNum, HASH_COL).setValue('');
      continue;
    }

    // Skip rows that don't qualify
    if (!meetsFilters) continue;

    // Skip rows that are synced AND unchanged (hash matches)
    if (syncStatus === 'Synced' && currentHash === storedHash) {
      skipped++;
      continue;
    }

    // Parse date
    const eventDate = new Date(dateValue);
    if (isNaN(eventDate.getTime())) {
      sheet.getRange(rowNum, SYNCED_COL).setValue('Invalid date');
      continue;
    }

    // Build title and description
    const title = `${engagementType}: ${eventName} (${personOnPoint})`;
    const description = [
      `Event Name: ${eventName}`,
      `Date: ${Utilities.formatDate(eventDate, Session.getScriptTimeZone(), 'MMMM d, yyyy')}`,
      `Person on Point: ${personOnPoint}`,
      `Engagement Type: ${engagementType}`,
      `Role: ${role}`,
      `Partner Involved: ${partnerInvolved}`,
      `Commitment Status: ${commitmentStatus}`,
      `Event Website: ${eventWebsite}`,
      `Description: ${eventDescription}`,
      `Venue: ${venue}`,
      `Event Contact: ${eventContact}`,
    ].join('\n');

    // ---- UPDATE: event already exists ----
    if (storedEventId) {
      try {
        const existingEvent = calendar.getEventById(storedEventId);
        if (existingEvent) {
          existingEvent.setTitle(title);
          existingEvent.setDescription(description);
          existingEvent.setAllDayDate(eventDate);
          sheet.getRange(rowNum, SYNCED_COL).setValue('Synced');
          sheet.getRange(rowNum, HASH_COL).setValue(currentHash);
          updated++;
          continue;
        }
      } catch (e) {
        Logger.log(`Row ${rowNum}: existing event not found, creating new — ${e.message}`);
      }
    }

    // ---- CREATE: new event ----
    const newEvent = calendar.createAllDayEvent(title, eventDate, { description: description });
    sheet.getRange(rowNum, SYNCED_COL).setValue('Synced');
    sheet.getRange(rowNum, EVENT_ID_COL).setValue(newEvent.getId());
    sheet.getRange(rowNum, HASH_COL).setValue(currentHash);
    created++;
  }

  Logger.log(`Sync complete: ${created} created, ${updated} updated, ${deleted} deleted, ${skipped} unchanged`);
}

// ---- INSTALL TRIGGERS (run once manually) ----
function installTriggers() {
  // Remove old triggers to avoid duplicates
  ScriptApp.getProjectTriggers().forEach(t => {
    const fn = t.getHandlerFunction();
    if (fn === 'onSheetEdit' || fn === 'syncEventsToCalendar') {
      ScriptApp.deleteTrigger(t);
    }
  });

  // 1. onEdit trigger — instant sync when YOU edit (the installing user)
  ScriptApp.newTrigger('onSheetEdit')
    .forSpreadsheet(SpreadsheetApp.getActive())
    .onEdit()
    .create();

  // 2. Time-based trigger — catches edits by OTHER users, runs every 5 minutes
  ScriptApp.newTrigger('syncEventsToCalendar')
    .timeBased()
    .everyMinutes(5)
    .create();

  Logger.log('Triggers installed: onEdit + every 5 minutes');
  SpreadsheetApp.getUi().alert('Triggers installed:\n• Instant sync on your edits\n• Every 5 minutes for other users\' edits');
}

// ---- TRIGGER: runs on every edit by the installing user ----
function onSheetEdit(e) {
  const col = e.range.getColumn();
  const row = e.range.getRow();

  // Only react to edits in columns B-H or O-R, below the header
  if (((col >= 2 && col <= 8) || (col >= 15 && col <= 18)) && row > HEADER_ROW) {
    syncEventsToCalendar();
  }
}
