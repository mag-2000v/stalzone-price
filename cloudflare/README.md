# Лоты «Топа» каждую минуту

Cloudflare Worker берёт список вещей с сайта, спрашивает у API STALZONE самые дешёвые лоты и отдаёт их сайту.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/mag-2000v/stalzone-price/tree/main/cloudflare)

1. Получи ключ: https://eapi.stalzone.com/registration.html
2. Нажми кнопку выше, войди в Cloudflare и вставь `STALZONE_CLIENT_ID` и `STALZONE_CLIENT_SECRET`.
3. Скопируй адрес вида `https://stalzone-live.<имя>.workers.dev` в `site/index.html`, строка `<meta name="live" content="">`.

## Почему бесплатно

Оставайся на тарифе Workers Free. За запуск уходит до 47 запросов из 50, за день 1440 записей в базу D1 из 100 000.
Если лимит кончится, Cloudflare вернёт ошибку, а сайт покажет цены, которые GitHub обновляет несколько раз в день.
