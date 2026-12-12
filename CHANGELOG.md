# Changelog

Формат — [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/), версии — [SemVer](https://semver.org/lang/ru/).
До 1.0.0 минорная версия может менять API.

## [Unreleased]

### Документация

- `examples/`: `eimzo-ts@^0.5.0`, имитация E-IMZO берётся из `eimzo-ts/testing` вместо копии в каждом примере.

## [0.5.0] — 2026-12-13

### Исправлено

- После перезапуска E-IMZO API-ключи устанавливаются заново: `NOT_INSTALLED` и `TIMEOUT` сбрасывают кеш `init()`,
  а автоперезагрузка ключа (`autoReloadKey`) повторяет `init()` перед загрузкой. Раньше помогала только
  перезагрузка страницы.
- `parseX500`: экранированная запятая (`\,`) не разрывает значение и показывается без обратной косой черты.

### Добавлено

- Код ошибки `PERMISSION_DENIED`: Chrome 147+ спрашивает разрешение на доступ к 127.0.0.1, и пользователь отказал.
  Раньше это выглядело как `NOT_INSTALLED`.
- `getLocalNetworkPermission()`: состояние этого разрешения, чтобы предупредить пользователя заранее.
- `eimzo-ts/testing`: `createMockTransport()` — имитация E-IMZO для тестов, с отменой и неверным паролем.
- `apiKeys` принимает строку `домен=ключ,домен=ключ` (удобно для переменной окружения).
- Тип `TransportCallOptions`: свой `transport` получает `timeoutMs` вызова.

### Изменено

- Вызовы, которые не ждут пользователя (версия, API-ключи, списки, выгрузка ключа), по умолчанию завершаются с
  `TIMEOUT` через 30 секунд. Раньше зависший E-IMZO держал их бесконечно. Загрузка ключа, подпись и `call()` по-прежнему
  не ограничены. Отсчёт начинается после подключения, чтобы не мешать запросу разрешения в браузере. `timeoutMs: 0` возвращает прежнее поведение.
- Домен без ключа или нечётный список в `apiKeys` сразу дают `API_KEY_REJECTED` с причиной в `reason`.

### Документация

- README и сайт: разрешение браузера в Chrome 147+, тесты без E-IMZO. Узбекская страница сайта.

## [0.4.1] — 2026-10-22

### Документация

- README (английский и русский): заметный блок ссылок вверху — документация, демо, примеры для фреймворков, npm,
  журнал изменений. Ссылки на примеры и changelog абсолютные, чтобы работали на npmjs.com.
- `examples/`: зависимость `eimzo-ts@^0.4.0`; пояснение про `NOT_IN_BROWSER` в `examples/README.md`.

## [0.4.0] — 2026-10-22

### Добавлено

- Код ошибки `NOT_IN_BROWSER`: вызов метода на сервере (SSR) без `window` и без своего `WebSocketImpl` сразу
  отклоняется с понятным текстом. Раньше в Node 22+ это давало вводящий в заблуждение `NOT_INSTALLED`,
  в Node 18/20 — `WEBSOCKET_UNSUPPORTED`. Node-скриптам нужно передавать `WebSocketImpl` (как в `scripts/check-real-eimzo.mjs`).
- README: раздел про SSR (Next.js, Nuxt, Angular SSR).
- `examples/`: рабочие примеры для vanilla TS, React, Vue, Next.js, Nuxt, Angular и SvelteKit с общим
  mock-транспортом (работают без E-IMZO), открываются в StackBlitz. `npm run examples:sync` копирует общий код
  из `examples/_shared/` в каждый пример.

## [0.3.0] — 2026-10-21

### Исправлено

- WebSocket-транспорт обрабатывает `socket.onerror`: ошибка соединения сразу отклоняет вызов с
  `NOT_INSTALLED` и закрывает сокет, не дожидаясь `close`.

### Изменено

- **Типы:** индексная сигнатура `EimzoResponse` — `unknown` вместо `any`. Код, читающий поля ответа
  `call()`, нужно типизировать: `call<{ field: string }>(...)` или проверять значение.
- `call<R>()` принимает обобщение с типом читаемых полей ответа.

- **Локализация (breaking):** тексты — строки с `{param}` вместо функций. `messages: { en: { WRONG_PASSWORD: '...' } }`;
  функции в `messages` больше не принимаются, `EimzoMessages` — `Record<EimzoMessageKey, string>`. У `BACKEND_ERROR` и
  `EIMZO_ERROR` варианты с параметрами вынесены в ключи `BACKEND_ERROR_DETAIL`, `BACKEND_ERROR_STATUS`, `EIMZO_ERROR_REASON`.

### Добавлено

- Каталоги сообщений как JSON: `eimzo-ts/locales/ru.json`, `en`, `uz-Latn`, `uz-Cyrl`, `kaa` — образец для своего языка
  и ресурс для i18next / Transloco.

### Миграция с 0.2

- Свои тексты: `WRONG_PASSWORD: () => 'text'` → `WRONG_PASSWORD: 'text'`; параметры — `{installed}`, `{min}`, `{size}`, `{max}`,
  `{methods}`, `{detail}`, `{status}`, `{reason}`. Образец для своего языка — `eimzo-ts/locales/ru.json`.
- Поля ответа `call()` теперь `unknown`: `call<{ field: string }>(...)` или проверка значения.

### Документация

- README: свои тексты и языки, i18next/Transloco, низкоуровневый `call()`.

## [0.2.0] — 2026-10-13

### Добавлено

- Отмена через `AbortSignal`: `{ signal }` принимают `init`, `getVersion`, `listKeys`, `listDevices`,
  `loadKey`, `sign`, `signFile`, `login`, `signDocument`, `call`, транспорты и методы `EimzoBackend`.
  Отменённый вызов отклоняется с `signal.reason`. Операция в очереди подписи не запускается; у запущенной
  вызов E-IMZO не обрывается, и очередь ждёт его, чтобы не открыть второе окно пароля.
  Вызов, отменённый во время ожидания `init()`, до E-IMZO не доходит; отменённый `login()` не трогает
  ранее загруженный ключ; ключ, загруженный отменённым `loadKey()` или `login()`, выгружается.
- Тип `EimzoCallOptions`; экспорт `eimzo-ts/package.json`.
- `CONTRIBUTING.md`, `SECURITY.md`; проверки ESLint, покрытия, `publint` и `attw` в CI (`npm run check`).

### Изменено

- `Transport` и методы `EimzoBackend` получают необязательный второй параметр `{ signal }`.
  Существующие реализации продолжают работать.
- Разработка и CI — на Node.js 22 и 24 (Node.js 20 больше не поддерживается). Требования к среде
  выполнения библиотеки не менялись.

### Исправлено

- `createFetchBackend()`: поле `status` проверяется только в ответах challenge и timestamp (формат
  e-imzo-server). Ответ `login` с собственным полем `status` (например, `"ok"`) больше не считается ошибкой.
- `createFetchBackend()`: ответ `204 No Content` на `login` возвращается как `null`; сбой сети даёт
  `BACKEND_ERROR` с исходной ошибкой в `cause` вместо `TypeError`.
- Тексты из `messages.ru` используются как запасные для своего языка (раньше — только встроенный русский).
- Версии E-IMZO сравниваются по частям: `4.100` больше не считается равной `5.0`.
- `createFetchBackend()`: пустые `challenge` и `pkcs7b64` дают `BACKEND_ERROR` (раньше `signDocument()`
  мог вернуть пустую подпись).
- `listKeys()`: некорректные элементы ответа E-IMZO пропускаются, ответ не массивом даёт `EIMZO_ERROR`
  вместо `TypeError`.
- Демо: просмотрщик PKCS#7 больше не зависает на повреждённых данных.
- `npm run check:eimzo` завершается с ненулевым кодом, если шаг проверки провален.
- Отмена `login()` и `signDocument()` больше не держит очередь подписи, если `backend.login` или
  `backend.timestamp` не поддерживают `signal`.
- Ответ транспорта без булева `success` (например, `null` от своего транспорта или EIMZOEXT) даёт
  `EIMZO_ERROR` вместо `TypeError`.
- При сбое `unloadKey()` идентификатор PFX сохраняется для повторной выгрузки.
- Ошибка или отмена `verifyPassword` освобождает загруженный PFX; ошибка очистки
  возвращается вызывающему коду, а ключ остаётся доступным для повторной выгрузки.
- `loadKey()` и `sign()` отклоняют ответы без непустых строк `keyId` и `pkcs7_64`.
- `createFetchBackend()` объединяет заголовки без учёта регистра и отклоняет
  не-JSON и пустые ответы `200`, сохраняя HTTP-статус в ошибке.
- `timeoutMs` применяется и к расширению EIMZOEXT; таймер очищается после завершения вызова.
- Ошибки сериализации и отправки WebSocket отклоняют Promise и закрывают соединение.

## [0.1.3]

### Документация

- README на английском (русский — `README.ru.md`), сайт документации с примерами, FAQ и разбором ошибок.
- `llms.txt`, `llms-full.txt`, `AGENTS.md`, Agent Skill `skills/eimzo-ts/` (входит в npm-пакет), `AI_INTEGRATION.md`.

## [0.1.2]

### Исправлено

- Неверный пароль в E-IMZO 6.3 (`status -9999`, «Sequence tag error» / «Password is not ASCII»)
  теперь даёт `WRONG_PASSWORD`, а не `EIMZO_ERROR`.

## [0.1.1]

### Исправлено

- «Отмена» в окне пароля E-IMZO (`status -5000`) теперь даёт `CANCELLED`, а не `EIMZO_ERROR`.

## [0.1.0]

Первая версия.

### Добавлено

- `createEimzo()` / `Eimzo`: `init`, `getVersion`, `listKeys`, `listDevices`, `loadKey`, `unloadKey`,
  `sign`, `signFile`, `login`, `signDocument`, `call`.
- Ключи PFX, ID-карта, BAIK-токен, CKC; токены `ftjc` для E-IMZO старше 4.12.
- `createFetchBackend()` — challenge, вход и метка времени через ваш backend в формате e-imzo-server.
- `EimzoError` с кодами ошибок, сообщения на русском, узбекском (латиница и кириллица),
  каракалпакском и английском; свои тексты через `messages`.
- Повторная загрузка ключа, если E-IMZO забыл `keyId` (`autoReloadKey`).
- Очередь: операции с окном пароля выполняются по одной.
- Сборки ESM, CJS и IIFE (`EimzoClient`) с типами.
- Демо с режимом без E-IMZO и просмотром содержимого PKCS#7.

[Unreleased]: https://github.com/abduazimkhuja/eimzo-ts/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/abduazimkhuja/eimzo-ts/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/abduazimkhuja/eimzo-ts/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/abduazimkhuja/eimzo-ts/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/abduazimkhuja/eimzo-ts/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/abduazimkhuja/eimzo-ts/compare/v0.1.3...v0.2.0
[0.1.3]: https://github.com/abduazimkhuja/eimzo-ts/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/abduazimkhuja/eimzo-ts/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/abduazimkhuja/eimzo-ts/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/abduazimkhuja/eimzo-ts/releases/tag/v0.1.0
