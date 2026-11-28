export interface ShowcaseFilament {
  id: string;
  name: string;
  brand: string;
  material: string;
  family: 'basic' | 'technical';
  color: string;
  colorName: string;
  stock: number;
  pricePerGram: number;
  description: string;
}

export interface ShowcaseLine {
  name: string;
  materials: ShowcaseFilament[];
  stock: number;
}

/** Isolated preview fixtures. Never read or write the user's inventory. */
const initialFilaments: ShowcaseFilament[] = [
  { id: 'pla-mist', name: 'PLA Matte', brand: 'Bambu Lab', material: 'PLA', family: 'basic', color: '#c8c9bd', colorName: 'Туманный серый', stock: 840, pricePerGram: 1.79, description: 'Матовая поверхность, мягкий оттенок и аккуратные слои. Для макетов, декоративных деталей и повседневной печати.' },
  { id: 'petg-graphite', name: 'PETG Graphite', brand: 'eSUN', material: 'PETG', family: 'basic', color: '#72777d', colorName: 'Графит', stock: 620, pricePerGram: 1.49, description: 'Сдержанный графитовый оттенок для корпусов, креплений и функциональных деталей.' },
  { id: 'pla-clay', name: 'PLA Clay', brand: 'Polymaker', material: 'PLA', family: 'basic', color: '#ad8a79', colorName: 'Тёплая глина', stock: 360, pricePerGram: 2.19, description: 'Тёплый натуральный цвет для архитектурных моделей, интерьерных объектов и небольших серий.' },
  { id: 'asa-stone', name: 'ASA Stone', brand: 'REC', material: 'ASA', family: 'technical', color: '#a1a7aa', colorName: 'Светлый камень', stock: 750, pricePerGram: 2.65, description: 'Инженерный материал в спокойном светлом оттенке. Для проектов с особыми требованиями к материалу.' },
  { id: 'tpu-ink', name: 'TPU Ink', brand: 'eSUN', material: 'TPU', family: 'technical', color: '#50545c', colorName: 'Чернильный', stock: 290, pricePerGram: 3.49, description: 'Гибкий филамент для накладок, защитных элементов и деталей, которым нужна эластичность.' },
  { id: 'pla-sage', name: 'PLA Sage', brand: 'Bambu Lab', material: 'PLA', family: 'basic', color: '#a7b5a4', colorName: 'Шалфей', stock: 480, pricePerGram: 1.89, description: 'Приглушённый зелёный оттенок для предметного дизайна, прототипов и коллекций небольших объектов.' },
  { id: 'pa-carbon', name: 'PA-CF Carbon', brand: 'Polymaker', material: 'PA-CF', family: 'technical', color: '#66676b', colorName: 'Углеродный', stock: 410, pricePerGram: 6.9, description: 'Филамент с углеродным наполнением для инженерных прототипов и технических проектов.' },
  { id: 'petg-glacier', name: 'PETG Glacier', brand: 'Creality', material: 'PETG', family: 'basic', color: '#91aab3', colorName: 'Ледниковый', stock: 180, pricePerGram: 1.59, description: 'Холодный голубой оттенок для функциональных деталей, предметов и аккуратных цветовых акцентов.' },
  { id: 'pla-porcelain', name: 'PLA Porcelain', brand: 'Bestfilament', material: 'PLA', family: 'basic', color: '#d7d4cd', colorName: 'Фарфоровый', stock: 960, pricePerGram: 1.65, description: 'Почти белый оттенок с тёплым подтоном. Для чистых макетов и деталей, которые должны оставаться нейтральными.' },
];

const colors = [
  ['#c8c9bd', 'Туманный серый'], ['#a7b5a4', 'Шалфей'], ['#72777d', 'Графит'], ['#ad8a79', 'Тёплая глина'],
  ['#a1a7aa', 'Светлый камень'], ['#50545c', 'Чернильный'], ['#66676b', 'Углеродный'], ['#91aab3', 'Ледниковый'],
  ['#d7d4cd', 'Фарфоровый'], ['#c2b190', 'Песочный'], ['#94745f', 'Табачный'], ['#a26a5b', 'Терракотовый'],
  ['#7b4850', 'Винный'], ['#657b67', 'Лесной'], ['#627e80', 'Петрольный'], ['#55657e', 'Сумеречный синий'],
  ['#8c809d', 'Лавандовый'], ['#c8a56b', 'Охра'], ['#d1a298', 'Пыльная роза'], ['#383a3c', 'Угольный'],
] as const;

const profiles = [
  { name: 'PLA Basic', material: 'PLA', family: 'basic', price: 1.65 },
  { name: 'PETG', material: 'PETG', family: 'basic', price: 1.9 },
  { name: 'PLA Matte', material: 'PLA', family: 'basic', price: 2.1 },
  { name: 'ASA', material: 'ASA', family: 'technical', price: 2.75 },
  { name: 'TPU 95A', material: 'TPU', family: 'technical', price: 3.6 },
  { name: 'PA-CF', material: 'PA-CF', family: 'technical', price: 6.8 },
] as const;

const lineSizes = [
  { brand: 'Bambu Lab', count: 20 }, { brand: 'eSUN', count: 18 }, { brand: 'Polymaker', count: 16 },
  { brand: 'REC', count: 14 }, { brand: 'Creality', count: 12 }, { brand: 'Bestfilament', count: 10 },
] as const;

/** Ninety deterministic local fixtures. They never enter the user's actual inventory. */
export const showcaseFilaments: ShowcaseFilament[] = lineSizes.flatMap(({ brand, count }, brandIndex) => {
  const materials = initialFilaments.filter(material => material.brand === brand);
  for (let index = materials.length; index < count; index++) {
    const profile = profiles[index % profiles.length];
    const [color, colorName] = colors[(index + brandIndex * 3) % colors.length];
    materials.push({
      id: `demo-${brandIndex}-${index}`, brand, name: profile.name, material: profile.material, family: profile.family,
      color, colorName, stock: 220 + ((index * 137 + brandIndex * 91) % 780),
      pricePerGram: Number((profile.price + brandIndex * 0.13 + (index % 3) * 0.07).toFixed(2)),
      description: `Тестовый ${profile.material} в цвете «${colorName}». Демонстрационный материал для сравнения оформления большого каталога.`,
    });
  }
  return materials;
});

/** This visual prototype treats a named brand as a line (e.g. Bambu Lab). */
export const showcaseLines: ShowcaseLine[] = [...new Set(showcaseFilaments.map(item => item.brand))].map(name => {
  const materials = showcaseFilaments.filter(item => item.brand === name);
  return { name, materials, stock: materials.reduce((sum, material) => sum + material.stock, 0) };
});
