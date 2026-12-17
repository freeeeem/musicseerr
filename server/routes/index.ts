import GithubAPI from '@server/api/github';
import LastFmAPI from '@server/api/lastfm';
import PushoverAPI from '@server/api/pushover';
import type { StatusResponse } from '@server/interfaces/api/settingsInterfaces';
import { Permission } from '@server/lib/permissions';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import { checkUser, isAuthenticated } from '@server/middleware/auth';
import deprecatedRoute from '@server/middleware/deprecation';
import overrideRuleRoutes from '@server/routes/overrideRule';
import settingsRoutes from '@server/routes/settings';
import watchlistRoutes from '@server/routes/watchlist';
import {
  appDataPath,
  appDataPermissions,
  appDataStatus,
} from '@server/utils/appDataVolume';
import { getAppVersion, getCommitTag } from '@server/utils/appVersion';
import restartFlag from '@server/utils/restartFlag';
import { Router } from 'express';
import albumRoutes from './album';
import artistRoutes from './artist';
import authRoutes from './auth';
import blocklistRoutes from './blocklist';
import discoverRoutes from './discover';
import issueRoutes from './issue';
import issueCommentRoutes from './issueComment';
import mediaRoutes from './media';
import requestRoutes from './request';
import searchRoutes from './search';
import serviceRoutes from './service';
import user from './user';

const router = Router();

router.use(checkUser);

router.get<unknown, StatusResponse>('/status', async (req, res) => {
  const settings = getSettings();
  const currentVersion = getAppVersion();
  const commitTag = getCommitTag();
  const checkUpdate =
    req.query.checkUpdateAvailable !== undefined
      ? req.query.checkUpdateAvailable
      : settings.fullPublicSettings.versionCheck;
  let updateAvailable = false;
  let commitsBehind = 0;

  if (checkUpdate) {
    const githubApi = new GithubAPI();

    if (currentVersion.startsWith('develop-') && commitTag !== 'local') {
      const commits = await githubApi.getSeerrCommits();

      if (commits.length) {
        const filteredCommits = commits.filter(
          (commit) => !commit.commit.message.includes('[skip ci]')
        );
        if (filteredCommits[0].sha !== commitTag) {
          updateAvailable = true;
        }

        const commitIndex = filteredCommits.findIndex(
          (commit) => commit.sha === commitTag
        );

        if (updateAvailable) {
          commitsBehind = commitIndex;
        }
      }
    } else if (commitTag !== 'local') {
      const releases = await githubApi.getSeerrReleases();

      if (releases.length) {
        const latestVersion = releases[0];

        if (!latestVersion.name.includes(currentVersion)) {
          updateAvailable = true;
        }
      }
    }
  }

  return res.status(200).json({
    version: getAppVersion(),
    commitTag: getCommitTag(),
    ...(checkUpdate && { updateAvailable, commitsBehind }),
    restartRequired: restartFlag.isSet(),
  });
});

router.get('/status/appdata', (_req, res) => {
  return res.status(200).json({
    appData: appDataStatus(),
    appDataPath: appDataPath(),
    appDataPermissions: appDataPermissions(),
  });
});

router.use('/user', isAuthenticated(), user);
router.get('/settings/public', async (req, res) => {
  const settings = getSettings();

  if (!(req.user?.settings?.notificationTypes.webpush ?? true)) {
    return res
      .status(200)
      .json({ ...settings.fullPublicSettings, enablePushRegistration: false });
  } else {
    return res.status(200).json(settings.fullPublicSettings);
  }
});
router.get(
  '/settings/notifications/pushover/sounds',
  isAuthenticated(),
  async (req, res, next) => {
    const pushoverApi = new PushoverAPI();

    try {
      if (!req.query.token) {
        throw new Error('Pushover application token missing from request');
      }

      const sounds = await pushoverApi.getSounds(req.query.token as string);
      res.status(200).json(sounds);
    } catch (e) {
      logger.debug('Something went wrong retrieving Pushover sounds', {
        label: 'API',
        errorMessage: e.message,
      });
      return next({
        status: 500,
        message: 'Unable to retrieve Pushover sounds.',
      });
    }
  }
);
router.use('/settings', isAuthenticated(Permission.ADMIN), settingsRoutes);
router.use('/search', isAuthenticated(), searchRoutes);
router.use('/discover', isAuthenticated(), discoverRoutes);
router.use('/artist', isAuthenticated(), artistRoutes);
router.use('/album', isAuthenticated(), albumRoutes);
router.use('/request', isAuthenticated(), requestRoutes);
router.use('/watchlist', isAuthenticated(), watchlistRoutes);
router.use('/blocklist', isAuthenticated(), blocklistRoutes);
router.use(
  '/blacklist',
  isAuthenticated(),
  deprecatedRoute({
    oldPath: '/api/v1/blacklist',
    newPath: '/api/v1/blocklist',
    sunsetDate: '2026-06-01',
  }),
  blocklistRoutes
);
router.use('/media', isAuthenticated(), mediaRoutes);
router.use('/service', isAuthenticated(), serviceRoutes);
router.use('/issue', isAuthenticated(), issueRoutes);
router.use('/issueComment', isAuthenticated(), issueCommentRoutes);
router.use('/auth', authRoutes);
router.use('/overrideRule', isAuthenticated(), overrideRuleRoutes);

const FALLBACK_GENRES = [
  'alternative',
  'blues',
  'classical',
  'country',
  'dance',
  'electronic',
  'folk',
  'hip hop',
  'indie',
  'jazz',
  'metal',
  'pop',
  'punk',
  'r&b',
  'reggae',
  'rock',
  'soul',
  'soundtrack',
  'world',
].map((name) => ({ name }));

// Popular music genres/tags. Uses Last.fm top tags when an API key is set,
// otherwise a static list of common genres.
router.get('/genres', isAuthenticated(), async (_req, res) => {
  const lastfm = new LastFmAPI();

  if (!lastfm.hasApiKey()) {
    return res.status(200).json(FALLBACK_GENRES);
  }

  try {
    const tags = await lastfm.getTopTags(100);
    return res.status(200).json(tags.map((tag) => ({ name: tag.name })));
  } catch (e) {
    logger.debug('Something went wrong retrieving genres', {
      label: 'API',
      errorMessage: e.message,
    });
    return res.status(200).json(FALLBACK_GENRES);
  }
});

router.get('/', (_req, res) => {
  return res.status(200).json({
    api: 'MusicSeerr API',
    version: '1.0',
  });
});

export default router;
