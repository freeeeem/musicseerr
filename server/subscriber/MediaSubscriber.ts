import { MediaRequestStatus, MediaStatus } from '@server/constants/media';
import Media from '@server/entity/Media';
import { MediaRequest } from '@server/entity/MediaRequest';
import logger from '@server/logger';
import { withNestedTransaction } from '@server/utils/nestedTransaction';
import type {
  EntityManager,
  EntitySubscriberInterface,
  UpdateEvent,
} from 'typeorm';
import { EventSubscriber, In } from 'typeorm';

@EventSubscriber()
export class MediaSubscriber implements EntitySubscriberInterface<Media> {
  private async completePendingRequests(
    manager: EntityManager,
    event: Media,
    is4k: boolean
  ) {
    const requestRepository = manager.getRepository(MediaRequest);

    const requests = await requestRepository.find({
      where: {
        media: { id: event.id },
        status: MediaRequestStatus.PENDING,
        is4k,
      },
    });

    // Not APPROVED, as that would send it to Lidarr
    for (const request of requests) {
      request.status = MediaRequestStatus.COMPLETED;
      await requestRepository.save(request);
    }
  }

  private async updateRelatedMediaRequest(
    manager: EntityManager,
    event: Media,
    is4k: boolean
  ) {
    const requestRepository = manager.getRepository(MediaRequest);

    const relatedRequests = await requestRepository.find({
      relations: {
        media: true,
      },
      where: {
        media: { id: event.id },
        status: In([MediaRequestStatus.APPROVED, MediaRequestStatus.FAILED]),
        is4k,
      },
    });

    // Check the media entity status and if available
    // or deleted, set the related request to completed
    if (relatedRequests.length > 0) {
      const completedRequests: MediaRequest[] = [];

      for (const request of relatedRequests) {
        const shouldComplete =
          event[request.is4k ? 'status4k' : 'status'] ===
            MediaStatus.AVAILABLE ||
          event[request.is4k ? 'status4k' : 'status'] === MediaStatus.DELETED;

        if (shouldComplete) {
          request.status = MediaRequestStatus.COMPLETED;
          completedRequests.push(request);
        }
      }

      // A batched save would run each afterUpdate concurrently on this connection
      for (const request of completedRequests) {
        await requestRepository.save(request);
      }
    }
  }

  public async afterUpdate(event: UpdateEvent<Media>): Promise<void> {
    if (!event.entity || !event.databaseEntity) {
      return;
    }

    // After the update so request subscribers read the media as available
    try {
      if (
        event.entity.status === MediaStatus.AVAILABLE &&
        event.databaseEntity.status === MediaStatus.PENDING
      ) {
        await withNestedTransaction(event.manager, async (manager) => {
          await this.completePendingRequests(
            manager,
            event.entity as Media,
            false
          );
        });
      }
    } catch (e) {
      logger.error(
        'Error while completing pending requests in afterUpdate subscriber',
        {
          label: 'Media',
          mediaId: event.entity.id,
          is4k: false,
          errorMessage: e instanceof Error ? e.message : String(e),
        }
      );
    }

    try {
      if (
        event.entity.status4k === MediaStatus.AVAILABLE &&
        event.databaseEntity.status4k === MediaStatus.PENDING
      ) {
        await withNestedTransaction(event.manager, async (manager) => {
          await this.completePendingRequests(
            manager,
            event.entity as Media,
            true
          );
        });
      }
    } catch (e) {
      logger.error(
        'Error while completing pending requests in afterUpdate subscriber',
        {
          label: 'Media',
          mediaId: event.entity.id,
          is4k: true,
          errorMessage: e instanceof Error ? e.message : String(e),
        }
      );
    }

    const validStatuses = [
      MediaStatus.PARTIALLY_AVAILABLE,
      MediaStatus.AVAILABLE,
      MediaStatus.DELETED,
    ];

    try {
      if (
        event.entity.status !== event.databaseEntity?.status &&
        validStatuses.includes(event.entity.status)
      ) {
        await withNestedTransaction(event.manager, async (manager) => {
          await this.updateRelatedMediaRequest(
            manager,
            event.entity as Media,
            false
          );
        });
      }
    } catch (e) {
      logger.error(
        'Error while updating related requests in afterUpdate subscriber',
        {
          label: 'Media',
          mediaId: event.entity.id,
          is4k: false,
          errorMessage: e instanceof Error ? e.message : String(e),
        }
      );
    }

    try {
      if (
        event.entity.status4k !== event.databaseEntity?.status4k &&
        validStatuses.includes(event.entity.status4k)
      ) {
        await withNestedTransaction(event.manager, async (manager) => {
          await this.updateRelatedMediaRequest(
            manager,
            event.entity as Media,
            true
          );
        });
      }
    } catch (e) {
      logger.error(
        'Error while updating related requests in afterUpdate subscriber',
        {
          label: 'Media',
          mediaId: event.entity.id,
          is4k: true,
          errorMessage: e instanceof Error ? e.message : String(e),
        }
      );
    }
  }

  public listenTo(): typeof Media {
    return Media;
  }
}
