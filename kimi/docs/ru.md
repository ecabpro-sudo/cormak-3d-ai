# Cormak 3D AI для Kimi Code

Плагин позволяет создать GLB для витрины, каталога или демонстрации. Модель строится в Cormak по тексту или по одной–четырём фотографиям товара.

## Подключение

1. Установите Node.js 22+ и [Kimi Code CLI](https://moonshotai.github.io/kimi-code/en/guides/getting-started.html).
2. Получите [ключ API Cormak](https://app.cormak.app/api) на тарифе Pro, Business или Elite. Передайте его в окружение процесса Kimi как `CORMAK_API_KEY`.
3. Для фотографий задайте `CORMAK_3D_INPUT_DIR` с абсолютным путём к отдельной папке. Положите туда выбранные PNG, JPEG или WebP. В запросе указывайте относительные имена.

```text
/plugins install https://github.com/ecabpro-sudo/cormak-3d-ai/tree/main/kimi
/reload
/mcp
```

## Запросы и FAQ

- `/cormak-3d-ai:quote medium` показывает максимум ИИ-кредитов.
- `/cormak-3d-ai:generate Сделай модель настольной лампы из lamp-front.jpg и lamp-side.jpg` подготавливает задачу к подтверждению.
- `/cormak-3d-ai:status <id>` показывает прогресс и приватную ссылку после завершения.
- `/cormak-3d-ai:credits` показывает баланс и необходимость согласия на ИИ.

**Можно ли работать без фото?** Да. Опишите один предмет и нужные детали в запросе.

**Какой формат поддерживается?** GLB, бинарный glTF. При истечении ссылки снова запросите статус. Для других форматов потребуется внешний редактор.

**Это Kimi 3D Make?** Это отдельный плагин Cormak для Kimi Code. Задачи и списания ведутся в аккаунте Cormak.

[English](../README.md) · [3D-студия](https://app.cormak.app/3d)
