GMAIL SUBJECT GUARD — VERSION 1.0.0

WHAT IT DOES
This extension checks the Gmail subject line when you click Send (and when
you use Ctrl+Enter / Cmd+Enter). If the subject contains any configured
blocked character, it stops the send and asks you to edit or send anyway.

DEFAULT
The default blocked characters are:
[]

This means either "[" or "]" in the subject will trigger the warning, catching
placeholders such as [case name].

INSTALL (CHROME)
1. Unzip gmail-subject-guard.zip.
2. Open chrome://extensions
3. Turn on Developer mode.
4. Click "Load unpacked".
5. Select the unzipped "gmail_subject_guard" folder.
6. Refresh any open Gmail tabs.

CONFIGURE
Click the extension's puzzle-piece menu / toolbar icon, then Gmail Subject
Guard. Enter the characters you want to block and click Save settings.
For example:
[     blocks an opening square bracket
[]    blocks either square bracket
{     blocks an opening curly brace
TODO  blocks any of the characters T, O, D (not the word as a phrase)

PRIVACY
The extension does not make network requests and does not read message bodies.
It reads the subject field in the open Gmail page and stores only your blocked
character setting using Chrome's sync storage.

LIMITATIONS
- Designed for Gmail at https://mail.google.com/.
- This is a small, purpose-built extension and should be tested before relying
  on it for important correspondence.
- Gmail's interface can change, which may require selector updates.
- It checks the subject only, not the message body.
