import ResultCard from '@app/components/ArtistDetails/ResultCard';
import CachedImage from '@app/components/Common/CachedImage';
import PageTitle from '@app/components/Common/PageTitle';
import StatusBadgeMini from '@app/components/Common/StatusBadgeMini';
import Slider from '@app/components/Slider';
import defineMessages from '@app/utils/defineMessages';
import { MediaStatus, MediaType } from '@server/constants/media';
import type Media from '@server/entity/Media';
import type { PaginatedResponse } from '@server/interfaces/api/common';
import type { SearchResponse } from '@server/models/Search';
import type { NextPage } from 'next';
import Link from 'next/link';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('pages.Discover', {
  discover: 'Discover',
  trendingArtists: 'Trending Artists',
  trendingAlbums: 'Trending Albums',
  newReleases: 'New Releases',
  recentlyAdded: 'Recently Added',
  genres: 'Genres',
  emptySection: 'Nothing here right now. Check back later!',
  artist: 'Artist',
  album: 'Album',
  added: 'Added {date}',
});

interface DiscoverSliderProps {
  title: string;
  endpoint: string;
}

/** Horizontal slider of music results (artists or albums) from a discover endpoint. */
const DiscoverSlider = ({ title, endpoint }: DiscoverSliderProps) => {
  const intl = useIntl();
  const { data, error, isLoading } = useSWR<SearchResponse>(endpoint);

  return (
    <section className="mt-8">
      <h2 className="mb-4 text-xl font-bold text-gray-100 sm:text-2xl">
        {title}
      </h2>
      {error ? (
        <p className="text-gray-400">
          {intl.formatMessage(messages.emptySection)}
        </p>
      ) : (
        <Slider
          sliderKey={endpoint}
          isLoading={isLoading}
          isEmpty={!data || data.results.length === 0}
          emptyMessage={intl.formatMessage(messages.emptySection)}
          items={(data?.results ?? []).map((result) => (
            <ResultCard
              key={`${result.mediaType}-${result.id}`}
              result={result}
            />
          ))}
        />
      )}
    </section>
  );
};

interface RecentlyAddedResponse extends PaginatedResponse {
  results: Media[];
}

/** Card for a recently added library item (Media entity carries only the MBID). */
const RecentlyAddedCard = ({ media }: { media: Media }) => {
  const intl = useIntl();
  const isArtist = media.mediaType === MediaType.ARTIST;
  const href = isArtist ? `/artist/${media.mbid}` : `/album/${media.mbid}`;
  const showStatus =
    media.status !== MediaStatus.UNKNOWN &&
    media.status !== MediaStatus.DELETED;

  return (
    <Link
      href={href}
      className="group relative block w-36 shrink-0 overflow-hidden rounded-xl bg-gray-800 shadow ring-1 ring-gray-700 transition duration-300 hover:ring-gray-500 sm:w-44"
    >
      <div className="relative w-full" style={{ paddingBottom: '100%' }}>
        <CachedImage
          type="tmdb"
          src="/images/seerr_poster_not_found.png"
          alt={
            isArtist
              ? intl.formatMessage(messages.artist)
              : intl.formatMessage(messages.album)
          }
          fill
          sizes="(max-width: 640px) 144px, 176px"
          className="object-cover opacity-60"
        />
        {showStatus && (
          <div className="absolute right-1.5 top-1.5 z-10">
            <StatusBadgeMini status={media.status} shrink />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-gray-900/95 via-gray-900/60 to-transparent p-2 pt-6">
          <div className="truncate text-sm font-bold text-white">
            {isArtist
              ? intl.formatMessage(messages.artist)
              : intl.formatMessage(messages.album)}
          </div>
          <div className="truncate text-xs text-gray-300">
            {media.mediaAddedAt
              ? intl.formatMessage(messages.added, {
                  date: new Date(media.mediaAddedAt).toLocaleDateString(),
                })
              : media.mbid.slice(0, 8)}
          </div>
        </div>
      </div>
    </Link>
  );
};

const RecentlyAddedSlider = () => {
  const intl = useIntl();
  const { data, error, isLoading } = useSWR<RecentlyAddedResponse>(
    '/api/v1/discover/recently-added?take=20&skip=0'
  );

  return (
    <section className="mt-8">
      <h2 className="mb-4 text-xl font-bold text-gray-100 sm:text-2xl">
        {intl.formatMessage(messages.recentlyAdded)}
      </h2>
      {error ? (
        <p className="text-gray-400">
          {intl.formatMessage(messages.emptySection)}
        </p>
      ) : (
        <Slider
          sliderKey="recently-added"
          isLoading={isLoading}
          isEmpty={!data || data.results.length === 0}
          emptyMessage={intl.formatMessage(messages.emptySection)}
          items={(data?.results ?? []).map((media) => (
            <RecentlyAddedCard key={media.id} media={media} />
          ))}
        />
      )}
    </section>
  );
};

const GenreList = () => {
  const intl = useIntl();
  const { data: genres } = useSWR<{ name: string }[]>('/api/v1/genres');

  if (!genres || genres.length === 0) {
    return null;
  }

  return (
    <section className="mt-8">
      <h2 className="mb-4 text-xl font-bold text-gray-100 sm:text-2xl">
        {intl.formatMessage(messages.genres)}
      </h2>
      <div className="flex flex-wrap gap-2">
        {genres.map((genre) => (
          <Link
            key={genre.name}
            href={`/discover/genre/${encodeURIComponent(genre.name)}`}
            className="rounded-full bg-gray-800 px-3 py-1.5 text-sm font-semibold text-gray-200 ring-1 ring-gray-700 transition hover:bg-gray-700"
          >
            {genre.name}
          </Link>
        ))}
      </div>
    </section>
  );
};

const DiscoverPage: NextPage = () => {
  const intl = useIntl();

  return (
    <>
      <PageTitle title={intl.formatMessage(messages.discover)} />
      <div className="pb-8">
        <h1 className="mb-2 text-2xl font-bold text-gray-100 sm:text-4xl">
          {intl.formatMessage(messages.discover)}
        </h1>
        <DiscoverSlider
          title={intl.formatMessage(messages.trendingArtists)}
          endpoint="/api/v1/discover/trending?type=artist&page=1"
        />
        <DiscoverSlider
          title={intl.formatMessage(messages.trendingAlbums)}
          endpoint="/api/v1/discover/trending?type=album&page=1"
        />
        <DiscoverSlider
          title={intl.formatMessage(messages.newReleases)}
          endpoint="/api/v1/discover/new-releases?page=1&days=30"
        />
        <RecentlyAddedSlider />
        <GenreList />
      </div>
    </>
  );
};

export default DiscoverPage;
