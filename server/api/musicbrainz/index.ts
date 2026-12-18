import ExternalAPI from '@server/api/externalapi';
import type { CacheStore } from '@server/lib/cache';
import cacheManager from '@server/lib/cache';
import { getAppVersion } from '@server/utils/appVersion';
import type {
  MbArtist,
  MbRecording,
  MbRelease,
  MbReleaseGroup,
} from './interfaces';

interface MusicBrainzOptions {
  nodeCache?: CacheStore;
  timeout?: number;
}

// Shared across all MusicBrainzAPI instances so concurrent routes (e.g. Discover)
// never exceed MusicBrainz's strict 1 request/second IP rate limit.
let mbQueue: Promise<void> = Promise.resolve();
let mbLastRequestAt = 0;
const MB_MIN_INTERVAL_MS = 1100;

function enqueueMusicBrainzRequest(): Promise<void> {
  const next = mbQueue.then(async () => {
    const elapsed = Date.now() - mbLastRequestAt;
    if (elapsed < MB_MIN_INTERVAL_MS) {
      await new Promise((resolve) =>
        setTimeout(resolve, MB_MIN_INTERVAL_MS - elapsed)
      );
    }
    mbLastRequestAt = Date.now();
  });
  mbQueue = next.catch(() => undefined);
  return next;
}

/**
 * Client for the MusicBrainz WS2 API (https://musicbrainz.org/doc/MusicBrainz_API).
 *
 * MusicBrainz enforces a strict rate limit of 1 request per second and requires
 * a meaningful User-Agent header, both handled here.
 */
class MusicBrainzAPI extends ExternalAPI {
  private static readonly BASE_URL = 'https://musicbrainz.org/ws/2';
  private static readonly COVER_ART_BASE = 'https://coverartarchive.org';

  constructor(options: MusicBrainzOptions = {}) {
    super(
      MusicBrainzAPI.BASE_URL,
      { fmt: 'json' },
      {
        nodeCache:
          options.nodeCache ?? cacheManager.getCache('musicbrainz').data,
        timeout: options.timeout ?? 30000,
        headers: {
          // MusicBrainz requires applications to identify themselves
          // MusicBrainz requires a meaningful User-Agent; it must not start with "Seerr/"
          'User-Agent': `MusicReq/${getAppVersion()} (MusicSeerr music request manager)`,
        },
      }
    );
    this.axios.interceptors.request.use(async (config) => {
      await enqueueMusicBrainzRequest();
      return config;
    });
  }

  /** Build a Cover Art Archive thumbnail URL for a release group ("album"). */
  public static getReleaseGroupCoverUrl(
    releaseGroupId: string,
    size: 250 | 500 | 1200 = 250
  ): string {
    return `${MusicBrainzAPI.COVER_ART_BASE}/release-group/${releaseGroupId}/front-${size}`;
  }

  /** Build a Cover Art Archive thumbnail URL for a release. */
  public static getReleaseCoverUrl(
    releaseId: string,
    size: 250 | 500 | 1200 = 250
  ): string {
    return `${MusicBrainzAPI.COVER_ART_BASE}/release/${releaseId}/front-${size}`;
  }

  private escapeLucene(value: string): string {
    return value.replace(/([+\-!(){}[\]^"~*?:\\/]|&&|\|\|)/g, '\\$1');
  }

  public async searchArtists(
    query: string,
    page = 1,
    limit = 20
  ): Promise<{ count: number; offset: number; artists: MbArtist[] }> {
    const offset = (page - 1) * limit;
    const q = `artist:${this.escapeLucene(query)}`;
    const data = await this.get<{
      count: number;
      offset: number;
      artists: MbArtist[];
    }>('/artist/', { params: { query: q, limit, offset } }, 60);
    return { count: data.count, offset: data.offset, artists: data.artists };
  }

  public async searchReleaseGroups(
    query: string,
    page = 1,
    limit = 20
  ): Promise<{
    count: number;
    offset: number;
    releaseGroups: MbReleaseGroup[];
  }> {
    const offset = (page - 1) * limit;
    // Support "Artist - Album" style queries
    let q: string;
    const split = query.split(/\s+-\s+/);
    if (split.length >= 2) {
      q = `releasegroup:${this.escapeLucene(split.slice(1).join(' - '))} AND artist:${this.escapeLucene(split[0])}`;
    } else {
      q = `releasegroup:${this.escapeLucene(query)}`;
    }
    const data = await this.get<{
      count: number;
      offset: number;
      'release-groups': MbReleaseGroup[];
    }>('/release-group/', { params: { query: q, limit, offset } }, 60);
    return {
      count: data.count,
      offset: data.offset,
      releaseGroups: data['release-groups'],
    };
  }

  public async getArtist(mbid: string): Promise<MbArtist> {
    return this.get<MbArtist>(
      `/artist/${mbid}`,
      {
        params: {
          inc: 'genres+tags+ratings+url-rels+artist-rels+aliases',
        },
      },
      3600
    );
  }

  public async getArtistReleaseGroups(
    artistMbid: string,
    type?:
      | 'album'
      | 'ep'
      | 'single'
      | 'live'
      | 'compilation'
      | 'soundtrack'
      | 'remix'
      | 'other'
      | 'broadcast'
  ): Promise<MbReleaseGroup[]> {
    const all: MbReleaseGroup[] = [];
    // MusicBrainz rejects heavy browse pages (limit=100 -> 503), keep pages small
    const limit = 25;
    let offset = 0;
    // Browse release groups by artist. Cap at 1000 to avoid unbounded loops.
    for (let page = 0; page < 10; page++) {
      const data = await this.get<{
        count: number;
        'release-groups': MbReleaseGroup[];
      }>(
        '/release-group/',
        {
          params: {
            artist: artistMbid,
            limit,
            offset,
            ...(type ? { type: type.toLowerCase() } : {}),
          },
        },
        3600
      );
      all.push(...data['release-groups']);
      offset += limit;
      if (all.length >= data.count || data['release-groups'].length === 0) {
        break;
      }
    }
    return all;
  }

  public async getReleaseGroup(mbid: string): Promise<MbReleaseGroup> {
    return this.get<MbReleaseGroup>(
      `/release-group/${mbid}`,
      {
        params: {
          inc: 'artist-credits+tags+genres+ratings+url-rels+media+releases',
        },
      },
      3600
    );
  }

  public async getRelease(mbid: string): Promise<MbRelease> {
    return this.get<MbRelease>(
      `/release/${mbid}`,
      {
        params: { inc: 'recordings+artist-credits+media+tags+ratings' },
      },
      3600
    );
  }

  /** Get the releases belonging to a release group, with the tracklist of each. */
  public async getReleaseGroupReleases(
    releaseGroupMbid: string
  ): Promise<MbRelease[]> {
    const data = await this.get<{ releases: MbRelease[] }>(
      '/release/',
      {
        params: {
          'release-group': releaseGroupMbid,
          inc: 'recordings+artist-credits+media',
          limit: 25,
        },
      },
      3600
    );
    const releases = data.releases ?? [];
    // On browse endpoints MusicBrainz nests tracks under media[].tracks (not
    // release.recordings), so normalize them into `recordings`.
    for (const release of releases) {
      const tracks = (release.media ?? []).flatMap((m) => m.tracks ?? []);
      release.recordings = tracks.map((t) => ({
        id: t.recording?.id ?? t.id,
        title: t.title,
        length: t.length ?? t.recording?.length,
        number: t.number,
        position: t.position,
        'artist-credit': t['artist-credit'] ?? t.recording?.['artist-credit'],
      }));
    }
    return releases;
  }

  /** Recent release groups across MusicBrainz (used for discovery). */
  public async getRecentReleaseGroups(
    page = 1,
    limit = 20,
    days = 30
  ): Promise<{
    count: number;
    offset: number;
    releaseGroups: MbReleaseGroup[];
  }> {
    const offset = (page - 1) * limit;
    const since = new Date(Date.now() - days * 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10);
    const until = new Date().toISOString().slice(0, 10);
    const data = await this.get<{
      count: number;
      offset: number;
      'release-groups': MbReleaseGroup[];
    }>(
      '/release-group/',
      {
        params: {
          query: `primarytype:album AND firstreleasedate:[${since} TO ${until}]`,
          limit,
          offset,
        },
      },
      300
    );

    if (data['release-groups'].length === 0) {
      const fallback = await this.get<{
        count: number;
        offset: number;
        'release-groups': MbReleaseGroup[];
      }>(
        '/release-group/',
        {
          params: {
            query: 'primarytype:album AND tag:pop',
            limit,
            offset,
          },
        },
        300
      );
      return {
        count: fallback.count,
        offset: fallback.offset,
        releaseGroups: fallback['release-groups'],
      };
    }

    return {
      count: data.count,
      offset: data.offset,
      releaseGroups: data['release-groups'],
    };
  }

  /** Popular artists fallback when no Last.fm API key is configured. */
  public async getPopularArtists(
    page = 1,
    limit = 20
  ): Promise<{ count: number; offset: number; artists: MbArtist[] }> {
    const offset = (page - 1) * limit;
    const data = await this.get<{
      count: number;
      offset: number;
      artists: MbArtist[];
    }>(
      '/artist/',
      {
        params: {
          query: 'tag:rock OR tag:pop OR tag:electronic',
          limit,
          offset,
        },
      },
      3600
    );
    return {
      count: data.count,
      offset: data.offset,
      artists: data.artists ?? [],
    };
  }

  /** Search release groups (albums) by tag/genre. */
  public async searchReleaseGroupsByTag(
    tag: string,
    page = 1,
    limit = 20
  ): Promise<{
    count: number;
    offset: number;
    releaseGroups: MbReleaseGroup[];
  }> {
    const offset = (page - 1) * limit;
    const data = await this.get<{
      count: number;
      offset: number;
      'release-groups': MbReleaseGroup[];
    }>(
      '/release-group/',
      {
        params: {
          query: `tag:${this.escapeLucene(tag)}`,
          limit,
          offset,
        },
      },
      300
    );
    return {
      count: data.count,
      offset: data.offset,
      releaseGroups: data['release-groups'],
    };
  }

  /** Look up an artist by MBID via the lookup endpoint (used by provider search). */
  public async lookupArtist(mbid: string): Promise<MbArtist | null> {
    try {
      return await this.get<MbArtist>(`/artist/${mbid}`, {
        params: { inc: 'genres+tags+ratings+url-rels' },
      });
    } catch {
      return null;
    }
  }

  public async lookupReleaseGroup(
    mbid: string
  ): Promise<MbReleaseGroup | null> {
    try {
      return await this.get<MbReleaseGroup>(`/release-group/${mbid}`, {
        params: { inc: 'artist-credits+media' },
      });
    } catch {
      return null;
    }
  }

  /** Recordings (tracks) of a release, used for the album tracklist. */
  public async getRecordingList(release: MbRelease): Promise<MbRecording[]> {
    return release.recordings ?? [];
  }
}

export default MusicBrainzAPI;
