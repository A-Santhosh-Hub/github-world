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
