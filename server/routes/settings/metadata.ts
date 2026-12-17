import MusicBrainzAPI from '@server/api/musicbrainz';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import { Router } from 'express';

// Music-only: metadata comes from MusicBrainz (no API key needed); the only
// configurable piece is the optional Last.fm API key used for charts.
const metadataRoutes = Router();

metadataRoutes.get('/', (_req, res) => {
  const settings = getSettings();
  res.status(200).json({
    provider: 'musicbrainz',
    lastfm: { apiKey: settings.lastfm.apiKey },
  });
});

metadataRoutes.put('/', async (req, res, next) => {
  const settings = getSettings();
  const body = req.body as { lastfm?: { apiKey?: string } };

  try {
    if (body.lastfm && typeof body.lastfm.apiKey === 'string') {
      settings.lastfm = { apiKey: body.lastfm.apiKey };
      await settings.save();
    }

    return res.status(200).json({
      provider: 'musicbrainz',
      lastfm: { apiKey: settings.lastfm.apiKey },
    });
  } catch (e) {
    logger.error('Failed to save metadata settings', {
      label: 'Metadata',
      message: e.message,
    });
    return next({ status: 500, message: 'Failed to save settings.' });
  }
});

metadataRoutes.post('/test', async (_req, res) => {
  let musicbrainzTest = -1;

  try {
    const mb = new MusicBrainzAPI();
    await mb.searchArtists('a', 1, 1);
    musicbrainzTest = 1;
  } catch (e) {
    logger.error('Failed to test MusicBrainz', {
      label: 'Metadata',
      message: e.message,
    });
  }

  const success = musicbrainzTest !== 0;
  const statusCode = success ? 200 : 500;

  return res.status(statusCode).json({
    success,
    tests: {
      musicbrainz:
        musicbrainzTest === -1 ? 'not tested' : success ? 'ok' : 'failed',
    },
  });
});

export default metadataRoutes;
