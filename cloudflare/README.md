# Лоты «Топа» каждую минуту

Cloudflare Worker берёт список вещей с сайта, спрашивает у API STALZONE самые дешёвые лоты и отдаёт их сайту.
Ещё он каждые 30 минут запускает на GitHub полный сбор цен, потому что собственное расписание GitHub опаздывает на часы.

## Как выложить

Всё делает `.github/workflows/cloudflare.yml`. Нужны секреты репозитория (Settings → Secrets and variables → Actions):

- `STALZONE_CLIENT_ID` и `STALZONE_CLIENT_SECRET`: ключ игры, https://eapi.stalzone.com/registration.html
- `CLOUDFLARE_API_TOKEN`: ключ Cloudflare с правами Workers Scripts Edit, D1 Edit, Account Settings Read
- `ROBOT_TOKEN`: ключ GitHub (fine-grained) только для этого репозитория, право Actions: Read and write. Без него полный сбор идёт по расписанию GitHub, раз в несколько часов

Потом Actions → «Выложить на Cloudflare» → Run workflow. Адрес воркера будет в журнале, он нужен в `site/index.html`, строка `<meta name="live">`.
Если поменял секрет, запусти выкладку ещё раз: ключи передаются воркеру в этот момент.

## Почему бесплатно

Оставайся на тарифе Workers Free. За запуск уходит до 48 запросов из 50, за день 1440 записей в базу D1 из 100 000.
Если лимит кончится, Cloudflare вернёт ошибку, а сайт покажет цены, которые собрал GitHub.
Сервер игры сам обновляет лоты раз в 30 секунд, поэтому спрашивать намного чаще нет смысла.
