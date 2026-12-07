# Dexias 2027 · V5.0

Новогодняя открытка с анимированными мандаринами, таймером, интерактивной схемой восьми столов и защищённым именным списком.

## GitHub Pages — публичное превью

В Settings → Pages выберите Deploy from a branch → main → / (root) → Save. Корневой index.html содержит только открытку; ввод кодовой фразы отключён до запуска сервера. Не используйте GitHub Pages для именного списка.

## Рабочий сайт с авторизацией

Cloudflare Workers обслуживает public/index.html и API. Из корня репозитория выполните:

```bash
npx wrangler login
npx wrangler deploy
npx wrangler secret put ENTRY_PHRASE
npx wrangler secret put SESSION_SECRET
npx wrangler secret put GUESTS_JSON
```

SESSION_SECRET — случайная строка от 32 символов. ENTRY_PHRASE — новый непубличный код. GUESTS_JSON — JSON-массив объектов name/table (максимум 70 гостей, вместимость 5 или 10 в зависимости от стола). Используйте отдельный закрытый файл рассадки. Не коммитьте его, кодовую фразу или секреты.

После запуска проверьте 401 для /api/guests без сессии, верную и неверную фразы, поиск, подсветку стола и выход. Общая фраза даёт доступ к списку всем, кто её знает. Для гостей распространяйте URL Cloudflare Workers после проверки.
