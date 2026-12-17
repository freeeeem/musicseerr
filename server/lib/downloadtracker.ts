import LidarrAPI from '@server/api/servarr/lidarr';
import { MediaType } from '@server/constants/media';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import { uniqWith } from 'lodash';

export interface DownloadingItem {
  mediaType: MediaType;
  externalId: number;
  size: number;
  sizeLeft: number;
  status: string;
  timeLeft: string;
  estimatedCompletionTime: Date;
  title: string;
  downloadId: string;
}

class DownloadTracker {
  private lidarrServers: Record<number, DownloadingItem[]> = {};

  /**
   * Queue items for a Lidarr artist (matched by Lidarr artistId).
   */
  public getArtistProgress(
    serverId: number,
    artistId: number
  ): DownloadingItem[] {
    if (!this.lidarrServers[serverId]) {
      return [];
    }

    return this.lidarrServers[serverId].filter(
      (item) =>
        item.mediaType === MediaType.ARTIST && item.externalId === artistId
    );
  }

  /**
   * Queue items for a Lidarr album (matched by Lidarr albumId).
   */
  public getAlbumProgress(
    serverId: number,
    albumId: number
  ): DownloadingItem[] {
    if (!this.lidarrServers[serverId]) {
      return [];
    }

    return this.lidarrServers[serverId].filter(
      (item) =>
        item.mediaType === MediaType.ALBUM && item.externalId === albumId
    );
  }

  public async resetDownloadTracker() {
    this.lidarrServers = {};
  }

  public updateDownloads() {
    this.updateLidarrDownloads();
  }

  private async updateLidarrDownloads() {
    const settings = getSettings();

    // Remove duplicate servers
    const filteredServers = uniqWith(settings.lidarr, (lidarrA, lidarrB) => {
      return (
        lidarrA.hostname === lidarrB.hostname &&
        lidarrA.port === lidarrB.port &&
        lidarrA.baseUrl === lidarrB.baseUrl
      );
    });

    // Load downloads from Lidarr servers
    Promise.all(
      filteredServers.map(async (server) => {
        if (server.syncEnabled) {
          const lidarr = new LidarrAPI({
            apiKey: server.apiKey,
            url: LidarrAPI.buildUrl(server, '/api/v1'),
          });

          try {
            await lidarr.refreshMonitoredDownloads();
            const queueItems = await lidarr.getQueue();

            this.lidarrServers[server.id] = queueItems
              .filter((item) => item.artistId != null)
              .map((item) => {
                const isAlbum = item.albumId != null;
                return {
                  externalId: isAlbum ? item.albumId! : item.artistId!,
                  estimatedCompletionTime: new Date(
                    item.estimatedCompletionTime
                  ),
                  mediaType: isAlbum ? MediaType.ALBUM : MediaType.ARTIST,
                  size: item.size,
                  sizeLeft: item.sizeleft,
                  status: item.status,
                  timeLeft: item.timeleft,
                  title: item.title,
                  downloadId: item.downloadId,
                };
              });

            if (queueItems.length > 0) {
              logger.debug(
                `Found ${queueItems.length} item(s) in progress on Lidarr server: ${server.name}`,
                { label: 'Download Tracker' }
              );
            }
          } catch {
            logger.error(
              `Unable to get queue from Lidarr server: ${server.name}`,
              {
                label: 'Download Tracker',
              }
            );
          }

          // Duplicate this data to matching servers
          const matchingServers = settings.lidarr.filter(
            (ls) =>
              ls.hostname === server.hostname &&
              ls.port === server.port &&
              ls.baseUrl === server.baseUrl &&
              ls.id !== server.id
          );

          if (matchingServers.length > 0) {
            logger.debug(
              `Matching download data to ${matchingServers.length} other Lidarr server(s)`,
              { label: 'Download Tracker' }
            );
          }

          matchingServers.forEach((ms) => {
            if (ms.syncEnabled) {
              this.lidarrServers[ms.id] = this.lidarrServers[server.id];
            }
          });
        }
      })
    );
  }
}

const downloadTracker = new DownloadTracker();

export default downloadTracker;
