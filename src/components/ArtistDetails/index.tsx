import CachedImage from '@app/components/Common/CachedImage';
import defineMessages from '@app/utils/defineMessages';
import { StarIcon } from '@heroicons/react/24/solid';
import { MediaType } from '@server/constants/media';
import type { ArtistDetails as ArtistDetailsData } from '@server/models/Artist';
import Link from 'next/link';
import { useIntl } from 'react-intl';
import RequestMediaButton from './RequestMediaButton';
import ResultCard, { MUSIC_PLACEHOLDER_IMAGE } from './ResultCard';

const messages = defineMessages('components.ArtistDetails', {
  artist: 'Artist',
  type: 'Type',
  country: 'Country',
  area: 'Area',
  gender: 'Gender',
  yearsActive: 'Years Active',
  genres: 'Genres',
  rating: 'Rating',
  externalLinks: 'External Links',
  discography: 'Discography',
  noAlbums: 'No albums found for this artist.',
  noGenres: 'No genres listed.',
  noLinks: 'No external links.',
  votes: 'votes',
});

interface ArtistDetailsProps {
  artist: ArtistDetailsData;
}

const ArtistDetails = ({ artist }: ArtistDetailsProps) => {
  const intl = useIntl();

  const yearsActive =
    artist.beginYear || artist.endYear
      ? `${artist.beginYear ?? '?'}${artist.endYear ? ` – ${artist.endYear}` : ' – present'}`
      : undefined;

  const metaRows: { label: string; value: React.ReactNode }[] = [
    { label: intl.formatMessage(messages.type), value: artist.type },
    { label: intl.formatMessage(messages.country), value: artist.country },
    { label: intl.formatMessage(messages.area), value: artist.area },
    { label: intl.formatMessage(messages.gender), value: artist.gender },
    { label: intl.formatMessage(messages.yearsActive), value: yearsActive },
  ].filter((row) => row.value);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6 md:flex-row">
        <div className="relative w-40 shrink-0 md:w-64">
          <div
            className="relative w-full overflow-hidden rounded-xl bg-gray-800 shadow ring-1 ring-gray-700"
            style={{ paddingBottom: '100%' }}
          >
            <CachedImage
              type="tmdb"
              src={artist.image || MUSIC_PLACEHOLDER_IMAGE}
              alt={artist.name}
              fill
              sizes="(max-width: 768px) 160px, 256px"
              className="object-cover"
            />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold text-white sm:text-4xl">
            {artist.name}
            {artist.disambiguation && (
              <span className="ml-2 text-lg font-normal text-gray-400">
                ({artist.disambiguation})
              </span>
            )}
          </h1>

          {artist.rating !== undefined && (
            <div className="mt-2 flex items-center gap-2 text-yellow-400">
              <StarIcon className="h-5 w-5" />
              <span className="text-lg font-semibold">
                {artist.rating.toFixed(1)}
              </span>
              {artist.voteCount !== undefined && (
                <span className="text-sm text-gray-400">
                  ({artist.voteCount} {intl.formatMessage(messages.votes)})
                </span>
              )}
            </div>
          )}

          <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
            {metaRows.map((row) => (
              <div key={row.label} className="flex gap-2 text-sm">
                <dt className="w-28 shrink-0 font-semibold text-gray-400">
                  {row.label}
                </dt>
                <dd className="text-gray-100">{row.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-4">
            <h2 className="text-sm font-semibold text-gray-400">
              {intl.formatMessage(messages.genres)}
            </h2>
            {artist.genres.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {artist.genres.map((genre) => (
                  <Link
                    key={genre}
                    href={`/discover/genre/${encodeURIComponent(genre)}`}
                    className="rounded-full bg-gray-800 px-3 py-1 text-xs font-semibold text-gray-200 ring-1 ring-gray-700 transition hover:bg-gray-700"
                  >
                    {genre}
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-gray-500">
                {intl.formatMessage(messages.noGenres)}
              </p>
            )}
          </div>

          <div className="mt-4">
            <h2 className="text-sm font-semibold text-gray-400">
              {intl.formatMessage(messages.externalLinks)}
            </h2>
            {artist.externalLinks.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {artist.externalLinks.map((link) => (
                  <li key={link.url}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm text-indigo-400 hover:text-indigo-300 hover:underline"
                    >
                      {link.label || link.url}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-gray-500">
                {intl.formatMessage(messages.noLinks)}
              </p>
            )}
          </div>

          <div className="mt-6">
            <RequestMediaButton
              mediaType={MediaType.ARTIST}
              mbid={artist.id}
              title={artist.name}
              mediaInfo={artist.mediaInfo}
            />
          </div>
        </div>
      </div>

      <section>
        <h2 className="mb-4 text-2xl font-bold text-gray-100">
          {intl.formatMessage(messages.discography)}
        </h2>
        {artist.albums.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {artist.albums.map((album) => (
              <ResultCard key={album.id} result={album} className="w-full" />
            ))}
          </div>
        ) : (
          <p className="text-gray-400">
            {intl.formatMessage(messages.noAlbums)}
          </p>
        )}
      </section>
    </div>
  );
};

export default ArtistDetails;
