# @org/cabinet-app-feature-consents

The consent form on the clinic tablet, at `/consents/:id` (full screen,
without the menu). The doctor fills her part and hands the tablet over; the
patient answers and signs each signature place; the doctor confirms and
applies her saved signature (owner only). The same screen then shows the
post-procedure sheet, and at the end a link to the signed PDF.

Answers are saved as they are given (a tap, or leaving a text box) and
signing waits for those saves. Each side's answers lock once it has signed.

Tests: `npx nx test @org/cabinet-app-feature-consents` (90% gate).
