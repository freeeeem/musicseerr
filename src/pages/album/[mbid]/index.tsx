import AlbumDetails from '@app/components/AlbumDetails';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import PageTitle from '@app/components/Common/PageTitle';
import ErrorPage from '@app/pages/_error';
import defineMessages from '@app/utils/defineMessages';
import type { AlbumDetails as AlbumDetailsData } from '@server/models/Album';
import type { NextPage } from 'next';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('pages.Album', {
  album: 'Album',
});

const AlbumPage: NextPage = () => {
  const router = useRouter();
  const intl = useIntl();
  const mbid = typeof router.query.mbid === 'string' ? router.query.mbid : '';

  const { data, error, isLoading } = useSWR<AlbumDetailsData>(
    mbid ? `/api/v1/album/${mbid}` : null
  );

  if (!mbid || error) {
    return <ErrorPage statusCode={404} />;
  }

  return (
    <>
      <PageTitle title={data?.title ?? intl.formatMessage(messages.album)} />
      <div className="pb-8">
        {isLoading || !data ? (
          <LoadingSpinner />
        ) : (
          <AlbumDetails album={data} />
        )}
      </div>
    </>
  );
};

export default AlbumPage;
