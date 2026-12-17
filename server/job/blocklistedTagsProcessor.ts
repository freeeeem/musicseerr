import MusicBrainzAPI from '@server/api/musicbrainz';
import type { MbReleaseGroup } from '@server/api/musicbrainz/interfaces';
import { MediaType } from '@server/constants/media';
import dataSource from '@server/datasource';
import { Blocklist } from '@server/entity/Blocklist';
import Media from '@server/entity/Media';
import type {
  RunnableScanner,
  StatusBase,
} from '@server/lib/scanners/baseScanner';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import type { EntityManager } from 'typeorm';

const MB_API_DELAY_MS = 1100; // MusicBrainz rate limit is 1 req/sec

class AbortTransaction extends Error {}

class BlocklistedTagProcessor implements RunnableScanner<StatusBase> {
  private running = false;
  private progress = 0;
  private total = 0;

  public async run() {
    this.running = true;

    try {
      await dataSource.transaction(async (em) => {
        await this.cleanBlocklist(em);
        await this.createBlocklistEntries(em);
      });
    } catch (err) {
      if (err instanceof AbortTransaction) {
        logger.info('Aborting job: Process Blocklisted Tags', {
          label: 'Jobs',
        });
      } else {
        throw err;
      }
    } finally {
      this.reset();
    }
  }

  public status(): StatusBase {
    return {
      running: this.running,
      progress: this.progress,
      total: this.total,
    };
  }

  public cancel() {
    this.running = false;
    this.progress = 0;
    this.total = 0;
  }

  private reset() {
    this.cancel();
  }

  private async createBlocklistEntries(em: EntityManager) {
    const mb = new MusicBrainzAPI();

    const settings = getSettings();
    const blocklistedTags = settings.main.blocklistedTags;
    const blocklistedTagsArr = blocklistedTags
      .split(',')
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);

    if (blocklistedTags.length === 0 || blocklistedTagsArr.length === 0) {
      return;
    }

    const pageLimit = settings.main.blocklistedTagsLimit;

    // The maximum number of queries we're expected to execute
    this.total = blocklistedTagsArr.length * pageLimit;

    const seen = new Set<string>();

    for (const tag of blocklistedTagsArr) {
      for (let page = 1; page <= pageLimit; page++) {
        if (!this.running) {
          throw new AbortTransaction();
        }

        try {
          // MusicBrainz tags are searchable via the release-group search;
          // a plain tag string matches release groups carrying that tag/title.
          const { releaseGroups, count } = await mb.searchReleaseGroups(
            tag,
            page,
            20
          );

          await this.processResults(releaseGroups, tag, em, seen);

          this.progress++;

          if (page * 20 >= count) {
            break;
          }

          await new Promise((res) => setTimeout(res, MB_API_DELAY_MS));
        } catch (error) {
          logger.error('Error processing tag in blocklisted tags', {
            label: 'Blocklisted Tags Processor',
            tag,
            errorMessage: error.message,
          });
          break;
        }
      }
    }
  }

  private async processResults(
    releaseGroups: MbReleaseGroup[],
    tag: string,
    em: EntityManager,
    seen: Set<string>
  ) {
    const blocklistRepository = em.getRepository(Blocklist);

    for (const rg of releaseGroups) {
      if (seen.has(rg.id)) {
        continue;
      }
      seen.add(rg.id);

      const blocklistEntry = await blocklistRepository.findOne({
        where: { mbid: rg.id, mediaType: MediaType.ALBUM },
      });

      if (blocklistEntry) {
        // Don't mark manual blocklists with tags
        // If media wasn't previously blocklisted for this tag, add the tag to the media's blocklist
        if (
          blocklistEntry.blocklistedTags &&
          !blocklistEntry.blocklistedTags.includes(`,${tag},`)
        ) {
          await blocklistRepository.update(blocklistEntry.id, {
            blocklistedTags: `${blocklistEntry.blocklistedTags}${tag},`,
          });
        }
      } else {
        // Media wasn't previously blocklisted, add it to the blocklist
        await Blocklist.addToBlocklist(
          {
            blocklistRequest: {
              mediaType: MediaType.ALBUM,
              title: rg.title,
              mbid: rg.id,
              blocklistedTags: `,${tag},`,
            },
          },
          em
        );
      }
    }
  }

  private async cleanBlocklist(em: EntityManager) {
    // Remove blocklist and media entries blocklisted by tags
    const mediaRepository = em.getRepository(Media);
    const mediaToRemove = await mediaRepository
      .createQueryBuilder('media')
      .innerJoinAndSelect(
        Blocklist,
        'blist',
        'blist.mbid = media.mbid AND blist.mediaType = media.mediaType'
      )
      .where(`blist.blocklistedTags IS NOT NULL`)
      .getMany();

    // Batch removes so the query doesn't get too large
    for (let i = 0; i < mediaToRemove.length; i += 500) {
      await mediaRepository.remove(mediaToRemove.slice(i, i + 500)); // This also deletes the blocklist entries via cascading
    }
  }
}

const blocklistedTagsProcessor = new BlocklistedTagProcessor();

export default blocklistedTagsProcessor;
