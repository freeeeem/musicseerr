import ExternalAPI from '@server/api/externalapi';
import type { CacheStore } from '@server/lib/cache';
import cacheManager from '@server/lib/cache';
import { getSettings } from '@server/lib/settings';

// Last.fm API (https://www.last.fm/api) — used for global charts and genres.
// Optional: MusicSeerr works without an API key by falling back to MusicBrainz
// recent releases and a static genre list.

interface LastFmOptions {
  nodeCache?: CacheStore;
}

export interface LastFmImage {
  size: string;
  '#text': string;
}

export interface LastFmChartArtist {
  name: string;
  mbid?: string;
  url: string;
  listeners?: string;
  image?: LastFmImage[];
}

export interface LastFmChartAlbum {
  name: string;
  mbid?: string;
  url: string;
  artist: { name: string; mbid?: string; url: string };
  image?: LastFmImage[];
  playcount?: string;
}

interface LastFmTag {
  name: string;
  count?: string;
}

class LastFmAPI extends ExternalAPI {
  private static readonly BASE_URL = 'https://ws.audioscrobbler.com/2.0/';

  constructor(options: LastFmOptions = {}) {
    const apiKey = getSettings().lastfm.apiKey;
    super(
      LastFmAPI.BASE_URL,
      { api_key: apiKey, format: 'json' },
      {
        nodeCache:
          options.nodeCache ?? cacheManager.getCache('musicbrainz').data,
        timeout: 15000,
        rateLimit: { maxRPS: 2, maxRequests: 2 },
      }
    );
  }

  public hasApiKey(): boolean {
    return !!getSettings().lastfm.apiKey;
  }

  private pickImage(images?: LastFmImage[]): string | undefined {
    if (!images) return undefined;
    // prefer "extralarge" then "large" then anything non-empty
    for (const size of ['extralarge', 'large', 'medium', 'small']) {
      const img = images.find((i) => i.size === size && i['#text']);
      if (img) return img['#text'];
    }
    return images.find((i) => i['#text'])?.['#text'];
  }

  public async getTopArtists(
    page = 1,
    limit = 20
  ): Promise<{ count: number; artists: LastFmChartArtist[] }> {
    const data = await this.get<{
      artists?: {
        artist?: LastFmChartArtist | LastFmChartArtist[];
        '@attr'?: { total: string; page: string; perPage: string };
      };
    }>('/', { params: { method: 'chart.getTopArtists', page, limit } }, 3600);
    const raw = data.artists?.artist ?? [];
    const artists = Array.isArray(raw) ? raw : [raw];
    return {
      count: Number(data.artists?.['@attr']?.total ?? artists.length),
      artists,
    };
  }

  public async getTopAlbums(
    page = 1,
    limit = 20
  ): Promise<{ count: number; albums: LastFmChartAlbum[] }> {
    // Last.fm has no chart.getTopAlbums method; use tag.getTopAlbums with a broad tag.
    const data = await this.get<{
      albums?: {
        album?: LastFmChartAlbum | LastFmChartAlbum[];
        '@attr'?: { total: string; page: string; perPage: string };
      };
    }>(
      '/',
      { params: { method: 'tag.getTopAlbums', tag: 'pop', page, limit } },
      3600
    );
    const raw = data.albums?.album ?? [];
    const albums = Array.isArray(raw) ? raw : [raw];
    return {
      count: Number(data.albums?.['@attr']?.total ?? albums.length),
      albums,
    };
  }

  public async getTopTags(
    limit = 100
  ): Promise<{ name: string; count: number }[]> {
    const data = await this.get<{
      toptags?: { tag?: LastFmTag | LastFmTag[] };
    }>('/', { params: { method: 'tag.getTopTags', limit } }, 86400);
    const tags = data.toptags?.tag ?? [];
    const normalized = Array.isArray(tags) ? tags : [tags];

    return normalized.slice(0, limit).map((tag) => ({
      name: tag.name,
      count: Number(tag.count ?? 0),
    }));
  }

  public mapChartArtistImage(artist: LastFmChartArtist): string | undefined {
    return this.pickImage(artist.image);
  }

  public mapChartAlbumImage(album: LastFmChartAlbum): string | undefined {
    return this.pickImage(album.image);
  }
}

export default LastFmAPI;
