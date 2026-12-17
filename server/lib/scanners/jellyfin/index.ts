import type {
  JellyfinLibraryItem,
  JellyfinLibraryItemExtended,
} from '@server/api/jellyfin';
import JellyfinAPI from '@server/api/jellyfin';
import { MediaType } from '@server/constants/media';
import { MediaServerType } from '@server/constants/server';
import { getRepository } from '@server/datasource';
import { User } from '@server/entity/User';
import type {
  RunnableScanner,
  StatusBase,
} from '@server/lib/scanners/baseScanner';
import BaseScanner from '@server/lib/scanners/baseScanner';
import type { Library } from '@server/lib/settings';
import { getSettings } from '@server/lib/settings';
import { getHostname } from '@server/utils/getHostname';
import { uniqWith } from 'lodash';

interface JellyfinSyncStatus extends StatusBase {
  currentLibrary: Library;
  libraries: Library[];
}

class JellyfinScanner
  extends BaseScanner<JellyfinLibraryItem>
  implements RunnableScanner<JellyfinSyncStatus>
{
  private jfClient: JellyfinAPI;
  private libraries: Library[];
  private currentLibrary: Library;
  private isRecentOnly = false;

  constructor({ isRecentOnly }: { isRecentOnly?: boolean } = {}) {
    super('Jellyfin Sync');
    this.isRecentOnly = isRecentOnly ?? false;
  }

  /**
   * Extract the MusicBrainz MBID for a Jellyfin artist or album item.
   * Jellyfin stores them in ProviderIds as MusicBrainzArtist / MusicBrainzAlbum.
   */
  private async extractMbid(jellyfinitem: JellyfinLibraryItem): Promise<{
    mbid: string;
    mediaType: MediaType;
    metadata: JellyfinLibraryItemExtended;
  } | null> {
    const metadata = await this.jfClient.getItemData(jellyfinitem.Id);

    if (!metadata?.Id) {
      this.log('No metadata for this item. Skipping', 'debug', {
        jellyfinItemId: jellyfinitem.Id,
      });
      return null;
    }

    if (metadata.Type === 'MusicArtist') {
      const mbid = metadata.ProviderIds?.MusicBrainzArtist;
      if (mbid) {
        return { mbid, mediaType: MediaType.ARTIST, metadata };
      }
    }

    if (metadata.Type === 'MusicAlbum') {
      const mbid = metadata.ProviderIds?.MusicBrainzAlbum;
      if (mbid) {
        return { mbid, mediaType: MediaType.ALBUM, metadata };
      }
    }

    this.log('No MusicBrainz ID found for this item. Skipping', 'debug', {
      jellyfinItemId: jellyfinitem.Id,
      type: metadata.Type,
    });
    return null;
  }

  private async processItem(item: JellyfinLibraryItem): Promise<void> {
    if (item.Type !== 'MusicArtist' && item.Type !== 'MusicAlbum') {
      return;
    }

    try {
      const extracted = await this.extractMbid(item);
      if (!extracted) return;

      const { mbid, mediaType, metadata } = extracted;

      const mediaAddedAt = metadata.DateCreated
        ? new Date(metadata.DateCreated)
        : undefined;

      await this.processMedia(mbid, mediaType, {
        is4k: false,
        mediaAddedAt,
        jellyfinMediaId: metadata.Id,
        title: metadata.Name,
        hasFile: true,
      });
    } catch (e) {
      this.log(`Failed to process Jellyfin item, id: ${item.Id}`, 'error', {
        errorMessage: e.message,
        jellyfinitem: item,
      });
    }
  }

  public async run(): Promise<void> {
    const settings = getSettings();

    if (
      settings.main.mediaServerType != MediaServerType.JELLYFIN &&
      settings.main.mediaServerType != MediaServerType.EMBY
    ) {
      return;
    }

    const sessionId = this.startRun();

    try {
      const userRepository = getRepository(User);
      const admin = await userRepository.findOne({
        where: { id: 1 },
        select: ['id', 'jellyfinUserId', 'jellyfinDeviceId'],
        order: { id: 'ASC' },
      });

      if (!admin) {
        return this.log('No admin configured. Jellyfin sync skipped.', 'warn');
      }

      this.jfClient = new JellyfinAPI(
        getHostname(),
        settings.jellyfin.apiKey,
        admin.jellyfinDeviceId
      );

      this.jfClient.setUserId(admin.jellyfinUserId ?? '');

      // Music only: scan enabled music libraries
      this.libraries = settings.jellyfin.libraries.filter(
        (library) => library.enabled && library.type === 'music'
      );

      if (this.isRecentOnly) {
        for (const library of this.libraries) {
          this.currentLibrary = library;
          this.log(
            `Beginning to process recently added for library: ${library.name}`,
            'info'
          );
          const libraryItems = await this.jfClient.getRecentlyAdded(library.id);

          this.items = uniqWith(
            libraryItems.filter(
              (item) =>
                item.Type === 'MusicArtist' || item.Type === 'MusicAlbum'
            ),
            (mediaA, mediaB) => mediaA.Id === mediaB.Id
          );

          await this.loop(this.processItem.bind(this), { sessionId });
        }
      } else {
        for (const library of this.libraries) {
          this.currentLibrary = library;
          this.log(`Beginning to process library: ${library.name}`, 'info');
          this.items = await this.jfClient.getLibraryContents(library.id);
          await this.loop(this.processItem.bind(this), { sessionId });
        }
      }

      this.log(
        this.isRecentOnly
          ? 'Recently Added Scan Complete'
          : 'Full Scan Complete',
        'info'
      );
    } catch (e) {
      this.log('Sync interrupted', 'error', { errorMessage: e.message });
    } finally {
      this.endRun(sessionId);
    }
  }

  public status(): JellyfinSyncStatus {
    return {
      running: this.running,
      progress: this.progress,
      total: this.items.length,
      currentLibrary: this.currentLibrary,
      libraries: this.libraries,
    };
  }
}

export const jellyfinFullScanner = new JellyfinScanner();
export const jellyfinRecentScanner = new JellyfinScanner({
  isRecentOnly: true,
});
