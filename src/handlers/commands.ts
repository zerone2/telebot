import { Context } from 'telegraf';
import { ActivityTracker } from './activityTracker';
import { UserRepository } from '../database/userRepository';
import { SupabaseUserRepository } from '../database/supabaseUserRepository';

export class CommandHandlers {
  private activityTracker: ActivityTracker;
  // 임시 관리자 사용자 ID 목록 (환경변수로 설정 가능)
  private tempAdminIds: number[];

  constructor(activityTracker: ActivityTracker) {
    this.activityTracker = activityTracker;
    // 환경변수에서 임시 관리자 ID 목록을 가져오거나 빈 배열로 초기화
    const adminIdsString = process.env.TEMP_ADMIN_IDS || '';
    this.tempAdminIds = adminIdsString
      .split(',')
      .map(id => parseInt(id.trim()))
      .filter(id => !isNaN(id));
  }

  // 관리자 권한 체크 헬퍼 메서드
  private checkAdminPermission = async (
    ctx: Context,
    targetChatId: number,
  ): Promise<boolean> => {
    try {
      const userId = ctx.from?.id;

      console.log(`권한 체크 시작: userId=${userId}, targetChatId=${targetChatId}`);

      if (!userId) {
        console.log('사용자 ID가 없음');
        return false;
      }

      // 임시 관리자 ID 목록에 있는 경우 권한 허가
      if (this.tempAdminIds.includes(userId)) {
        console.log(`임시 관리자 권한으로 허가: userId=${userId}`);
        return true;
      }

      const chatMember = await ctx.telegram.getChatMember(targetChatId, userId);
      console.log(`채팅 멤버 상태: ${chatMember.status}`);

      // 가능한 관리자 상태들
      const adminStatuses = ['administrator', 'creator'];
      const isAdmin = adminStatuses.includes(chatMember.status);

      console.log(`관리자 여부: ${isAdmin}`);

      return isAdmin;
    } catch (error) {
      console.error('관리자 권한 체크 오류:', error);

      // API 에러의 경우 더 자세한 정보 로깅
      if (error && typeof error === 'object' && 'response' in error) {
        console.error(
          '텔레그램 API 에러:',
          (error as any).response?.description,
        );
      }

      return false;
    }
  };

  // 1:1 채팅으로 관리자 통계를 전송하고, 그룹방에 알림을 보내는 헬퍼 메서드
  private sendAdminReply = async (
    ctx: Context,
    message: string,
  ): Promise<boolean> => {
    try {
      const userId = ctx.from?.id;
      if (!userId) return false;

      // 개인 메시지로 전송
      await ctx.telegram.sendMessage(userId, message);

      // 그룹방에서 실행된 경우에만 알림 메시지 표시
      if (ctx.chat?.type !== 'private') {
        await ctx.reply('📊 관리자 통계 정보를 개인 메시지로 전송했습니다.');
      }

      return true;
    } catch (error) {
      console.error('관리자 메시지 전송 오류:', error);

      // 개인 메시지 전송 실패시
      await ctx.reply(
        '⚠️ 개인 메시지를 전송할 수 없습니다. 먼저 봇과 개인 채팅을 시작해주세요. (/start)',
      );

      return false;
    }
  };

  handleStart = async (ctx: Context): Promise<void> => {
    const welcomeMessage = `
🤖 안녕하세요! 텔레그램 봇에 오신 것을 환영합니다.

사용 가능한 명령어:
/start - 시작 메시지
/help - 도움말
/stats - 내 활동 통계
/mystats - 상세 활동 내역
/globalstats - 전체 사용자 통계 (Supabase)
/ping - 봇 상태 확인
/myid - 내 정보 확인

👑 관리자 전용 명령어:
/adminstats [그룹ID] - 그룹 전체 통계
/adminusers [그룹ID] - 그룹 내 사용자 목록
/adminuser [그룹ID] @username - 특정 사용자 통계
/adminuser [그룹ID] 사용자ID - ID로 특정 사용자 통계 조회
/scanmembers [그룹ID] - 현재 그룹 멤버 스캔 및 추가

그룹 채팅에서는 [그룹ID] 생략 가능

🆕 새로운 기능:
• 그룹 입장/퇴장 자동 감지
• 새 멤버 환영 메시지
• 멤버 활동 이력 추적
    `;
    
    await ctx.reply(welcomeMessage);
  };

  handleHelp = async (ctx: Context): Promise<void> => {
    const helpMessage = `
📖 도움말

이 봇은 사용자의 활동을 추적하고 통계를 제공합니다.

일반 명령어:
• /start - 봇 시작 및 환영 메시지
• /help - 이 도움말 표시
• /stats - 기본 활동 통계 보기
• /mystats - 상세한 활동 내역 조회
• /globalstats - 전체 사용자 통계 (Supabase 사용시)
• /ping - 봇 응답 상태 확인
• /myid - 내 사용자 ID, 현재 채팅 ID 확인

👑 관리자 전용 명령어:
• /adminstats [그룹ID] - 그룹 전체 활동 통계
• /adminusers [그룹ID] - 그룹 내 모든 사용자 목록 조회
• /adminuser [그룹ID] @username - 특정 사용자의 활동 통계
• /adminuser [그룹ID] 사용자ID - ID로 특정 사용자 통계 조회
• /scanmembers [그룹ID] - 현재 그룹의 멤버를 스캔하여 데이터베이스에 추가

ℹ️ 1:1 채팅에서 명령어 사용 시 [그룹ID]를 필수로 입력해야 합니다.
   그룹 채팅에서는 [그룹ID]를 생략하면 현재 그룹을 대상으로 합니다.

🆕 자동 추적 기능:
• 새 멤버 그룹 참여 시 자동 환영 및 추적 시작
• 멤버 퇴장 시 자동 로그 기록
• 모든 메시지 활동 실시간 추적
• 멤버 닉네임 변경 이력 추적

🔒 개인정보 보호:
- 모든 데이터는 안전하게 저장됩니다
- 사용자 ID, 메시지 유형 등만 기록됩니다
- 관리자 통계는 관리자에게만 개인 메시지로 전송
- Supabase 사용시 더 고급 통계 제공

🛠️ 문제해결:
관리자 명령어가 작동하지 않는 경우:
1. 봇이 그룹 관리자인지 확인
2. /myid로 사용자 ID 확인 후 TEMP_ADMIN_IDS 환경변수에 추가
3. /scanmembers로 기존 멤버들을 데이터베이스에 추가

💡 팁:
• 새 멤버는 그룹 참여 시 자동으로 추가됩니다
• /scanmembers는 현재 그룹의 관리자들을 일괄 추가합니다
• 일반 멤버는 첫 메시지 전송 시 자동으로 추가됩니다
    `;
    
    await ctx.reply(helpMessage);
  };

  // 사용자 ID 확인 명령어 추가
  handleMyId = async (ctx: Context): Promise<void> => {
    const userId = ctx.from?.id;
    const chatId = ctx.chat?.id;
    const chatType = ctx.chat?.type;
    
    await ctx.reply(`
🔍 사용자 정보

👤 사용자 ID: ${userId}
💬 채팅 ID: ${chatId}
📱 채팅 유형: ${chatType}

💡 관리자 권한 문제가 있다면, 이 사용자 ID를 TEMP_ADMIN_IDS 환경변수에 추가하세요.
예: TEMP_ADMIN_IDS="${userId}"
    `);
  };

  // 디버깅용: 실시간 데이터베이스 상태 확인
  handleDebugDB = async (ctx: Context): Promise<void> => {
    try {
      console.log('=== Debug DB 명령어 실행 ===');
      
      // 활동 추적 테스트
      console.log('현재 컨텍스트 정보:');
      console.log(`- from: ${JSON.stringify(ctx.from)}`);
      console.log(`- chat: ${JSON.stringify(ctx.chat)}`);
      console.log(`- message: ${JSON.stringify(ctx.message)}`);
      
      // 수동으로 활동 추적 실행
      console.log('수동 활동 추적 실행 중...');
      await this.activityTracker.trackUserActivity(ctx);
      
      // 데이터베이스 상태 확인
      const summary = await this.activityTracker.getActivitiesSummary();
      console.log('데이터베이스 요약:', summary);
      
      const allUsers = await this.activityTracker.getAllUsersStats();
      console.log(`전체 사용자 수: ${allUsers.length}`);
      
      const chatActivities = await this.activityTracker.getChatActivities(ctx.chat!.id, 5);
      console.log(`현재 채팅 활동: ${chatActivities.length}개`);
      
      const debugMessage = `
🔧 실시간 디버그 결과

📊 데이터베이스 상태:
• 전체 활동: ${summary?.totalActivities || 0}개
• 등록 사용자: ${summary?.uniqueUsers || 0}명  
• 활동 채팅: ${summary?.uniqueChats || 0}개

📍 현재 채팅 (${ctx.chat?.id}):
• 활동 기록: ${chatActivities.length}개
• 전체 사용자: ${allUsers.length}명

${summary?.latestActivity ? `🕐 최신 활동:
• 사용자: ${summary.latestActivity.userId}
• 채팅: ${summary.latestActivity.chatId}  
• 시간: ${new Date(summary.latestActivity.timestamp).toLocaleString('ko-KR')}` : '📭 활동 기록 없음'}

이 명령어 실행으로 새 활동이 추가되었는지 확인하세요.
      `;
      
      await ctx.reply(debugMessage);
      
    } catch (error) {
      console.error('Debug DB 오류:', error);
      await ctx.reply(`디버그 실행 중 오류: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
    }
  };

  // 디버깅용: 실제 데이터베이스 내용 확인
  handleDebugData = async (ctx: Context): Promise<void> => {
    try {
      console.log('=== Debug Data 명령어 실행 ===');
      
      const chatId = ctx.chat?.id;
      if (!chatId) {
        await ctx.reply('채팅 정보를 찾을 수 없습니다.');
        return;
      }

      // Repository 인스턴스 확인
      const userRepo = this.activityTracker['userRepository'];
      const isUserRepo = userRepo instanceof UserRepository;
      const isSupabaseRepo = userRepo instanceof SupabaseUserRepository;
      
      if (!isUserRepo && !isSupabaseRepo) {
        await ctx.reply('지원되지 않는 Repository 타입입니다.');
        return;
      }

      console.log(`Repository 타입: ${userRepo.constructor.name}`);

      if (isUserRepo) {
        // SQLite 기반 디버깅
        console.log('SQLite 기반 직접 SQL 쿼리로 데이터 확인 중...');
        
        // 실제 user_activities 테이블의 최근 데이터 확인
        const recentActivitiesPromise = new Promise<any[]>((resolve) => {
          (userRepo as any).db.all(
            'SELECT * FROM user_activities ORDER BY timestamp DESC LIMIT 10', 
            (err: any, rows: any[]) => {
              if (err) {
                console.error('최근 활동 조회 오류:', err);
                resolve([]);
              } else {
                console.log(`최근 활동 ${rows.length}개 조회됨`);
                rows.forEach((row, index) => {
                  console.log(`${index + 1}. userId: ${row.userId}, chatId: ${row.chatId}, messageType: ${row.messageType}, timestamp: ${row.timestamp}`);
                });
                resolve(rows);
              }
            }
          );
        });

        // 특정 chatId의 활동 데이터 확인
        const chatActivitiesPromise = new Promise<any[]>((resolve) => {
          (userRepo as any).db.all(
            'SELECT * FROM user_activities WHERE chatId = ? ORDER BY timestamp DESC LIMIT 10', 
            [chatId],
            (err: any, rows: any[]) => {
              if (err) {
                console.error('채팅별 활동 조회 오류:', err);
                resolve([]);
              } else {
                console.log(`채팅 ${chatId}의 활동 ${rows.length}개 조회됨`);
                rows.forEach((row, index) => {
                  console.log(`${index + 1}. userId: ${row.userId}, messageType: ${row.messageType}, timestamp: ${row.timestamp}`);
                });
                resolve(rows);
              }
            }
          );
        });

        // JOIN 쿼리 테스트 (관리자 명령어에서 사용하는 쿼리)
        const joinTestPromise = new Promise<any[]>((resolve) => {
          const query = `
            SELECT DISTINCT u.*, ua.chatId FROM users u
            INNER JOIN user_activities ua ON u.userId = ua.userId
            WHERE ua.chatId = ?
            ORDER BY u.lastSeenAt DESC
          `;
          (userRepo as any).db.all(query, [chatId], (err: any, rows: any[]) => {
            if (err) {
              console.error('JOIN 쿼리 테스트 오류:', err);
              resolve([]);
            } else {
              console.log(`JOIN 쿼리 결과: ${rows.length}개`);
              rows.forEach((row, index) => {
                console.log(`${index + 1}. userId: ${row.userId}, firstName: ${row.firstName}, chatId: ${row.chatId}`);
              });
              resolve(rows);
            }
          });
        });

        const [recentActivities, chatActivities, joinResults] = await Promise.all([
          recentActivitiesPromise,
          chatActivitiesPromise,
          joinTestPromise
        ]);

        const debugMessage = `
🔧 실제 데이터베이스 내용 확인 (SQLite)

📊 최근 전체 활동: ${recentActivities.length}개
${recentActivities.slice(0, 3).map((activity, index) => 
  `${index + 1}. 사용자 ${activity.userId} → 채팅 ${activity.chatId} (${activity.messageType})`
).join('\n')}

📍 이 채팅(${chatId})의 활동: ${chatActivities.length}개
${chatActivities.slice(0, 3).map((activity, index) => 
  `${index + 1}. 사용자 ${activity.userId} (${activity.messageType}) - ${new Date(activity.timestamp).toLocaleString('ko-KR')}`
).join('\n')}

🔗 JOIN 쿼리 결과: ${joinResults.length}개
${joinResults.slice(0, 3).map((user, index) => 
  `${index + 1}. ${user.firstName} (${user.userId}) - 채팅 ${user.chatId}`
).join('\n')}

${chatActivities.length > 0 && joinResults.length === 0 ? 
  '⚠️ 활동은 있지만 JOIN 결과가 없음 - JOIN 조건 문제' : 
  chatActivities.length === 0 ? 
  '⚠️ 이 채팅에서 활동이 저장되지 않고 있음' : 
  '✅ 데이터가 정상적으로 저장되고 조회됨'}
        `;

        await ctx.reply(debugMessage);

      } else if (isSupabaseRepo) {
        // Supabase 기반 디버깅
        console.log('Supabase 기반 데이터 확인 중...');
        
        try {
          // 최근 활동 조회
          const recentActivities = await (userRepo as SupabaseUserRepository).getActivitiesByChat(0, 10); // 0은 전체 조회를 위한 더미값
          const chatActivities = await (userRepo as SupabaseUserRepository).getActivitiesByChat(chatId, 10);
          const chatUsers = await (userRepo as SupabaseUserRepository).getUsersByChat(chatId);

          const debugMessage = `
🔧 실제 데이터베이스 내용 확인 (Supabase)

📊 이 채팅(${chatId})의 활동: ${chatActivities.length}개
${chatActivities.slice(0, 3).map((activity, index) => 
  `${index + 1}. 사용자 ${activity.userId} (${activity.messageType}) - ${new Date(activity.timestamp).toLocaleString('ko-KR')}`
).join('\n')}

👥 이 채팅의 사용자: ${chatUsers.length}개
${chatUsers.slice(0, 3).map((user, index) => 
  `${index + 1}. ${user.firstName} (${user.userId}) - 메시지: ${user.messageCount}개`
).join('\n')}

${chatActivities.length === 0 ? 
  '⚠️ 이 채팅에서 활동이 저장되지 않고 있음' : 
  chatUsers.length === 0 ?
  '⚠️ 활동은 있지만 사용자 조회 실패 - JOIN 조건 문제' :
  '✅ Supabase 데이터가 정상적으로 저장되고 조회됨'}
          `;

          await ctx.reply(debugMessage);
          
        } catch (supabaseError) {
          console.error('Supabase 디버깅 오류:', supabaseError);
          await ctx.reply(`Supabase 디버깅 중 오류: ${supabaseError instanceof Error ? supabaseError.message : '알 수 없는 오류'}`);
        }
      }

    } catch (error) {
      console.error('Debug Data 오류:', error);
      await ctx.reply(`데이터 디버그 중 오류: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
    }
  };

  // 디버깅용: 데이터베이스 테이블 상태 확인
  handleDebugTables = async (ctx: Context): Promise<void> => {
    try {
      // 관리자 권한 체크 (임시 관리자 포함)
      const userId = ctx.from?.id;
      const chatId = ctx.chat?.id; // 현재 채팅방 ID

      // 1:1 채팅이거나, 그룹 채팅에서 관리자가 아니면 거부
      // (단, 임시 관리자는 언제나 허용)
      if (!userId || !this.tempAdminIds.includes(userId)) {
        if (!chatId || !(await this.checkAdminPermission(ctx, chatId))) {
          await ctx.reply('⚠️ 이 명령어는 관리자만 사용할 수 있습니다.');
          return;
        }
      }

      console.log('=== Debug Tables 명령어 실행 ===');
      
      // Repository 인스턴스 확인
      const userRepo = this.activityTracker['userRepository'];
      const isUserRepo = userRepo instanceof UserRepository;
      const isSupabaseRepo = userRepo instanceof SupabaseUserRepository;
      
      console.log(`Repository 인스턴스: ${isUserRepo ? 'UserRepository' : isSupabaseRepo ? 'SupabaseUserRepository' : 'Unknown'}`);
      
      if (isUserRepo) {
        // SQLite 기반 테이블 상태 확인
        console.log('SQLite 데이터베이스 테이블 직접 조회 중...');
        
        // users 테이블 확인
        const userCountPromise = new Promise<number>((resolve, reject) => {
          (userRepo as any).db.get('SELECT COUNT(*) as count FROM users', (err: any, row: any) => {
            if (err) {
              console.error('users 테이블 조회 오류:', err);
              resolve(0);
            } else {
              resolve(row?.count || 0);
            }
          });
        });
        
        // user_activities 테이블 확인
        const activitiesCountPromise = new Promise<number>((resolve, reject) => {
          (userRepo as any).db.get('SELECT COUNT(*) as count FROM user_activities', (err: any, row: any) => {
            if (err) {
              console.error('user_activities 테이블 조회 오류:', err);
              resolve(0);
            } else {
              resolve(row?.count || 0);
            }
          });
        });
        
        // 테이블 구조 확인
        const usersSchemaPromise = new Promise<any[]>((resolve) => {
          (userRepo as any).db.all('PRAGMA table_info(users)', (err: any, rows: any[]) => {
            if (err) {
              console.error('users 스키마 조회 오류:', err);
              resolve([]);
            } else {
              resolve(rows || []);
            }
          });
        });
        
        const activitiesSchemaPromise = new Promise<any[]>((resolve) => {
          (userRepo as any).db.all('PRAGMA table_info(user_activities)', (err: any, rows: any[]) => {
            if (err) {
              console.error('user_activities 스키마 조회 오류:', err);
              resolve([]);  
            } else {
              resolve(rows || []);
            }
          });
        });
        
        const [userCount, activitiesCount, usersSchema, activitiesSchema] = await Promise.all([
          userCountPromise,
          activitiesCountPromise, 
          usersSchemaPromise,
          activitiesSchemaPromise
        ]);
        
        console.log(`직접 조회 결과 - users: ${userCount}, activities: ${activitiesCount}`);
        console.log('users 스키마:', usersSchema);
        console.log('user_activities 스키마:', activitiesSchema);
        
        const tableDebugMessage = `
🔧 데이터베이스 테이블 상태 (SQLite)

📋 테이블 직접 조회:
• users 테이블: ${userCount}개 레코드
• user_activities 테이블: ${activitiesCount}개 레코드

📝 테이블 구조:
• users: ${usersSchema.length}개 컬럼
• user_activities: ${activitiesSchema.length}개 컬럼

${usersSchema.length === 0 || activitiesSchema.length === 0 ? 
  '⚠️ 테이블이 생성되지 않았거나 접근할 수 없습니다.' :
  '✅ 테이블 구조 정상'}

Repository 타입: UserRepository (SQLite)
        `;
        
        await ctx.reply(tableDebugMessage);
        
      } else if (isSupabaseRepo) {
        // Supabase 기반 테이블 상태 확인
        console.log('Supabase 데이터베이스 상태 확인 중...');
        
        try {
          // Supabase 통계 조회
          const summary = await (userRepo as SupabaseUserRepository).getActivitiesSummary();
          const allUsers = await this.activityTracker.getAllUsersStats();
          
          // 최근 활동 조회
          const recentActivities = await (userRepo as SupabaseUserRepository).getActivitiesByChat(0, 5);
          
          const supabaseDebugMessage = `
🔧 데이터베이스 테이블 상태 (Supabase)

📊 전체 통계:
• 총 활동: ${summary?.totalActivities || 0}개
• 고유 사용자: ${summary?.uniqueUsers || 0}명
• 고유 채팅: ${summary?.uniqueChats || 0}개
• 등록된 사용자: ${allUsers.length}명

🕐 최신 활동 (최근 5개):
${recentActivities.slice(0, 5).map((activity, index) => 
  `${index + 1}. 사용자 ${activity.userId} → 채팅 ${activity.chatId} (${activity.messageType})`
).join('\n') || '활동 없음'}

${summary?.latestActivity ? `📅 마지막 활동:
• 사용자: ${summary.latestActivity.userId}
• 채팅: ${summary.latestActivity.chatId}
• 시간: ${new Date(summary.latestActivity.timestamp).toLocaleString('ko-KR')}` : ''}

Repository 타입: SupabaseUserRepository
✅ Supabase 연결 및 데이터 조회 정상
          `;
          
          await ctx.reply(supabaseDebugMessage);
          
        } catch (supabaseError) {
          console.error('Supabase 테이블 상태 확인 오류:', supabaseError);
          await ctx.reply(`Supabase 테이블 확인 중 오류: ${supabaseError instanceof Error ? supabaseError.message : '알 수 없는 오류'}`);
        }
        
      } else {
        await ctx.reply('🔧 지원되지 않는 Repository 타입 - 테이블 조회 불가');
      }
      
    } catch (error) {
      console.error('Debug Tables 오류:', error);
      await ctx.reply(`테이블 디버그 중 오류: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
    }
  };

  handleStats = async (ctx: Context): Promise<void> => {
    try {
      const userId = ctx.from?.id;
      if (!userId) {
        await ctx.reply('사용자 정보를 찾을 수 없습니다.');
        return;
      }

      const stats = await this.activityTracker.getUserStats(userId);
      
      if (!stats.user) {
        await ctx.reply('사용자 데이터를 찾을 수 없습니다.');
        return;
      }

      const statsMessage = `
📊 활동 통계

👤 사용자: ${stats.user.firstName || 'Unknown'} ${stats.user.lastName || ''}
📝 총 메시지 수: ${stats.totalMessages}
🕐 첫 방문: ${stats.user.firstSeenAt.toLocaleString('ko-KR')}
⏰ 마지막 활동: ${stats.user.lastSeenAt.toLocaleString('ko-KR')}

최근 활동 유형:
${stats.activities.slice(0, 5).map(activity => 
  `• ${activity.messageType} (${activity.timestamp.toLocaleString('ko-KR')})`
).join('\n')}
      `;
      
      await ctx.reply(statsMessage);
    } catch (error) {
      console.error('통계 조회 오류:', error);
      await ctx.reply('통계를 조회하는 중 오류가 발생했습니다.');
    }
  };

  handleMyStats = async (ctx: Context): Promise<void> => {
    try {
      const userId = ctx.from?.id;
      if (!userId) {
        await ctx.reply('사용자 정보를 찾을 수 없습니다.');
        return;
      }

      const stats = await this.activityTracker.getUserStats(userId);
      
      if (!stats.user) {
        await ctx.reply('사용자 데이터를 찾을 수 없습니다.');
        return;
      }

      const detailedMessage = `
📈 상세 활동 내역

👤 ${stats.user.firstName || 'Unknown'} ${stats.user.lastName || ''}
🆔 사용자 ID: ${stats.user.userId}
📧 사용자명: @${stats.user.username || 'N/A'}

📊 통계:
• 총 메시지: ${stats.totalMessages}개
• 계정 생성: ${stats.user.firstSeenAt.toLocaleString('ko-KR')}
• 마지막 활동: ${stats.user.lastSeenAt.toLocaleString('ko-KR')}

🕐 최근 10개 활동:
${stats.activities.map((activity, index) => 
  `${index + 1}. ${activity.messageType}${activity.commandUsed ? ` (${activity.commandUsed})` : ''} - ${activity.timestamp.toLocaleString('ko-KR')}`
).join('\n') || '활동 내역이 없습니다.'}
      `;
      
      await ctx.reply(detailedMessage);
    } catch (error) {
      console.error('상세 통계 조회 오류:', error);
      await ctx.reply('상세 통계를 조회하는 중 오류가 발생했습니다.');
    }
  };

  handleGlobalStats = async (ctx: Context): Promise<void> => {
    try {
      const advancedStats = await this.activityTracker.getAdvancedStats();
      
      if (!advancedStats) {
        await ctx.reply('고급 통계는 Supabase 사용시에만 이용 가능합니다.');
        return;
      }

      const globalMessage = `
🌍 전체 사용자 통계 (Supabase)

👥 총 사용자: ${advancedStats.totalUsers}명
🔥 오늘 활성 사용자: ${advancedStats.activeUsersToday}명
📝 총 메시지: ${advancedStats.totalMessages}개

📊 메시지 유형별 통계:
${advancedStats.messageTypeStats.slice(0, 8).map(stat => 
  `• ${stat.messageType}: ${stat.count}개`
).join('\n')}

${advancedStats.messageTypeStats.length > 8 ? '... 및 더 많은 통계' : ''}
      `;
      
      await ctx.reply(globalMessage);
    } catch (error) {
      console.error('전체 통계 조회 오류:', error);
      await ctx.reply('전체 통계를 조회하는 중 오류가 발생했습니다.');
    }
  };

  // 관리자 전용: 그룹 내 사용자 목록
  handleAdminUsers = async (ctx: Context): Promise<void> => {
    try {
      const messageText = 'text' in ctx.message! ? ctx.message.text : '';
      const args = messageText.split(' ').slice(1);
      const chatType = ctx.chat?.type;

      let targetChatId: number | null = null;

      // 1:1 채팅일 경우, 그룹 ID를 인자에서 파싱
      if (ctx.chat?.type === 'private') {
        if (args.length === 0) {
          await ctx.reply(
            '개인 채팅에서는 그룹 ID를 함께 입력해야 합니다.\n사용법: /adminusers <그룹 ID>',
          );
          return;
        }
        const parsedChatId = parseInt(args[0], 10);
        if (isNaN(parsedChatId)) {
          await ctx.reply('올바른 그룹 ID를 입력해주세요 (숫자 형태).');
          return;
        }
        targetChatId = parsedChatId;
      }
      // 그룹 채팅일 경우, 현재 채팅 ID 사용
      else if (ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup')) {
        targetChatId = ctx.chat.id;
      }
      // 그 외 채팅 타입은 지원 안함
      else {
        await ctx.reply(
          '이 명령어는 개인 채팅 또는 그룹 채팅에서만 사용할 수 있습니다.',
        );
        return;
      }

      if (!targetChatId) {
        await ctx.reply('사용자 목록을 조회할 그룹 정보를 찾을 수 없습니다.');
        return;
      }

      // 관리자 권한 체크 (대상 그룹 기준)
      const isAdmin = await this.checkAdminPermission(ctx, targetChatId);
      if (!isAdmin) {
        await ctx.reply('⚠️ 해당 그룹의 관리자만 이 명령어를 사용할 수 있습니다.');
        return;
      }

      console.log(`=== AdminUsers 디버깅 시작 ===`);
      console.log(`요청 사용자: ${ctx.from?.id}`);
      console.log(`대상 그룹 ID: ${targetChatId}`);

      const users = await this.activityTracker.getChatUsers(targetChatId);
      console.log(`그룹 내 사용자 수: ${users.length}`);
      
      if (users.length === 0) {
        // 상세한 디버깅 정보 제공
        const summary = await this.activityTracker.getActivitiesSummary();
        const chatActivities = await this.activityTracker.getChatActivities(
          targetChatId,
          10,
        );

        const debugInfo = `
📭 그룹 내 사용자 데이터가 없습니다.

🔧 문제 해결:
1. 봇이 그룹에 추가된 후, 그룹 멤버들이 메시지를 보냈는지 확인해주세요.
2. 대상 그룹 ID(${targetChatId})가 정확한지 확인해주세요.
3. 잠시 후 다시 시도해보세요.

📊 데이터베이스 상태:
• 전체 활동 기록: ${summary?.totalActivities || 0}개
• 등록된 사용자: ${summary?.uniqueUsers || 0}명
• 대상 그룹 활동 기록: ${chatActivities.length}개
        `;

        await this.sendAdminReply(ctx, debugInfo);
        return;
      }

      const usersList = `
👑 그룹 내 사용자 목록 (총 ${users.length}명)

${users
  .map(
    (user, index) =>
      `${index + 1}. ${user.firstName || 'Unknown'} ${
        user.lastName || ''
      }${user.username ? ` (@${user.username})` : ''}
   └ ID: ${
     user.userId
   } | 메시지: ${user.messageCount}개 | 마지막 활동: ${user.lastSeenAt.toLocaleString(
    'ko-KR',
  )}`,
  )
  .join('\n\n')}
      `;

      await this.sendAdminReply(ctx, usersList);
      console.log(`=== AdminUsers 디버깅 완료 ===`);
    } catch (error) {
      console.error('관리자 사용자 목록 조회 오류:', error);
      await ctx.reply(`사용자 목록을 조회하는 중 오류가 발생했습니다.
      
🔍 오류 정보: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
    }
  };

  // 관리자 전용: 특정 사용자 통계
  handleAdminUser = async (ctx: Context): Promise<void> => {
    try {
      const messageText = 'text' in ctx.message! ? ctx.message.text : '';
      const args = messageText.split(' ').slice(1);
      const chatType = ctx.chat?.type;

      let targetChatId: number | null = null;
      let userIdentifier: string | null = null;

      // 명령어 형식 파싱
      if (ctx.chat?.type === 'private') {
        if (args.length < 2) {
          await ctx.reply(
            '사용법: /adminuser <그룹ID> <@사용자명|사용자ID>',
          );
          return;
        }
        const parsedChatId = parseInt(args[0], 10);
        if (isNaN(parsedChatId)) {
          await ctx.reply('올바른 그룹 ID를 입력해주세요 (숫자 형태).');
          return;
        }
        targetChatId = parsedChatId;
        userIdentifier = args[1];
      } else if (ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup')) {
        if (args.length < 1) {
          await ctx.reply('사용법: /adminuser <@사용자명|사용자ID>');
          return;
        }
        targetChatId = ctx.chat.id;
        userIdentifier = args[0];
      } else {
        await ctx.reply(
          '이 명령어는 개인 채팅 또는 그룹 채팅에서만 사용할 수 있습니다.',
        );
        return;
      }

      if (!targetChatId || !userIdentifier) {
        await ctx.reply('명령어 사용법을 다시 확인해주세요.');
        return;
      }

      // 관리자 권한 체크
      const isAdmin = await this.checkAdminPermission(ctx, targetChatId);
      if (!isAdmin) {
        await ctx.reply('⚠️ 해당 그룹의 관리자만 이 명령어를 사용할 수 있습니다.');
        return;
      }

      let targetUserId: number | null = null;

      // @사용자명으로 찾기
      if (userIdentifier.startsWith('@')) {
        const username = userIdentifier.substring(1);
        const users = await this.activityTracker.getChatUsers(targetChatId);
        const targetUser = users.find(
          user => user.username?.toLowerCase() === username.toLowerCase(),
        );
        targetUserId = targetUser?.userId || null;
      }
      // 사용자 ID로 찾기
      else if (!isNaN(Number(userIdentifier))) {
        targetUserId = Number(userIdentifier);
      }

      if (!targetUserId) {
        await ctx.reply(
          '⚠️ 사용자를 찾을 수 없습니다. @사용자명 또는 사용자ID를 확인해주세요.',
        );
        return;
      }

      const stats = await this.activityTracker.getUserStatsInChat(
        targetUserId,
        targetChatId,
      );

      if (!stats.user) {
        await this.sendAdminReply(
          ctx,
          '해당 사용자의 데이터를 찾을 수 없습니다.',
        );
        return;
      }

      const userStatsMessage = `
👑 관리자 전용 - 사용자 통계

👤 사용자: ${stats.user.firstName || 'Unknown'} ${stats.user.lastName || ''}
🆔 사용자 ID: ${stats.user.userId}
📧 사용자명: @${stats.user.username || 'N/A'}
📍 이 그룹에서의 활동: ${stats.totalMessages}개 메시지

📊 전체 통계:
• 전체 메시지: ${stats.user.messageCount}개
• 첫 방문: ${stats.user.firstSeenAt.toLocaleString('ko-KR')}
• 마지막 활동: ${stats.user.lastSeenAt.toLocaleString('ko-KR')}

🕐 이 그룹에서의 최근 활동:
${
  stats.activities
    .slice(0, 10)
    .map(
      (activity, index) =>
        `${index + 1}. ${activity.messageType}${
          activity.commandUsed ? ` (${activity.commandUsed})` : ''
        } - ${activity.timestamp.toLocaleString('ko-KR')}`,
    )
    .join('\n') || '이 그룹에서의 활동 내역이 없습니다.'
}
      `;

      await this.sendAdminReply(ctx, userStatsMessage);
    } catch (error) {
      console.error('관리자 사용자 통계 조회 오류:', error);
      await ctx.reply('사용자 통계를 조회하는 중 오류가 발생했습니다.');
    }
  };

  // 관리자 전용: 그룹 전체 통계
  handleAdminStats = async (ctx: Context): Promise<void> => {
    try {
      const messageText = 'text' in ctx.message! ? ctx.message.text : '';
      const args = messageText.split(' ').slice(1);
      const chatType = ctx.chat?.type;

      let targetChatId: number | null = null;

      // 1:1 채팅에서 그룹 ID 파싱
      if (ctx.chat?.type === 'private') {
        if (args.length === 0) {
          await ctx.reply(
            '개인 채팅에서는 그룹 ID를 함께 입력해야 합니다.\n사용법: /adminstats <그룹 ID>',
          );
          return;
        }
        const parsedChatId = parseInt(args[0], 10);
        if (isNaN(parsedChatId)) {
          await ctx.reply('올바른 그룹 ID를 입력해주세요 (숫자 형태).');
          return;
        }
        targetChatId = parsedChatId;
      }
      // 그룹 채팅에서는 현재 채팅 ID 사용
      else if (ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup')) {
        // 그룹 채팅에서 그룹 ID를 입력한 경우, 해당 ID 우선
        if (args.length > 0 && !isNaN(parseInt(args[0], 10))) {
          targetChatId = parseInt(args[0], 10);
        } else {
          targetChatId = ctx.chat.id;
        }
      }
      // 그 외에는 지원하지 않음
      else {
        await ctx.reply(
          '이 명령어는 개인 채팅 또는 그룹 채팅에서만 사용할 수 있습니다.',
        );
        return;
      }

      if (!targetChatId) {
        await ctx.reply('통계를 조회할 그룹 정보를 확인할 수 없습니다.');
        return;
      }

      // 관리자 권한 체크 (대상 그룹 기준)
      const isAdmin = await this.checkAdminPermission(ctx, targetChatId);
      if (!isAdmin) {
        await ctx.reply('⚠️ 해당 그룹의 관리자만 이 명령어를 사용할 수 있습니다.');
        return;
      }

      const chatStats = await this.activityTracker.getChatStats(targetChatId);

      if (!chatStats) {
        await this.sendAdminReply(ctx, '그룹 통계를 조회할 수 없습니다.');
        return;
      }

      let chatTitle = `그룹 (${targetChatId})`;
      try {
        const chatInfo = await ctx.telegram.getChat(targetChatId);
        if ('title' in chatInfo) {
          chatTitle = chatInfo.title;
        }
      } catch (error) {
        console.error(`채팅 정보(${targetChatId}) 조회 실패:`, error);
      }

      const adminStatsMessage = `
👑 관리자 전용 - 그룹 통계

📊 ${chatTitle} 통계

👥 총 사용자: ${chatStats.totalUsers}명
📝 총 메시지: ${chatStats.totalMessages}개
🔥 오늘 활성 사용자: ${chatStats.activeUsersToday}명

📈 메시지 유형별 통계:
${chatStats.messageTypeStats
  .slice(0, 10)
  .map(
    stat =>
      `• ${stat.messageType}: ${stat.count}개 (${(
        (stat.count / chatStats.totalMessages) *
        100
      ).toFixed(1)}%)`,
  )
  .join('\n')}

${
  chatStats.messageTypeStats.length > 10
    ? `... 및 ${chatStats.messageTypeStats.length - 10}개 더`
    : ''
}
      `;

      await this.sendAdminReply(ctx, adminStatsMessage);
    } catch (error) {
      console.error('관리자 그룹 통계 조회 오류:', error);
      await ctx.reply('그룹 통계를 조회하는 중 오류가 발생했습니다.');
    }
  };

  // 관리자 전용: 그룹 멤버 스캔 (현재 그룹의 모든 멤버를 데이터베이스에 추가)
  handleScanMembers = async (ctx: Context): Promise<void> => {
    try {
      const messageText = 'text' in ctx.message! ? ctx.message.text : '';
      const args = messageText.split(' ').slice(1);
      const chatType = ctx.chat?.type;

      let targetChatId: number | null = null;

      // 1:1 채팅일 경우, 그룹 ID를 인자에서 파싱
      if (ctx.chat?.type === 'private') {
        if (args.length === 0) {
          await ctx.reply(
            '개인 채팅에서는 그룹 ID를 함께 입력해야 합니다.\n사용법: /scanmembers <그룹 ID>',
          );
          return;
        }
        const parsedChatId = parseInt(args[0], 10);
        if (isNaN(parsedChatId)) {
          await ctx.reply('올바른 그룹 ID를 입력해주세요 (숫자 형태).');
          return;
        }
        targetChatId = parsedChatId;
      }
      // 그룹 채팅일 경우, 현재 채팅 ID 사용
      else if (ctx.chat && (ctx.chat.type === 'group' || ctx.chat.type === 'supergroup')) {
        targetChatId = ctx.chat.id;
      }
      // 그 외 채팅 타입은 지원 안함
      else {
        await ctx.reply(
          '이 명령어는 개인 채팅 또는 그룹 채팅에서만 사용할 수 있습니다.',
        );
        return;
      }

      if (!targetChatId) {
        await ctx.reply('멤버를 스캔할 그룹 정보를 찾을 수 없습니다.');
        return;
      }

      // 관리자 권한 체크 (대상 그룹 기준)
      const isAdmin = await this.checkAdminPermission(ctx, targetChatId);
      if (!isAdmin) {
        await ctx.reply('⚠️ 해당 그룹의 관리자만 이 명령어를 사용할 수 있습니다.');
        return;
      }

      console.log(`=== ScanMembers 시작 ===`);
      console.log(`요청 사용자: ${ctx.from?.id}`);
      console.log(`대상 그룹 ID: ${targetChatId}`);

      // 진행 상황 메시지
      const progressMessage = await ctx.reply('🔍 그룹 멤버를 스캔하고 있습니다...');

      try {
        // 그룹의 현재 멤버 수 확인
        const memberCount = await ctx.telegram.getChatMembersCount(targetChatId);
        console.log(`그룹 총 멤버 수: ${memberCount}명`);

        // 그룹 관리자 목록 조회 (일반 멤버는 API 제한으로 직접 조회 불가)
        const administrators = await ctx.telegram.getChatAdministrators(targetChatId);
        console.log(`관리자 수: ${administrators.length}명`);

        let addedMembers = 0;
        let updatedMembers = 0;
        const now = new Date();

        // 관리자들을 데이터베이스에 추가/업데이트
        for (const admin of administrators) {
          const user = admin.user;
          if (user.is_bot) continue; // 봇 제외

          const userData = {
            userId: user.id,
            username: user.username,
            firstName: user.first_name,
            lastName: user.last_name,
            firstSeenAt: now,
            lastSeenAt: now
          };

          // 기존 사용자인지 확인
          const existingUser = await this.activityTracker.getUserStats(user.id);
          
          if (existingUser.user) {
            updatedMembers++;
            console.log(`기존 관리자 업데이트: ${user.first_name} (${user.id})`);
          } else {
            addedMembers++;
            console.log(`새 관리자 추가: ${user.first_name} (${user.id})`);
          }

          await this.activityTracker['userRepository'].upsertUser(userData);

          // 스캔 활동 로그 추가
          const scanActivity = {
            userId: user.id,
            username: user.username,
            firstName: user.first_name,
            lastName: user.last_name,
            messageText: '관리자 스캔으로 추가됨',
            messageType: 'member_scanned',
            chatId: targetChatId,
            chatType: 'supergroup',
            timestamp: now,
            commandUsed: 'scanmembers'
          };

          await this.activityTracker['userRepository'].addUserActivity(scanActivity);
        }

        // 그룹 정보 조회
        let chatTitle = `그룹 (${targetChatId})`;
        try {
          const chatInfo = await ctx.telegram.getChat(targetChatId);
          if ('title' in chatInfo) {
            chatTitle = chatInfo.title;
          }
        } catch (error) {
          console.error(`채팅 정보(${targetChatId}) 조회 실패:`, error);
        }

        const scanResultMessage = `
🔍 그룹 멤버 스캔 완료

📊 ${chatTitle} 스캔 결과:
• 총 멤버 수: ${memberCount}명
• 스캔된 관리자: ${administrators.length}명
• 새로 추가된 멤버: ${addedMembers}명
• 업데이트된 멤버: ${updatedMembers}명

⚠️ 참고사항:
• 텔레그램 API 제한으로 관리자만 스캔 가능합니다
• 일반 멤버는 메시지를 보낼 때 자동으로 추가됩니다
• 정확한 전체 멤버 추적을 위해서는 봇을 관리자로 설정해주세요

💡 팁: 새 멤버가 그룹에 참여하면 자동으로 추적됩니다!
        `;

        // 진행 상황 메시지 업데이트
        await ctx.telegram.editMessageText(
          ctx.chat?.id,
          progressMessage.message_id,
          undefined,
          '✅ 스캔 완료! 결과를 개인 메시지로 전송합니다.'
        );

        await this.sendAdminReply(ctx, scanResultMessage);

        console.log(`=== ScanMembers 완료 ===`);
        console.log(`추가: ${addedMembers}명, 업데이트: ${updatedMembers}명`);

      } catch (scanError) {
        console.error('멤버 스캔 중 오류:', scanError);
        
        // 진행 상황 메시지 업데이트
        await ctx.telegram.editMessageText(
          ctx.chat?.id,
          progressMessage.message_id,
          undefined,
          '❌ 스캔 중 오류가 발생했습니다.'
        );

        const errorMessage = `
❌ 그룹 멤버 스캔 실패

🔍 오류 내용:
${scanError instanceof Error ? scanError.message : '알 수 없는 오류'}

💡 해결 방법:
1. 봇이 해당 그룹의 관리자인지 확인해주세요
2. 그룹 ID가 정확한지 확인해주세요
3. 잠시 후 다시 시도해보세요

📞 지속적인 문제가 있다면 봇 관리자에게 문의하세요.
        `;

        await this.sendAdminReply(ctx, errorMessage);
      }

    } catch (error) {
      console.error('ScanMembers 핸들러 오류:', error);
      await ctx.reply(`멤버 스캔 중 오류가 발생했습니다.

🔍 오류 정보: ${error instanceof Error ? error.message : '알 수 없는 오류'}`);
    }
  };

  handlePing = async (ctx: Context): Promise<void> => {
    const startTime = Date.now();
    const message = await ctx.reply('🏓 Pong!');
    const endTime = Date.now();
    const responseTime = endTime - startTime;
    
    await ctx.telegram.editMessageText(
      ctx.chat?.id,
      message.message_id,
      undefined,
      `🏓 Pong! 응답 시간: ${responseTime}ms`
    );
  };
} 