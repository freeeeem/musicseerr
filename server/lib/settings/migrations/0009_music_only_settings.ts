import type { AllSettings } from '@server/lib/settings';

// Music-only fork: strip movie/TV-era settings keys (radarr/sonarr servers,
// metadata provider selection, region/language settings, movie/tv quotas)
// and collapse the default quotas into the single "music" quota.
const migrationMusicOnlySettings = async (
  settings: any
): Promise<AllSettings> => {
  if (settings.radarr) {
    delete settings.radarr;
  }
  if (settings.sonarr) {
    delete settings.sonarr;
  }
  if (settings.metadataSettings) {
    delete settings.metadataSettings;
  }

  if (settings.main) {
    delete settings.main.discoverRegion;
    delete settings.main.streamingRegion;
    delete settings.main.originalLanguage;
    delete settings.main.blocklistRegion;
    delete settings.main.blocklistLanguage;
    delete settings.main.partialRequestsEnabled;
    delete settings.main.enableSpecialEpisodes;
    delete settings.main.youtubeUrl;
    delete settings.main.movie4kEnabled;
    delete settings.main.series4kEnabled;

    if (settings.main.defaultQuotas) {
      const quotas = settings.main.defaultQuotas;
      if (!quotas.music) {
        quotas.music = quotas.movie ??
          quotas.tv ?? { quotaLimit: undefined, quotaDays: undefined };
      }
      delete quotas.movie;
      delete quotas.tv;
    }
  }

  if (settings.jobs) {
    delete settings.jobs['radarr-scan'];
    delete settings.jobs['sonarr-scan'];
  }

  return settings;
};

export default migrationMusicOnlySettings;
