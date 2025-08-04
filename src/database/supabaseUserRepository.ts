import { SupabaseClient } from '@supabase/supabase-js';
import { User, UserActivity } from '../types';

export class SupabaseUserRepository {
  private supabase: SupabaseClient;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  upsertUser = async (user: Omit<User, 'id' | 'messageCount' | 'isBlocked'>): Promise<void> => {
    try {
      // 먼저 사용자가 존재하는지 확인
      const { data: existingUser, error: selectError } = await this.supabase
        .from('users')
        .select('user_id, message_count')
        .eq('user_id', user.userId)
        .single();

      if (selectError && selectError.code !== 'PGRST116') { // PGRST116 = no rows found
        throw selectError;
      }

      if (existingUser) {
        // 기존 사용자 업데이트
        const { error: updateError } = await this.supabase
          .from('users')
          .update({
            username: user.username,
            first_name: user.firstName,
            last_name: user.lastName,
            last_seen_at: user.lastSeenAt.toISOString(),
            message_count: existingUser.message_count + 1,
            updated_at: new Date().toISOString()
          })
          .eq('user_id', user.userId);

        if (updateError) {
          throw updateError;
        }
      } else {
        // 새 사용자 생성
        const { error: insertError } = await this.supabase
          .from('users')
          .insert({
            user_id: user.userId,
            username: user.username,
            first_name: user.firstName,
            last_name: user.lastName,
            first_seen_at: user.firstSeenAt.toISOString(),
            last_seen_at: user.lastSeenAt.toISOString(),
            message_count: 1,
            is_blocked: false
          });

        if (insertError) {
          throw insertError;
        }
      }
    } catch (error) {
      console.error('사용자 업서트 오류:', error);
      throw error;
    }
  };

  getUserByUserId = async (userId: number): Promise<User | null> => {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') { // no rows found
          return null;
        }
        throw error;
      }

      return {
        id: data.id,
        userId: data.user_id,
        username: data.username,
        firstName: data.first_name,
        lastName: data.last_name,
        firstSeenAt: new Date(data.first_seen_at),
        lastSeenAt: new Date(data.last_seen_at),
        messageCount: data.message_count,
        isBlocked: data.is_blocked
      };
    } catch (error) {
      console.error('사용자 조회 오류:', error);
      throw error;
    }
  };

  getAllUsers = async (): Promise<User[]> => {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .select('*')
        .order('last_seen_at', { ascending: false });

      if (error) {
        throw error;
      }

      return data.map(row => ({
        id: row.id,
        userId: row.user_id,
        username: row.username,
        firstName: row.first_name,
        lastName: row.last_name,
        firstSeenAt: new Date(row.first_seen_at),
        lastSeenAt: new Date(row.last_seen_at),
        messageCount: row.message_count,
        isBlocked: row.is_blocked
      }));
    } catch (error) {
      console.error('모든 사용자 조회 오류:', error);
      throw error;
    }
  };

  addUserActivity = async (activity: Omit<UserActivity, 'id'>): Promise<void> => {
    try {
      const { error } = await this.supabase
        .from('user_activities')
        .insert({
          user_id: activity.userId,
          username: activity.username,
          first_name: activity.firstName,
          last_name: activity.lastName,
          message_text: activity.messageText,
          message_type: activity.messageType,
          chat_id: activity.chatId,
          chat_type: activity.chatType,
          timestamp: activity.timestamp.toISOString(),
          command_used: activity.commandUsed
        });

      if (error) {
        throw error;
      }
    } catch (error) {
      console.error('사용자 활동 추가 오류:', error);
      throw error;
    }
  };

  getUserActivities = async (userId: number, limit: number = 50): Promise<UserActivity[]> => {
    try {
      const { data, error } = await this.supabase
        .from('user_activities')
        .select('*')
        .eq('user_id', userId)
        .order('timestamp', { ascending: false })
        .limit(limit);

      if (error) {
        throw error;
      }

      return data.map(row => ({
        id: row.id,
        userId: row.user_id,
        username: row.username,
        firstName: row.first_name,
        lastName: row.last_name,
        messageText: row.message_text,
        messageType: row.message_type,
        chatId: row.chat_id,
        chatType: row.chat_type,
        timestamp: new Date(row.timestamp),
        commandUsed: row.command_used
      }));
    } catch (error) {
      console.error('사용자 활동 조회 오류:', error);
      throw error;
    }
  };

  // 추가적인 Supabase 특화 메서드들
  getUsersStats = async (): Promise<{
    totalUsers: number;
    activeUsersToday: number;
    totalMessages: number;
  }> => {
    try {
      // 총 사용자 수
      const { count: totalUsers, error: totalUsersError } = await this.supabase
        .from('users')
        .select('*', { count: 'exact', head: true });

      if (totalUsersError) throw totalUsersError;

      // 오늘 활동한 사용자 수
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const { count: activeUsersToday, error: activeUsersError } = await this.supabase
        .from('user_activities')
        .select('user_id', { count: 'exact', head: true })
        .gte('timestamp', today.toISOString());

      if (activeUsersError) throw activeUsersError;

      // 총 메시지 수
      const { count: totalMessages, error: totalMessagesError } = await this.supabase
        .from('user_activities')
        .select('*', { count: 'exact', head: true });

      if (totalMessagesError) throw totalMessagesError;

      return {
        totalUsers: totalUsers || 0,
        activeUsersToday: activeUsersToday || 0,
        totalMessages: totalMessages || 0
      };
    } catch (error) {
      console.error('사용자 통계 조회 오류:', error);
      return {
        totalUsers: 0,
        activeUsersToday: 0,
        totalMessages: 0
      };
    }
  };

  getMessageTypeStats = async (userId?: number): Promise<Array<{
    messageType: string;
    count: number;
  }>> => {
    try {
      let query = this.supabase
        .from('user_activities')
        .select('message_type');

      if (userId) {
        query = query.eq('user_id', userId);
      }

      const { data, error } = await query;

      if (error) throw error;

      // 메시지 타입별 집계
      const stats = data.reduce((acc, row) => {
        const type = row.message_type;
        acc[type] = (acc[type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      return Object.entries(stats).map(([messageType, count]) => ({
        messageType,
        count
      })).sort((a, b) => b.count - a.count);

    } catch (error) {
      console.error('메시지 타입 통계 조회 오류:', error);
      return [];
    }
  };

  // 관리자 전용: 그룹별 사용자 조회
  getUsersByChat = async (chatId: number): Promise<User[]> => {
    try {
      console.log(`SupabaseUserRepository.getUsersByChat 호출: chatId=${chatId}`);
      
      const { data, error } = await this.supabase
        .from('users')
        .select(`
          *,
          user_activities!inner(chat_id)
        `)
        .eq('user_activities.chat_id', chatId)
        .order('last_seen_at', { ascending: false });

      if (error) {
        console.error('Supabase 그룹별 사용자 조회 오류:', error);
        throw error;
      }

      console.log(`Supabase 그룹별 사용자 조회 결과: ${data?.length || 0}개`);

      if (!data) return [];

      // 중복 제거 및 User 타입으로 변환
      const uniqueUsers = data.reduce((acc: any[], row: any) => {
        if (!acc.find((user: any) => user.user_id === row.user_id)) {
          acc.push(row);
        }
        return acc;
      }, [] as any[]);

      return uniqueUsers.map(row => ({
        id: row.id,
        userId: row.user_id,
        username: row.username,
        firstName: row.first_name,
        lastName: row.last_name,
        firstSeenAt: new Date(row.first_seen_at),
        lastSeenAt: new Date(row.last_seen_at),
        messageCount: row.message_count || 0,
        isBlocked: row.is_blocked || false
      }));

    } catch (error) {
      console.error('그룹별 사용자 조회 오류:', error);
      return [];
    }
  };

  // 관리자 전용: 그룹 내 특정 사용자 활동 조회
  getUserActivitiesInChat = async (userId: number, chatId: number, limit: number = 50): Promise<UserActivity[]> => {
    try {
      console.log(`SupabaseUserRepository.getUserActivitiesInChat 호출: userId=${userId}, chatId=${chatId}, limit=${limit}`);
      
      const { data, error } = await this.supabase
        .from('user_activities')
        .select('*')
        .eq('user_id', userId)
        .eq('chat_id', chatId)
        .order('timestamp', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Supabase 그룹 내 사용자 활동 조회 오류:', error);
        throw error;
      }

      console.log(`Supabase 그룹 내 사용자 활동 조회 결과: ${data?.length || 0}개`);

      if (!data) return [];

      return data.map(row => ({
        id: row.id,
        userId: row.user_id,
        username: row.username,
        firstName: row.first_name,
        lastName: row.last_name,
        messageText: row.message_text,
        messageType: row.message_type,
        chatId: row.chat_id,
        chatType: row.chat_type,
        timestamp: new Date(row.timestamp),
        commandUsed: row.command_used
      }));

    } catch (error) {
      console.error('그룹 내 사용자 활동 조회 오류:', error);
      return [];
    }
  };

  // 관리자 전용: 그룹 전체 활동 통계
  getChatActivityStats = async (chatId: number): Promise<{
    totalUsers: number;
    totalMessages: number;
    messageTypeStats: Array<{ messageType: string; count: number }>;
    activeUsersToday: number;
  }> => {
    try {
      console.log(`SupabaseUserRepository.getChatActivityStats 호출: chatId=${chatId}`);
      
      // 총 사용자 수
      const { data: usersData, error: usersError } = await this.supabase
        .from('user_activities')
        .select('user_id', { count: 'exact', head: false })
        .eq('chat_id', chatId);

      if (usersError) throw usersError;

      const uniqueUserIds = new Set(usersData?.map(row => row.user_id) || []);
      const totalUsers = uniqueUserIds.size;

      // 총 메시지 수
      const { count: totalMessages, error: messagesError } = await this.supabase
        .from('user_activities')
        .select('*', { count: 'exact', head: true })
        .eq('chat_id', chatId);

      if (messagesError) throw messagesError;

      // 메시지 유형별 통계
      const { data: typeData, error: typeError } = await this.supabase
        .from('user_activities')
        .select('message_type')
        .eq('chat_id', chatId);

      if (typeError) throw typeError;

      const messageTypeStats = Object.entries(
        (typeData || []).reduce((acc, row) => {
          acc[row.message_type] = (acc[row.message_type] || 0) + 1;
          return acc;
        }, {} as Record<string, number>)
      ).map(([messageType, count]) => ({ messageType, count }))
       .sort((a, b) => b.count - a.count);

      // 오늘 활성 사용자 수
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const { data: todayData, error: todayError } = await this.supabase
        .from('user_activities')
        .select('user_id')
        .eq('chat_id', chatId)
        .gte('timestamp', today.toISOString());

      if (todayError) throw todayError;

      const activeTodayUserIds = new Set(todayData?.map(row => row.user_id) || []);
      const activeUsersToday = activeTodayUserIds.size;

      const result = {
        totalUsers,
        totalMessages: totalMessages || 0,
        messageTypeStats,
        activeUsersToday
      };

      console.log('Supabase 그룹 통계 결과:', result);
      
      return result;

    } catch (error) {
      console.error('그룹 활동 통계 조회 오류:', error);
      return {
        totalUsers: 0,
        totalMessages: 0,
        messageTypeStats: [],
        activeUsersToday: 0
      };
    }
  };

  // 디버깅용: 특정 채팅의 모든 활동 조회
  getActivitiesByChat = async (chatId: number, limit: number = 50): Promise<UserActivity[]> => {
    try {
      console.log(`SupabaseUserRepository.getActivitiesByChat 호출: chatId=${chatId}, limit=${limit}`);
      
      const { data, error } = await this.supabase
        .from('user_activities')
        .select('*')
        .eq('chat_id', chatId)
        .order('timestamp', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Supabase 채팅별 활동 조회 오류:', error);
        throw error;
      }

      console.log(`Supabase 채팅별 활동 조회 결과: ${data?.length || 0}개`);

      if (!data) return [];

      if (data.length > 0) {
        console.log('Supabase 첫 번째 활동:', {
          userId: data[0].user_id,
          messageType: data[0].message_type,
          chatId: data[0].chat_id,
          timestamp: data[0].timestamp
        });
      }

      return data.map(row => ({
        id: row.id,
        userId: row.user_id,
        username: row.username,
        firstName: row.first_name,
        lastName: row.last_name,
        messageText: row.message_text,
        messageType: row.message_type,
        chatId: row.chat_id,
        chatType: row.chat_type,
        timestamp: new Date(row.timestamp),
        commandUsed: row.command_used
      }));

    } catch (error) {
      console.error('채팅별 활동 조회 오류:', error);
      return [];
    }
  };

  // 디버깅용: 전체 user_activities 테이블 요약 정보
  getActivitiesSummary = async (): Promise<{
    totalActivities: number;
    uniqueUsers: number;
    uniqueChats: number;
    latestActivity?: any;
  }> => {
    try {
      console.log('SupabaseUserRepository.getActivitiesSummary 시작');

      // 총 활동 수
      const { count: totalActivities, error: totalError } = await this.supabase
        .from('user_activities')
        .select('*', { count: 'exact', head: true });

      if (totalError) throw totalError;

      // 고유 사용자 수
      const { data: usersData, error: usersError } = await this.supabase
        .from('user_activities')
        .select('user_id');

      if (usersError) throw usersError;

      const uniqueUsers = new Set(usersData?.map(row => row.user_id) || []).size;

      // 고유 채팅 수
      const { data: chatsData, error: chatsError } = await this.supabase
        .from('user_activities')
        .select('chat_id');

      if (chatsError) throw chatsError;

      const uniqueChats = new Set(chatsData?.map(row => row.chat_id) || []).size;

      // 최신 활동
      const { data: latestData, error: latestError } = await this.supabase
        .from('user_activities')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(1);

      if (latestError) throw latestError;

      const latestActivity = latestData?.[0] || null;

      const result = {
        totalActivities: totalActivities || 0,
        uniqueUsers,
        uniqueChats,
        latestActivity: latestActivity ? {
          userId: latestActivity.user_id,
          chatId: latestActivity.chat_id,
          messageType: latestActivity.message_type,
          timestamp: latestActivity.timestamp
        } : null
      };

      console.log('Supabase 활동 요약 결과:', result);
      console.log('=== Supabase user_activities 테이블 요약 ===');
      console.log(`총 활동: ${result.totalActivities}`);
      console.log(`고유 사용자: ${result.uniqueUsers}`);
      console.log(`고유 채팅: ${result.uniqueChats}`);
      if (result.latestActivity) {
        console.log('최신 활동:', result.latestActivity);
      }
      console.log('===========================================');

      return result;

    } catch (error) {
      console.error('Supabase 활동 요약 조회 오류:', error);
      return {
        totalActivities: 0,
        uniqueUsers: 0,
        uniqueChats: 0,
        latestActivity: null
      };
    }
  };
} 