// Game content data: ports, moods, cargo, upgrades. (English edition)
export const PORTS = {
  shanghai: {
    id: 'shanghai', code: 'CNSHA', name: 'Port of Shanghai', short: 'Shanghai', en: 'PORT OF SHANGHAI', terminal: 'Yangshan Deep-Water Terminal · Phase IV', terminalEn: 'YANGSHAN DEEP-WATER TERMINAL',
    country: 'China', flag: 'cn', lat: 30.63, lon: 122.06, fuelPrice: 575, skyline: 'shanghai',
    crane: { primary: '#c62d1f', secondary: '#f2f1ec', accent: '#8f2018', label: 'SIPG · YANGSHAN' },
    mood: { hours: 17.22, maxElev: 46, sunrise: 5.7, sunset: 18.5, southern: false, moonAz: 108, moonEl: 24, weather: { cloud: 0.4, storm: 0, rain: 0, haze: 0.27 } },
    hills: [{ z: -4200, h: 190, color: '#3b4a52', seed: 3, width: 6000 }],
    city: { cx: 240, cz: -1950, spread: 760, count: 100, maxH: 190, weights: { glassBlue: 4, glassTeal: 3, office: 3, officeDark: 2, resWhite: 2, resWarm: 1, glassWarm: 1 } },
    desc: 'The world\'s busiest container port — automated quay cranes backed by the Lujiazui skyline.',
  },
  singapore: {
    id: 'singapore', code: 'SGSIN', name: 'Port of Singapore', short: 'Singapore', en: 'PORT OF SINGAPORE', terminal: 'Tuas Port · Pasir Panjang Terminal', terminalEn: 'PASIR PANJANG TERMINAL',
    country: 'Singapore', flag: 'sg', lat: 1.26, lon: 103.84, fuelPrice: 505, skyline: 'singapore',
    crane: { primary: '#0f7f7a', secondary: '#f4f2e9', accent: '#0a5552', label: 'PSA · TUAS' },
    mood: { hours: 18.0, maxElev: 60, sunrise: 6.1, sunset: 18.7, southern: false, moonAz: 115, moonEl: 26, weather: { cloud: 0.42, storm: 0, rain: 0, haze: 0.3 } },
    hills: [],
    city: { cx: 340, cz: -1900, spread: 700, count: 92, maxH: 210, weights: { glassTeal: 4, glassBlue: 4, office: 3, resWhite: 3, resWarm: 1, glassWarm: 1 } },
    desc: 'Gatekeeper of the Strait of Malacca and the world\'s busiest transhipment and bunkering hub.',
  },
  rotterdam: {
    id: 'rotterdam', code: 'NLRTM', name: 'Port of Rotterdam', short: 'Rotterdam', en: 'PORT OF ROTTERDAM', terminal: 'Maasvlakte II · APM Terminal', terminalEn: 'MAASVLAKTE II · APM TERMINAL',
    country: 'Netherlands', flag: 'nl', lat: 51.95, lon: 4.14, fuelPrice: 560, skyline: 'rotterdam',
    crane: { primary: '#f0f0ec', secondary: '#2d6ca8', accent: '#163b63', label: 'APM · MAASVLAKTE' },
    mood: { hours: 7.5, maxElev: 45, sunrise: 5.9, sunset: 19.1, southern: false, moonAz: 250, moonEl: 20, weather: { cloud: 0.5, storm: 0.02, rain: 0, haze: 0.24 } },
    hills: [],
    city: { cx: 320, cz: -1950, spread: 720, count: 86, maxH: 170, weights: { office: 4, officeDark: 3, resWhite: 3, resWarm: 2, glassBlue: 2, industrial: 1 } },
    desc: 'Gateway to Europe at the mouth of the Rhine, where quay cranes rise through the morning mist.',
  },
  losangeles: {
    id: 'losangeles', code: 'USLAX', name: 'Port of Los Angeles', short: 'Los Angeles', en: 'PORT OF LOS ANGELES', terminal: 'Long Beach International Gateway', terminalEn: 'LONG BEACH INTERNATIONAL GATEWAY',
    country: 'United States', flag: 'us', lat: 33.74, lon: -118.27, fuelPrice: 610, skyline: 'losangeles',
    crane: { primary: '#1c5d99', secondary: '#f3c34a', accent: '#123e68', label: 'POLA · LBCT' },
    mood: { hours: 17.55, maxElev: 58, sunrise: 6.6, sunset: 19.6, southern: false, moonAz: 110, moonEl: 28, weather: { cloud: 0.3, storm: 0, rain: 0, haze: 0.34 } },
    hills: [{ z: -4300, h: 520, color: '#5d5a58', seed: 11, width: 7000 }, { z: -3600, h: 260, color: '#6e6a62', seed: 23, width: 6000 }],
    city: { cx: 380, cz: -2000, spread: 760, count: 88, maxH: 225, weights: { glassBlue: 3, officeDark: 4, office: 3, resWhite: 3, resWarm: 2, industrial: 2 } },
    desc: 'North American terminus of the Trans-Pacific run — golden light, palms, quay cranes and a downtown skyline.',
  },
  dubai: {
    id: 'dubai', code: 'AEDXB', name: 'Jebel Ali Port', short: 'Dubai', en: 'PORT OF JEBEL ALI', terminal: 'Jebel Ali · Container Terminal 2', terminalEn: 'JEBEL ALI · CONTAINER TERMINAL 2',
    country: 'United Arab Emirates', flag: 'ae', lat: 25.01, lon: 55.06, fuelPrice: 490, skyline: 'dubai',
    crane: { primary: '#d1a326', secondary: '#f6f4ee', accent: '#8a6712', label: 'DP WORLD · JEBEL ALI' },
    mood: { hours: 17.0, maxElev: 64, sunrise: 5.6, sunset: 18.4, southern: false, moonAz: 110, moonEl: 24, weather: { cloud: 0.2, storm: 0, rain: 0, haze: 0.56 } },
    hills: [{ z: -4600, h: 150, color: '#a48a6c', seed: 41, width: 7000 }],
    city: { cx: 360, cz: -2000, spread: 760, count: 92, maxH: 235, weights: { glassWarm: 4, glassBlue: 3, resWarm: 3, resWhite: 2, office: 2, glassTeal: 1 } },
    desc: 'Golden Gulf transhipment hub where the Burj Khalifa and Burj Al Arab shimmer through desert haze.',
  },
  sydney: {
    id: 'sydney', code: 'AUSYD', name: 'Port of Sydney', short: 'Sydney', en: 'PORT OF SYDNEY', terminal: 'Port Botany · Sydney International Terminal', terminalEn: 'PORT BOTANY · SYDNEY INTERNATIONAL TERMINAL',
    country: 'Australia', flag: 'au', lat: -33.97, lon: 151.22, fuelPrice: 625, skyline: 'sydney',
    crane: { primary: '#1f8a70', secondary: '#f4f1e8', accent: '#125a49', label: 'DP WORLD · SYDNEY' },
    mood: { hours: 7.25, maxElev: 58, sunrise: 6.4, sunset: 17.6, southern: true, moonAz: 250, moonEl: 22, weather: { cloud: 0.34, storm: 0, rain: 0, haze: 0.3 } },
    hills: [{ z: -4200, h: 170, color: '#4c5d5e', seed: 53, width: 6500 }],
    city: { cx: 330, cz: -1950, spread: 720, count: 88, maxH: 215, weights: { glassBlue: 4, glassTeal: 3, office: 3, resWhite: 3, glassWarm: 1, resWarm: 1 } },
    desc: 'In the southern dawn, the white sails of the Opera House and the Harbour Bridge greet a new day.',
  },
  busan: {
    id: 'busan', code: 'KRPUS', name: 'Port of Busan', short: 'Busan', en: 'PORT OF BUSAN', terminal: 'Busan New Port · Container Terminal', terminalEn: 'BUSAN NEW PORT · CONTAINER TERMINAL',
    country: 'South Korea', flag: 'kr', lat: 35.10, lon: 128.81, fuelPrice: 565, skyline: 'busan',
    crane: { primary: '#1e5fa8', secondary: '#f2f0ea', accent: '#123c6e', label: 'BPA · BUSAN NEW PORT' },
    mood: { hours: 18.24, maxElev: 58, sunrise: 6.0, sunset: 18.0, southern: false, moonAz: 110, moonEl: 22, weather: { cloud: 0.36, storm: 0, rain: 0, haze: 0.24 } },
    hills: [{ z: -3800, h: 320, color: '#2b3a48', seed: 67, width: 6500 }],
    city: { cx: 330, cz: -1950, spread: 740, count: 98, maxH: 230, weights: { glassBlue: 4, glassTeal: 3, officeDark: 3, office: 3, resWhite: 3, resWarm: 1 } },
    desc: 'Northeast Asia\'s blue-hour hub, with Gwangan Bridge lights reflecting on the darkening sea.',
  },
  hamburg: {
    id: 'hamburg', code: 'DEHAM', name: 'Port of Hamburg', short: 'Hamburg', en: 'PORT OF HAMBURG', terminal: 'Altenwerder · Eurogate', terminalEn: 'ALTERWERDER · EUROGATE',
    country: 'Germany', flag: 'de', lat: 53.54, lon: 9.93, fuelPrice: 590, skyline: 'hamburg',
    crane: { primary: '#b23a2c', secondary: '#f1efe8', accent: '#6f2118', label: 'EUROGATE · HAMBURG' },
    mood: { hours: 7.45, maxElev: 42, sunrise: 6.2, sunset: 19.0, southern: false, moonAz: 250, moonEl: 20, weather: { cloud: 0.5, storm: 0.02, rain: 0, haze: 0.5 } },
    hills: [],
    city: { cx: 320, cz: -1950, spread: 740, count: 90, maxH: 175, weights: { office: 4, resWarm: 3, resWhite: 3, officeDark: 2, glassBlue: 2, industrial: 2 } },
    desc: 'The "Gateway to the World" on the Elbe, echoing with horns and bells in the morning mist.',
  },
};

export const PORT_ORDER = ['shanghai', 'singapore', 'rotterdam', 'losangeles', 'dubai', 'sydney', 'busan', 'hamburg'];

export const WEATHERS = {
  clear: { id: 'clear', label: 'Clear', en: 'CLEAR', cloud: 0.14, storm: 0, rain: 0, haze: 0.12, amp: 0.72, chop: 0.9 },
  partly: { id: 'partly', label: 'Partly Cloudy', en: 'PARTLY CLOUDY', cloud: 0.44, storm: 0.0, rain: 0, haze: 0.2, amp: 0.98, chop: 1.0 },
  overcast: { id: 'overcast', label: 'Overcast', en: 'OVERCAST', cloud: 0.8, storm: 0.06, rain: 0, haze: 0.3, amp: 1.22, chop: 1.0 },
  rain: { id: 'rain', label: 'Rain Squalls', en: 'RAIN SQUALLS', cloud: 0.94, storm: 0.22, rain: 0.78, haze: 0.42, amp: 1.65, chop: 1.08 },
  storm: { id: 'storm', label: 'Storm', en: 'STORM', cloud: 1.0, storm: 0.92, rain: 1.0, haze: 0.5, amp: 3.0, chop: 1.16 },
};

export const CARGO_TYPES = [
  { id: 'electronics', name: 'Electronics', en: 'ELECTRONICS', rate: 1.18, color: '#4cc9f0', icon: 'chip' },
  { id: 'reefer', name: 'Reefer Cargo', en: 'REEFER CARGO', rate: 1.32, color: '#43d9a3', icon: 'snow' },
  { id: 'machinery', name: 'Machinery', en: 'MACHINERY', rate: 1.03, color: '#f4a261', icon: 'gear' },
  { id: 'textile', name: 'Textiles & Apparel', en: 'TEXTILES', rate: 0.87, color: '#e9c46a', icon: 'shirt' },
  { id: 'auto', name: 'Auto Parts', en: 'AUTO PARTS', rate: 1.08, color: '#e76f51', icon: 'car' },
  { id: 'solar', name: 'Solar Modules', en: 'SOLAR MODULES', rate: 1.22, color: '#90be6d', icon: 'sun' },
  { id: 'goods', name: 'Consumer Goods', en: 'CONSUMER GOODS', rate: 0.83, color: '#b8a1e3', icon: 'box' },
  { id: 'chem', name: 'Chemicals', en: 'CHEMICALS', rate: 1.12, color: '#ff7096', icon: 'flask' },
];

export const SHIPPERS = ['Northstar Trading', 'Straits Electronics', 'Hansa Logistics', 'Borealis Cold Chain', 'Equator Energy', 'Southern Retail', 'Orient Heavy Industries', 'Pacific Motors', 'Nova Solar', 'Helios Chemicals', 'Blue Whale Seafood', 'Eurasia Apparel', 'Pelagic Global Freight', 'Golden Gate Supply'];

export const UPGRADES = [
  { id: 'engine', name: 'Propulsion', en: 'MAIN ENGINE', desc: '+0.6 kn top speed per tier and snappier acceleration', baseCost: 130000, max: 5 },
  { id: 'hull', name: 'Hull Capacity', en: 'CARGO CAPACITY', desc: '+40 TEU of cargo space per tier (+20 container slots)', baseCost: 150000, max: 4 },
  { id: 'eco', name: 'Eco Drive', en: 'FUEL ECONOMY', desc: 'Cuts main-engine fuel burn by 8% per tier', baseCost: 110000, max: 5 },
  { id: 'nav', name: 'Smart Navigation', en: 'ROUTING & RISK', desc: '+5% freight revenue per tier and softer incident losses', baseCost: 140000, max: 5 },
];
export const upgradeCost = (u, tier) => Math.round(u.baseCost * Math.pow(1.55, tier) / 1000) * 1000;

export const LEVELS = [
  { xp: 0, title: 'Third Officer · DECK CADET' }, { xp: 500, title: 'Second Officer · 2ND OFFICER' }, { xp: 1400, title: 'Chief Officer · CHIEF OFFICER' },
  { xp: 3000, title: 'Captain · MASTER' }, { xp: 5600, title: 'Senior Captain · SENIOR MASTER' }, { xp: 9500, title: 'Fleet Director · FLEET DIRECTOR' },
  { xp: 15000, title: 'Shipping Legend · LEGEND' },
];
export const levelForXp = (xp) => { let l = 0; for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i].xp) l = i; return { level: l, ...LEVELS[l], next: LEVELS[l + 1] ? LEVELS[l + 1].xp : null }; };