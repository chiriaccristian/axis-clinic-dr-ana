# @org/cabinet-app-feature-consents

The consent form on the clinic tablet, at `/consents/:id` (full screen,
without the menu). One form per page, with Înapoi / Următorul at the bottom
(Cristian, 2026-12-27). Step 1, before the procedure: the patient answers
and signs each page; Următorul waits for the page to be complete. On the
last page the doctor confirms once and her saved signature goes on every
doctor place of step 1 (owner only); step 1 then locks. A pause screen
follows while the procedure is done (time since signing, the screen kept on
where the browser allows it); the doctor continues after confirming the
procedure is over, or closes and comes back from the patient record. Step 2, after the
procedure: the post-procedure sheet, where the copy by e-mail is ticked from
the start (the patient can untick it) and the doctor signs again. Then both
PDFs (consent and post sheet) go out in one e-mail.

Answers are saved as they are given (a tap, or leaving a text box) and
signing waits for those saves.

Tests: `npx nx test @org/cabinet-app-feature-consents` (90% gate).
