import LidarrAPI from '@server/api/servarr/lidarr';
import type {
  ServiceCommonServer,
  ServiceCommonServerWithDetails,
} from '@server/interfaces/api/serviceInterfaces';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import { Router } from 'express';

const serviceRoutes = Router();

serviceRoutes.get('/lidarr', async (req, res) => {
  const settings = getSettings();

  const filteredLidarrServers: ServiceCommonServer[] = settings.lidarr.map(
    (lidarr) => ({
      id: lidarr.id,
      name: lidarr.name,
      is4k: lidarr.is4k,
      isDefault: lidarr.isDefault,
      activeDirectory: lidarr.activeDirectory,
      activeProfileId: lidarr.activeProfileId,
      activeProfileName: lidarr.activeProfileName,
      activeMetadataProfileId: lidarr.activeMetadataProfileId,
      activeMetadataProfileName: lidarr.activeMetadataProfileName,
      activeTags: lidarr.tags ?? [],
      syncEnabled: lidarr.syncEnabled,
      preventSearch: lidarr.preventSearch,
      tagRequests: lidarr.tagRequests,
    })
  );

  return res.status(200).json(filteredLidarrServers);
});

serviceRoutes.get<{ lidarrId: string }>(
  '/lidarr/:lidarrId',
  async (req, res, next) => {
    const settings = getSettings();

    const lidarrSettings = settings.lidarr.find(
      (lidarr) => lidarr.id === Number(req.params.lidarrId)
    );

    if (!lidarrSettings) {
      return next({
        status: 404,
        message: 'Lidarr server with provided ID does not exist.',
      });
    }

    const lidarr = new LidarrAPI({
      apiKey: lidarrSettings.apiKey,
      url: LidarrAPI.buildUrl(lidarrSettings, '/api/v1'),
    });

    try {
      await lidarr.getSystemStatus();

      const profiles = await lidarr.getProfiles();
      const metadataProfiles = await lidarr.getMetadataProfiles();
      const rootFolders = await lidarr.getRootFolders();
      const tags = await lidarr.getTags();

      return res.status(200).json({
        server: {
          id: lidarrSettings.id,
          name: lidarrSettings.name,
          is4k: lidarrSettings.is4k,
          isDefault: lidarrSettings.isDefault,
          activeDirectory: lidarrSettings.activeDirectory,
          activeProfileId: lidarrSettings.activeProfileId,
          activeProfileName: lidarrSettings.activeProfileName,
          activeMetadataProfileId: lidarrSettings.activeMetadataProfileId,
          activeMetadataProfileName: lidarrSettings.activeMetadataProfileName,
          activeTags: lidarrSettings.tags,
          syncEnabled: lidarrSettings.syncEnabled,
          preventSearch: lidarrSettings.preventSearch,
          tagRequests: lidarrSettings.tagRequests,
        },
        profiles: profiles.map((profile) => ({
          id: profile.id,
          name: profile.name,
        })),
        metadataProfiles: metadataProfiles.map((profile) => ({
          id: profile.id,
          name: profile.name,
        })),
        rootFolders: rootFolders.map((folder) => ({
          id: folder.id,
          freeSpace: folder.freeSpace,
          path: folder.path,
          totalSpace: folder.totalSpace,
        })),
        tags,
      } as ServiceCommonServerWithDetails);
    } catch (e) {
      logger.error('Failed to fetch Lidarr server details', {
        label: 'API',
        message: e.message,
      });
      next({ status: 500, message: e.message });
    }
  }
);

/** Look up an artist in Lidarr by its MusicBrainz MBID. */
serviceRoutes.get<{ mbid: string }>(
  '/lidarr/lookup/:mbid',
  async (req, res, next) => {
    const settings = getSettings();
    const lidarrSettings = settings.lidarr[0];

    if (!lidarrSettings) {
      logger.error('No Lidarr server has been setup', {
        label: 'Media Request',
      });
      return next({
        status: 404,
        message: 'No Lidarr server has been setup',
      });
    }

    const lidarr = new LidarrAPI({
      apiKey: lidarrSettings.apiKey,
      url: LidarrAPI.buildUrl(lidarrSettings, '/api/v1'),
    });

    try {
      const response = await lidarr.getArtistByMbid(req.params.mbid);
      return res.status(200).json(response);
    } catch (e) {
      logger.error('Failed to fetch Lidarr artist lookup', {
        label: 'Media Request',
        message: e.message,
      });
      return next({
        status: 500,
        message: 'Something went wrong trying to fetch artist information',
      });
    }
  }
);

export default serviceRoutes;
