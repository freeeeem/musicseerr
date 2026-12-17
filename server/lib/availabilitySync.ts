import JellyfinAPI from '@server/api/jellyfin';
import PlexAPI from '@server/api/plexapi';
import type { LidarrAlbum, LidarrArtist } from '@server/api/servarr/lidarr';
import LidarrAPI from '@server/api/servarr/lidarr';
import {
  MediaRequestStatus,
  MediaStatus,
  MediaType,
} from '@server/constants/media';
import { MediaServerType } from '@server/constants/server';
import { getRepository } from '@server/datasource';
import Media from '@server/entity/Media';
import { MediaRequest } from '@server/entity/MediaRequest';
import { User } from '@server/entity/User';
import type { LidarrSettings } from '@server/lib/settings';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import { getHostname } from '@server/utils/getHostname';
import { uniqWith } from 'lodash';

type LidarrAvailability = 'none' | 'partial' | 'available';

class AvailabilitySync {
  public running = false;
  private plexClient: PlexAPI;
  private jellyfinClient: JellyfinAPI;
  private lidarrServers: LidarrSettings[] = [];
  private enable4k = false;

  async run() {
    const settings = getSettings();
    const mediaServerType = settings.main.mediaServerType;
    this.running = true;
    this.lidarrServers = uniqWith(settings.lidarr, (a, b) => {
      return (
        a.hostname === b.hostname &&
        a.port === b.port &&
        a.baseUrl === b.baseUrl
      );
    });
    this.enable4k = this.lidarrServers.some((server) => server.is4k);

    try {
      logger.info(`Starting availability sync...`, {
        label: 'AvailabilitySync',
      });
      const pageSize = 50;

      const userRepository = getRepository(User);

      let admin = null;

      if (mediaServerType === MediaServerType.PLEX) {
        admin = await userRepository.findOne({
          select: { id: true, plexToken: true },
          where: { id: 1 },
        });
      } else if (
        mediaServerType === MediaServerType.JELLYFIN ||
        mediaServerType === MediaServerType.EMBY
      ) {
        admin = await userRepository.findOne({
          where: { id: 1 },
          select: ['id', 'jellyfinUserId', 'jellyfinDeviceId'],
          order: { id: 'ASC' },
        });
      }

      switch (mediaServerType) {
        case MediaServerType.PLEX:
          if (admin && admin.plexToken) {
            this.plexClient = new PlexAPI({ plexToken: admin.plexToken });
          } else {
            logger.error('Plex admin is not configured.');
          }
          break;
        case MediaServerType.JELLYFIN:
        case MediaServerType.EMBY:
          if (admin) {
            this.jellyfinClient = new JellyfinAPI(
              getHostname(),
              settings.jellyfin.apiKey,
              admin.jellyfinDeviceId
            );

            this.jellyfinClient.setUserId(admin.jellyfinUserId ?? '');
          } else {
            logger.error('Jellyfin admin is not configured.');
          }
          break;
      }

      for await (const media of this.loadAvailableMediaPaginated(pageSize)) {
        if (!this.running) {
          break;
        }

        await this.mediaUpdater(media, false, mediaServerType);

        if (this.enable4k) {
          await this.mediaUpdater(media, true, mediaServerType);
        }
      }
    } catch (ex) {
      logger.error('Failed to complete availability sync.', {
        errorMessage: ex.message,
        label: 'AvailabilitySync',
      });
    } finally {
      logger.info(`Availability sync complete.`, {
        label: 'AvailabilitySync',
      });
      this.running = false;
    }
  }

  public cancel() {
    this.running = false;
  }

  private async *loadAvailableMediaPaginated(pageSize: number) {
    let offset = 0;
    const mediaRepository = getRepository(Media);
    const whereOptions = [
      { status: MediaStatus.AVAILABLE },
      { status: MediaStatus.PARTIALLY_AVAILABLE },
      { status: MediaStatus.PROCESSING },
      { status: MediaStatus.DELETED },
      { status4k: MediaStatus.AVAILABLE },
      { status4k: MediaStatus.PARTIALLY_AVAILABLE },
      { status4k: MediaStatus.PROCESSING },
      { status4k: MediaStatus.DELETED },
    ];

    let mediaPage: Media[];

    do {
      yield* (mediaPage = await mediaRepository.find({
        where: whereOptions,
        skip: offset,
        take: pageSize,
      }));
      offset += pageSize;
    } while (mediaPage.length > 0);
  }

  private async mediaUpdater(
    media: Media,
    is4k: boolean,
    mediaServerType: MediaServerType
  ): Promise<void> {
    const mediaRepository = getRepository(Media);
    const statusField = is4k ? 'status4k' : 'status';
    const previousStatus = media[statusField];

    try {
      // Check if an approved request for this version is still in flight
      // to see if we need to keep the external metadata
      const requestRepository = getRepository(MediaRequest);

      const request = await requestRepository
        .createQueryBuilder('request')
        .leftJoinAndSelect('request.media', 'media')
        .where('(media.id = :id)', {
          id: media.id,
        })
        .andWhere(
          '(request.is4k = :is4k AND request.status = :requestStatus)',
          {
            requestStatus: MediaRequestStatus.APPROVED,
            is4k: is4k,
          }
        )
        .getOne();

      const isMediaProcessing = !!request;

      // Check Lidarr (artists/albums are matched by MusicBrainz MBID).
      // When found, this also records the Lidarr service ids on the media row.
      const lidarrState = await this.mediaAvailabilityInLidarr(media, is4k);

      // Check the media server (Plex/Jellyfin/Emby) by probing the stored keys
      const inMediaServer = await this.mediaExistsInMediaServer(
        media,
        is4k,
        mediaServerType
      );

      let newStatus: MediaStatus;
      if (inMediaServer || lidarrState === 'available') {
        newStatus = MediaStatus.AVAILABLE;
      } else if (lidarrState === 'partial') {
        newStatus = MediaStatus.PARTIALLY_AVAILABLE;
      } else if (isMediaProcessing) {
        newStatus = MediaStatus.PROCESSING;
      } else if (
        previousStatus === MediaStatus.AVAILABLE ||
        previousStatus === MediaStatus.PARTIALLY_AVAILABLE ||
        previousStatus === MediaStatus.PROCESSING ||
        media.mediaAddedAt
      ) {
        newStatus = MediaStatus.DELETED;
      } else {
        newStatus = previousStatus;
      }

      if (newStatus === previousStatus && lidarrState === 'none') {
        return;
      }

      media[statusField] = newStatus;

      if (newStatus === MediaStatus.DELETED && !isMediaProcessing) {
        media[is4k ? 'serviceId4k' : 'serviceId'] = null;
        media[is4k ? 'externalServiceId4k' : 'externalServiceId'] = null;
        media[is4k ? 'externalServiceSlug4k' : 'externalServiceSlug'] = null;
        if (mediaServerType === MediaServerType.PLEX) {
          media[is4k ? 'ratingKey4k' : 'ratingKey'] = null;
          media.plexRatingKeys = null;
        } else {
          media[is4k ? 'jellyfinMediaId4k' : 'jellyfinMediaId'] = null;
        }
        logger.debug(
          `The ${is4k ? '4K' : 'non-4K'} ${media.mediaType} [MBID ${media.mbid}] was not found in any Lidarr or media server instance. Status will be changed to deleted.`,
          { label: 'AvailabilitySync' }
        );
      }

      await mediaRepository.save(media);
    } catch (ex) {
      logger.debug(
        `Failure updating the ${is4k ? '4K' : 'non-4K'} ${media.mediaType} [MBID ${media.mbid}].`,
        {
          errorMessage: ex.message,
          label: 'AvailabilitySync',
        }
      );
    }
  }

  /**
   * Look up the media (artist or album) in every enabled Lidarr server by
   * MusicBrainz MBID. Returns the best availability found and, when found,
   * records the Lidarr service ids on the media row.
   */
  private async mediaAvailabilityInLidarr(
    media: Media,
    is4k: boolean
  ): Promise<LidarrAvailability> {
    let best: LidarrAvailability = 'none';

    for (const server of this.lidarrServers) {
      if (!server.syncEnabled) {
        continue;
      }

      // A 4k media row only maps to 4k Lidarr servers
      if (is4k && !server.is4k) {
        continue;
      }
      if (!is4k && this.enable4k && server.is4k) {
        continue;
      }

      const lidarr = new LidarrAPI({
        apiKey: server.apiKey,
        url: LidarrAPI.buildUrl(server, '/api/v3'),
      });

      try {
        let state: LidarrAvailability = 'none';
        let externalId: number | undefined;
        let slug: string | undefined;

        if (media.mediaType === MediaType.ARTIST) {
          const artists: LidarrArtist[] = await lidarr.getArtistByMbid(
            media.mbid
          );
          const artist = artists.find((a) => a.foreignArtistId === media.mbid);
          if (artist) {
            externalId = artist.id;
            slug = artist.titleSlug;
            const percent = artist.statistics?.percentOfTracks ?? 0;
            state =
              percent >= 100 ? 'available' : percent > 0 ? 'partial' : 'none';
          }
        } else {
          const albums: LidarrAlbum[] = await lidarr.getAlbumByMbid(media.mbid);
          const album = albums.find((a) => a.foreignAlbumId === media.mbid);
          if (album) {
            externalId = album.id;
            slug = album.titleSlug;
            const percent = album.statistics?.percentOfTracks ?? 0;
            state =
              album.hasFile || percent >= 100
                ? 'available'
                : percent > 0
                  ? 'partial'
                  : 'none';
          }
        }

        if (state !== 'none') {
          // Record which Lidarr server/entry this media maps to
          const mediaRepository = getRepository(Media);
          media[is4k ? 'serviceId4k' : 'serviceId'] = server.id;
          media[is4k ? 'externalServiceId4k' : 'externalServiceId'] =
            externalId ?? null;
          media[is4k ? 'externalServiceSlug4k' : 'externalServiceSlug'] =
            slug ?? null;
          await mediaRepository.save(media);
        }

        if (state === 'available') {
          best = 'available';
        } else if (state === 'partial' && best === 'none') {
          best = 'partial';
        }
      } catch (e) {
        logger.debug(
          `Lidarr lookup failed for MBID ${media.mbid} on server ${server.name}: ${e.message}`,
          { label: 'AvailabilitySync' }
        );
      }
    }

    return best;
  }

  private async mediaExistsInMediaServer(
    media: Media,
    is4k: boolean,
    mediaServerType: MediaServerType
  ): Promise<boolean> {
    try {
      if (mediaServerType === MediaServerType.PLEX) {
        if (!this.plexClient) {
          return false;
        }
        const ratingKeys = is4k
          ? [media.ratingKey4k, ...(media.getPlexRatingKeys?.() ?? [])]
          : [media.ratingKey, ...(media.getPlexRatingKeys?.() ?? [])];
        for (const key of ratingKeys) {
          if (!key) continue;
          try {
            await this.plexClient.getMetadata(key);
            return true;
          } catch {
            // try next key
          }
        }
        return false;
      }

      if (
        mediaServerType === MediaServerType.JELLYFIN ||
        mediaServerType === MediaServerType.EMBY
      ) {
        if (!this.jellyfinClient) {
          return false;
        }
        const jellyfinMediaId = is4k
          ? media.jellyfinMediaId4k
          : media.jellyfinMediaId;
        if (!jellyfinMediaId) {
          return false;
        }
        const item = await this.jellyfinClient.getItemData(jellyfinMediaId);
        return !!item?.Id;
      }
    } catch (e) {
      logger.debug(
        `Media server probe failed for MBID ${media.mbid}: ${e.message}`,
        { label: 'AvailabilitySync' }
      );
    }

    return false;
  }
}

const availabilitySync = new AvailabilitySync();

export default availabilitySync;
