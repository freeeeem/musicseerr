import CachedImage from '@app/components/Common/CachedImage';
import StatusBadgeMini from '@app/components/Common/StatusBadgeMini';
import { StarIcon } from '@heroicons/react/24/solid';
import { MediaStatus } from '@server/constants/media';
import type { Results } from '@server/models/Search';
import Link from 'next/link';

export const MUSIC_PLACEHOLDER_IMAGE = '/images/seerr_poster_not_found.png';

interface ResultCardProps {
  result: Results;
  className?: string;
}

/**
 * Card for a music search/discover result (artist or album).
 * Links to /artist/[mbid] or /album/[mbid].
 */
const ResultCard = ({ result, className }: ResultCardProps) => {
  const href =
    result.mediaType === 'artist'
      ? `/artist/${result.id}`
      : `/album/${result.id}`;

  const image = result.mediaType === 'artist' ? result.image : result.coverArt;
  const title = result.mediaType === 'artist' ? result.name : result.title;
  const subtitle =
    result.mediaType === 'artist'
      ? [result.type, result.country, result.beginYear]
          .filter(Boolean)
          .join(' · ')
      : [result.artistName, result.releaseDate?.slice(0, 4)]
          .filter(Boolean)
          .join(' · ');

  const status = result.mediaInfo?.status;
  const showStatus =
    status !== undefined &&
    status !== MediaStatus.UNKNOWN &&
    status !== MediaStatus.DELETED;

  return (
    <div className={`relative ${className ?? 'w-36 sm:w-36 md:w-44'} shrink-0`}>
      <Link
        href={href}
        className="group relative block w-full overflow-hidden rounded-xl bg-gray-800 shadow ring-1 ring-gray-700 transition duration-300 hover:ring-gray-500"
      >
        <div className="relative w-full" style={{ paddingBottom: '100%' }}>
          <CachedImage
            type="tmdb"
            src={image || MUSIC_PLACEHOLDER_IMAGE}
            alt={title}
            fill
            sizes="(max-width: 640px) 144px, 176px"
            className="object-cover"
          />
          {showStatus && (
            <div className="absolute right-1.5 top-1.5 z-10">
              <StatusBadgeMini status={status} shrink />
            </div>
          )}
          {result.rating !== undefined && (
            <div className="absolute left-1.5 top-1.5 z-10 flex items-center gap-1 rounded-full bg-gray-900/80 px-1.5 py-0.5 text-xs font-semibold text-yellow-400 ring-1 ring-yellow-400/40">
              <StarIcon className="h-3 w-3" />
              {result.rating.toFixed(1)}
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-gray-900/95 via-gray-900/60 to-transparent p-2 pt-6">
            <div
              className="truncate text-sm font-bold text-white"
              title={title}
            >
              {title}
            </div>
            {subtitle && (
              <div className="truncate text-xs text-gray-300" title={subtitle}>
                {subtitle}
              </div>
            )}
          </div>
        </div>
      </Link>
    </div>
  );
};

export default ResultCard;
