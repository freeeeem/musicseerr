import Spinner from '@app/assets/spinner.svg';
import Badge from '@app/components/Common/Badge';
import Tooltip from '@app/components/Common/Tooltip';
import DownloadBlock from '@app/components/DownloadBlock';
import useSettings from '@app/hooks/useSettings';
import { Permission, useUser } from '@app/hooks/useUser';
import globalMessages from '@app/i18n/globalMessages';
import defineMessages from '@app/utils/defineMessages';
import { MediaStatus, MediaType } from '@server/constants/media';
import { MediaServerType, ServerType } from '@server/constants/server';
import type { DownloadingItem } from '@server/lib/downloadtracker';
import { useIntl } from 'react-intl';

const messages = defineMessages('components.StatusBadge', {
  status: '{status}',
  status4k: '4K {status}',
  playonplex: 'Play on {mediaServerName}',
  openinlidarr: 'Open in Lidarr',
  managemedia: 'Manage {mediaType}',
});

interface StatusBadgeProps {
  status?: MediaStatus;
  downloadItem?: DownloadingItem[];
  is4k?: boolean;
  inProgress?: boolean;
  plexUrl?: string;
  serviceUrl?: string;
  mbid?: string;
  mediaType?: MediaType;
  title?: string | string[];
  statusLabelOverride?: string;
}

const StatusBadge = ({
  status,
  downloadItem = [],
  is4k = false,
  inProgress = false,
  plexUrl,
  serviceUrl,
  mbid,
  mediaType,
  title,
  statusLabelOverride,
}: StatusBadgeProps) => {
  const intl = useIntl();
  const { hasPermission } = useUser();
  const settings = useSettings();

  let mediaLink: string | undefined;
  let mediaLinkDescription: string | undefined;

  const calculateDownloadProgress = (media: DownloadingItem) => {
    return Math.round(((media?.size - media?.sizeLeft) / media?.size) * 100);
  };

  if (
    mediaType &&
    plexUrl &&
    hasPermission(Permission.REQUEST, { type: 'or' })
  ) {
    mediaLink = plexUrl;
    mediaLinkDescription = intl.formatMessage(messages.playonplex, {
      mediaServerName:
        settings.currentSettings.mediaServerType === MediaServerType.EMBY
          ? ServerType.EMBY
          : settings.currentSettings.mediaServerType === MediaServerType.PLEX
            ? ServerType.PLEX
            : ServerType.JELLYFIN,
    });
  } else if (hasPermission(Permission.MANAGE_REQUESTS)) {
    if (mediaType && mbid) {
      mediaLink = `/${mediaType}/${mbid}?manage=1`;
      mediaLinkDescription = intl.formatMessage(messages.managemedia, {
        mediaType: intl.formatMessage(
          mediaType === MediaType.ARTIST
            ? globalMessages.artist
            : globalMessages.album
        ),
      });
    } else if (hasPermission(Permission.ADMIN) && serviceUrl) {
      mediaLink = serviceUrl;
      mediaLinkDescription = intl.formatMessage(messages.openinlidarr);
    }
  }

  const tooltipContent =
    downloadItem.length === 1 ? (
      <DownloadBlock
        downloadItem={downloadItem[0]}
        title={Array.isArray(title) ? title[0] : title}
      />
    ) : (
      <ul>
        {downloadItem.map((item, index) => (
          <li
            key={`dl-status-${item.externalId}-${index}`}
            className="border-b border-gray-700 last:border-b-0"
          >
            <DownloadBlock
              downloadItem={item}
              title={Array.isArray(title) ? title[index] : title}
            />
          </li>
        ))}
      </ul>
    );

  const badgeDownloadProgress = (
    <div
      className={`absolute left-0 top-0 z-10 flex h-full ${
        status === MediaStatus.DELETED
          ? 'bg-red-600/80'
          : status === MediaStatus.PROCESSING
            ? 'bg-indigo-500/80'
            : 'bg-green-500/80'
      } transition-all duration-200 ease-in-out`}
      style={{
        width: `${
          downloadItem ? calculateDownloadProgress(downloadItem[0]) : 0
        }%`,
      }}
    />
  );

  const statusLabel = (badgeType: 'success' | 'primary' | 'danger') => {
    const msg = is4k ? messages.status4k : messages.status;
    if (badgeType === 'success') {
      return intl.formatMessage(msg, {
        status: inProgress
          ? intl.formatMessage(globalMessages.processing)
          : status === MediaStatus.PARTIALLY_AVAILABLE
            ? intl.formatMessage(globalMessages.partiallyavailable)
            : intl.formatMessage(globalMessages.available),
      });
    }
    if (badgeType === 'primary') {
      return intl.formatMessage(msg, {
        status: inProgress
          ? intl.formatMessage(globalMessages.processing)
          : intl.formatMessage(globalMessages.requested),
      });
    }
    return intl.formatMessage(msg, {
      status: inProgress
        ? intl.formatMessage(globalMessages.processing)
        : intl.formatMessage(globalMessages.deleted),
    });
  };

  const progressBadge = (badgeType: 'success' | 'primary' | 'danger') => (
    <Tooltip
      content={inProgress ? tooltipContent : mediaLinkDescription}
      className={`${
        inProgress && 'hidden max-h-96 w-96 overflow-y-auto sm:block'
      }`}
      tooltipConfig={{
        ...(inProgress && { interactive: true, delayHide: 100 }),
      }}
    >
      <Badge
        badgeType={badgeType}
        href={mediaLink}
        className={`${
          inProgress && 'relative !bg-gray-700/80 !px-0 hover:!bg-gray-700'
        } overflow-hidden`}
      >
        {inProgress && badgeDownloadProgress}
        <div
          className={`relative z-20 flex items-center ${inProgress && 'px-2'}`}
        >
          <span>{statusLabel(badgeType)}</span>
          {inProgress && <Spinner className="ml-1 h-3 w-3" />}
        </div>
      </Badge>
    </Tooltip>
  );

  switch (status) {
    case MediaStatus.AVAILABLE:
      return progressBadge('success');

    case MediaStatus.PARTIALLY_AVAILABLE:
      return progressBadge('success');

    case MediaStatus.PROCESSING:
      return progressBadge('primary');

    case MediaStatus.PENDING:
      return (
        <Tooltip content={mediaLinkDescription}>
          <Badge badgeType="warning" href={mediaLink}>
            {intl.formatMessage(is4k ? messages.status4k : messages.status, {
              status: intl.formatMessage(globalMessages.pending),
            })}
          </Badge>
        </Tooltip>
      );

    case MediaStatus.BLOCKLISTED:
      return (
        <Tooltip content={mediaLinkDescription}>
          <Badge badgeType="danger" href={mediaLink}>
            {intl.formatMessage(is4k ? messages.status4k : messages.status, {
              status:
                statusLabelOverride ??
                intl.formatMessage(globalMessages.blocklisted),
            })}
          </Badge>
        </Tooltip>
      );

    case MediaStatus.DELETED:
      return progressBadge('danger');

    default:
      return null;
  }
};

export default StatusBadge;
