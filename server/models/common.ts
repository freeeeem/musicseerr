// Shared, music-oriented model types (MusicBrainz has no numeric genre ids,
// so genres are plain tag names).

export interface Genre {
  name: string;
}

export interface ExternalIds {
  musicBrainzId?: string;
  wikidataId?: string;
  discogsId?: string;
  spotifyId?: string;
  lastfmId?: string;
}
