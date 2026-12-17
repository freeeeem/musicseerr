import Button from '@app/components/Common/Button';
import useToasts from '@app/hooks/useToasts';
import globalMessages from '@app/i18n/globalMessages';
import defineMessages from '@app/utils/defineMessages';
import { ArrowDownTrayIcon, CheckIcon } from '@heroicons/react/24/outline';
import type { MediaType } from '@server/constants/media';
import { MediaRequestStatus } from '@server/constants/media';
import type Media from '@server/entity/Media';
import axios from 'axios';
import { useState } from 'react';
import { useIntl } from 'react-intl';
import { mutate } from 'swr';

const messages = defineMessages('components.RequestMediaButton', {
  requestSuccess: '<strong>{title}</strong> requested successfully!',
  requestError:
    'Something went wrong while submitting the request. Please try again.',
  duplicateError: '<strong>{title}</strong> has already been requested.',
});

interface RequestMediaButtonProps {
  mediaType: MediaType;
  /** MusicBrainz MBID of the artist or release group (album). */
  mbid: string;
  title: string;
  mediaInfo?: Media;
  onUpdate?: () => void;
}

/**
 * Request button for music media (artist/album). Posts to /api/v1/request
 * with the MBID as mediaId.
 */
const RequestMediaButton = ({
  mediaType,
  mbid,
  title,
  mediaInfo,
  onUpdate,
}: RequestMediaButtonProps) => {
  const intl = useIntl();
  const { addToast } = useToasts();
  const [isRequesting, setIsRequesting] = useState(false);

  const hasActiveRequest =
    mediaInfo?.hasActiveRequest ||
    (mediaInfo?.requests ?? []).some(
      (request) =>
        request.status === MediaRequestStatus.PENDING ||
        request.status === MediaRequestStatus.APPROVED
    );

  const submitRequest = async () => {
    setIsRequesting(true);
    try {
      await axios.post('/api/v1/request', {
        mediaType,
        mediaId: mbid,
      });
      addToast(
        <span>
          {intl.formatMessage(messages.requestSuccess, {
            title,
            strong: (msg: React.ReactNode) => <strong>{msg}</strong>,
          })}
        </span>,
        { appearance: 'success', autoDismiss: true }
      );
      await mutate('/api/v1/request/count');
      onUpdate?.();
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 409) {
        addToast(
          <span>
            {intl.formatMessage(messages.duplicateError, {
              title,
              strong: (msg: React.ReactNode) => <strong>{msg}</strong>,
            })}
          </span>,
          { appearance: 'warning', autoDismiss: true }
        );
      } else {
        addToast(intl.formatMessage(messages.requestError), {
          appearance: 'error',
          autoDismiss: true,
        });
      }
    } finally {
      setIsRequesting(false);
    }
  };

  if (hasActiveRequest) {
    return (
      <Button buttonType="success" disabled className="cursor-default">
        <CheckIcon />
        <span>{intl.formatMessage(globalMessages.requested)}</span>
      </Button>
    );
  }

  return (
    <Button
      buttonType="primary"
      onClick={submitRequest}
      disabled={isRequesting}
    >
      <ArrowDownTrayIcon />
      <span>
        {isRequesting
          ? intl.formatMessage(globalMessages.requesting)
          : intl.formatMessage(globalMessages.request)}
      </span>
    </Button>
  );
};

export default RequestMediaButton;
