/** The Gmail search for card statements, used in the main inbox's forwarding filter. */
export const STATEMENT_QUERY = 'subject:("credit card" statement) has:attachment filename:pdf';

/**
 * The same two Gmail labels for everyone, nested under "Outlay": statements
 * waiting to be sent, and statements the script has sent.
 */
export const RECEIVED_LABEL = "Outlay/Received";
/** What to call the Apps Script project, so it is easy to find and remove later. */
export const SCRIPT_NAME = "Outlay email sync";

export const PROCESSED_LABEL = "Outlay/Processed";

/** Gmail's search name for a label: lower case, spaces and slashes as hyphens. */
const searchName = (label: string) => label.trim().toLowerCase().replace(/[\s/]+/g, "-");

/**
 * The Apps Script the user pastes into their spare Gmail. It sends each new PDF
 * under Outlay/Received to Outlay, then labels the email Outlay/Processed so it
 * is never sent twice.
 */
export function buildAppsScript({ url, token }: { url: string; token: string }): string {
  return `// Outlay email sync. Runs in this Gmail account only.
// It sends PDF statements labelled Outlay/Received to your Outlay review list,
// then labels them Outlay/Processed.

const OUTLAY_URL = ${JSON.stringify(url)};
const TOKEN = ${JSON.stringify(token)};
const RECEIVED = ${JSON.stringify(searchName(RECEIVED_LABEL))};
const PROCESSED = ${JSON.stringify(searchName(PROCESSED_LABEL))};
const PROCESSED_LABEL = ${JSON.stringify(PROCESSED_LABEL)};

// Run this once. It asks for permission, checks now, then twice a day,
// around midnight and noon. Run syncStatements yourself for a check any time.
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("syncStatements").timeBased().everyDays(1).atHour(0).create();
  ScriptApp.newTrigger("syncStatements").timeBased().everyDays(1).atHour(12).create();
  syncStatements();
}

// The bank's subject and sender, even when the email was forwarded by hand.
// Only these short fields leave Gmail, never the email body.
function aboutEmail(message) {
  let subject = message.getSubject() || "";
  let from = message.getFrom() || "";
  const forwarded = (message.getPlainBody() || "").match(/Forwarded message[\\s-]*From:\\s*(.+)[\\s\\S]*?Subject:\\s*(.+)/);
  if (forwarded) {
    from = forwarded[1].trim();
    subject = forwarded[2].trim();
  }
  return { subject: subject.replace(/^((fwd?|fw):\\s*)+/i, ""), from: from, sentAt: message.getDate().toISOString() };
}

// Gmail's own search finds only received emails that were not processed yet,
// so processed mail is never opened again. Older than 60 days is left alone.
function syncStatements() {
  if (!GmailApp.getUserLabelByName("Outlay")) GmailApp.createLabel("Outlay");
  const done = GmailApp.getUserLabelByName(PROCESSED_LABEL) || GmailApp.createLabel(PROCESSED_LABEL);
  const query = "label:" + RECEIVED + " -label:" + PROCESSED + " has:attachment newer_than:60d";
  const threads = GmailApp.search(query, 0, 20);
  threads.forEach(function (thread) {
    let finished = true;
    thread.getMessages().forEach(function (message) {
      const about = aboutEmail(message);
      message.getAttachments({ includeInlineImages: false }).forEach(function (file) {
        const isPdf = file.getContentType() === "application/pdf" || /\\.pdf$/i.test(file.getName());
        if (!isPdf) return;
        const res = UrlFetchApp.fetch(OUTLAY_URL, {
          method: "post",
          contentType: "application/json",
          headers: { Authorization: "Bearer " + TOKEN },
          payload: JSON.stringify({
            filename: file.getName(),
            pdf: Utilities.base64Encode(file.getBytes()),
            subject: about.subject,
            from: about.from,
            sentAt: about.sentAt,
          }),
          muteHttpExceptions: true,
        });
        const code = res.getResponseCode();
        if (code === 401) throw new Error("Outlay turned this token off. Create a new one in Outlay and paste the script again.");
        // Too large or not a PDF will never succeed, so those are not retried.
        if (code !== 200 && code !== 413 && code !== 415) finished = false;
      });
    });
    if (finished) thread.addLabel(done);
  });
  // Tells Outlay this run is over, so it can show when Gmail was last checked.
  UrlFetchApp.fetch(OUTLAY_URL, {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + TOKEN },
    payload: JSON.stringify({ checked: true }),
    muteHttpExceptions: true,
  });
}
`;
}
