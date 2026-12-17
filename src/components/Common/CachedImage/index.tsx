import useSettings from '@app/hooks/useSettings';
import type { ImageLoader, ImageProps } from 'next/image';
import Image from 'next/image';

const imageLoader: ImageLoader = ({ src }) => src;

export type CachedImageProps = ImageProps & {
  src: string;
  // 'musicbrainz' images (Cover Art Archive / Wikimedia) are proxied through
  // the local image cache when image caching is enabled. 'avatar' (and any
  // other type) is passed through untouched.
  type: 'musicbrainz' | 'avatar' | (string & {});
};

/**
 * The CachedImage component should be used wherever
 * we want to offer the option to locally cache images.
 **/
const CachedImage = ({ src, type, ...props }: CachedImageProps) => {
  const { currentSettings } = useSettings();

  let imageUrl: string;

  if (type === 'musicbrainz') {
    // MusicBrainz cover art (coverartarchive.org) and artist images (e.g. Wikimedia)
    imageUrl =
      currentSettings.cacheImages && !src.startsWith('/')
        ? src.replace(
            /^https:\/\/(coverartarchive\.org|commons\.wikimedia\.org|upload\.wikimedia\.org)\//,
            '/imageproxy/musicbrainz/'
          )
        : src;
  } else {
    // avatar (plex/jellyfin) and any other image type pass through
    imageUrl = src;
  }

  return <Image unoptimized loader={imageLoader} src={imageUrl} {...props} />;
};

export default CachedImage;
