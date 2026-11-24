export const filamentSpoolStyles = [
  { id: 'ivory3d', title: 'Светлая 3D', kind: '3d', description: 'Матовый светлый корпус с прорезями и подробной намоткой.' },
  { id: 'graphite3d', title: 'Графит 3D', kind: '3d', description: 'Тёмный полимерный корпус; цвет пластика становится главным акцентом.' },
  { id: 'kraft3d', title: 'Крафт 3D', kind: '3d', description: 'Тёплый шероховатый корпус в оттенках картона.' },
  { id: 'classic', title: 'Классическая', kind: 'vector', description: 'Чистая иллюстрация катушки со светлыми боковинами.' },
  { id: 'isometric', title: 'Изометрия', kind: 'vector', description: 'Геометричная катушка в наклонной проекции.' },
  { id: 'outline', title: 'Контур', kind: 'vector', description: 'Тонкий контур с полупрозрачной цветной намоткой.' },
  { id: 'monoline', title: 'Монолиния', kind: 'vector', description: 'Минимальный знак из нескольких непрерывных линий.' },
  { id: 'pixel', title: 'Пиксели', kind: 'vector', description: 'Пиксельная миниатюра с чёткими ступенчатыми краями.' },
  { id: 'technical', title: 'Техническая', kind: 'vector', description: 'Вид спереди и сбоку с осевыми и выносными линиями.' },
  { id: 'layers', title: 'Слои', kind: 'vector', description: 'Намотка показана стопкой тонких цветных слоёв.' },
  { id: 'cardboard', title: 'Картон', kind: 'vector', description: 'Плоская иллюстрация с крафтовыми боковинами.' },
  { id: 'cassette', title: 'Кассета', kind: 'vector', description: 'Прямоугольный корпус с круглым цветным окном.' },
  { id: 'silhouette', title: 'Силуэт', kind: 'vector', description: 'Лаконичный объёмный силуэт в цвете филамента.' },
  { id: 'halftone', title: 'Полутон', kind: 'vector', description: 'Печатная графика с точечными тенями.' },
  { id: 'exploded', title: 'Разборка', kind: 'vector', description: 'Боковины и намотка разнесены, как на сборочной схеме.' },
  { id: 'enamel', title: 'Эмаль', kind: 'vector', description: 'Гладкая иллюстрация с контрастным ободом и мягкими бликами.' },
  { id: 'paper', title: 'Бумажная', kind: 'vector', description: 'Гранёные формы и наложенные бумажные слои.' },
  { id: 'engraving', title: 'Гравюра', kind: 'vector', description: 'Тонкая штриховка вместо заливок и теней.' },
  { id: 'symbol', title: 'Знак', kind: 'vector', description: 'Абстрактный компактный символ катушки.' },
  { id: 'coil', title: 'Намотка', kind: 'vector', description: 'Только кольца филамента и свободный конец нити.' },
] as const;

export type FilamentSpoolStyle = typeof filamentSpoolStyles[number]['id'];
export type PhysicalSpoolStyle = 'ivory3d' | 'graphite3d' | 'kraft3d';
export const spoolPreviewKey = (style: FilamentSpoolStyle, color: string) => `${style}:${color}`;
