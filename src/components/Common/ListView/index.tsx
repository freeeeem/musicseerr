import TitleCard from '@app/components/TitleCard';
import { Permission, useUser } from '@app/hooks/useUser';
import useVerticalScroll from '@app/hooks/useVerticalScroll';
import globalMessages from '@app/i18n/globalMessages';
import type { MediaType } from '@server/constants/media';
import { MediaStatus } from '@server/constants/media';
import type { WatchlistItem } from '@server/interfaces/api/discoverInterfaces';
import type { Results } from '@server/models/Search';
import { useIntl } from 'react-intl';

type ListViewProps = {
  items?: Results[];
  plexItems?: WatchlistItem[];
  isEmpty?: boolean;
  isLoading?: boolean;
  isReachingEnd?: boolean;
  onScrollBottom: () => void;
  mutateParent?: () => void;
};

const ListView = ({
  items,
  isEmpty,
  isLoading,
  onScrollBottom,
  isReachingEnd,
  plexItems,
  mutateParent,
}: ListViewProps) => {
  const intl = useIntl();
  const { hasPermission } = useUser();
  useVerticalScroll(onScrollBottom, !isLoading && !isEmpty && !isReachingEnd);

  const blocklistVisibility = hasPermission(
    [Permission.MANAGE_BLOCKLIST, Permission.VIEW_BLOCKLIST],
    { type: 'or' }
  );

  return (
    <>
      {isEmpty && (
        <div className="mt-64 w-full text-center text-2xl text-gray-400">
          {intl.formatMessage(globalMessages.noresults)}
        </div>
      )}
      <ul className="cards-vertical">
        {plexItems?.map((title, index) => {
          return (
            <li key={`${title.mbid}-${index}`}>
              <TitleCard
                id={title.mbid}
                image={undefined}
                status={undefined}
                title={title.title}
                mediaType={title.mediaType as MediaType}
                isAddedToWatchlist
                canExpand
                mutateParent={mutateParent}
              />
            </li>
          );
        })}
        {items
          ?.filter((title) => {
            if (!blocklistVisibility)
              return title.mediaInfo?.status !== MediaStatus.BLOCKLISTED;
            return title;
          })
          .map((title, index) => {
            const isArtist = title.mediaType === 'artist';

            return (
              <li key={`${title.mediaType}-${title.id}-${index}`}>
                <TitleCard
                  id={title.id}
                  isAddedToWatchlist={
                    (title.mediaInfo?.watchlists?.length ?? 0) > 0
                  }
                  image={isArtist ? title.image : title.coverArt}
                  status={title.mediaInfo?.status}
                  summary={
                    isArtist
                      ? [title.type, title.country, title.beginYear]
                          .filter(Boolean)
                          .join(' · ')
                      : [title.artistName, title.releaseDate?.slice(0, 4)]
                          .filter(Boolean)
                          .join(' · ')
                  }
                  title={isArtist ? title.name : title.title}
                  userScore={title.rating}
                  year={isArtist ? title.beginYear : title.releaseDate}
                  mediaType={title.mediaType as MediaType}
                  inProgress={
                    (title.mediaInfo?.downloadStatus ?? []).length > 0
                  }
                  canExpand
                />
              </li>
            );
          })}
        {isLoading &&
          !isReachingEnd &&
          [...Array(20)].map((_item, i) => (
            <li key={`placeholder-${i}`}>
              <TitleCard.Placeholder canExpand />
            </li>
          ))}
      </ul>
    </>
  );
};

export default ListView;
