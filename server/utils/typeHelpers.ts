import type { AlbumResult } from '@server/models/Album';
import type { ArtistResult } from '@server/models/Artist';
import type { Results } from '@server/models/Search';

export const isArtist = (result: Results): result is ArtistResult => {
  return result.mediaType === 'artist';
};

export const isAlbum = (result: Results): result is AlbumResult => {
  return result.mediaType === 'album';
};
