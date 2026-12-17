import type {
  MbArtist,
  MbReleaseGroup,
} from '@server/api/musicbrainz/interfaces';
import { MediaType } from '@server/constants/media';
import type Media from '@server/entity/Media';
import type { AlbumResult } from './Album';
import { mapAlbumResult } from './Album';
import type { ArtistResult } from './Artist';
import { mapArtist } from './Artist';

export type SearchMediaType = 'artist' | 'album';

export type Results = ArtistResult | AlbumResult;

export interface SearchResponse {
  page: number;
  totalPages: number;
  totalResults: number;
  results: Results[];
}

export const mapArtistSearchResult = (
  artist: MbArtist,
  media?: Media
): ArtistResult => mapArtist(artist, media);

export const mapAlbumSearchResult = (
  releaseGroup: MbReleaseGroup,
  media?: Media
): AlbumResult => mapAlbumResult(releaseGroup, media);

/**
 * Combine artist and release-group search hits into a single result list,
 * attaching existing Media entities (availability/requests) where known.
 */
export const mapSearchResults = (
  artists: MbArtist[],
  releaseGroups: MbReleaseGroup[],
  media?: Media[]
): Results[] => {
  const artistResults: Results[] = artists.map((a) =>
    mapArtistSearchResult(
      a,
      media?.find((m) => m.mbid === a.id && m.mediaType === MediaType.ARTIST)
    )
  );
  const albumResults: Results[] = releaseGroups.map((rg) =>
    mapAlbumSearchResult(
      rg,
      media?.find((m) => m.mbid === rg.id && m.mediaType === MediaType.ALBUM)
    )
  );
  // Interleave so a mix of artists and albums shows up in one grid
  const combined: Results[] = [];
  const max = Math.max(artistResults.length, albumResults.length);
  for (let i = 0; i < max; i++) {
    if (artistResults[i]) combined.push(artistResults[i]);
    if (albumResults[i]) combined.push(albumResults[i]);
  }
  return combined;
};
