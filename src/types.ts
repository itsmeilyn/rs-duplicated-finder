export type FileCategory = "all" | "images" | "videos" | "documents" | "audio";
export type HashAlgorithm = "blake3" | "sha256" | "md5";
export type MediaKind = "image" | "video" | "audio" | "document" | "other";

export interface ScanConfig {
  roots: string[];
  category: FileCategory;
  algorithm: HashAlgorithm;
  minSizeBytes: number;
  includeHidden: boolean;
  customExclusions: string[];
}

export interface DriveInfo {
  path: string;
  label: string;
  driveType: string;
  totalBytes: number;
  freeBytes: number;
}

export interface KnownFolderInfo {
  id: string;
  name: string;
  path: string;
}

export interface ScanSources {
  drives: DriveInfo[];
  knownFolders: KnownFolderInfo[];
  defaultExclusions: string[];
}

export interface FileEntry {
  id: string;
  path: string;
  fileName: string;
  parentDir: string;
  size: number;
  createdMs: number;
  modifiedMs: number;
  extension: string;
  mediaKind: MediaKind;
}

export interface DuplicateGroup {
  groupId: string;
  hash: string;
  size: number;
  wastedBytes: number;
  files: FileEntry[];
}

export interface ScanStats {
  totalFilesScanned: number;
  totalGroups: number;
  totalDuplicateFiles: number;
  totalWastedBytes: number;
  durationMs: number;
  skippedErrors: number;
  cancelled: boolean;
}

export interface ScanResult {
  groups: DuplicateGroup[];
  stats: ScanStats;
}

export interface ScanProgress {
  phase: "walking" | "partial_hashing" | "full_hashing" | "done" | "cancelled" | string;
  filesScanned: number;
  candidatesCount: number;
  hashedCount: number;
  totalToHash: number;
  bytesProcessed: number;
  currentPath: string;
}

export interface DeleteRequest {
  paths: string[];
  permanent: boolean;
}

export interface DeleteFailure {
  path: string;
  reason: string;
}

export interface DeleteResult {
  deletedPaths: string[];
  failed: DeleteFailure[];
  freedBytes: number;
}

export type AutoSelectStrategy = "keepOldest" | "keepNewest" | "keepShortestPath";
export type SortOption = "wastedDesc" | "sizeDesc" | "copiesDesc";
export type Language = "en" | "th";
