// Gameplay and menu use the same encounter counts and level identifiers.
export const locations = {
  level: {
    title: 'Цех 04',
    coords: '56° 19′ N   44° 00′ E',
    group: 5,
    waves: 1,
    hour: '10:24',
    temperature: -8,
  },
  yard: {
    title: 'Промзона',
    coords: '56° 22′ N   43° 57′ E',
    group: 5,
    waves: 1,
    hour: '16:18',
    temperature: -17,
  },
  forest: {
    title: 'Лес',
    coords: '58° 04′ N   45° 12′ E',
    group: 5,
    waves: 3,
    hour: '08:46',
    temperature: -12,
  },
  village: {
    title: 'Village',
    coords: '59° 11′ N   42° 35′ E',
    group: 9,
    waves: 3,
    hour: '02:17',
    temperature: -24,
  },
}
export const mapId = (cfg) =>
  cfg.village ? 'village' : cfg.woods ? 'forest' : cfg.hall ? 'level' : 'yard'
export const area = (cfg) => locations[mapId(cfg)]
export function selectMap(cfg, id) {
  cfg.village = id === 'village'
  cfg.woods = cfg.village || id === 'forest'
  cfg.hall = id === 'level'
}
