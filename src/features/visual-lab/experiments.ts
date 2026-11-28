export interface VisualExperiment {
  id: string;
  title: string;
  description: string;
  href: string;
  category: string;
}

/** Add future visual explorations here; the shared gallery renders their cards. */
export const visualExperiments: VisualExperiment[] = [
  { id: 'filament-showcase', title: 'Витрина филаментов', category: 'Филаменты',
    description: '30 дизайнов карточек, 20 стилей катушки и 90 тестовых филаментов. Сравнение, выбор цвета, примерка на весь каталог и рабочие окна материалов.', href: '/visual-lab/filament-showcase' },
  { id: 'calculator-services', title: 'Дополнительные услуги', category: 'Калькулятор',
    description: 'Шесть оформлений и сценариев: компактная кнопка с параметрами внутри, сервисный лист, плашки и наборы. Цена и учёт редактируются внутри выбранной услуги.', href: '/visual-lab/calculator-services' },
  { id: 'calculator-controls', title: 'Панель калькулятора', category: 'Калькулятор',
    description: 'Три сетки одинаковых карточек калькулятора. Прямое редактирование значений, компактные бейджи, услуги и корректировки.', href: '/visual-lab/calculator-controls' },
  { id: 'order-drawer', title: 'Карточка заказа', category: 'Заказы',
    description: 'Существующая песочница карточки заказа с настройками и пресетами.', href: '/design-sandbox' },
  { id: 'modals', title: 'Модальные окна', category: 'Общие компоненты',
    description: 'Существующий стенд модальных окон и их взаимодействий.', href: '/modals-test' },
];
