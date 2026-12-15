# Release checklist

These are required tests for the implementation, not recorded results. For each, report pass, fail or blocked with evidence.

| ID | Test | Expected |
|---|---|---|
| 01 | Seed two folders of 10 and 5 MP4s plus one single, with Persian names and numbers 1, 2, 10 | Correct natural order, two chapters, 15 items and a separate single |
| 02 | Confirm twice, edit a label, scan again | No duplicates, label and IDs preserved, zero public drafts |
| 03 | Include partial upload, empty file, broken MP4, external symlink and unsupported codec | No automatic publication, clear per-file results |
| 04 | Rename or remove an imported file | Unavailable state, no deletion of progress, no silent replacement |
| 05 | Anonymous page, poster, API, internal media and shared episode URL | No private data, login then safe return, direct internal path 404 |
| 06 | Test expired, wrong, replayed and concurrently submitted OTP, resend flood and provider outage | Limits hold, at most one success, safe retry, secrets absent from logs |
| 07 | Test ordinary, approved, selected and suspended accounts against each access mode | Only eligible users see, search and play. Suspension always denies |
| 08 | Import Excel with duplicate phones, Persian digits, blank fields and invalid slugs | Preview row conflicts, no unexpected grants or role changes |
| 09 | Authorized GET with Range bytes=0-1023 and forbidden replay without session | 206 with exactly 1024 bytes for valid large fixture, unauthorized receives no media |
| 10 | Seek in Safari and Chromium, switch chapters, reopen on mobile, play final item | Resume works, no mandatory order, correct end state |
| 11 | Watch 0–10s twice then 90–100s at 1x on a 100s video in one play | About 30s active time, 20% coverage, one play, no seek credit |
| 12 | Cover 50s of 100s and 0s of 400s | Course reports 10%, not 25% |
| 13 | Revoke access then attempt a new range, progress update and favorite | All denied, no reliance on hiding UI |
| 14 | Export filtered reports with a leading-zero mobile and formula-like name | Matching rows, safe text cells, non-admin denied |
| 15 | Check 360px and desktop, both locales and themes, favorites, search and banner | No clipping, readable controls, authorized rows only |
| 16 | Restart containers and restore backup to a separate host | Settings, grants, videos and progress survive |
| 17 | Stage 200 files and authorized playback up to expected concurrency in a controlled environment | Record scan duration, startup time, seek failures, bandwidth and CPU. No unsupported capacity claims |
| 18 | Open two playback sessions with one account | No takeover prompt or forced logout in MVP |
