import type { AxiosResponse } from 'axios';
import ServarrBase, { type QualityProfile } from './base';

export interface LidarrAlbum {
  id: number;
  title: string;
  foreignAlbumId?: string; // MusicBrainz release-group MBID
  artistId: number;
  monitored: boolean;
  titleSlug?: string;
  releaseDate?: string;
  genres?: string[];
  ratings?: { value: number; votes: number };
  hasFile?: boolean;
  statistics?: {
    trackCount?: number;
    sizeOnDisk?: number;
    percentOfTracks?: number;
  };
}

export interface LidarrArtist {
  id: number;
  artistName: string;
  foreignArtistId: string; // MusicBrainz artist MBID
  titleSlug?: string;
  monitored: boolean;
  tags: number[];
  qualityProfileId: number;
  metadataProfileId: number;
  rootFolderPath: string;
  path?: string;
  genres?: string[];
  ratings?: { value: number; votes: number };
  statistics?: {
    albumCount?: number;
    trackCount?: number;
    sizeOnDisk?: number;
    percentOfTracks?: number;
  };
  albums?: LidarrAlbum[];
}

export type LidarrMonitorOption =
  | 'all'
  | 'future'
  | 'existing'
  | 'none'
  | 'albums'
  | 'singles'
  | 'missing';

export interface LidarrAddArtistOptions {
  artistName: string;
  foreignArtistId: string; // MBID
  qualityProfileId: number;
  metadataProfileId: number;
  rootFolderPath: string;
  monitored: boolean;
  tags: number[];
  searchNow?: boolean;
  monitor: LidarrMonitorOption;
  searchForMissingAlbums?: boolean;
}

export interface LidarrMetadataProfile {
  id: number;
  name: string;
}

class LidarrAPI extends ServarrBase<{ artistId: number; albumId?: number }> {
  constructor({ url, apiKey }: { url: string; apiKey: string }) {
    super({ url, apiKey, cacheName: 'lidarr', apiName: 'Lidarr' });
  }

  // Lidarr v1 uses lowercase routes (/api/v1/qualityprofile), unlike
  // Radarr/Sonarr v3 (/api/v3/qualityProfile) — override the base method.
  public getProfiles = async (): Promise<QualityProfile[]> => {
    try {
      const data = await this.getRolling<QualityProfile[]>(
        '/qualityprofile',
        undefined,
        3600
      );
      return data;
    } catch (e) {
      throw new Error(`[Lidarr] Failed to retrieve profiles: ${e.message}`, {
        cause: e,
      });
    }
  };

  public getArtists = async (): Promise<LidarrArtist[]> => {
    try {
      const response = await this.axios.get<LidarrArtist[]>('/artist');
      return response.data;
    } catch (e) {
      throw new Error(`[Lidarr] Failed to retrieve artists: ${e.message}`, {
        cause: e,
      });
    }
  };

  public getArtist = async ({ id }: { id: number }): Promise<LidarrArtist> => {
    try {
      const response = await this.axios.get<LidarrArtist>(`/artist/${id}`);
      return response.data;
    } catch (e) {
      throw new Error(`[Lidarr] Failed to retrieve artist: ${e.message}`, {
        cause: e,
      });
    }
  };

  /** Look up artists by MusicBrainz MBID (`mbid:` prefix) or free text. */
  public getArtistByMbid = async (mbid: string): Promise<LidarrArtist[]> => {
    try {
      const response = await this.axios.get<LidarrArtist[]>('/artist/lookup', {
        params: { term: `mbid:${mbid}` },
      });
      return response.data;
    } catch (e) {
      throw new Error(
        `[Lidarr] Failed to look up artist by MBID: ${e.message}`,
        { cause: e }
      );
    }
  };

  public searchArtist = async (term: string): Promise<LidarrArtist[]> => {
    try {
      const response = await this.axios.get<LidarrArtist[]>('/artist/lookup', {
        params: { term },
      });
      return response.data;
    } catch (e) {
      throw new Error(`[Lidarr] Failed to search artists: ${e.message}`, {
        cause: e,
      });
    }
  };

  public addArtist = async (
    options: LidarrAddArtistOptions
  ): Promise<LidarrArtist> => {
    try {
      const response = await this.axios.post<LidarrArtist>('/artist', {
        ...options,
        addOptions: {
          monitor: options.monitor,
          searchForMissingAlbums: options.searchForMissingAlbums ?? true,
        },
      });
      return response.data;
    } catch (e) {
      throw new Error(`[Lidarr] Failed to add artist: ${e.message}`, {
        cause: e,
      });
    }
  };

  public deleteArtist = async ({
    id,
    deleteFiles = false,
  }: {
    id: number;
    deleteFiles?: boolean;
  }): Promise<void> => {
    try {
      await this.axios.delete(`/artist/${id}`, {
        params: { deleteFiles },
      });
    } catch (e) {
      throw new Error(`[Lidarr] Failed to delete artist: ${e.message}`, {
        cause: e,
      });
    }
  };

  public getArtistAlbums = async (artistId: number): Promise<LidarrAlbum[]> => {
    try {
      const response = await this.axios.get<LidarrAlbum[]>('/album', {
        params: { artistId },
      });
      return response.data;
    } catch (e) {
      throw new Error(
        `[Lidarr] Failed to retrieve albums for artist: ${e.message}`,
        { cause: e }
      );
    }
  };

  /** Look up albums by MusicBrainz release-group MBID. */
  public getAlbumByMbid = async (mbid: string): Promise<LidarrAlbum[]> => {
    try {
      const response = await this.axios.get<LidarrAlbum[]>('/album/lookup', {
        params: { term: `mbid:${mbid}` },
      });
      return response.data;
    } catch (e) {
      throw new Error(
        `[Lidarr] Failed to look up album by MBID: ${e.message}`,
        { cause: e }
      );
    }
  };

  /** Set the monitored flag on a set of albums. */
  public monitorAlbums = async ({
    albumIds,
    monitored = true,
  }: {
    albumIds: number[];
    monitored?: boolean;
  }): Promise<LidarrAlbum[]> => {
    try {
      const response = await this.axios.put<LidarrAlbum[]>('/album/monitor', {
        albumIds,
        monitored,
      });
      return response.data;
    } catch (e) {
      throw new Error(`[Lidarr] Failed to monitor albums: ${e.message}`, {
        cause: e,
      });
    }
  };

  public getMetadataProfiles = async (): Promise<LidarrMetadataProfile[]> => {
    try {
      const response =
        await this.axios.get<LidarrMetadataProfile[]>('/metadataprofile');
      return response.data;
    } catch (e) {
      throw new Error(
        `[Lidarr] Failed to retrieve metadata profiles: ${e.message}`,
        { cause: e }
      );
    }
  };

  public refreshArtist = async (artistId: number): Promise<void> => {
    await this.runCommand('RefreshArtist', { artistId });
  };

  public artistSearch = async (artistId: number): Promise<void> => {
    await this.runCommand('ArtistSearch', { artistId });
  };

  public albumSearch = async (albumIds: number[]): Promise<void> => {
    await this.runCommand('AlbumSearch', { albumIds });
  };

  public async getQueueArtistIds(): Promise<number[]> {
    const queue = await this.getQueue();
    return [...new Set(queue.map((q) => q.artistId).filter(Boolean))];
  }
}

export default LidarrAPI;

export type { AxiosResponse };
