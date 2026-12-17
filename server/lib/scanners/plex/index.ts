import MusicBrainzAPI from '@server/api/musicbrainz';
import type { PlexLibraryItem, PlexMetadata } from '@server/api/plexapi';
import PlexAPI from '@server/api/plexapi';
import { MediaType } from '@server/constants/media';
import { getRepository } from '@server/datasource';
import { User } from '@server/entity/User';
import type {
  RunnableScanner,
  StatusBase,
} from '@server/lib/scanners/baseScanner';
import BaseScanner from '@server/lib/scanners/baseScanner';
import type { Library } from '@server/lib/settings';
import { getSettings } from '@server/lib/settings';
import { uniqWith } from 'lodash';

const mbidRegex =
  /mbid:\/\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/;

type SyncStatus = StatusBase & {
  currentLibrary: Library;
  libraries: Library[];
};

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

class PlexScanner
  extends BaseScanner<PlexLibraryItem>
  implements RunnableScanner<SyncStatus>
{
  private plexClient: PlexAPI;
  private libraries: Library[];
  private currentLibrary: Library;
  private isRecentOnly = false;
  private musicBrainz: MusicBrainzAPI;

  public constructor(isRecentOnly = false) {
    super('Plex Scan', { bundleSize: 50 });
    this.isRecentOnly = isRecentOnly;
  }

  public status(): SyncStatus {
    return {
      running: this.running,
      progress: this.progress,
      total: this.totalSize ?? 0,
      currentLibrary: this.currentLibrary,
      libraries: this.libraries,
    };
  }

  public async run(): Promise<void> {
    const settings = getSettings();
    const sessionId = this.startRun();
    try {
      const userRepository = getRepository(User);
      const admin = await userRepository.findOne({
        select: { id: true, plexToken: true },
        where: { id: 1 },
      });

      if (!admin) {
        return this.log('No admin configured. Plex scan skipped.', 'warn');
      }

      this.plexClient = new PlexAPI({ plexToken: admin.plexToken });
      this.musicBrainz = new MusicBrainzAPI();

      // Music only: scan enabled music (artist) libraries
      this.libraries = settings.plex.libraries.filter(
        (library) => library.enabled && library.type === 'music'
      );

      if (this.isRecentOnly) {
        for (const library of this.libraries) {
          this.currentLibrary = library;
          this.log(
            `Beginning to process recently added for library: ${library.name}`,
            'info',
            { lastScan: library.lastScan }
          );
          const libraryItems = await this.plexClient.getRecentlyAdded(
            library.id,
            library.lastScan
              ? {
                  // We remove 10 minutes from the last scan as a buffer
                  addedAt: library.lastScan - 1000 * 60 * 10,
                }
              : undefined,
            'artist'
          );

          this.items = uniqWith(libraryItems, (mediaA, mediaB) => {
            return mediaA.ratingKey === mediaB.ratingKey;
          });

          await this.loop(this.processItem.bind(this), { sessionId });

          // After run completes, update last scan time
          const newLibraries = settings.plex.libraries.map((lib) => {
            if (lib.id === library.id) {
              return {
                ...lib,
                lastScan: Date.now(),
              };
            }
            return lib;
          });

          settings.plex.libraries = newLibraries;
          await settings.save();
        }
      } else {
        for (const library of this.libraries) {
          this.currentLibrary = library;
          this.log(`Beginning to process library: ${library.name}`, 'info');
          await this.paginateLibrary(library, { sessionId });
        }
      }
      this.log(
        this.isRecentOnly
          ? 'Recently Added Scan Complete'
          : 'Full Scan Complete',
        'info'
      );
    } catch (e) {
      this.log('Scan interrupted', 'error', {
        errorMessage: e.message,
      });
    } finally {
      this.endRun(sessionId);
    }
  }

  private async paginateLibrary(
    library: Library,
    { start = 0, sessionId }: { start?: number; sessionId: string }
  ) {
    if (!this.running) {
      throw new Error('Sync was aborted.');
    }

    if (this.sessionId !== sessionId) {
      throw new Error('New session was started. Old session aborted.');
    }

    const response = await this.plexClient.getLibraryContents(library.id, {
      size: this.protectedBundleSize,
      offset: start,
    });

    this.progress = start;
    this.totalSize = response.totalSize;

    if (response.items.length === 0) {
      return;
    }

    await Promise.all(
      response.items.map(async (item) => {
        await this.processItem(item);
      })
    );

    if (response.items.length < this.protectedBundleSize) {
      return;
    }

    await new Promise<void>((resolve, reject) =>
      setTimeout(() => {
        this.paginateLibrary(library, {
          start: start + this.protectedBundleSize,
          sessionId,
        })
          .then(() => resolve())
          .catch((e) => reject(new Error(e.message)));
      }, this.protectedUpdateRate)
    );
  }

  /**
   * Pull a MusicBrainz MBID out of a Plex guid / Guid list, if present.
   */
  private extractMbid(item: PlexLibraryItem | PlexMetadata): string | null {
    const guidMatch = item.guid?.match(mbidRegex);
    if (guidMatch) {
      return guidMatch[1];
    }

    const guids = 'Guid' in item && Array.isArray(item.Guid) ? item.Guid : [];
    for (const ref of guids) {
      const match = ref.id?.match(mbidRegex);
      if (match) {
        return match[1];
      }
    }

    return null;
  }

  private async processItem(plexitem: PlexLibraryItem) {
    try {
      if (plexitem.type !== 'artist') {
        return;
      }
      await this.processPlexArtist(plexitem);
    } catch (e) {
      this.log('Failed to process Plex media', 'error', {
        errorMessage: e.message,
        title: plexitem.title,
      });
    }
  }

  private async processPlexArtist(plexitem: PlexLibraryItem) {
    // Make sure we have the Guid list (library contents include it, but be safe)
    const metadata =
      plexitem.Guid && plexitem.Guid.length > 0
        ? plexitem
        : await this.plexClient.getMetadata(plexitem.ratingKey);

    const mbid = this.extractMbid(metadata);

    if (!mbid) {
      this.log(
        `No MusicBrainz ID found for artist: ${plexitem.title}. Skipping`,
        'debug'
      );
      return;
    }

    await this.processMedia(mbid, MediaType.ARTIST, {
      mediaAddedAt: new Date(plexitem.addedAt * 1000),
      ratingKey: plexitem.ratingKey,
      title: plexitem.title,
      hasFile: true,
    });

    // Best-effort: match the artist's albums in Plex to MusicBrainz release groups
    await this.processArtistAlbums(plexitem, metadata);
  }

  private async processArtistAlbums(
    artistItem: PlexLibraryItem,
    artistMetadata: PlexLibraryItem | PlexMetadata
  ) {
    let albums: PlexMetadata[] = [];
    try {
      albums = await this.plexClient.getChildrenMetadata(artistItem.ratingKey);
    } catch (e) {
      this.log(
        `Failed to fetch albums for artist: ${artistItem.title}`,
        'debug',
        { errorMessage: e.message }
      );
      return;
    }

    for (const album of albums) {
      if (album.type !== 'album') {
        continue;
      }

      try {
        let mbid = this.extractMbid(album);

        if (!mbid) {
          // Best-effort fallback: match "Artist - Album Title" against MusicBrainz
          mbid = await this.matchAlbumByTitle(
            artistMetadata.title,
            album.title
          );
        }

        if (!mbid) {
          this.log(
            `No MusicBrainz ID found for album: ${album.title}. Skipping`,
            'debug'
          );
          continue;
        }

        await this.processMedia(mbid, MediaType.ALBUM, {
          mediaAddedAt: new Date(album.addedAt * 1000),
          ratingKey: album.ratingKey,
          title: `${artistMetadata.title} - ${album.title}`,
          hasFile: true,
        });
      } catch (e) {
        this.log(`Failed to process Plex album: ${album.title}`, 'error', {
          errorMessage: e.message,
        });
      }
    }
  }

  private async matchAlbumByTitle(
    artistName: string,
    albumTitle: string
  ): Promise<string | null> {
    try {
      const { releaseGroups } = await this.musicBrainz.searchReleaseGroups(
        `${artistName} - ${albumTitle}`,
        1,
        5
      );

      const wanted = normalize(albumTitle);
      const hit = releaseGroups.find((rg) => normalize(rg.title) === wanted);

      return (hit ?? releaseGroups[0])?.id ?? null;
    } catch {
      return null;
    }
  }
}

export const plexFullScanner = new PlexScanner();
export const plexRecentScanner = new PlexScanner(true);
