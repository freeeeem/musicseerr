import MusicBrainzAPI from '@server/api/musicbrainz';
import type {
  MbArtistCredit,
  MbRecording,
  MbRelease,
  MbReleaseGroup,
} from '@server/api/musicbrainz/interfaces';
import { MediaType } from '@server/constants/media';
import type Media from '@server/entity/Media';
import type { ArtistResult } from './Artist';

export interface Track {
  id: string;
  number: string;
  title: string;
  length?: number; // milliseconds
  artistName?: string;
  rating?: number;
}

export interface AlbumResult {
  id: string; // release-group MBID
  mediaType: 'album';
  title: string;
  artistName: string;
  artistId?: string;
  releaseDate?: string;
  type?: string; // Album, EP, Single, ...
  status?: string;
  disambiguation?: string;
  coverArt?: string;
  trackCount?: number;
  genres: string[];
  rating?: number;
  voteCount?: number;
  mediaInfo?: Media;
}

export interface AlbumDetails extends AlbumResult {
  artist?: Pick<ArtistResult, 'id' | 'name' | 'mediaType'>;
  tracks: Track[];
  releases: { id: string; title: string; date?: string; country?: string }[];
  externalLinks: { label: string; url: string }[];
}

export const artistCreditName = (
  credit?: MbArtistCredit[]
): { name: string; artistId?: string } => {
  if (!credit || credit.length === 0) {
    return { name: 'Unknown Artist' };
  }
  return {
    name: credit.map((c) => c.name).join(''),
    artistId: credit[0]?.artist?.id,
  };
};

export const mapAlbumResult = (
  releaseGroup: MbReleaseGroup,
  media?: Media
): AlbumResult => {
  const artist = artistCreditName(releaseGroup['artist-credit']);
  const trackCount =
    releaseGroup.media?.reduce((sum, m) => sum + (m['track-count'] ?? 0), 0) ??
    undefined;
  return {
    id: releaseGroup.id,
    mediaType: MediaType.ALBUM,
    title: releaseGroup.title,
    artistName: artist.name,
    artistId: artist.artistId,
    releaseDate: releaseGroup['first-release-date'],
    type: releaseGroup['primary-type'],
    status: releaseGroup.status,
    disambiguation: releaseGroup.disambiguation,
    coverArt: MusicBrainzAPI.getReleaseGroupCoverUrl(releaseGroup.id, 500),
    trackCount,
    genres: (releaseGroup.genres ?? releaseGroup.tags ?? [])
      .slice()
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
      .map((t) => t.name)
      .slice(0, 5),
    rating: releaseGroup.rating?.value,
    voteCount: releaseGroup.rating?.['votes-count'],
    mediaInfo: media,
  };
};

export const mapTrack = (recording: MbRecording, position?: number): Track => ({
  id: recording.id,
  number:
    recording.number ?? (position !== undefined ? String(position + 1) : ''),
  title: recording.title,
  length: recording.length,
  artistName: artistCreditName(recording['artist-credit']).name,
  rating: recording.rating?.value,
});

export const mapAlbumDetails = async (
  releaseGroup: MbReleaseGroup,
  releases: MbRelease[],
  media?: Media
): Promise<AlbumDetails> => {
  const base = mapAlbumResult(releaseGroup, media);
  const artist = artistCreditName(releaseGroup['artist-credit']);

  // Prefer the release with the most tracks for the tracklist
  const primaryRelease =
    [...releases].sort(
      (a, b) => (b.recordings?.length ?? 0) - (a.recordings?.length ?? 0)
    )[0] ?? releases[0];
  const tracks = primaryRelease?.recordings
    ? primaryRelease.recordings.map((rec, i) => mapTrack(rec, i))
    : [];

  const trackCount =
    base.trackCount ??
    (primaryRelease?.media?.reduce(
      (sum, m) => sum + (m['track-count'] ?? 0),
      0
    ) ||
      tracks.length ||
      undefined);

  return {
    ...base,
    trackCount,
    artist: artist.artistId
      ? { id: artist.artistId, name: artist.name, mediaType: 'artist' }
      : undefined,
    tracks,
    releases: releases.map((r) => ({
      id: r.id,
      title: r.title,
      date: r.date,
      country: r.country,
    })),
    externalLinks: (releaseGroup.relations ?? [])
      .filter((rel) => rel.url?.resource)
      .map((rel) => ({ label: rel.type, url: rel.url!.resource })),
  };
};
