/**
 * SINGLE SOURCE OF TRUTH for world layout.
 * Coordinates are metres on the XZ ground plane (Y is up). Origin = world centre.
 * Do not change without saying so in your report (see AGENTS.md).
 */
export const WORLD = {
  /** Side length of the square world (metres). Bounds are +/- size/2. */
  size: 400,
} as const;

export type DistrictId = 'arrival' | 'profile' | 'repos' | 'gallery' | 'plaza';

export interface District {
  id: DistrictId;
  name: string;
  /** Centre on the XZ plane. */
  x: number;
  z: number;
  radius: number;
}

export const DISTRICTS: Record<DistrictId, District> = {
  arrival: { id: 'arrival', name: 'Arrival Gate', x: 0, z: 160, radius: 30 },
  profile: { id: 'profile', name: 'Profile Quarter', x: -100, z: 60, radius: 45 },
  repos: { id: 'repos', name: 'Repository Town', x: 60, z: 0, radius: 80 },
  gallery: { id: 'gallery', name: 'Gallery District', x: -100, z: -80, radius: 50 },
  plaza: { id: 'plaza', name: 'Portfolio Plaza', x: 100, z: -120, radius: 45 },
};

/** Where the player spawns: the Arrival Gate centre, facing the city (-Z). */
export const SPAWN = { x: DISTRICTS.arrival.x, z: DISTRICTS.arrival.z, yaw: 0 } as const;

export const PLAYER = {
  radius: 0.4,
  height: 1.8,
  walkSpeed: 6, // m/s
  runSpeed: 12, // m/s (hold Shift)
} as const;

export const CAMERA = {
  fov: 60,
  near: 0.1,
  far: 1500,
  followDistance: 7,
  followHeight: 1.6,
  minPitch: -0.1,
  maxPitch: 1.2,
  defaultPitch: 0.35,
  dragSensitivity: 0.005,
} as const;

export const COLORS = {
  sky: 0x9ec9ee,
  ground: 0x5b8c5a,
} as const;

/** Added for world/terrain: procedural low-poly terrain generation and outer perimeter hills. */
export const TERRAIN = {
  /** Deterministic PRNG / noise seed for terrain hills and props. */
  seed: 4219,
  /** Total side length of the terrain mesh (extends beyond WORLD.size so map edges stay hidden in fog). */
  meshSize: 800,
  /** Grid subdivisions along each axis (meshSize / segments = 4 m per cell). */
  segments: 200,
  /** Maximum height (metres) of interior rolling hills outside districts and roads. */
  interiorHillHeight: 14,
  /** Smooth transition width (metres) around each flat district boundary. */
  districtBlendWidth: 24,
  /** Half-extent (metres) where the outer perimeter mountain ring begins rising. */
  rimStart: 192,
  /** Width (metres) over which the perimeter mountain ring rises to full height. */
  rimWidth: 56,
  /** Base height (metres) of the perimeter mountain ring hiding the world boundary. */
  rimHeight: 32,
  /** Additional noise amplitude (metres) on the perimeter ridges. */
  rimNoiseHeight: 16,
} as const;

/** Added for world/roads: ring road, district spokes, sidewalks, and street lamps. */
export const ROADS = {
  /** Half-width of the asphalt carriageway (metres). */
  halfWidth: 3.5,
  /** Width of each sidewalk flanking the road (metres). */
  sidewalkWidth: 2.0,
  /** Radius of circular asphalt hubs at intersections (metres). */
  hubRadius: 5.2,
  /** Top elevation of asphalt road surface (metres). */
  surfaceY: 0.02,
  /** Top elevation of sidewalks (metres). */
  sidewalkY: 0.1,
  /** Depressed terrain bed elevation under road asphalt to prevent z-fighting (metres). */
  bedDepth: -0.06,
  /** Smooth terrain blend width outside the sidewalk edge (metres). */
  terrainBlendWidth: 10,
  /** Spacing between lamp posts along roads (metres). */
  lampSpacing: 24,
} as const;

/** Added for world/districts: deterministic 60-lot layout in Repository Town and prop counts. */
export const LOTS = {
  /** Number of house lots generated in Repository Town. */
  count: 60,
  /** Side length of each square lot footprint (metres). */
  size: 9.2,
  /** Centre-to-centre grid spacing between adjacent lots (metres). */
  pitch: 13,
  /** Grid offsets from Repository Town centre along +X/-X and +Z/-Z (metres). */
  offsets: [14, 27, 40, 53] as const,
} as const;

/** Added for world/districts: procedural foliage counts. */
export const FOLIAGE = {
  /** Number of instanced low-poly trees placed around the terrain. */
  treeCount: 280,
  /** Number of instanced low-poly boulders placed on hillsides. */
  rockCount: 70,
} as const;

/** Added for world/sky: day/night cycle, celestial orbit, fog, and player-following shadow frustum. */
export const SKY = {
  /** Duration of a full day/night cycle in real seconds (8 minutes). */
  cycleSeconds: 480,
  /** Initial normalized time of day in [0, 1) (0 = midnight, 0.25 = dawn, 0.5 = noon, 0.75 = dusk). */
  initialTime: 0.38,
  /** Normalized time of day when the 'dawn' event fires. */
  dawnTime: 0.25,
  /** Normalized time of day when the 'dusk' event fires. */
  duskTime: 0.75,
  /** Scrub rate (cycles per second) while holding debug keys [ or ]. */
  scrubSpeed: 0.14,
  /** Orbit radius of sun, moon, and stars around the camera (metres). */
  orbitRadius: 620,
  /** Radius of the gradient sky dome (metres). */
  domeRadius: 700,
  /** Number of stars rendered on the night sky sphere. */
  starCount: 900,
  /** Fog start distance (metres). */
  fogNear: 130,
  /** Fog end distance (metres) — hides outer terrain edges seamlessly. */
  fogFar: 360,
  /** Half-extent (metres) of the directional shadow camera centred on the player. */
  shadowRange: 38,
  /** Square shadow map resolution (pixels). */
  shadowMapSize: 2048,
} as const;

/** Added for player: furthest |x| or |z| the player may reach, kept inside the rim hills (TERRAIN.rimStart). */
export const PLAY_LIMIT = TERRAIN.rimStart - 4;

/** Added for player: on-foot movement and ground-following tuning. (PLAYER.walkSpeed/runSpeed above are superseded by these.) */
export const MOVEMENT = {
  /** Walking speed (m/s). */
  walkSpeed: 4,
  /** Running speed with Shift (m/s). */
  runSpeed: 7,
  /** Acceleration towards the wanted velocity (m/s^2). */
  acceleration: 22,
  /** Deceleration when no key is held (m/s^2). */
  friction: 28,
  /** How quickly the avatar turns to face its movement direction (1/s). */
  turnSharpness: 14,
  /** Steepest climbable slope on foot (rise/run; 0.8 is about 39 degrees). */
  maxSlope: 0.8,
  /** How quickly the player's Y eases towards the terrain height (1/s). */
  groundSmoothing: 20,
  /** The player may never sink more than this far below the terrain surface (metres). */
  groundSlack: 0.03,
} as const;

/** Added for player: procedural bike tuning (toggle with B). */
export const BIKE = {
  /** Top speed on a road (m/s). */
  topSpeed: 10,
  /** Top-speed multiplier on open grass away from roads. */
  offRoadFactor: 0.8,
  /** Top-speed multiplier on rough ground (hills or steep slopes). */
  roughFactor: 0.55,
  /** Terrain height above which ground counts as rough (metres). */
  roughHeight: 3,
  /** Slope magnitude above which ground counts as rough (rise/run). */
  roughSlope: 0.3,
  /** Throttle acceleration (m/s^2). */
  acceleration: 6,
  /** Braking deceleration (m/s^2). */
  brake: 14,
  /** Coasting drag with no throttle (m/s^2). */
  coastDrag: 2.2,
  /** Speed lost per second when above the current top speed (m/s^2). */
  overspeedDrag: 5,
  /** Maximum reverse speed (m/s). */
  reverseSpeed: 2,
  /** Maximum front-wheel steering angle (radians) at standstill; reduced with speed. */
  maxSteer: 0.6,
  /** How quickly the steering angle follows the input (1/s); lower = more momentum. */
  steerResponse: 5,
  /** Distance between wheel axles (metres). */
  wheelBase: 1.1,
  /** Maximum roll of the bike into a turn (radians). */
  maxLean: 0.38,
  /** Wheel radius (metres), used for the wheel-spin animation. */
  wheelRadius: 0.34,
  /** Steepest climbable slope on the bike (rise/run). */
  maxSlope: 0.55,
  /** Collision radius of the bike (metres). */
  collisionRadius: 0.55,
  /** Horizontal distance from the road centreline still counted as road (asphalt + sidewalk). */
  roadWidth: ROADS.halfWidth + ROADS.sidewalkWidth,
} as const;

/** Added for player/camera: terrain-aware follow camera and pointer lock. */
export const CAMERA_RIG = {
  /** Follow distance while on the bike (metres). */
  bikeDistance: 9,
  /** Minimum height of the camera above the terrain (metres). */
  terrainClearance: 0.6,
  /** Closest the camera may be pulled in to avoid terrain (metres). */
  minDistance: 1.8,
  /** Samples along the camera boom tested against the terrain. */
  raySamples: 6,
  /** Pull-in speed (1/s) when terrain blocks the view. */
  pullInRate: 25,
  /** Release speed (1/s) when the view clears. */
  releaseRate: 4,
  /** Mouse sensitivity (radians per pixel) while pointer-locked. */
  lockedSensitivity: 0.0022,
} as const;

/** Added for ui: HUD timings and minimap size. */
export const HUD = {
  /** How long the district toast stays (seconds). */
  toastSeconds: 3.2,
  /** How long the controls hint stays fully visible (seconds). */
  hintSeconds: 10,
  /** Fade-out time of the controls hint (seconds). */
  hintFadeSeconds: 1.5,
  /** Minimap edge length in CSS pixels. */
  minimapSize: 176,
} as const;

/** Added for world/houses: size tiers, age thresholds, and language color palette. */
export const HOUSES = {
  /** Repos strictly below this total byte count render as 1-floor small houses. */
  smallMaxBytes: 40_000,
  /** Repos below this total byte count (and >= smallMaxBytes) render as 2-floor medium houses; >= renders as 3-floor large. */
  mediumMaxBytes: 400_000,
  /** Repos not pushed for more than this many days look weathered. */
  weatheredDays: 365,
  /** Repos pushed within this many days display a recently-active flag/scaffold detail. */
  activeDays: 14,
  /** Top-language roof & trim palette (hex colors). */
  languageColors: {
    JavaScript: 0xe6c23c,
    TypeScript: 0x3b82c4,
    Python: 0x4584b6,
    HTML: 0xd9623b,
    CSS: 0x4c7ec4,
    SCSS: 0xc26391,
    Java: 0xc95b42,
    Kotlin: 0x8b63d6,
    'C++': 0x4b74b8,
    C: 0x5f748c,
    'C#': 0x6f55b8,
    PHP: 0x6e78b5,
    Rust: 0xb86644,
    Go: 0x38a3b8,
    Dart: 0x3498c9,
    Swift: 0xe06943,
    Ruby: 0xb84049,
    Shell: 0x5ca365,
    PowerShell: 0x3c6da8,
    Roff: 0x9b7958,
    HLSL: 0x7a65c4,
    TeX: 0x4a8c76,
    Dockerfile: 0x3888c4,
    default: 0x7d8a96,
  } as Record<string, number>,
} as const;

/** Added for world/districts & world/houses: static prop collider limits and radii. */
export const COLLIDERS = {
  /** Maximum number of tree circle colliders registered (prefers trees near roads/pads). */
  maxTreeColliders: 300,
  /** Base trunk circle collider radius (multiplied by tree scale). */
  treeRadius: 0.38,
  /** Circle collider radius for each Arrival Gate stone pillar. */
  gatePillarRadius: 0.95,
} as const;

/** Added for world/arrival: "new resident arrives" animation timings and storage key. */
export const ARRIVAL = {
  /** Repos created within this many days count as new arrivals. */
  recentDays: 14,
  /** localStorage key recording the visitor's last visit timestamp. */
  storageKey: 'github-world:last-visit',
  /** Seconds for the moving truck to drive along the road to the lot. */
  truckDuration: 3.0,
  /** Seconds for the new house to grow from ground to full scale. */
  growDuration: 1.3,
  /** Seconds for the instanced sparkle burst. */
  sparkleDuration: 1.6,
  /** Seconds the "New resident" sign remains visible above the house. */
  signDuration: 8.0,
  /** Number of instanced sparkle particles per burst. */
  sparkleCount: 36,
} as const;
