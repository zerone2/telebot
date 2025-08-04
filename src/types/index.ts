export interface UserActivity {
  id?: number;
  userId: number;
  username?: string;
  firstName?: string;
  lastName?: string;
  messageText?: string;
  messageType: string;
  chatId: number;
  chatType: string;
  timestamp: Date;
  commandUsed?: string;
}

export interface User {
  id?: number;
  userId: number;
  username?: string;
  firstName?: string;
  lastName?: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  messageCount: number;
  isBlocked: boolean;
}

export interface BotConfig {
  token: string;
  databasePath: string;
  nodeEnv: string;
  supabase?: {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
  };
  useSupabase: boolean;
} 