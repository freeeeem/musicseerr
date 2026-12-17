import ResultCard from '@app/components/ArtistDetails/ResultCard';
import Button from '@app/components/Common/Button';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import PageTitle from '@app/components/Common/PageTitle';
import { useUpdateQueryParams } from '@app/hooks/useUpdateQueryParams';
import globalMessages from '@app/i18n/globalMessages';
import defineMessages from '@app/utils/defineMessages';
import { MagnifyingGlassIcon } from '@heroicons/react/24/solid';
import type { SearchResponse } from '@server/models/Search';
import type { NextPage } from 'next';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('pages.Search', {
  search: 'Search',
  searchPlaceholder: 'Search artists & albums…',
  searchResults: 'Results for "{query}"',
  noResults: 'No artists or albums matched your search.',
  page: 'Page {page} of {totalPages}',
});

const SearchPage: NextPage = () => {
  const router = useRouter();
  const intl = useIntl();
  const queryParam =
    typeof router.query.query === 'string' ? router.query.query : '';
  const page = Number(router.query.page) || 1;
  const updateQueryParams = useUpdateQueryParams({});

  const [searchInput, setSearchInput] = useState(queryParam);

  useEffect(() => {
    setSearchInput(queryParam);
  }, [queryParam]);

  const { data, error, isLoading } = useSWR<SearchResponse>(
    queryParam
      ? `/api/v1/search?query=${encodeURIComponent(queryParam)}&page=${page}`
      : null
  );

  const totalPages = data?.totalPages ?? 1;

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      updateQueryParams('query', searchInput.trim());
      updateQueryParams('page', '1');
    }
  };

  return (
    <>
      <PageTitle title={intl.formatMessage(messages.search)} />
      <div className="pb-8">
        <h1 className="mb-6 text-2xl font-bold text-gray-100 sm:text-4xl">
          {intl.formatMessage(messages.search)}
        </h1>
        <form onSubmit={submitSearch} className="mb-8 flex gap-2">
          <div className="relative flex-1">
            <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
              <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />
            </div>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={intl.formatMessage(messages.searchPlaceholder)}
              className="block w-full rounded-full border border-gray-600 bg-gray-900/80 py-2 pl-10 pr-4 text-white placeholder-gray-400 hover:border-gray-500 focus:border-gray-500 focus:outline-none focus:ring-0"
            />
          </div>
          <Button buttonType="primary" type="submit">
            {intl.formatMessage(messages.search)}
          </Button>
        </form>

        {!queryParam ? null : isLoading ? (
          <LoadingSpinner />
        ) : error || !data || data.results.length === 0 ? (
          <p className="text-gray-400">
            {intl.formatMessage(messages.noResults)}
          </p>
        ) : (
          <>
            <h2 className="mb-4 text-xl font-bold text-gray-100">
              {intl.formatMessage(messages.searchResults, {
                query: queryParam,
              })}
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {data.results.map((result) => (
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
                  {intl.formatMessage(messages.page, { page, totalPages })}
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

export default SearchPage;
