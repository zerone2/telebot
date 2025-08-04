import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { BotConfig } from '../types';

export class SupabaseConnection {
  private supabase: SupabaseClient;
  
  constructor(config: BotConfig) {
    if (!config.supabase) {
      throw new Error('Supabase 설정이 제공되지 않았습니다.');
    }
    
    // Service Role Key를 사용하여 RLS 우회 및 모든 권한 획득
    this.supabase = createClient(
      config.supabase.url,
      config.supabase.serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );
  }

  getClient = (): SupabaseClient => {
    return this.supabase;
  };

  // 테이블 초기화 (SQL 실행)
  initializeTables = async (): Promise<void> => {
    try {
      // Users 테이블 생성
      const createUsersTable = `
        CREATE TABLE IF NOT EXISTS users (
          id BIGSERIAL PRIMARY KEY,
          user_id BIGINT UNIQUE NOT NULL,
          username TEXT,
          first_name TEXT,
          last_name TEXT,
          first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          message_count INTEGER DEFAULT 0,
          is_blocked BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `;

      const { error: usersError } = await this.supabase.rpc('exec_sql', {
        sql: createUsersTable
      });

      if (usersError && !usersError.message.includes('already exists')) {
        console.error('Users 테이블 생성 오류:', usersError);
      }

      // User Activities 테이블 생성
      const createActivitiesTable = `
        CREATE TABLE IF NOT EXISTS user_activities (
          id BIGSERIAL PRIMARY KEY,
          user_id BIGINT NOT NULL,
          username TEXT,
          first_name TEXT,
          last_name TEXT,
          message_text TEXT,
          message_type TEXT NOT NULL,
          chat_id BIGINT NOT NULL,
          chat_type TEXT NOT NULL,
          timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          command_used TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
        );
      `;

      const { error: activitiesError } = await this.supabase.rpc('exec_sql', {
        sql: createActivitiesTable
      });

      if (activitiesError && !activitiesError.message.includes('already exists')) {
        console.error('User Activities 테이블 생성 오류:', activitiesError);
      }

      // 인덱스 생성
      const createIndexes = `
        CREATE INDEX IF NOT EXISTS idx_users_user_id ON users(user_id);
        CREATE INDEX IF NOT EXISTS idx_user_activities_user_id ON user_activities(user_id);
        CREATE INDEX IF NOT EXISTS idx_user_activities_timestamp ON user_activities(timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_user_activities_message_type ON user_activities(message_type);
      `;

      const { error: indexError } = await this.supabase.rpc('exec_sql', {
        sql: createIndexes
      });

      if (indexError && !indexError.message.includes('already exists')) {
        console.error('인덱스 생성 오류:', indexError);
      }

      console.log('Supabase 테이블 초기화가 완료되었습니다.');
    } catch (error) {
      console.error('테이블 초기화 오류:', error);
      // SQL 함수가 없는 경우 대체 방법 사용
      await this.initializeTablesDirectly();
    }
  };

  // 직접 테이블 생성 (RPC 함수가 없는 경우)
  private initializeTablesDirectly = async (): Promise<void> => {
    try {
      // 테이블이 존재하는지 확인
      const { data: tables } = await this.supabase
        .from('information_schema.tables')
        .select('table_name')
        .eq('table_schema', 'public')
        .in('table_name', ['users', 'user_activities']);

      const existingTables = tables?.map(t => t.table_name) || [];

      if (!existingTables.includes('users')) {
        console.log('Users 테이블을 생성해야 합니다. Supabase 대시보드에서 수동으로 생성하거나 SQL 에디터를 사용하세요.');
      }

      if (!existingTables.includes('user_activities')) {
        console.log('User Activities 테이블을 생성해야 합니다. Supabase 대시보드에서 수동으로 생성하거나 SQL 에디터를 사용하세요.');
      }

      console.log('기존 테이블 확인 완료:', existingTables);
    } catch (error) {
      console.error('테이블 확인 오류:', error);
    }
  };

  // 연결 테스트
  testConnection = async (): Promise<boolean> => {
    try {
      const { data, error } = await this.supabase
        .from('users')
        .select('count')
        .limit(1);
      
      if (error) {
        console.error('Supabase 연결 테스트 실패:', error);
        return false;
      }
      
      console.log('Supabase 연결 성공!');
      return true;
    } catch (error) {
      console.error('Supabase 연결 오류:', error);
      return false;
    }
  };
} 