import MusicRequestModal from '@app/components/RequestModal/MusicRequestModal';
import { Transition } from '@headlessui/react';
import type { MediaStatus, MediaType } from '@server/constants/media';
import type { MediaRequest } from '@server/entity/MediaRequest';
import type { NonFunctionProperties } from '@server/interfaces/api/common';

interface RequestModalProps {
  show: boolean;
  type: MediaType;
  /** MusicBrainz MBID of the artist or release group (album). */
  mbid: string;
  is4k?: boolean;
  editRequest?: NonFunctionProperties<MediaRequest>;
  onComplete?: (newStatus: MediaStatus) => void;
  onCancel?: () => void;
  onUpdating?: (isUpdating: boolean) => void;
}

const RequestModal = ({
  type,
  show,
  mbid,
  is4k,
  editRequest,
  onComplete,
  onUpdating,
  onCancel,
}: RequestModalProps) => {
  return (
    <Transition
      as="div"
      enter="transition-opacity duration-300"
      enterFrom="opacity-0"
      enterTo="opacity-100"
      leave="transition-opacity duration-300"
      leaveFrom="opacity-100"
      leaveTo="opacity-0"
      show={show}
    >
      <MusicRequestModal
        onComplete={onComplete}
        onCancel={onCancel}
        mbid={mbid}
        type={type}
        onUpdating={onUpdating}
        is4k={is4k}
        editRequest={editRequest}
      />
    </Transition>
  );
};

export default RequestModal;
