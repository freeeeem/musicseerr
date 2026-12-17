import MusicBrainzAPI from '@server/api/musicbrainz';
import type {
  MbArtist,
  MbReleaseGroup,
} from '@server/api/musicbrainz/interfaces';
import { MediaType } from '@server/constants/media';
import { getRepository } from '@server/datasource';
import OverrideRule from '@server/entity/OverrideRule';
import type { User } from '@server/entity/User';
import { getSettings } from '@server/lib/settings';

export type OverrideRulesResult = {
  rootFolder: string | null;
  profileId: number | null;
  tags: number[] | null;
};

/**
 * MusicBrainz tag/genre names for the requested media, used to evaluate
 * genre/keyword override rules. Fetched lazily only when a rule needs them.
 */
async function getMusicTags(
  mediaType: MediaType,
  mbid?: string
): Promise<{ names: string[]; country?: string } | null> {
  if (!mbid) {
    return null;
  }

  try {
    const musicbrainz = new MusicBrainzAPI();
    if (mediaType === MediaType.ARTIST) {
      const artist: MbArtist = await musicbrainz.getArtist(mbid);
      return {
        names: [
          ...(artist.genres ?? []).map((g) => g.name),
          ...(artist.tags ?? []).map((t) => t.name),
        ],
        country: artist.country ?? artist.area?.['iso-3166-1']?.[0],
      };
    }

    const releaseGroup: MbReleaseGroup =
      await musicbrainz.getReleaseGroup(mbid);
    return {
      names: [
        ...(releaseGroup.genres ?? []).map((g) => g.name),
        ...(releaseGroup.tags ?? []).map((t) => t.name),
      ],
    };
  } catch {
    return null;
  }
}

async function overrideRules({
  mediaType,
  is4k,
  requestUser,
  tags = null,
  serviceId,
  mbid,
}: {
  mediaType: MediaType;
  is4k: boolean;
  requestUser: User;
  tags?: number[] | null;
  serviceId?: number;
  mbid?: string;
}): Promise<OverrideRulesResult> {
  const settings = getSettings();

  let rootFolder: string | null = null;
  let profileId: number | null = null;

  if (serviceId === undefined) {
    const defaultLidarrId = is4k
      ? settings.lidarr.find((l) => l.is4k && l.isDefault)?.id
      : settings.lidarr.find((l) => !l.is4k && l.isDefault)?.id;
    serviceId = defaultLidarrId;
  }

  const overrideRuleRepository = getRepository(OverrideRule);
  const rules =
    serviceId === undefined
      ? []
      : await overrideRuleRepository.find({
          where: { lidarrServiceId: serviceId },
        });

  // Lazily loaded MusicBrainz tags, only when a rule actually filters on them
  let musicTags: { names: string[]; country?: string } | null | undefined;
  const loadMusicTags = async () => {
    if (musicTags === undefined) {
      musicTags = await getMusicTags(mediaType, mbid);
    }
    return musicTags;
  };

  const appliedOverrideRules = [];

  for (const rule of rules) {
    if (
      rule.users &&
      !rule.users.split(',').some((userId) => Number(userId) === requestUser.id)
    ) {
      continue;
    }

    if (rule.genre || rule.keywords || rule.language) {
      const tags = await loadMusicTags();
      const names = (tags?.names ?? []).map((n) => n.toLowerCase());

      if (
        rule.genre &&
        !rule.genre
          .split(',')
          .some((genre) => names.includes(genre.trim().toLowerCase()))
      ) {
        continue;
      }
      if (
        rule.keywords &&
        !rule.keywords
          .split(',')
          .some((keyword) => names.includes(keyword.trim().toLowerCase()))
      ) {
        continue;
      }
      if (
        rule.language &&
        tags?.country?.toUpperCase() !== rule.language.trim().toUpperCase()
      ) {
        continue;
      }
    }

    appliedOverrideRules.push(rule);
  }

  // hacky way to prioritize rules
  // TODO: make this better
  const hasSpecificOverrideValue = (
    rule: OverrideRule,
    key: keyof OverrideRule
  ) => {
    const value = rule[key];
    if (value == null) return false;
    return typeof value !== 'string' || value.trim() !== '';
  };
  const prioritizedRule = appliedOverrideRules.sort((a, b) => {
    const keys: (keyof OverrideRule)[] = ['genre', 'language', 'keywords'];
    const aSpecificity = keys.filter((key) =>
      hasSpecificOverrideValue(a, key)
    ).length;
    const bSpecificity = keys.filter((key) =>
      hasSpecificOverrideValue(b, key)
    ).length;
    // Take the rule with the most specific condition first
    return bSpecificity - aSpecificity;
  })[0];

  if (prioritizedRule) {
    if (prioritizedRule.rootFolder) {
      rootFolder = prioritizedRule.rootFolder;
    }
    if (prioritizedRule.profileId) {
      profileId = prioritizedRule.profileId;
    }
    if (prioritizedRule.tags) {
      tags = [
        ...new Set([
          ...(tags || []),
          ...prioritizedRule.tags.split(',').map((tag) => Number(tag)),
        ]),
      ];
    }
  }

  return { rootFolder, profileId, tags };
}

export default overrideRules;
