import { MediaStatus, MediaType } from '@server/constants/media';
import type Media from '@server/entity/Media';
import type { DownloadingItem } from '@server/lib/downloadtracker';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getRequestDownloadStatus,
  mediaRefreshInterval,
} from './refreshIntervalHelper';

const createDownloadItem = (
  overrides: Partial<DownloadingItem> & Pick<DownloadingItem, 'downloadId'>
): DownloadingItem => ({
  mediaType: MediaType.ALBUM,
  externalId: 1,
  size: 1000,
  sizeLeft: 500,
  status: 'downloading',
  timeLeft: '00:05:00',
  estimatedCompletionTime: new Date('2026-01-01T00:00:00Z'),
  title: 'Test Album',
  ...overrides,
});

describe('getRequestDownloadStatus', () => {
  it('returns an empty array when downloadStatus is undefined', () => {
    const downloadItem = getRequestDownloadStatus(undefined);

    assert.deepEqual(downloadItem, []);
  });

  it('returns all items when downloadStatus is set', () => {
    const artistDownload = createDownloadItem({
      downloadId: 'artist-1',
      mediaType: MediaType.ARTIST,
    });
    const albumDownload = createDownloadItem({ downloadId: 'album-1' });
    const downloads = [artistDownload, albumDownload];

    const downloadItem = getRequestDownloadStatus(downloads);

    assert.deepEqual(downloadItem, downloads);
  });
});

const createMedia = (overrides: Partial<Media> = {}): Media =>
  ({
    id: 1,
    status: MediaStatus.UNKNOWN,
    status4k: MediaStatus.UNKNOWN,
    downloadStatus: [],
    downloadStatus4k: [],
    ...overrides,
  }) as unknown as Media;

describe('mediaRefreshInterval', () => {
  it('keeps polling while the media is processing after its download leaves the queue', () => {
    const sawDownload = { current: false };

    mediaRefreshInterval(
      createMedia({
        status: MediaStatus.PROCESSING,
        downloadStatus: [createDownloadItem({ downloadId: 'album-1' })],
      }),
      sawDownload,
      15000
    );

    assert.equal(
      mediaRefreshInterval(
        createMedia({ status: MediaStatus.PROCESSING }),
        sawDownload,
        15000
      ),
      15000
    );
  });

  it('does not poll processing media when no download was seen', () => {
    assert.equal(
      mediaRefreshInterval(
        createMedia({ status: MediaStatus.PROCESSING }),
        { current: false },
        15000
      ),
      0
    );
  });

  it('stops polling once the media is available', () => {
    assert.equal(
      mediaRefreshInterval(
        createMedia({ status: MediaStatus.AVAILABLE }),
        { current: true },
        15000
      ),
      0
    );
  });

  it('keeps polling while the media is partially available and a download was seen', () => {
    assert.equal(
      mediaRefreshInterval(
        createMedia({
          status: MediaStatus.PARTIALLY_AVAILABLE,
        }),
        { current: true },
        15000
      ),
      0
    );
  });
});
