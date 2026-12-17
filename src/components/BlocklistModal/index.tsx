import Modal from '@app/components/Common/Modal';
import globalMessages from '@app/i18n/globalMessages';
import defineMessages from '@app/utils/defineMessages';
import { Transition } from '@headlessui/react';

import type { MediaType } from '@server/constants/media';
import type { AlbumDetails } from '@server/models/Album';
import type { ArtistDetails } from '@server/models/Artist';
import axios from 'axios';
import { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';

interface BlocklistModalProps {
  /** MusicBrainz MBID of the artist or release group (album). */
  mbid: string;
  type: MediaType;
  show: boolean;
  onComplete?: () => void;
  onCancel?: () => void;
  isUpdating?: boolean;
}

const messages = defineMessages('component.BlocklistModal', {
  blocklisting: 'Blocklisting',
});

type MusicDetails = ArtistDetails | AlbumDetails;

const isArtist = (data: MusicDetails | null): data is ArtistDetails => {
  return data !== null && data.mediaType === 'artist';
};

const BlocklistModal = ({
  mbid,
  type,
  show,
  onComplete,
  onCancel,
  isUpdating,
}: BlocklistModalProps) => {
  const intl = useIntl();
  const [data, setData] = useState<MusicDetails | null>(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      if (!show) return;
      try {
        setError(null);
        const response = await axios.get(`/api/v1/${type}/${mbid}`);
        setData(response.data);
      } catch (err) {
        setError(err);
      }
    })();
  }, [show, mbid, type]);

  const title = isArtist(data) ? data.name : data?.title;
  const backdrop = isArtist(data) ? data.image : data?.coverArt;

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
      <Modal
        loading={!data && !error}
        backgroundClickable
        title={`${intl.formatMessage(globalMessages.blocklist)} ${
          type === 'artist'
            ? intl.formatMessage(globalMessages.artist)
            : intl.formatMessage(globalMessages.album)
        }`}
        subTitle={title}
        onCancel={onCancel}
        onOk={onComplete}
        okText={
          isUpdating
            ? intl.formatMessage(messages.blocklisting)
            : intl.formatMessage(globalMessages.blocklist)
        }
        okButtonType="danger"
        okDisabled={isUpdating}
        backdrop={backdrop}
      />
    </Transition>
  );
};

export default BlocklistModal;
