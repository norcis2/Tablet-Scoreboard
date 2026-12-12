Fitland v0.10 — отдельная папка fitland в корне репозитория.
Откройте race.html до первого матча и оставьте открытым весь день. Журнал хранится в localStorage этого браузера, не на сервере. standings.html на том же origin/профиле читает тот же журнал. Не очищайте данные сайта. diagnostics.html — проверка API, ручная фиксация гейма и экспорт. Не открывайте несколько независимых браузеров для подсчёта: история не синхронизируется. При пропуске момента 11:10/10:11 запись помечается для проверки. При пропущенном целом матче восстановление не гарантировано. Список матчей из HAR фиксированный; изменения расписания требуют обновления schedule.json. Команды распределены по алфавиту циклически, неравные. Santa Point отключён. API проверяется на месте; HAR не содержит live scoreboard. Не используйте как официальный зачёт без проверки.

 v0.11: original tablet typography and overlay; standings 1:2. Replace fitland folder only.

v0.12: sponsor area removed; organizer logos supported in config.json organizers (image path and name). No logo assets supplied. Winner uses Baloo 2; external font requires internet.

 v0.14: Nunito, Latvian team names, fixed lanes, proportional race, 1.8s transition. raceTargetPoints=700 is a provisional visual scale, not a winning threshold. race-preview-4.html is separate 4-team demo. Live race uses three teams and existing ledger.
