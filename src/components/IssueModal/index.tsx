import CreateIssueModal from '@app/components/IssueModal/CreateIssueModal';
import { Transition } from '@headlessui/react';
import type { MediaType } from '@server/constants/media';

interface IssueModalProps {
  show?: boolean;
  onCancel: () => void;
  mediaType: MediaType;
  /** MusicBrainz MBID of the artist or release group (album). */
  mbid: string;
  issueId?: never;
}

const IssueModal = ({ show, mediaType, onCancel, mbid }: IssueModalProps) => (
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
    <CreateIssueModal mediaType={mediaType} onCancel={onCancel} mbid={mbid} />
  </Transition>
);

export default IssueModal;
