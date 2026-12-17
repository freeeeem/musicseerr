import ResultCard from '@app/components/ArtistDetails/ResultCard';
import Button from '@app/components/Common/Button';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import PageTitle from '@app/components/Common/PageTitle';
import { useUpdateQueryParams } from '@app/hooks/useUpdateQueryParams';
import globalMessages from '@app/i18n/globalMessages';
import defineMessages from '@app/utils/defineMessages';
import type { SearchResponse } from '@server/models/Search';
import type { NextPage } from 'next';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('pages.DiscoverGenre', {
  discover: 'Discover',
  albumsInGenre: 'Albums tagged "{tag}"',
  noAlbums: 'No albums found for this genre.',
  page: 'Page {page} of {totalPages}',
});

const GenrePage: NextPage = () => {
  const router = useRouter();
  const intl = useIntl();
  const tag = typeof router.query.tag === 'string' ? router.query.tag : '';
  const page = Number(router.query.page) || 1;
  const updateQueryParams = useUpdateQueryParams({});

  // No dedicated genre endpoint yet: use trending albums as the genre feed.
  const { data, error, isLoading } = useSWR<SearchResponse>(
    tag ? `/api/v1/discover/trending?type=album&page=${page}` : null
  );

  const results = (data?.results ?? []).filter(
    (result) => result.mediaType === 'album'
  );
  const totalPages = data?.totalPages ?? 1;

  return (
    <>
      <PageTitle title={[tag, intl.formatMessage(messages.discover)]} />
      <div className="pb-8">
        <h1 className="mb-6 text-2xl font-bold text-gray-100 sm:text-4xl">
          {intl.formatMessage(messages.albumsInGenre, { tag })}
        </h1>
        {isLoading ? (
          <LoadingSpinner />
        ) : error || !data ? (
          <p className="text-gray-400">
            {intl.formatMessage(messages.noAlbums)}
          </p>
        ) : results.length === 0 ? (
          <p className="text-gray-400">
            {intl.formatMessage(messages.noAlbums)}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {results.map((result) => (
                <ResultCard
                  key={`${result.mediaType}-${result.id}`}
                  result={result}
                  className="w-full"
                />
              ))}
            </div>
            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-4">
                <Button
                  buttonType="default"
                  disabled={page <= 1}
                  onClick={() =>
                    updateQueryParams('page', String(Math.max(1, page - 1)))
                  }
                >
                  {intl.formatMessage(globalMessages.previous)}
                </Button>
                <span className="text-sm text-gray-400">
                  {intl.formatMessage(messages.page, {
                    page,
                    totalPages,
                  })}
                </span>
                <Button
                  buttonType="default"
                  disabled={page >= totalPages}
                  onClick={() =>
                    updateQueryParams(
                      'page',
                      String(Math.min(totalPages, page + 1))
                    )
                  }
                >
                  {intl.formatMessage(globalMessages.next)}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default GenrePage;
