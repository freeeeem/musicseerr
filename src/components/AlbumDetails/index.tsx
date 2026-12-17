import RequestMediaButton from '@app/components/ArtistDetails/RequestMediaButton';
import { MUSIC_PLACEHOLDER_IMAGE } from '@app/components/ArtistDetails/ResultCard';
import CachedImage from '@app/components/Common/CachedImage';
import defineMessages from '@app/utils/defineMessages';
import { StarIcon } from '@heroicons/react/24/solid';
import { MediaType } from '@server/constants/media';
import type { AlbumDetails as AlbumDetailsData } from '@server/models/Album';
import Link from 'next/link';
import { useIntl } from 'react-intl';

const messages = defineMessages('components.AlbumDetails', {
  album: 'Album',
  artist: 'Artist',
  releaseDate: 'Release Date',
  type: 'Type',
  status: 'Status',
  tracks: 'Tracks',
  trackCount: '{count, plural, one {# track} other {# tracks}}',
  genres: 'Genres',
  releases: 'Releases',
  externalLinks: 'External Links',
  noTracks: 'No tracklist available for this release.',
  noReleases: 'No releases found.',
  noGenres: 'No genres listed.',
  noLinks: 'No external links.',
  votes: 'votes',
  length: 'Length',
  number: '#',
  title: 'Title',
  trackArtist: 'Track Artist',
  country: 'Country',
  date: 'Date',
});

/** Format a track length in milliseconds as m:ss */
export const formatTrackLength = (lengthMs?: number): string => {
  if (!lengthMs || lengthMs <= 0) {
    return '--:--';
  }
  const totalSeconds = Math.round(lengthMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

interface AlbumDetailsProps {
  album: AlbumDetailsData;
}

const AlbumDetails = ({ album }: AlbumDetailsProps) => {
  const intl = useIntl();

  const metaRows: { label: string; value: React.ReactNode }[] = [
    {
      label: intl.formatMessage(messages.artist),
      value: album.artist ? (
        <Link
          href={`/artist/${album.artist.id}`}
          className="text-indigo-400 hover:text-indigo-300 hover:underline"
        >
          {album.artist.name}
        </Link>
      ) : (
        album.artistName
      ),
    },
    {
      label: intl.formatMessage(messages.releaseDate),
      value: album.releaseDate,
    },
    { label: intl.formatMessage(messages.type), value: album.type },
    { label: intl.formatMessage(messages.status), value: album.status },
    {
      label: intl.formatMessage(messages.tracks),
      value: intl.formatMessage(messages.trackCount, {
        count: album.trackCount ?? album.tracks.length,
      }),
    },
  ].filter((row) => row.value);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6 md:flex-row">
        <div className="relative w-48 shrink-0 md:w-72">
          <div
            className="relative w-full overflow-hidden rounded-xl bg-gray-800 shadow ring-1 ring-gray-700"
            style={{ paddingBottom: '100%' }}
          >
            <CachedImage
              type="tmdb"
              src={album.coverArt || MUSIC_PLACEHOLDER_IMAGE}
              alt={album.title}
              fill
              sizes="(max-width: 768px) 192px, 288px"
              className="object-cover"
            />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold text-white sm:text-4xl">
            {album.title}
            {album.disambiguation && (
              <span className="ml-2 text-lg font-normal text-gray-400">
                ({album.disambiguation})
              </span>
            )}
          </h1>

          {album.rating !== undefined && (
            <div className="mt-2 flex items-center gap-2 text-yellow-400">
              <StarIcon className="h-5 w-5" />
              <span className="text-lg font-semibold">
                {album.rating.toFixed(1)}
              </span>
              {album.voteCount !== undefined && (
                <span className="text-sm text-gray-400">
                  ({album.voteCount} {intl.formatMessage(messages.votes)})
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
            {album.genres.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {album.genres.map((genre) => (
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
            {album.externalLinks.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {album.externalLinks.map((link) => (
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
              mediaType={MediaType.ALBUM}
              mbid={album.id}
              title={album.title}
              mediaInfo={album.mediaInfo}
            />
          </div>
        </div>
      </div>

      <section>
        <h2 className="mb-4 text-2xl font-bold text-gray-100">
          {intl.formatMessage(messages.tracks)}
        </h2>
        {album.tracks.length > 0 ? (
          <div className="overflow-x-auto rounded-xl ring-1 ring-gray-700">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-gray-800 text-xs uppercase text-gray-400">
                  <th className="w-12 px-4 py-2 font-semibold">
                    {intl.formatMessage(messages.number)}
                  </th>
                  <th className="px-4 py-2 font-semibold">
                    {intl.formatMessage(messages.title)}
                  </th>
                  <th className="hidden px-4 py-2 font-semibold sm:table-cell">
                    {intl.formatMessage(messages.trackArtist)}
                  </th>
                  <th className="w-20 px-4 py-2 text-right font-semibold">
                    {intl.formatMessage(messages.length)}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800 bg-gray-900/60">
                {album.tracks.map((track) => (
                  <tr key={track.id} className="hover:bg-gray-800/60">
                    <td className="px-4 py-2 text-gray-400">{track.number}</td>
                    <td className="px-4 py-2 text-gray-100">
                      {track.title}
                      {track.rating !== undefined && (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs text-yellow-400">
                          <StarIcon className="h-3 w-3" />
                          {track.rating.toFixed(1)}
                        </span>
                      )}
                    </td>
                    <td className="hidden px-4 py-2 text-gray-400 sm:table-cell">
                      {track.artistName && track.artistName !== album.artistName
                        ? track.artistName
                        : ''}
                    </td>
                    <td className="px-4 py-2 text-right text-gray-400">
                      {formatTrackLength(track.length)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-gray-400">
            {intl.formatMessage(messages.noTracks)}
          </p>
        )}
      </section>

      <section>
        <h2 className="mb-4 text-2xl font-bold text-gray-100">
          {intl.formatMessage(messages.releases)}
        </h2>
        {album.releases.length > 0 ? (
          <ul className="divide-y divide-gray-800 rounded-xl ring-1 ring-gray-700">
            {album.releases.map((release) => (
              <li
                key={release.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-gray-900/60 px-4 py-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate text-gray-100">
                  {release.title}
                </span>
                {release.country && (
                  <span className="text-gray-400">
                    {intl.formatMessage(messages.country)}: {release.country}
                  </span>
                )}
                {release.date && (
                  <span className="text-gray-400">
                    {intl.formatMessage(messages.date)}: {release.date}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-gray-400">
            {intl.formatMessage(messages.noReleases)}
          </p>
        )}
      </section>
    </div>
  );
};

export default AlbumDetails;
