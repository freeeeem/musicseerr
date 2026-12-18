import LastFmAPI from '@server/api/lastfm';
import MusicBrainzAPI from '@server/api/musicbrainz';
import { MediaType } from '@server/constants/media';
import { getRepository } from '@server/datasource';
import Media from '@server/entity/Media';
import logger from '@server/logger';
import { mapAlbumResult, type AlbumResult } from '@server/models/Album';
import type { ArtistResult } from '@server/models/Artist';
import { mapArtist } from '@server/models/Artist';
import type { Results, SearchResponse } from '@server/models/Search';
import { Router } from 'express';
import { IsNull, Not } from 'typeorm';

const discoverRoutes = Router();

/**
 * Trending artists or albums.
 * Uses Last.fm global charts when an API key is configured, otherwise falls
 * back to MusicBrainz recent releases (albums) and their artists.
 */
discoverRoutes.get<
  Record<string, unknown>,
  SearchResponse,
  never,
  { type?: 'artist' | 'album'; page?: string }
>('/trending', async (req, res, next) => {
  const type = req.query.type === 'artist' ? 'artist' : 'album';
  const page = Number(req.query.page) || 1;
  const limit = 20;

  try {
    const musicbrainz = new MusicBrainzAPI();
    const lastfm = new LastFmAPI();

    if (lastfm.hasApiKey()) {
      if (type === 'artist') {
        const charts = await lastfm.getTopArtists(page, limit);
        const results: ArtistResult[] = charts.artists
          .filter((a) => a.mbid)
          .map((a) =>
            mapArtist(
              {
                id: a.mbid!,
                name: a.name,
                relations: [
                  {
                    type: 'image',
                    url: {
                      id: '',
                      resource: lastfm.mapChartArtistImage(a) ?? '',
                    },
                  },
                ],
              },
              undefined
            )
          );
        // attach real media info
        const media = await Media.getRelatedMedia(
          req.user,
          results.map((r) => ({ mbid: r.id, mediaType: 'artist' }))
        );
        return res.status(200).json({
          page,
          totalPages: Math.ceil(charts.count / limit),
          totalResults: charts.count,
          results: results.map((r) => ({
            ...r,
            mediaInfo: media.find(
              (m) => m.mbid === r.id && m.mediaType === MediaType.ARTIST
            ),
          })),
        });
      }

      const charts = await lastfm.getTopAlbums(page, limit);
      const results: AlbumResult[] = charts.albums
        .filter((a) => a.mbid)
        .map((a) => ({
          id: a.mbid!,
          mediaType: MediaType.ALBUM,
          title: a.name,
          artistName: a.artist.name,
          artistId: a.artist.mbid,
          coverArt: lastfm.mapChartAlbumImage(a),
          genres: [],
        }));
      const media = await Media.getRelatedMedia(
        req.user,
        results.map((r) => ({ mbid: r.id, mediaType: 'album' }))
      );
      return res.status(200).json({
        page,
        totalPages: Math.ceil(charts.count / limit),
        totalResults: charts.count,
        results: results.map((r) => ({
          ...r,
          mediaInfo: media.find(
            (m) => m.mbid === r.id && m.mediaType === MediaType.ALBUM
          ),
        })),
      });
    }

    // Fallback without a Last.fm key: MusicBrainz popular artists or recent albums
    if (type === 'artist') {
      const popular = await musicbrainz.getPopularArtists(page, limit);
      const results: Results[] = popular.artists.map((a) => mapArtist(a));
      const media = await Media.getRelatedMedia(
        req.user,
        results.map((r) => ({ mbid: r.id, mediaType: r.mediaType }))
      );
      return res.status(200).json({
        page,
        totalPages: Math.ceil(popular.count / limit),
        totalResults: popular.count,
        results: results.map((r) => ({
          ...r,
          mediaInfo: media.find(
            (m) => m.mbid === r.id && m.mediaType === r.mediaType
          ),
        })),
      });
    }

    const recent = await musicbrainz.getRecentReleaseGroups(page, limit, 60);
    const results: Results[] = recent.releaseGroups.map((rg) =>
      mapAlbumResult(rg)
    );
    const media = await Media.getRelatedMedia(
      req.user,
      results.map((r) => ({ mbid: r.id, mediaType: r.mediaType }))
    );
    return res.status(200).json({
      page,
      totalPages: Math.ceil(recent.count / limit),
      totalResults: recent.count,
      results: results.map((r) => ({
        ...r,
        mediaInfo: media.find(
          (m) => m.mbid === r.id && m.mediaType === r.mediaType
        ),
      })),
    });
  } catch (e) {
    logger.debug('Something went wrong retrieving trending music', {
      label: 'API',
      errorMessage: e.message,
    });
    return next({
      status: 500,
      message: 'Unable to retrieve trending music.',
    });
  }
});

/** Recently released albums (MusicBrainz). */
discoverRoutes.get('/new-releases', async (req, res, next) => {
  const page = Number(req.query.page) || 1;
  const limit = 20;
  const days = Number(req.query.days) || 30;

  try {
    const musicbrainz = new MusicBrainzAPI();
    const recent = await musicbrainz.getRecentReleaseGroups(page, limit, days);
    const results: Results[] = recent.releaseGroups.map((rg) =>
      mapAlbumResult(rg)
    );
    const media = await Media.getRelatedMedia(
      req.user,
      results.map((r) => ({ mbid: r.id, mediaType: r.mediaType }))
    );
    return res.status(200).json({
      page,
      totalPages: Math.ceil(recent.count / limit),
      totalResults: recent.count,
      results: results.map((r) => ({
        ...r,
        mediaInfo: media.find(
          (m) => m.mbid === r.id && m.mediaType === r.mediaType
        ),
      })),
    });
  } catch (e) {
    logger.debug('Something went wrong retrieving new releases', {
      label: 'API',
      errorMessage: e.message,
    });
    return next({
      status: 500,
      message: 'Unable to retrieve new releases.',
    });
  }
});

/** Recently added to the media server library (Jellyfin/Plex scan results). */
discoverRoutes.get('/recently-added', async (req, res, next) => {
  const take = req.query.take ? Number(req.query.take) : 20;
  const skip = req.query.skip ? Number(req.query.skip) : 0;

  try {
    const mediaRepository = getRepository(Media);
    const [media, count] = await mediaRepository.findAndCount({
      where: { mediaAddedAt: Not(IsNull()) },
      order: { mediaAddedAt: 'DESC' },
      take,
      skip,
    });

    return res.status(200).json({
      pageInfo: {
        pages: Math.ceil(count / take),
        pageSize: take,
        results: count,
        page: Math.ceil(skip / take) + 1,
      },
      results: media,
    });
  } catch (e) {
    logger.debug('Something went wrong retrieving recently added media', {
      label: 'API',
      errorMessage: e.message,
    });
    return next({
      status: 500,
      message: 'Unable to retrieve recently added media.',
    });
  }
});

export default discoverRoutes;
