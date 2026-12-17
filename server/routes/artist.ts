import MusicBrainzAPI from '@server/api/musicbrainz';
import { MediaType } from '@server/constants/media';
import Media from '@server/entity/Media';
import logger from '@server/logger';
import { mapArtistDetails } from '@server/models/Artist';
import { Router } from 'express';

const artistRoutes = Router();

artistRoutes.get<{ mbid: string }>('/:mbid', async (req, res, next) => {
  const musicbrainz = new MusicBrainzAPI();

  try {
    const artist = await musicbrainz.getArtist(req.params.mbid);

    const typeParam = req.query.type as string | undefined;
    const type =
      typeParam && typeParam !== 'all'
        ? (typeParam as Parameters<
            typeof musicbrainz.getArtistReleaseGroups
          >[1])
        : undefined;

    const releaseGroups = await musicbrainz.getArtistReleaseGroups(
      artist.id,
      type
    );

    const media = await Media.getMedia(artist.id, MediaType.ARTIST);

    return res.status(200).json(mapArtistDetails(artist, releaseGroups, media));
  } catch (e) {
    logger.debug('Something went wrong retrieving artist details', {
      label: 'API',
      errorMessage: e.message,
      mbid: req.params.mbid,
    });
    return next({
      status: 404,
      message: 'Artist not found.',
    });
  }
});

export default artistRoutes;
