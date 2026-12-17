import type { AllSettings } from '@server/lib/settings';

// Radarr/Sonarr no longer exist in the music-only fork (Lidarr only), so the
// old "rename *arr user tags" migration is a no-op kept so existing settings
// files that already list this migration do not re-run anything.
const migrationArrTags = async (settings: any): Promise<AllSettings> => {
  return settings;
};

export default migrationArrTags;
