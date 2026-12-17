import MusicBrainzAPI from '@server/api/musicbrainz';
import { MediaType } from '@server/constants/media';
import Media from '@server/entity/Media';
import logger from '@server/logger';
import { mapAlbumDetails } from '@server/models/Album';
import { Router } from 'express';

const albumRoutes = Router();

albumRoutes.get<{ mbid: string }>('/:mbid', async (req, res, next) => {
  const musicbrainz = new MusicBrainzAPI();

  try {
    const releaseGroup = await musicbrainz.getReleaseGroup(req.params.mbid);
    const releases = await musicbrainz.getReleaseGroupReleases(releaseGroup.id);

    const media = await Media.getMedia(releaseGroup.id, MediaType.ALBUM);

    return res
      .status(200)
      .json(await mapAlbumDetails(releaseGroup, releases, media));
  } catch (e) {
    logger.debug('Something went wrong retrieving album details', {
      label: 'API',
      errorMessage: e.message,
      mbid: req.params.mbid,
    });
    return next({
      status: 404,
      message: 'Album not found.',
    });
  }
});

export default albumRoutes;
