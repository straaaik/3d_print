# Стиль 3D Labs / Kumo CRM

Стиль сайта напоминает рабочую консоль мастерской. Почти чёрный фон, текст цвета бумаги, тонкие линии и моноширинные подписи собирают интерфейс. Голубой показывает выбор и фокус, зелёный, янтарный и розовый помогают читать состояние. Светлая смета и объёмные предметы в главном хабе дают двум ключевым сценариям собственный характер.

| Файл | Для чего |
| --- | --- |
| [PROMPT.md](PROMPT.md) | Единый промпт для настольного или мобильного приложения, сайта, расширения, виджета и других интерфейсов. Скопируйте текст и укажите формат, платформу и задачи в начале. |
| [STYLE-GUIDE.md](STYLE-GUIDE.md) | Полная спецификация. Палитра, шрифты, сетка, компоненты, состояния, анимации и применение к разным типам экранов. |
| [tokens.css](tokens.css) | Стартовые переменные для проекта на CSS. Для нативного проекта те же значения можно задать в ресурсах темы. |

Для точного попадания приложите к промпту 2–4 снимка. Для рабочего приложения возьмите калькулятор или заказы и мобильный вариант. Для публичного сайта возьмите `/about` и экран, который показывает основной сценарий продукта. Для хаба возьмите снимок с предметной 3D-навигацией.

## Визуальные референсы

Снимки сделаны в Chromium с локально запущенной текущей версией сайта. Десктоп снят при `1440 × 1000`, мобильные экраны при `390 × 844`. На защищённых страницах использован локальный тестовый профиль, данные в заполненных примерах вымышленные. Длинные экраны можно открыть отдельно.

| Экран | Десктоп | Телефон |
| --- | --- | --- |
| Главный хаб | [Предметная навигация](references/hub-desktop.jpg) | [Два ряда иконок](references/hub-mobile.jpg) |
| Калькулятор | [Сводка, поля и смета](references/calculator-desktop.jpg) · [сравнение чеков](references/receipt-comparison-desktop.jpg) | [Сводка, параметры и смета по вертикали](references/calculator-mobile.jpg) |
| Заказы | [Заполненный реестр](references/orders-data-desktop.jpg) · [пустой реестр](references/orders-desktop.jpg) · [форма заказа](references/order-modal-desktop.jpg) | [Карточки заказов](references/orders-mobile.jpg) |
| Товары | [Каталог и фильтры](references/products-desktop.jpg) | — |
| Филаменты | [Склад с катушками](references/filaments-data-desktop.jpg) · [пустая сводка](references/filaments-desktop.jpg) | — |
| Принтеры | [Сводка оборудования](references/printers-desktop.jpg) · [диалог с предпросмотром цвета](references/standard-modal-desktop.jpg) | — |
| Статистика | [Период, режим учёта и KPI](references/stats-desktop.jpg) · [графики с данными](references/stats-data-desktop.jpg) | — |
| Настройки | [Боковая навигация и панели](references/settings-desktop.jpg) · [варианты оформления](references/appearance-desktop.jpg) | [Горизонтальная навигация и один столбец](references/settings-mobile.jpg) |
| Профиль | [Пропуск и данные аккаунта](references/profile-desktop.jpg) | — |
| Админ-панель | [Управление доступом](references/admin-desktop.jpg) | — |
| Мастерская | [Интерактивная изометрическая сцена](references/workshop-desktop.jpg) | — |
| Вход | [Окно авторизации](references/login-desktop.jpg) | [Окно на узком экране](references/login-mobile.jpg) |
| О системе | [Первый экран и начало демонстрации](references/about-desktop.jpg) | [Меню и первый экран](references/about-mobile.jpg) |

Основа разбора — текущая локальная версия, её рендер и исходники. Ключевые точки для сверки — [глобальные стили](../../src/app/globals.css), [шрифты](../../src/app/layout.tsx), [навигация](../../src/shared/ui/MainNavbar.tsx), [рамка рабочих модулей](../../src/widgets/InventoryCockpit/InventoryCockpitShell.tsx), [калькулятор](../../src/widgets/Calculator/Calculator.tsx), [заказы](../../src/widgets/Orders/components/v2/OrdersV2View.tsx), [настройки](../../src/widgets/SettingsForm/SettingsFormModern.tsx), [фон](../../src/shared/ui/AppBackground.tsx) и [публичная страница](../../src/app/%28about%29/about/page.tsx).
