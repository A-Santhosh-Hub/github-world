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
