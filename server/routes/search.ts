import MusicBrainzAPI from '@server/api/musicbrainz';
import Media from '@server/entity/Media';
import { findSearchProvider } from '@server/lib/search';
import logger from '@server/logger';
import { type AlbumResult } from '@server/models/Album';
import type { ArtistResult } from '@server/models/Artist';
import type { Results } from '@server/models/Search';
import { mapSearchResults } from '@server/models/Search';
import { Router } from 'express';

const searchRoutes = Router();

searchRoutes.get('/', async (req, res, next) => {
  const queryString = req.query.query as string;
  const page = Number(req.query.page) || 1;
  const searchProvider = findSearchProvider(queryString.toLowerCase());

  try {
    // Direct MBID lookup, e.g. "mbid:12345678-1234-..."
    if (searchProvider) {
      const [id] = queryString
        .toLowerCase()
        .match(searchProvider.pattern) as RegExpMatchArray;
      const providerResults = await searchProvider.search({
        id,
        query: queryString,
      });

      const media = await Media.getRelatedMedia(
        req.user,
        providerResults.map((r) => ({ mbid: r.id, mediaType: r.mediaType }))
      );

      return res.status(200).json({
        page: 1,
        totalPages: 1,
        totalResults: providerResults.length,
        results: providerResults.map((r) => ({
          ...r,
          mediaInfo: media.find(
            (m) => m.mbid === r.id && m.mediaType === r.mediaType
          ),
        })),
      });
    }

    const musicbrainz = new MusicBrainzAPI();

    const limit = 10; // per type; combined list interleaves artists and albums
    const [artists, releaseGroups] = await Promise.all([
      musicbrainz.searchArtists(queryString, page, limit),
      musicbrainz.searchReleaseGroups(queryString, page, limit),
    ]);

    const allResults: Results[] = mapSearchResults(
      artists.artists,
      releaseGroups.releaseGroups
    );

    const media = await Media.getRelatedMedia(
      req.user,
      allResults.map((result) => ({
        mbid: result.id,
        mediaType: result.mediaType,
      }))
    );

    const resultsWithMedia = allResults.map((r) => ({
      ...r,
      mediaInfo: media.find(
        (m) => m.mbid === r.id && m.mediaType === r.mediaType
      ),
    }));

    const totalResults = artists.count + releaseGroups.count;

    return res.status(200).json({
      page,
      totalPages: Math.max(
        Math.ceil(artists.count / limit),
        Math.ceil(releaseGroups.count / limit)
      ),
      totalResults,
      results: resultsWithMedia,
    });
  } catch (e) {
    logger.debug('Something went wrong retrieving search results', {
      label: 'API',
      errorMessage: e.message,
      query: req.query.query,
    });
    return next({
      status: 500,
      message: 'Unable to retrieve search results.',
    });
  }
});

// Keep the type exports used by the frontend search page
export type { AlbumResult, ArtistResult };

export default searchRoutes;
