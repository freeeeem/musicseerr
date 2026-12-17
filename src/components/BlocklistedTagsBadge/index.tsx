import Badge from '@app/components/Common/Badge';
import Tooltip from '@app/components/Common/Tooltip';
import defineMessages from '@app/utils/defineMessages';
import { TagIcon } from '@heroicons/react/20/solid';
import type { BlocklistItem } from '@server/interfaces/api/blocklistInterfaces';
import { useIntl } from 'react-intl';

const messages = defineMessages('components.Settings', {
  blocklistedTagsText: 'Blocklisted Tags',
});

interface BlocklistedTagsBadgeProps {
  data: BlocklistItem;
}

/**
 * Shows the music tags (genre/tag names) that caused this item to be
 * blocklisted. `blocklistedTags` is stored as a comma-separated list of
 * tag names, optionally wrapped in brackets.
 */
const BlocklistedTagsBadge = ({ data }: BlocklistedTagsBadgeProps) => {
  const intl = useIntl();

  const tagNames = (data.blocklistedTags ?? '')
    .replace(/^\[/, '')
    .replace(/\]$/, '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
    .join(', ');

  return (
    <Tooltip content={tagNames} tooltipConfig={{ followCursor: false }}>
      <Badge
        badgeType="dark"
        className="items-center border border-red-500 !text-red-400"
      >
        <TagIcon className="mr-1 h-4" />
        {intl.formatMessage(messages.blocklistedTagsText)}
      </Badge>
    </Tooltip>
  );
};

export default BlocklistedTagsBadge;
