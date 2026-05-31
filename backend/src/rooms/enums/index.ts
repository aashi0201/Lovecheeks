/**
 * Vibe Themes for Cuple Rooms.
 * Each theme defines the visual mood of a room.
 * These map to CSS custom property sets on the frontend.
 */
export enum VibeTheme {
  MIDNIGHT = 'midnight',   // Deep blue/purple dark theme
  SUNSET = 'sunset',       // Warm orange/pink gradients
  FOREST = 'forest',       // Green/earth tones
  NEON = 'neon',           // Cyberpunk neon pink/cyan
  OCEAN = 'ocean',         // Cool blue/teal
  COZY = 'cozy',           // Warm amber/brown, fireplace feel
}

export enum RoomType {
  PERMANENT = 'permanent',
  TEMPORARY = 'temporary',
}

export enum MemberRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  MEMBER = 'member',
}
