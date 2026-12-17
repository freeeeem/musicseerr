import MusicBrainzAPI from '@server/api/musicbrainz';
import type { LidarrMonitorOption } from '@server/api/servarr/lidarr';
import LidarrAPI from '@server/api/servarr/lidarr';
import {
  MediaRequestStatus,
  MediaStatus,
  MediaType,
} from '@server/constants/media';
import { getRepository } from '@server/datasource';
import Media from '@server/entity/Media';
import { MediaRequest } from '@server/entity/MediaRequest';
import notificationManager, { Notification } from '@server/lib/notifications';
import type { LidarrSettings } from '@server/lib/settings';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import { withNestedTransaction } from '@server/utils/nestedTransaction';
import { isEqual, truncate } from 'lodash';
import type {
  EntityManager,
  EntitySubscriberInterface,
  InsertEvent,
  RemoveEvent,
  UpdateEvent,
} from 'typeorm';
import { EventSubscriber } from 'typeorm';

const sanitizeDisplayName = (displayName: string): string => {
  return displayName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/gi, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
};

// Map the LidarrSettings.monitorNewItems value onto a Lidarr monitor option
const mapMonitorOption = (
  monitorNewItems: LidarrSettings['monitorNewItems']
): LidarrMonitorOption => {
  switch (monitorNewItems) {
    case 'all':
      return 'all';
    case 'none':
      return 'none';
    case 'new':
    default:
      return 'future';
  }
};

@EventSubscriber()
export class MediaRequestSubscriber implements EntitySubscriberInterface<MediaRequest> {
  private async notifyAvailableMedia(
    entity: MediaRequest,
    event?: UpdateEvent<MediaRequest>
  ) {
    // Get fresh media state using event manager
    let latestMedia: Media | null = null;
    if (event?.manager) {
      latestMedia = await event.manager.findOne(Media, {
        where: { id: entity.media.id },
      });
    }
    if (!latestMedia) {
      const mediaRepository = getRepository(Media);
      latestMedia = await mediaRepository.findOne({
        where: { id: entity.media.id },
      });
    }

    // Check availability using fresh media state
    if (
      !latestMedia ||
      latestMedia[entity.is4k ? 'status4k' : 'status'] !== MediaStatus.AVAILABLE
    ) {
      return;
    }

    const musicbrainz = new MusicBrainzAPI();

    try {
      if (entity.media.mediaType === MediaType.ARTIST) {
        const artist = await musicbrainz.getArtist(entity.media.mbid);

        notificationManager.sendNotification(Notification.MEDIA_AVAILABLE, {
          event: `${entity.is4k ? '4K ' : ''}Artist Request Now Available`,
          notifyAdmin: false,
          notifySystem: true,
          notifyUser: entity.requestedBy,
          subject: artist.name,
          message: truncate(artist.disambiguation ?? '', {
            length: 500,
            separator: /\s/,
            omission: '…',
          }),
          media: latestMedia,
          request: entity,
        });
      } else {
        const releaseGroup = await musicbrainz.getReleaseGroup(
          entity.media.mbid
        );
        const artistName =
          releaseGroup['artist-credit']?.map((c) => c.name).join('') ??
          'Unknown Artist';

        notificationManager.sendNotification(Notification.MEDIA_AVAILABLE, {
          event: `${entity.is4k ? '4K ' : ''}Album Request Now Available`,
          notifyAdmin: false,
          notifySystem: true,
          notifyUser: entity.requestedBy,
          subject: `${artistName} - ${releaseGroup.title}${
            releaseGroup['first-release-date']
              ? ` (${releaseGroup['first-release-date'].slice(0, 4)})`
              : ''
          }`,
          message: truncate(releaseGroup.disambiguation ?? '', {
            length: 500,
            separator: /\s/,
            omission: '…',
          }),
          media: latestMedia,
          image: MusicBrainzAPI.getReleaseGroupCoverUrl(entity.media.mbid, 500),
          request: entity,
        });
      }
    } catch (e) {
      logger.error('Something went wrong sending media notification(s)', {
        label: 'Notifications',
        errorMessage: e.message,
        mediaId: entity.id,
      });
    }
  }

  // Only a stale explicit serverId fails; no default with no override is a supported setup.
  private async handleUnresolvedServer(
    entity: MediaRequest,
    manager: EntityManager
  ): Promise<boolean> {
    const tier = entity.is4k ? '4K ' : '';
    const hasExplicitServer = entity.serverId !== null && entity.serverId >= 0;

    if (!hasExplicitServer) {
      const servers = getSettings().lidarr;
      logger.warn(
        servers.length === 0
          ? 'No Lidarr server configured, skipping request processing'
          : `There is no default ${tier}Lidarr server configured. Did you set any of your ${tier}Lidarr servers as default?`,
        {
          label: 'Media Request',
          requestId: entity.id,
          mediaId: entity.media.id,
        }
      );
      return false;
    }

    const media = await manager.getRepository(Media).findOne({
      where: { id: entity.media.id },
    });
    if (!media) {
      return false;
    }

    const statusKey = entity.is4k ? 'status4k' : 'status';
    const isAvailable = media[statusKey] === MediaStatus.AVAILABLE;

    if (isAvailable) {
      logger.warn('Media already exists, marking request as COMPLETED', {
        label: 'Media Request',
        requestId: entity.id,
        mediaId: entity.media.id,
      });

      entity.status = MediaRequestStatus.COMPLETED;
      await manager.getRepository(MediaRequest).save(entity);
      return true;
    }

    logger.warn(
      `The ${tier}Lidarr server for this request no longer exists, marking status as FAILED`,
      {
        label: 'Media Request',
        requestId: entity.id,
        mediaId: entity.media.id,
        serverId: entity.serverId,
        is4k: entity.is4k,
      }
    );

    if (entity.status !== MediaRequestStatus.FAILED) {
      entity.status = MediaRequestStatus.FAILED;
      await manager.getRepository(MediaRequest).save(entity);
      MediaRequest.sendNotification(entity, media, Notification.MEDIA_FAILED);
    }
    return false;
  }

  private async resolveLidarrServer(entity: MediaRequest): Promise<{
    lidarrSettings: LidarrSettings;
    useRequestOverrides: boolean;
  } | null> {
    const settings = getSettings();
    if (settings.lidarr.length === 0) {
      return null;
    }

    let lidarrSettings = settings.lidarr.find(
      (lidarr) => lidarr.isDefault && lidarr.is4k === entity.is4k
    );
    let useRequestOverrides = true;

    if (
      entity.serverId !== null &&
      entity.serverId >= 0 &&
      lidarrSettings?.id !== entity.serverId
    ) {
      const overrideServer = settings.lidarr.find(
        (lidarr) => lidarr.id === entity.serverId && lidarr.is4k === entity.is4k
      );

      if (overrideServer) {
        lidarrSettings = overrideServer;
        logger.info(`Request has an override server: ${lidarrSettings.name}`, {
          label: 'Media Request',
          requestId: entity.id,
          mediaId: entity.media.id,
        });
      } else {
        useRequestOverrides = false;
        logger.warn(
          `Request server ID ${entity.serverId} is not a configured ${
            entity.is4k ? '4K' : 'non-4K'
          } Lidarr server, falling back to the default server`,
          {
            label: 'Media Request',
            requestId: entity.id,
            mediaId: entity.media.id,
          }
        );
      }
    }

    if (!lidarrSettings) {
      return null;
    }

    return { lidarrSettings, useRequestOverrides };
  }

  private async getRequestTags(
    lidarr: LidarrAPI,
    lidarrSettings: LidarrSettings,
    entity: MediaRequest,
    tags: number[]
  ): Promise<number[]> {
    if (!lidarrSettings.tagRequests) {
      return tags;
    }

    const lidarrTags = await lidarr.getTags();
    // old tags had space around the hyphen
    let userTag = lidarrTags.find((v) =>
      v.label.startsWith(entity.requestedBy.id + ' - ')
    );
    // new tags do not have spaces around the hyphen, since spaces are not allowed anymore
    if (!userTag) {
      userTag = lidarrTags.find((v) =>
        v.label.startsWith(entity.requestedBy.id + '-')
      );
    }
    if (!userTag) {
      logger.info(`Requester has no active tag. Creating new`, {
        label: 'Media Request',
        requestId: entity.id,
        mediaId: entity.media.id,
        userId: entity.requestedBy.id,
        newTag:
          entity.requestedBy.id +
          '-' +
          sanitizeDisplayName(entity.requestedBy.displayName),
      });
      userTag = await lidarr.createTag({
        label:
          entity.requestedBy.id +
          '-' +
          sanitizeDisplayName(entity.requestedBy.displayName),
      });
    }
    if (userTag.id) {
      if (!tags.find((v) => v === userTag?.id)) {
        tags.push(userTag.id);
      }
    } else {
      logger.warn(`Requester has no tag and failed to add one`, {
        label: 'Media Request',
        requestId: entity.id,
        mediaId: entity.media.id,
        userId: entity.requestedBy.id,
        lidarrServer: lidarrSettings.hostname + ':' + lidarrSettings.port,
      });
    }

    return tags;
  }

  /**
   * Ensure the artist behind an album request exists in Lidarr and return its
   * Lidarr artist id. Adds the artist unmonitored-with-no-albums when missing.
   */
  private async ensureArtistInLidarr(
    lidarr: LidarrAPI,
    lidarrSettings: LidarrSettings,
    artistMbid: string,
    artistName: string,
    options: {
      qualityProfileId: number;
      metadataProfileId: number;
      rootFolderPath: string;
      tags: number[];
    }
  ): Promise<number> {
    const existing = await lidarr.getArtistByMbid(artistMbid);
    const found = existing.find((a) => a.foreignArtistId === artistMbid);

    if (found) {
      return found.id;
    }

    const added = await lidarr.addArtist({
      artistName,
      foreignArtistId: artistMbid,
      qualityProfileId: options.qualityProfileId,
      metadataProfileId: options.metadataProfileId,
      rootFolderPath: options.rootFolderPath,
      monitored: false,
      tags: options.tags,
      monitor: 'none',
      searchNow: false,
    });

    return added.id;
  }

  public async sendToLidarr(
    entity: MediaRequest,
    manager: EntityManager
  ): Promise<boolean> {
    if (
      entity.status === MediaRequestStatus.APPROVED &&
      (entity.type === MediaType.ARTIST || entity.type === MediaType.ALBUM)
    ) {
      try {
        const mediaRepository = manager.getRepository(Media);
        const resolved = await this.resolveLidarrServer(entity);

        if (!resolved) {
          return await this.handleUnresolvedServer(entity, manager);
        }

        const { lidarrSettings, useRequestOverrides } = resolved;

        let rootFolder = lidarrSettings.activeDirectory;
        let qualityProfile = lidarrSettings.activeProfileId;
        const metadataProfile =
          lidarrSettings.activeMetadataProfileId ??
          lidarrSettings.activeProfileId;
        let tags = lidarrSettings.tags ? [...lidarrSettings.tags] : [];

        if (
          useRequestOverrides &&
          entity.rootFolder &&
          entity.rootFolder !== '' &&
          entity.rootFolder !== lidarrSettings.activeDirectory
        ) {
          rootFolder = entity.rootFolder;
          logger.info(`Request has an override root folder: ${rootFolder}`, {
            label: 'Media Request',
            requestId: entity.id,
            mediaId: entity.media.id,
          });
        }

        if (
          useRequestOverrides &&
          entity.profileId &&
          entity.profileId !== lidarrSettings.activeProfileId
        ) {
          qualityProfile = entity.profileId;
          logger.info(
            `Request has an override quality profile ID: ${qualityProfile}`,
            {
              label: 'Media Request',
              requestId: entity.id,
              mediaId: entity.media.id,
            }
          );
        }

        if (
          useRequestOverrides &&
          entity.tags &&
          !isEqual(entity.tags, lidarrSettings.tags)
        ) {
          tags = entity.tags;
          logger.info(`Request has override tags`, {
            label: 'Media Request',
            requestId: entity.id,
            mediaId: entity.media.id,
            tagIds: tags,
          });
        }

        const media = await mediaRepository.findOne({
          where: { id: entity.media.id },
        });

        if (!media) {
          logger.error('Media data not found', {
            label: 'Media Request',
            requestId: entity.id,
            mediaId: entity.media.id,
          });
          return false;
        }

        if (
          media[entity.is4k ? 'status4k' : 'status'] === MediaStatus.AVAILABLE
        ) {
          logger.warn('Media already exists, marking request as COMPLETED', {
            label: 'Media Request',
            requestId: entity.id,
            mediaId: entity.media.id,
          });

          const requestRepository = manager.getRepository(MediaRequest);
          entity.status = MediaRequestStatus.COMPLETED;
          await requestRepository.save(entity);
          return true;
        }

        const musicbrainz = new MusicBrainzAPI();
        const lidarr = new LidarrAPI({
          apiKey: lidarrSettings.apiKey,
          url: LidarrAPI.buildUrl(lidarrSettings, '/api/v1'),
        });

        tags = await this.getRequestTags(lidarr, lidarrSettings, entity, tags);

        const searchNow = !lidarrSettings.preventSearch;

        // Run the Lidarr call asynchronously so we don't wait for it on the UI side
        const lidarrPromise =
          entity.type === MediaType.ARTIST
            ? this.addArtistToLidarr(
                lidarr,
                lidarrSettings,
                musicbrainz,
                media,
                {
                  qualityProfileId: qualityProfile,
                  metadataProfileId: metadataProfile,
                  rootFolderPath: rootFolder,
                  tags,
                  searchNow,
                }
              )
            : this.monitorAlbumInLidarr(
                lidarr,
                lidarrSettings,
                musicbrainz,
                media,
                {
                  qualityProfileId: qualityProfile,
                  metadataProfileId: metadataProfile,
                  rootFolderPath: rootFolder,
                  tags,
                  searchNow,
                }
              );

        lidarrPromise
          .then(async ({ externalServiceId, externalServiceSlug }) => {
            // Needs its own repository as this runs detached from the request transaction
            const mediaRepository = getRepository(Media);
            // We grab media again here to make sure we have the latest version of it
            const media = await mediaRepository.findOne({
              where: { id: entity.media.id },
            });

            if (!media) {
              throw new Error('Media data not found');
            }

            media[entity.is4k ? 'externalServiceId4k' : 'externalServiceId'] =
              externalServiceId;
            media[
              entity.is4k ? 'externalServiceSlug4k' : 'externalServiceSlug'
            ] = externalServiceSlug;
            media[entity.is4k ? 'serviceId4k' : 'serviceId'] =
              lidarrSettings?.id;
            await mediaRepository.save(media);
          })
          .catch(async () => {
            try {
              const requestRepository = getRepository(MediaRequest);

              if (entity.status !== MediaRequestStatus.FAILED) {
                entity.status = MediaRequestStatus.FAILED;
                await requestRepository.save(entity);
              }
            } catch (saveError) {
              logger.error('Failed to mark request as FAILED', {
                label: 'Media Request',
                requestId: entity.id,
                errorMessage:
                  saveError instanceof Error
                    ? saveError.message
                    : String(saveError),
              });
            }

            const failedMedia = await getRepository(Media).findOne({
              where: { id: entity.media.id },
            });

            logger.warn(
              'Something went wrong sending music request to Lidarr, marking status as FAILED',
              {
                label: 'Media Request',
                requestId: entity.id,
                mediaId: entity.media.id,
                mbid: entity.media.mbid,
              }
            );

            if (failedMedia) {
              MediaRequest.sendNotification(
                entity,
                failedMedia,
                Notification.MEDIA_FAILED
              );
            }
          });

        logger.info('Sent request to Lidarr', {
          label: 'Media Request',
          requestId: entity.id,
          mediaId: entity.media.id,
          mbid: media.mbid,
        });
      } catch (e) {
        const requestRepository = manager.getRepository(MediaRequest);
        const mediaRepository = manager.getRepository(Media);
        const media = await mediaRepository.findOne({
          where: { id: entity.media.id },
        });

        if (media) {
          entity.status = MediaRequestStatus.FAILED;
          await requestRepository.save(entity);

          logger.warn(
            'Failed to send music request to Lidarr due to connection or configuration error, marking status as FAILED',
            {
              label: 'Media Request',
              requestId: entity.id,
              mediaId: entity.media.id,
              errorMessage: e.message,
            }
          );

          MediaRequest.sendNotification(
            entity,
            media,
            Notification.MEDIA_FAILED
          );
        }
      }
    }
    return false;
  }

  private async addArtistToLidarr(
    lidarr: LidarrAPI,
    lidarrSettings: LidarrSettings,
    musicbrainz: MusicBrainzAPI,
    media: Media,
    options: {
      qualityProfileId: number;
      metadataProfileId: number;
      rootFolderPath: string;
      tags: number[];
      searchNow: boolean;
    }
  ): Promise<{ externalServiceId: number; externalServiceSlug?: string }> {
    const artist = await musicbrainz.getArtist(media.mbid);

    const existing = await lidarr.getArtistByMbid(media.mbid);
    const found = existing.find((a) => a.foreignArtistId === media.mbid);

    if (found) {
      // Artist already in Lidarr: refresh metadata and (optionally) search
      await lidarr.refreshArtist(found.id);
      if (options.searchNow) {
        await lidarr.artistSearch(found.id);
      }
      return {
        externalServiceId: found.id,
        externalServiceSlug: found.titleSlug,
      };
    }

    const added = await lidarr.addArtist({
      artistName: artist.name,
      foreignArtistId: media.mbid,
      qualityProfileId: options.qualityProfileId,
      metadataProfileId: options.metadataProfileId,
      rootFolderPath: options.rootFolderPath,
      monitored: true,
      tags: options.tags,
      monitor: mapMonitorOption(lidarrSettings.monitorNewItems),
      searchNow: options.searchNow,
    });

    return {
      externalServiceId: added.id,
      externalServiceSlug: added.titleSlug,
    };
  }

  private async monitorAlbumInLidarr(
    lidarr: LidarrAPI,
    lidarrSettings: LidarrSettings,
    musicbrainz: MusicBrainzAPI,
    media: Media,
    options: {
      qualityProfileId: number;
      metadataProfileId: number;
      rootFolderPath: string;
      tags: number[];
      searchNow: boolean;
    }
  ): Promise<{ externalServiceId: number; externalServiceSlug?: string }> {
    // Resolve the artist behind this release group (album)
    const releaseGroup = await musicbrainz.getReleaseGroup(media.mbid);
    const artistCredit = releaseGroup['artist-credit'] ?? [];
    const artistMbid = artistCredit[0]?.artist?.id;
    const artistName =
      artistCredit.map((c) => c.name).join('') || 'Unknown Artist';

    if (!artistMbid) {
      throw new Error(
        `Release group ${media.mbid} has no artist credit on MusicBrainz`
      );
    }

    // Make sure the artist exists in Lidarr (unmonitored, no albums)
    await this.ensureArtistInLidarr(
      lidarr,
      lidarrSettings,
      artistMbid,
      artistName,
      options
    );

    // Look up the album in Lidarr by its release-group MBID
    const albums = await lidarr.getAlbumByMbid(media.mbid);
    const album = albums.find((a) => a.foreignAlbumId === media.mbid);

    if (!album) {
      throw new Error(`Album ${media.mbid} not found in Lidarr`);
    }

    await lidarr.monitorAlbums({ albumIds: [album.id], monitored: true });

    if (options.searchNow) {
      await lidarr.albumSearch([album.id]);
    }

    return {
      externalServiceId: album.id,
      externalServiceSlug: album.titleSlug,
    };
  }

  public async updateParentStatus(
    manager: EntityManager,
    entity: MediaRequest
  ): Promise<void> {
    const mediaRepository = manager.getRepository(Media);
    const media = await mediaRepository.findOne({
      where: { id: entity.media.id },
    });
    if (!media) {
      logger.error('Media data not found', {
        label: 'Media Request',
        requestId: entity.id,
        mediaId: entity.media.id,
      });
      return;
    }

    const statusKey = entity.is4k ? 'status4k' : 'status';
    const requestRepository = manager.getRepository(MediaRequest);

    if (
      entity.status === MediaRequestStatus.APPROVED &&
      // Do not update the status if the item is already partially available or available
      media[statusKey] !== MediaStatus.AVAILABLE &&
      media[statusKey] !== MediaStatus.PARTIALLY_AVAILABLE &&
      media[statusKey] !== MediaStatus.PROCESSING
    ) {
      media[statusKey] = MediaStatus.PROCESSING;
      await mediaRepository.save(media);
    }

    if (
      entity.status === MediaRequestStatus.DECLINED &&
      media[statusKey] !== MediaStatus.DELETED
    ) {
      // Only reset to UNKNOWN when no other request is still active for this
      // media (pending or approved), so we don't clobber a sibling request
      const otherActive = await requestRepository
        .createQueryBuilder('request')
        .where('request.mediaId = :mediaId', { mediaId: media.id })
        .andWhere('request.id != :requestId', { requestId: entity.id })
        .andWhere('request.is4k = :is4k', { is4k: entity.is4k })
        .andWhere('request.status NOT IN (:...statuses)', {
          statuses: [MediaRequestStatus.DECLINED, MediaRequestStatus.COMPLETED],
        })
        .getCount();

      if (otherActive === 0) {
        // Re-fetch media without requests to avoid cascade issues
        const freshMedia = await mediaRepository.findOne({
          where: { id: media.id },
        });
        if (freshMedia) {
          freshMedia[statusKey] = MediaStatus.UNKNOWN;
          await mediaRepository.save(freshMedia);
        }
      }
    }
  }

  public async handleRemoveParentUpdate(
    manager: EntityManager,
    entity: MediaRequest
  ): Promise<void> {
    const fullMedia = await manager.findOneOrFail(Media, {
      where: { id: entity.media.id },
      relations: { requests: true },
    });

    const hasActive = fullMedia.requests.some(
      (request) =>
        !request.is4k &&
        request.status !== MediaRequestStatus.COMPLETED &&
        request.status !== MediaRequestStatus.DECLINED
    );
    const hasActive4k = fullMedia.requests.some(
      (request) =>
        request.is4k &&
        request.status !== MediaRequestStatus.COMPLETED &&
        request.status !== MediaRequestStatus.DECLINED
    );

    const needsStatusUpdate =
      !hasActive &&
      fullMedia.status !== MediaStatus.AVAILABLE &&
      fullMedia.status !== MediaStatus.PARTIALLY_AVAILABLE;

    const needs4kStatusUpdate =
      !hasActive4k &&
      fullMedia.status4k !== MediaStatus.AVAILABLE &&
      fullMedia.status4k !== MediaStatus.PARTIALLY_AVAILABLE;

    if (needsStatusUpdate || needs4kStatusUpdate) {
      // Re-fetch WITHOUT requests to avoid cascade issues on save
      const cleanMedia = await manager.findOneOrFail(Media, {
        where: { id: entity.media.id },
      });

      if (needsStatusUpdate) {
        const hadCompleted = fullMedia.requests.some(
          (r) => !r.is4k && r.status === MediaRequestStatus.COMPLETED
        );
        cleanMedia.status = hadCompleted
          ? MediaStatus.DELETED
          : MediaStatus.UNKNOWN;
      }

      if (needs4kStatusUpdate) {
        const hadCompleted4k = fullMedia.requests.some(
          (r) => r.is4k && r.status === MediaRequestStatus.COMPLETED
        );
        cleanMedia.status4k = hadCompleted4k
          ? MediaStatus.DELETED
          : MediaStatus.UNKNOWN;
      }

      await manager.save(cleanMedia);
    }
  }

  public async afterUpdate(event: UpdateEvent<MediaRequest>): Promise<void> {
    if (!event.entity) {
      return;
    }

    let alreadyNotified = false;
    try {
      alreadyNotified = await this.sendToLidarr(
        event.entity as MediaRequest,
        event.manager
      );
    } catch (e) {
      logger.error('Error while sending to Lidarr in afterUpdate subscriber', {
        label: 'Media Request',
        requestId: (event.entity as MediaRequest).id,
        errorMessage: e instanceof Error ? e.message : String(e),
      });
    }

    try {
      await withNestedTransaction(event.manager, async (manager) => {
        await this.updateParentStatus(manager, event.entity as MediaRequest);
      });

      if (
        !alreadyNotified &&
        event.entity.status === MediaRequestStatus.COMPLETED
      ) {
        await this.notifyAvailableMedia(event.entity as MediaRequest, event);
      }
    } catch (e) {
      logger.error(
        'Error while updating parent status in afterUpdate subscriber',
        {
          label: 'Media Request',
          requestId: (event.entity as MediaRequest).id,
          errorMessage: e instanceof Error ? e.message : String(e),
        }
      );
    }
  }

  public async afterInsert(event: InsertEvent<MediaRequest>): Promise<void> {
    if (!event.entity) {
      return;
    }

    try {
      await this.sendToLidarr(event.entity as MediaRequest, event.manager);
    } catch (e) {
      logger.error('Error while sending to Lidarr in afterInsert subscriber', {
        label: 'Media Request',
        requestId: (event.entity as MediaRequest).id,
        errorMessage: e instanceof Error ? e.message : String(e),
      });
    }

    try {
      await withNestedTransaction(event.manager, async (manager) => {
        await this.updateParentStatus(manager, event.entity as MediaRequest);
      });
    } catch (e) {
      logger.error(
        'Error while updating parent status in afterInsert subscriber',
        {
          label: 'Media Request',
          requestId: (event.entity as MediaRequest).id,
          errorMessage: e instanceof Error ? e.message : String(e),
        }
      );
    }
  }

  public async afterRemove(event: RemoveEvent<MediaRequest>): Promise<void> {
    if (!event.entity) {
      return;
    }

    await this.handleRemoveParentUpdate(
      event.manager as EntityManager,
      event.entity as MediaRequest
    );
  }

  public listenTo(): typeof MediaRequest {
    return MediaRequest;
  }
}
