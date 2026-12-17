import type {
  MbArtist,
  MbReleaseGroup,
} from '@server/api/musicbrainz/interfaces';
import { MediaType } from '@server/constants/media';
import type Media from '@server/entity/Media';
import { mapAlbumResult, type AlbumResult } from './Album';

export interface ExternalLink {
  label: string;
  url: string;
}

export interface ArtistResult {
  id: string;
  mediaType: 'artist';
  name: string;
  sortName?: string;
  disambiguation?: string;
  type?: string;
  country?: string;
  beginYear?: string;
  endYear?: string;
  genres: string[];
  rating?: number;
  voteCount?: number;
  image?: string;
  externalLinks: ExternalLink[];
  mediaInfo?: Media;
}

export interface ArtistDetails extends ArtistResult {
  lifeSpan?: { begin?: string; end?: string; ended?: boolean };
  area?: string;
  gender?: string;
  // Discography: release groups of this artist
  albums: AlbumResult[];
}

const WIKIMEDIA_RESOURCE =
  /^https?:\/\/(www\.)?wikimedia\.org\/.*\.(jpg|jpeg|png|svg)$/i;

function mapArtistLinks(artist: MbArtist): ExternalLink[] {
  const links: ExternalLink[] = [];
  for (const rel of artist.relations ?? []) {
    if (rel.url?.resource) {
      links.push({ label: rel.type, url: rel.url.resource });
    }
  }
  return links;
}

function pickArtistImage(artist: MbArtist): string | undefined {
  // Artists have no Cover Art Archive entry; use a Wikimedia image from url relations
  const wikimedia = (artist.relations ?? []).find(
    (rel) => rel.url?.resource && WIKIMEDIA_RESOURCE.test(rel.url.resource)
  );
  return wikimedia?.url?.resource;
}

export const mapArtist = (artist: MbArtist, media?: Media): ArtistResult => ({
  id: artist.id,
  mediaType: MediaType.ARTIST,
  name: artist.name,
  sortName: artist['sort-name'],
  disambiguation: artist.disambiguation,
  type: artist.type,
  country: artist.country ?? artist.area?.['iso-3166-1']?.[0],
  beginYear: artist['life-span']?.begin?.slice(0, 4),
  endYear: artist['life-span']?.end?.slice(0, 4),
  genres: (artist.genres ?? artist.tags ?? [])
    .slice()
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .map((t) => t.name)
    .slice(0, 5),
  rating: artist.rating?.value,
  voteCount: artist.rating?.['votes-count'],
  image: pickArtistImage(artist),
  externalLinks: mapArtistLinks(artist),
  mediaInfo: media,
});

export const mapArtistDetails = (
  artist: MbArtist,
  releaseGroups: MbReleaseGroup[],
  media?: Media
): ArtistDetails => ({
  ...mapArtist(artist, media),
  lifeSpan: artist['life-span'],
  area: artist.area?.name ?? artist['begin-area']?.name,
  gender: artist.gender,
  albums: releaseGroups.map((rg) => mapAlbumResult(rg)),
});
