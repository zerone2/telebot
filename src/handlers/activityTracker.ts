import { Context } from 'telegraf';
import { User, UserActivity } from '../types';
import { UserRepository } from '../database/userRepository';
import { SupabaseUserRepository } from '../database/supabaseUserRepository';

type AnyUserRepository = UserRepository | SupabaseUserRepository;

export class ActivityTracker {
  private userRepository: AnyUserRepository;

  constructor(userRepository: AnyUserRepository) {
    this.userRepository = userRepository;
  }

  trackUserActivity = async (ctx: Context): Promise<void> => {
    try {
      const { from, chat } = ctx;
      
      if (!from || !chat) {
        console.log('활동 추적 건너뜀: from 또는 chat 정보 없음');
        return;
      }

      // 콜백 쿼리인 경우 간단히 처리하거나 스킵
      if (ctx.callbackQuery) {
        console.log('콜백 쿼리 감지 - 활동 추적 스킵');
        return;
      }

      const now = new Date();
      
      console.log(`=== 활동 추적 시작 ===`);
      console.log(`사용자: ${from.first_name} (${from.id})`);
      console.log(`채팅: ${chat.id} (${chat.type})`);
      
      // 사용자 정보 업서트
      const userData: Omit<User, 'id' | 'messageCount' | 'isBlocked'> = {
        userId: from.id,
        username: from.username,
        firstName: from.first_name,
        lastName: from.last_name,
        firstSeenAt: now,
        lastSeenAt: now
      };

      console.log('사용자 데이터 업서트 중...');
      await this.userRepository.upsertUser(userData);
      console.log('사용자 데이터 업서트 완료');

      // 활동 로그 저장
      const activity: Omit<UserActivity, 'id'> = {
        userId: from.id,
        username: from.username,
        firstName: from.first_name,
        lastName: from.last_name,
        messageText: this.getMessageText(ctx),
        messageType: this.getMessageType(ctx),
        chatId: chat.id,
        chatType: chat.type,
        timestamp: now,
        commandUsed: this.getCommandUsed(ctx)
      };

      console.log('활동 데이터:', {
        userId: activity.userId,
        chatId: activity.chatId,
        messageType: activity.messageType,
        commandUsed: activity.commandUsed
      });

      console.log('활동 로그 저장 중...');
      await this.userRepository.addUserActivity(activity);
      console.log('활동 로그 저장 완료');

      console.log(`사용자 활동 트래킹 완료: ${from.first_name} (${from.id}) - ${activity.messageType}`);
      console.log(`=== 활동 추적 완료 ===`);
    } catch (error) {
      console.error('활동 트래킹 오류:', error);
      console.error('오류 스택:', error instanceof Error ? error.stack : 'No stack trace');
    }
  };

  private getMessageText = (ctx: Context): string | undefined => {
    if (!ctx.message) {
      return undefined;
    }
    
    if ('text' in ctx.message) {
      return ctx.message.text;
    }
    if ('caption' in ctx.message) {
      return ctx.message.caption || undefined;
    }
    return undefined;
  };

  private getMessageType = (ctx: Context): string => {
    const message = ctx.message;
    if (!message) return 'unknown';

    if ('text' in message) return 'text';
    if ('photo' in message) return 'photo';
    if ('video' in message) return 'video';
    if ('audio' in message) return 'audio';
    if ('voice' in message) return 'voice';
    if ('document' in message) return 'document';
    if ('sticker' in message) return 'sticker';
    if ('location' in message) return 'location';
    if ('contact' in message) return 'contact';
    if ('poll' in message) return 'poll';
    if ('dice' in message) return 'dice';
    if ('game' in message) return 'game';
    if ('venue' in message) return 'venue';
    if ('animation' in message) return 'animation';
    if ('video_note' in message) return 'video_note';

    return 'other';
  };

  private getCommandUsed = (ctx: Context): string | undefined => {
    if (ctx.message && 'text' in ctx.message && ctx.message.text?.startsWith('/')) {
      return ctx.message.text.split(' ')[0];
    }
    return undefined;
  };

  getUserStats = async (userId: number): Promise<{
    user: User | null;
    activities: UserActivity[];
    totalMessages: number;
  }> => {
    try {
      const user = await this.userRepository.getUserByUserId(userId);
      const activities = await this.userRepository.getUserActivities(userId, 10);
      
      return {
        user,
        activities,
        totalMessages: user?.messageCount || 0
      };
    } catch (error) {
      console.error('사용자 통계 조회 오류:', error);
      return {
        user: null,
        activities: [],
        totalMessages: 0
      };
    }
  };

  getAllUsersStats = async (): Promise<User[]> => {
    try {
      return await this.userRepository.getAllUsers();
    } catch (error) {
      console.error('모든 사용자 통계 조회 오류:', error);
      return [];
    }
  };

  // 관리자 전용: 그룹 내 모든 사용자 조회
  getChatUsers = async (chatId: number): Promise<User[]> => {
    try {
      console.log(`ActivityTracker.getChatUsers 호출: chatId=${chatId}`);
      
      if (this.userRepository instanceof UserRepository || this.userRepository instanceof SupabaseUserRepository) {
        console.log(`${this.userRepository.constructor.name} 인스턴스 사용`);
        const users = await this.userRepository.getUsersByChat(chatId);
        console.log(`${this.userRepository.constructor.name}.getUsersByChat 결과: ${users.length}개 사용자`);
        return users;
      }
      
      console.log('지원되지 않는 Repository 인스턴스 - 빈 배열 반환');
      return [];
    } catch (error) {
      console.error('그룹 사용자 조회 오류:', error);
      return [];
    }
  };

  // 관리자 전용: 그룹 내 특정 사용자 통계 조회
  getUserStatsInChat = async (userId: number, chatId: number): Promise<{
    user: User | null;
    activities: UserActivity[];
    totalMessages: number;
  }> => {
    try {
      const user = await this.userRepository.getUserByUserId(userId);
      let activities: UserActivity[] = [];
      
      if (this.userRepository instanceof UserRepository || this.userRepository instanceof SupabaseUserRepository) {
        activities = await this.userRepository.getUserActivitiesInChat(userId, chatId, 10);
      }
      
      const totalMessages = activities.length;
      
      return {
        user,
        activities,
        totalMessages
      };
    } catch (error) {
      console.error('그룹 내 사용자 통계 조회 오류:', error);
      return {
        user: null,
        activities: [],
        totalMessages: 0
      };
    }
  };

  // 관리자 전용: 그룹 전체 통계 조회
  getChatStats = async (chatId: number): Promise<{
    totalUsers: number;
    totalMessages: number;
    messageTypeStats: Array<{ messageType: string; count: number }>;
    activeUsersToday: number;
  } | null> => {
    try {
      if (this.userRepository instanceof UserRepository || this.userRepository instanceof SupabaseUserRepository) {
        return await this.userRepository.getChatActivityStats(chatId);
      }
      return null;
    } catch (error) {
      console.error('그룹 통계 조회 오류:', error);
      return null;
    }
  };

  // 디버깅용: 채팅별 활동 조회
  getChatActivities = async (chatId: number, limit: number = 50): Promise<UserActivity[]> => {
    try {
      console.log(`ActivityTracker.getChatActivities 호출: chatId=${chatId}, limit=${limit}`);
      console.log(`userRepository 타입: ${this.userRepository.constructor.name}`);
      
      if (this.userRepository instanceof UserRepository || this.userRepository instanceof SupabaseUserRepository) {
        console.log(`${this.userRepository.constructor.name} 인스턴스 확인 - getActivitiesByChat 호출`);
        const activities = await this.userRepository.getActivitiesByChat(chatId, limit);
        console.log(`${this.userRepository.constructor.name}.getActivitiesByChat 결과: ${activities.length}개`);
        return activities;
      }
      
      console.log('지원되지 않는 Repository 인스턴스 - 빈 배열 반환');
      return [];
    } catch (error) {
      console.error('채팅별 활동 조회 오류:', error);
      console.error('오류 스택:', error instanceof Error ? error.stack : 'No stack trace');
      return [];
    }
  };

  // 디버깅용: 전체 활동 요약
  getActivitiesSummary = async (): Promise<{
    totalActivities: number;
    uniqueUsers: number;
    uniqueChats: number;
    latestActivity?: any;
  } | null> => {
    try {
      console.log('ActivityTracker.getActivitiesSummary 호출됨');
      console.log(`userRepository 타입 체크: ${this.userRepository instanceof UserRepository || this.userRepository instanceof SupabaseUserRepository}`);
      console.log(`userRepository 인스턴스: ${this.userRepository.constructor.name}`);
      
      if (this.userRepository instanceof UserRepository || this.userRepository instanceof SupabaseUserRepository) {
        console.log(`${this.userRepository.constructor.name} 인스턴스 - getActivitiesSummary 호출`);
        const result = await this.userRepository.getActivitiesSummary();
        console.log(`${this.userRepository.constructor.name}.getActivitiesSummary 결과:`, result);
        return result;
      }
      
      console.log('지원되지 않는 Repository 인스턴스 - null 반환');
      return null;
    } catch (error) {
      console.error('활동 요약 조회 오류:', error);
      console.error('오류 스택:', error instanceof Error ? error.stack : 'No stack trace');
      return null;
    }
  };

  // Supabase 특화 기능들 (SupabaseUserRepository에서만 사용 가능)
  getAdvancedStats = async (): Promise<{
    totalUsers: number;
    activeUsersToday: number;
    totalMessages: number;
    messageTypeStats: Array<{ messageType: string; count: number }>;
  } | null> => {
    try {
      if (this.userRepository instanceof SupabaseUserRepository) {
        const [basicStats, messageTypeStats] = await Promise.all([
          this.userRepository.getUsersStats(),
          this.userRepository.getMessageTypeStats()
        ]);

        return {
          ...basicStats,
          messageTypeStats
        };
      }
      return null;
    } catch (error) {
      console.error('고급 통계 조회 오류:', error);
      return null;
    }
  };

  // Repository 인스턴스 반환 (투표 기능에서 사용)
  getUserRepository = (): AnyUserRepository => {
    return this.userRepository;
  };
} 