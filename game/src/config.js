// Every tuning number and the whole star system in one place. The world is a fixed
// 2600x1800 chart of the Veridia system; the camera follows the survey ship across it,
// so no rule below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The charted system the ship explores. */
export const WORLD = { width: 2600, height: 1800 };

/** The logical frame the renderer paints (scaled to the window). */
export const VIEW = { width: 1280, height: 720 };

/** One mission: survey every site before the clock runs out. */
export const MISSION_TIME = 300;

export const SHIP = {
  accel: 250,
  turn: 3.6,
  maxSpeed: 440,
  radius: 14,
  thrustFuel: 2,
  brakeFuel: 1,
  /** Hitting a planet faster than this hurts the hull. */
  safeTouch: 110,
  /** Docking speed: slower than this at the station refuels and repairs. */
  dockSpeed: 80,
};

/** Anomaly kinds: what a scan of a planet can turn up. */
export const ANOMALY = {
  VEIN: 'vein', // rich vein: surveying this world pays double
  FUEL: 'fuel', // buried fuel cache: +30 fuel when scanned
  TIME: 'time', // old beacon: +45 seconds on the mission clock when scanned
  VAULT: 'vault', // sealed vault: +100 credits when surveyed
};

export const ANOMALY_LABEL = {
  vein: 'RICH VEIN — survey pays double',
  fuel: 'FUEL CACHE — +30 fuel',
  time: 'OLD BEACON — +45s mission time',
  vault: 'SEALED VAULT — +100 cr on survey',
};

/** Home base. Dock slow and close to refuel and patch the hull. */
export const STATION = { name: 'Haven Station', x: 420, y: 900, radius: 46 };

/** The six sites worth reaching. Colour, resource and anomaly are fixed by design. */
export const PLANETS = [
  { id: 'aurelia', name: 'Aurelia', x: 700, y: 420, radius: 64, colour: '#e07840', dark: '#7a3016', resource: 'Helium-3', value: 120, anomaly: ANOMALY.VEIN, blurb: 'ember desert world' },
  { id: 'brine', name: 'Brine', x: 1250, y: 300, radius: 78, colour: '#3f8fd2', dark: '#173f63', resource: 'Ice cores', value: 100, anomaly: ANOMALY.FUEL, blurb: 'ocean world' },
  { id: 'cinder', name: 'Cinder', x: 1900, y: 480, radius: 58, colour: '#c23b2e', dark: '#5c130c', resource: 'Rare metals', value: 160, anomaly: ANOMALY.VAULT, blurb: 'volcanic world' },
  { id: 'verdant', name: 'Verdant', x: 2150, y: 1150, radius: 84, colour: '#4da34d', dark: '#1e4d24', resource: 'Bio samples', value: 140, anomaly: ANOMALY.TIME, blurb: 'jungle world' },
  { id: 'frost', name: 'Frost', x: 1500, y: 1450, radius: 70, colour: '#9fd8e8', dark: '#3d6a7d', resource: 'Cryo crystals', value: 180, anomaly: ANOMALY.VEIN, blurb: 'ice world' },
  { id: 'hollow', name: 'Hollow', x: 650, y: 1450, radius: 40, colour: '#b9a06a', dark: '#6b5630', resource: 'Relic alloys', value: 200, anomaly: ANOMALY.FUEL, blurb: 'asteroid field site' },
];

/** Floating supply caches: fly through one for +20 fuel. */
export const CACHES = [
  { x: 1000, y: 900 },
  { x: 1700, y: 900 },
  { x: 900, y: 1150 },
  { x: 2100, y: 800 },
];

export const ASTEROID_COUNT = 14;
export const SCAN_RANGE = 230; // beyond a planet's edge
export const SURVEY_RANGE = 70; // beyond a planet's edge
export const SCAN_SECONDS = 1.2;
export const SURVEY_SECONDS = 2.2;
export const SCAN_PAY = 25; // credits for scan data
export const VAULT_PAY = 100;
export const CACHE_FUEL = 20;
export const FUEL_CACHE_PAY = 30;
export const TIME_BEACON_PAY = 45;
export const SURVEY_MAX_SPEED = 80;

export const BEST_KEY = 'kestrel-survey-best';
