// src/shared/levelTypes.ts
import type { RoomConfig } from './echoTypes';

export type CustomLevelSummary = {
  id: string;
  name: string;
  author: string;
  plays: number;
  createdAt: number; // epoch ms
  mine?: boolean; // true when the requester authored this level
};

export type CustomLevel = CustomLevelSummary & {
  room: RoomConfig;
};

export type SaveLevelRequest = {
  name: string;
  room: RoomConfig;
};

export type SaveLevelResponse = {
  id: string;
};

export type LevelListResponse = {
  levels: CustomLevelSummary[];
};
