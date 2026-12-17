<p align="center">
<img src="./public/logo_full.svg" alt="MusicSeerr" style="margin: 20px 0;">
</p>

**MusicSeerr** is a free and open source fork of [Seerr](https://seerr.dev) dedicated to **music only**. It lets your users discover artists and albums (powered by [MusicBrainz](https://musicbrainz.org)) and request them for your media library. It integrates with the media server of your choice: [Jellyfin](https://jellyfin.org), [Plex](https://plex.tv), and [Emby](https://emby.media/), and downloads requested music through **[Lidarr](https://lidarr.audio/)**.

This fork removes movies and TV shows entirely: media types are `artist` and `album`, metadata comes from MusicBrainz (MBID), cover art from the Cover Art Archive, and the automation service is Lidarr instead of Radarr/Sonarr.

## Current Features

- Full Jellyfin/Emby/Plex integration including authentication with user import & management.
- Support for **PostgreSQL** and **SQLite** databases.
- **Music-only media model**: artists and albums (MusicBrainz MBIDs).
- Search and discovery (trending artists/albums via Last.fm charts if an API key is configured, new releases via MusicBrainz).
- Jellyfin/Emby/Plex **music library scan**, matching albums/artists by their MusicBrainz IDs, to keep track of what is already available.
- Customizable request system to request artists (whole discography or monitored albums) or individual albums.
- **Lidarr** integration for automatic download of approved requests.
- Easy request management UI. Don't dig through the app to simply approve recent requests!
- Granular permission system with per-user music quotas.
- Support for various notification agents.
- Watchlisting & blocklisting music.

## Getting Started

### Docker (recommended)

Using the CI-built image (published to `ghcr.io/freeeeem/musicseerr` on tagged releases):

```bash
docker compose -f compose.prod.yaml up -d
```

Or build the image locally from source:

```bash
git clone https://github.com/freeeeem/musicseerr.git && cd musicseerr
docker build -t musicseerr:local .
docker run -d --name musicseerr \
  -p 5055:5055 \
  -e TZ=Europe/Paris \
  -v "$PWD/config:/app/config" \
  --restart unless-stopped \
  musicseerr:local
```

Equivalent `docker-compose.yml`:

```yaml
services:
  musicseerr:
    image: ghcr.io/freeeeem/musicseerr:latest # or musicseerr:local if built locally
    container_name: musicseerr
    ports:
      - '5055:5055'
    environment:
      - TZ=Europe/Paris
      # - DB_TYPE=postgres # optional, see compose.postgres.yaml
    volumes:
      - ./config:/app/config # settings.json, sqlite db, logs, cache
    restart: unless-stopped
```

For development with the source mounted: `docker compose -f compose.yaml up -d` (uses `Dockerfile.local`). For PostgreSQL instead of SQLite: `docker compose -f compose.postgres.yaml up -d`.

### From source (dev)

```bash
pnpm install
pnpm dev
```

The app runs on http://localhost:5055. On first start, configure your media server (Jellyfin/Plex/Emby), enable at least one music library, and add a Lidarr server in Settings → Services.

## Configuration

- **MusicBrainz**: no API key needed (rate-limited to 1 req/s automatically).
- **Last.fm** (optional): set an API key in `config/settings.json` under `lastfm.apiKey` to enable global trending charts in Discover.
- **Lidarr**: add your Lidarr instance (API key, host) in Settings → Services.

## API

The REST API is served under `/api/v1` (e.g. `/api/v1/search?query=...`, `/api/v1/artist/:mbid`, `/api/v1/album/:mbid`, `/api/v1/request`). The bundled OpenAPI spec (`seerr-api.yml`) still describes the upstream movie/TV API; request validation is disabled by default in this fork (`MUSICSEERR_ENABLE_OPENAPI_VALIDATOR=true` re-enables it).

## Credits

Forked from [seerr-team/seerr](https://github.com/seerr-team/seerr) (which continues the Overseerr/Jellyseerr projects). Music metadata: [MusicBrainz](https://musicbrainz.org) & [Cover Art Archive](https://coverartarchive.org). Charts: [Last.fm](https://www.last.fm/api). Automation: [Lidarr](https://lidarr.audio/).

## License

[MIT](LICENSE)
