export type City = { name: string; latitude: number; longitude: number };

// Центры городов — для начального положения карты.
export const CITIES: City[] = [
  { name: 'Алматы', latitude: 43.2389, longitude: 76.8897 },
  { name: 'Астана', latitude: 51.1282, longitude: 71.4306 },
  { name: 'Шымкент', latitude: 42.3417, longitude: 69.5901 },
  { name: 'Караганда', latitude: 49.8047, longitude: 73.1094 },
  { name: 'Актобе', latitude: 50.2839, longitude: 57.167 },
  { name: 'Тараз', latitude: 42.9, longitude: 71.3667 },
  { name: 'Павлодар', latitude: 52.2873, longitude: 76.9674 },
  { name: 'Усть-Каменогорск', latitude: 49.9483, longitude: 82.6283 },
  { name: 'Семей', latitude: 50.4111, longitude: 80.2275 },
  { name: 'Атырау', latitude: 47.0945, longitude: 51.9238 },
  { name: 'Костанай', latitude: 53.2198, longitude: 63.6354 },
  { name: 'Кызылорда', latitude: 44.8488, longitude: 65.4823 },
  { name: 'Уральск', latitude: 51.2333, longitude: 51.3667 },
  { name: 'Петропавловск', latitude: 54.8728, longitude: 69.143 },
  { name: 'Актау', latitude: 43.6481, longitude: 51.1722 },
  { name: 'Туркестан', latitude: 43.2973, longitude: 68.2518 },
  { name: 'Кокшетау', latitude: 53.2833, longitude: 69.3833 },
  { name: 'Талдыкорган', latitude: 45.0156, longitude: 78.3739 },
];

export function findCity(name: string | undefined): City {
  return CITIES.find((c) => c.name === name) ?? CITIES[0];
}
