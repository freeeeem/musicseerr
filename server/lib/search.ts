import MusicBrainzAPI from '@server/api/musicbrainz';
import type { Results } from '@server/models/Search';
import {
  mapAlbumSearchResult,
  mapArtistSearchResult,
} from '@server/models/Search';

interface SearchProvider {
  pattern: RegExp;
  search: ({ id, query }: { id: string; query?: string }) => Promise<Results[]>;
}

const searchProviders: SearchProvider[] = [];

export const findSearchProvider = (
  query: string
): SearchProvider | undefined => {
  return searchProviders.find((provider) => provider.pattern.test(query));
};

// Music-only: the only external id scheme supported is a MusicBrainz MBID,
// e.g. "mbid:84b7c0f4-9c2a-4c9e-8f2a-1a2b3c4d5e6f". A lookup resolves to
// either an artist or an album (release group).
searchProviders.push({
  pattern:
    /(?<=mbid:)[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/,
  search: async ({ id }) => {
    const mb = new MusicBrainzAPI();

    const [artist, releaseGroup] = await Promise.all([
      mb.lookupArtist(id),
      mb.lookupReleaseGroup(id),
    ]);

    const results: Results[] = [];

    if (artist) {
      results.push(mapArtistSearchResult(artist));
    }

    if (releaseGroup) {
      results.push(mapAlbumSearchResult(releaseGroup));
    }

    return results;
  },
});
