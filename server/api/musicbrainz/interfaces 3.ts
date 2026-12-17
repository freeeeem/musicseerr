// TypeScript interfaces for the MusicBrainz WS2 API (https://musicbrainz.org/doc/MusicBrainz_API)
// Only the fields MusicSeerr actually consumes are declared.

export interface MbSearchResponse<T> {
  created: string;
  count: number;
  offset: number;
  artists?: T[];
  releaseGroups?: T[];
  releases?: T[];
}

export interface MbArtist {
  id: string; // MBID (UUID)
  name: string;
  'sort-name'?: string;
  disambiguation?: string;
  type?: string; // Person, Group, Orchestra, ...
  gender?: string;
  country?: string;
  area?: MbArea;
  'begin-area'?: MbArea;
  'life-span'?: { begin?: string; end?: string; ended?: boolean };
  score?: number;
  tags?: MbTag[];
  genres?: MbTag[];
  rating?: { value?: number; 'votes-count'?: number };
  relations?: MbRelation[];
}

export interface MbArea {
  id: string;
  name: string;
  'sort-name'?: string;
  'iso-3166-1'?: string[];
  'iso-3166-2'?: string[];
}

export interface MbTag {
  name: string;
  count?: number;
}

export interface MbRelation {
  type: string;
  typeId?: string;
  targetType?: string;
  direction?: string;
  url?: { id: string; resource: string };
  attributes?: string[];
}

export interface MbReleaseGroup {
  id: string; // MBID of the release group (what we call an "album")
  title: string;
  'artist-credit'?: MbArtistCredit[];
  'first-release-date'?: string;
  'primary-type'?: string; // Album, Single, EP, ...
  'secondary-types'?: string[];
  status?: string;
  disambiguation?: string;
  'secondary-type-count'?: number;
  score?: number;
  tags?: MbTag[];
  genres?: MbTag[];
  rating?: { value?: number; 'votes-count'?: number };
  releases?: MbRelease[];
  media?: MbMedium[];
  relations?: MbRelation[];
}

export interface MbArtistCredit {
  name: string;
  artist?: { id: string; name: string; 'sort-name'?: string };
  joinphrase?: string;
}

export interface MbTrack {
  id: string;
  position?: number;
  number?: string;
  title: string;
  length?: number;
  'artist-credit'?: MbArtistCredit[];
  recording?: MbRecording;
}

export interface MbMedium {
  id?: string;
  position?: number;
  format?: string;
  'track-count'?: number;
  title?: string;
  tracks?: MbTrack[];
}

export interface MbRelease {
  id: string; // MBID of the release
  title: string;
  status?: string;
  date?: string;
  country?: string;
  barcode?: string;
  'artist-credit'?: MbArtistCredit[];
  'release-group'?: { id: string; title: string; 'primary-type'?: string };
  media?: MbMedium[];
  recordings?: MbRecording[];
  tags?: MbTag[];
  rating?: { value?: number; 'votes-count'?: number };
  relations?: MbRelation[];
}

export interface MbRecording {
  id: string; // MBID of the recording (a "track")
  title: string;
  length?: number; // milliseconds
  number?: string;
  position?: number;
  'artist-credit'?: MbArtistCredit[];
  'first-release-date'?: string;
  rating?: { value?: number; 'votes-count'?: number };
  relations?: MbRelation[];
}

export interface MbArtistLookup {
  artists: MbArtist[];
}

export interface MbReleaseGroupLookup {
  releaseGroups: MbReleaseGroup[];
}

export interface MbPagedResult<T> {
  count: number;
  offset: number;
  items: T[];
}
