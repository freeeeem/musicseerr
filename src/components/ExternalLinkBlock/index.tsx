import EmbyLogo from '@app/assets/services/emby.svg';
import JellyfinLogo from '@app/assets/services/jellyfin.svg';
import PlexLogo from '@app/assets/services/plex.svg';
import useSettings from '@app/hooks/useSettings';
import { MediaType } from '@server/constants/media';
import { MediaServerType } from '@server/constants/server';

interface ExternalLinkBlockProps {
  mediaType: MediaType;
  mbid?: string;
  mediaUrl?: string;
}

const ExternalLinkBlock = ({
  mediaType,
  mbid,
  mediaUrl,
}: ExternalLinkBlockProps) => {
  const settings = useSettings();

  const musicBrainzUrl = mbid
    ? `https://musicbrainz.org/${
        mediaType === MediaType.ARTIST ? 'artist' : 'release-group'
      }/${mbid}`
    : undefined;

  return (
    <div className="flex w-full items-center justify-center space-x-2 sm:space-x-5">
      {mediaUrl && (
        <a
          href={mediaUrl}
          className="w-12 opacity-50 transition duration-300 hover:opacity-100"
          target="_blank"
          rel="noreferrer"
        >
          {settings.currentSettings.mediaServerType === MediaServerType.PLEX ? (
            <PlexLogo />
          ) : settings.currentSettings.mediaServerType ===
            MediaServerType.EMBY ? (
            <EmbyLogo />
          ) : (
            <JellyfinLogo />
          )}
        </a>
      )}
      {musicBrainzUrl && (
        <a
          href={musicBrainzUrl}
          className="text-sm font-semibold text-indigo-400 opacity-50 transition duration-300 hover:opacity-100"
          target="_blank"
          rel="noreferrer"
        >
          MusicBrainz
        </a>
      )}
    </div>
  );
};

export default ExternalLinkBlock;
