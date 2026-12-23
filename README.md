# Прайс STALZONE

Сайт с ценами аукциона STALZONE. Цены обновляются примерно раз в 2 часа через официальный API.

## Запуск

1. Создай на GitHub **публичный** репозиторий, например `stalzone-price`, и загрузи в него все файлы, включая папку `.github`.
2. Открой Settings → Pages и в поле Source выбери **GitHub Actions**.
3. Открой Actions → «Обновить цены» → Run workflow. Сайт откроется по адресу `https://<ник>.github.io/stalzone-price/` на стартовых ценах.
4. Зарегистрируй приложение в официальном API: https://eapi.stalzone.com/registration.html (бот в Telegram, команда `/newapp`). Дождись одобрения.
5. Открой Settings → Secrets and variables → Actions и добавь два секрета:
   - `STALZONE_CLIENT_ID`
   - `STALZONE_CLIENT_SECRET`
6. Снова запусти «Обновить цены». Дальше всё работает само.

Никому не показывай `STALZONE_CLIENT_SECRET` и не вставляй его в файлы.

## Что нужно знать

- GitHub может запускать расписание с задержкой.
- Если в публичном репозитории 60 дней нет изменений, GitHub отключает расписание. Включить его можно во вкладке Actions.
- Если API не ответил или данных мало, на сайте остаются старые цены.
- Регион меняется в `.github/workflows/update.yml`, строка `REGION: EU`.
