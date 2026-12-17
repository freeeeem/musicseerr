import ArtistDetails from '@app/components/ArtistDetails';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import PageTitle from '@app/components/Common/PageTitle';
import ErrorPage from '@app/pages/_error';
import defineMessages from '@app/utils/defineMessages';
import type { ArtistDetails as ArtistDetailsData } from '@server/models/Artist';
import type { NextPage } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('pages.Artist', {
  artist: 'Artist',
  all: 'All',
  albums: 'Albums',
  eps: 'EPs',
  singles: 'Singles',
});

const DISCOGRAPHY_TYPES = [
  { value: 'all', label: messages.all },
  { value: 'album', label: messages.albums },
  { value: 'ep', label: messages.eps },
  { value: 'single', label: messages.singles },
] as const;

const ArtistPage: NextPage = () => {
  const router = useRouter();
  const intl = useIntl();
  const mbid = typeof router.query.mbid === 'string' ? router.query.mbid : '';
  const typeParam =
    typeof router.query.type === 'string' ? router.query.type : 'all';

  const { data, error, isLoading } = useSWR<ArtistDetailsData>(
    mbid
      ? `/api/v1/artist/${mbid}${typeParam !== 'all' ? `?type=${typeParam}` : ''}`
      : null
  );

  if (!mbid || error) {
    return <ErrorPage statusCode={404} />;
  }

  return (
    <>
      <PageTitle title={data?.name ?? intl.formatMessage(messages.artist)} />
      <div className="pb-8">
        {isLoading || !data ? (
          <LoadingSpinner />
        ) : (
          <>
            <div className="mb-6 flex flex-wrap gap-2">
              {DISCOGRAPHY_TYPES.map((type) => (
                <Link
                  key={type.value}
                  href={{
                    pathname: '/artist/[mbid]',
                    query: { mbid, type: type.value },
                  }}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 transition ${
                    typeParam === type.value
                      ? 'bg-indigo-600 text-white ring-indigo-500'
                      : 'bg-gray-800 text-gray-200 ring-gray-700 hover:bg-gray-700'
                  }`}
                >
                  {intl.formatMessage(type.label)}
                </Link>
              ))}
            </div>
            <ArtistDetails artist={data} />
          </>
        )}
      </div>
    </>
  );
};

export default ArtistPage;
