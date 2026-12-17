import type { QualityProfile, RootFolder, Tag } from '@server/api/servarr/base';
import type { LidarrMetadataProfile } from '@server/api/servarr/lidarr';

export interface ServiceCommonServer {
  id: number;
  name: string;
  is4k: boolean;
  isDefault: boolean;
  activeProfileId: number;
  activeProfileName?: string;
  activeDirectory: string;
  activeMetadataProfileId?: number;
  activeMetadataProfileName?: string;
  activeTags: number[];
  syncEnabled?: boolean;
  preventSearch?: boolean;
  tagRequests?: boolean;
}

export interface ServiceCommonServerWithDetails {
  server: ServiceCommonServer;
  profiles: QualityProfile[];
  rootFolders: Partial<RootFolder>[];
  metadataProfiles?: LidarrMetadataProfile[];
  tags: Tag[];
}
