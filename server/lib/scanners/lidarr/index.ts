import type { LidarrAlbum, LidarrArtist } from '@server/api/servarr/lidarr';
import LidarrAPI from '@server/api/servarr/lidarr';
import { MediaType } from '@server/constants/media';
import type {
  RunnableScanner,
  StatusBase,
} from '@server/lib/scanners/baseScanner';
import BaseScanner from '@server/lib/scanners/baseScanner';
import type { LidarrSettings } from '@server/lib/settings';
import { getSettings } from '@server/lib/settings';
import { uniqWith } from 'lodash';

type SyncStatus = StatusBase & {
  currentServer: LidarrSettings;
  servers: LidarrSettings[];
};

/**
 * Scans every enabled Lidarr server and matches artists/albums to Media rows
 * via their MusicBrainz MBID (`foreignArtistId` / `foreignAlbumId`).
 */
class LidarrScanner
  extends BaseScanner<LidarrArtist>
  implements RunnableScanner<SyncStatus>
{
  private servers: LidarrSettings[];
  private currentServer: LidarrSettings;
  private lidarrApi: LidarrAPI;

  constructor() {
    super('Lidarr Scan', { bundleSize: 50 });
  }

  public status(): SyncStatus {
    return {
      running: this.running,
      progress: this.progress,
      total: this.items.length,
      currentServer: this.currentServer,
      servers: this.servers,
    };
  }

  public async run(): Promise<void> {
    const settings = getSettings();
    const sessionId = this.startRun();

    try {
      this.servers = uniqWith(settings.lidarr, (lidarrA, lidarrB) => {
        return (
          lidarrA.hostname === lidarrB.hostname &&
          lidarrA.port === lidarrB.port &&
          lidarrA.baseUrl === lidarrB.baseUrl
        );
      });

      for (const server of this.servers) {
        this.currentServer = server;
        if (server.syncEnabled) {
          this.log(
            `Beginning to process Lidarr server: ${server.name}`,
            'info'
          );

          this.lidarrApi = new LidarrAPI({
            apiKey: server.apiKey,
            url: LidarrAPI.buildUrl(server, '/api/v3'),
          });

          this.items = await this.lidarrApi.getArtists();

          await this.loop(this.processLidarrArtist.bind(this), { sessionId });
        } else {
          this.log(`Sync not enabled. Skipping Lidarr server: ${server.name}`);
        }
      }

      this.log('Lidarr scan complete', 'info');
    } catch (e) {
      this.log('Scan interrupted', 'error', { errorMessage: e.message });
    } finally {
      this.endRun(sessionId);
    }
  }

  private async processLidarrArtist(artist: LidarrArtist): Promise<void> {
    const server = this.currentServer;
    const mbid = artist.foreignArtistId;

    if (!mbid) {
      return;
    }

    const is4k = this.enable4k && server.is4k;
    const percentOfTracks = artist.statistics?.percentOfTracks ?? 0;
    const hasFile = percentOfTracks > 0;

    await this.processMedia(mbid, MediaType.ARTIST, {
      is4k,
      serviceId: server.id,
      externalServiceId: artist.id,
      externalServiceSlug: artist.titleSlug,
      processing: artist.monitored && !hasFile,
      hasFile,
      title: artist.artistName,
    });

    const albums =
      artist.albums ?? (await this.lidarrApi.getArtistAlbums(artist.id));

    await Promise.all(
      albums.map((album) => this.processLidarrAlbum(album, server, is4k))
    );
  }

  private async processLidarrAlbum(
    album: LidarrAlbum,
    server: LidarrSettings,
    is4k: boolean
  ): Promise<void> {
    const mbid = album.foreignAlbumId;

    if (!mbid) {
      return;
    }

    const hasFile =
      album.hasFile ?? (album.statistics?.percentOfTracks ?? 0) > 0;

    await this.processMedia(mbid, MediaType.ALBUM, {
      is4k,
      serviceId: server.id,
      externalServiceId: album.id,
      externalServiceSlug: album.titleSlug,
      processing: album.monitored && !hasFile,
      hasFile,
      title: album.title,
    });
  }
}

export const lidarrScanner = new LidarrScanner();

export default lidarrScanner;
