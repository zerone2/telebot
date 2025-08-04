import { Telegraf } from 'telegraf';
import Database from './database/connection';
import { UserRepository } from './database/userRepository';
import { SupabaseConnection } from './database/supabaseConnection';
import { SupabaseUserRepository } from './database/supabaseUserRepository';
import { ActivityTracker } from './handlers/activityTracker';
import { CommandHandlers } from './handlers/commands';
import getConfig from './utils/config';

class TelegramBot {
  private bot: Telegraf;
  private database?: Database;
  private supabaseConnection?: SupabaseConnection;
  private userRepository!: UserRepository | SupabaseUserRepository;
  private activityTracker!: ActivityTracker;
  private commandHandlers!: CommandHandlers;
  private config: ReturnType<typeof getConfig>;

  constructor() {
    this.config = getConfig();
    
    // 텔레그램 봇 초기화
    this.bot = new Telegraf(this.config.token);
    
    // 데이터베이스 연결 준비만 (실제 초기화는 start()에서)
    if (this.config.useSupabase) {
      console.log('🔄 Supabase 모드로 시작합니다...');
      this.supabaseConnection = new SupabaseConnection(this.config);
    } else {
      console.log('🔄 SQLite 모드로 시작합니다...');
      this.database = new Database(this.config.databasePath);
    }
  }

  private async initializeHandlers(): Promise<void> {
    // 데이터베이스 연결 후 핸들러 초기화
    if (this.config.useSupabase && this.supabaseConnection) {
      this.userRepository = new SupabaseUserRepository(this.supabaseConnection.getClient());
    } else if (this.database) {
      this.userRepository = new UserRepository(this.database.getDatabase());
    } else {
      throw new Error('데이터베이스 연결이 초기화되지 않았습니다.');
    }
    
    // 핸들러 초기화
    this.activityTracker = new ActivityTracker(this.userRepository);
    this.commandHandlers = new CommandHandlers(this.activityTracker);
    
    this.setupMiddleware();
    this.setupCommands();
    this.setupEventHandlers();
  }

  private setupMiddleware = (): void => {
    // 모든 메시지에 대해 활동 추적
    this.bot.use(async (ctx, next) => {
      await this.activityTracker.trackUserActivity(ctx);
      return next();
    });

    // 에러 핸들링
    this.bot.catch((err, ctx) => {
      console.error('봇 에러 발생:', err);
      ctx.reply('죄송합니다. 처리 중 오류가 발생했습니다.');
    });
  };

  private setupCommands = (): void => {
    // 일반 사용자 명령어
    this.bot.command('start', this.commandHandlers.handleStart);
    this.bot.command('help', this.commandHandlers.handleHelp);
    this.bot.command('stats', this.commandHandlers.handleStats);
    this.bot.command('mystats', this.commandHandlers.handleMyStats);
    this.bot.command('globalstats', this.commandHandlers.handleGlobalStats);
    this.bot.command('ping', this.commandHandlers.handlePing);
    this.bot.command('myid', this.commandHandlers.handleMyId);
    
    // 디버깅 명령어
    this.bot.command('debugdb', this.commandHandlers.handleDebugDB);
    this.bot.command('debugdata', this.commandHandlers.handleDebugData);
    this.bot.command('debugtables', this.commandHandlers.handleDebugTables);
    
    // 관리자 전용 명령어
    this.bot.command('adminusers', this.commandHandlers.handleAdminUsers);
    this.bot.command('adminuser', this.commandHandlers.handleAdminUser);
    this.bot.command('adminstats', this.commandHandlers.handleAdminStats);
    this.bot.command('scanmembers', this.commandHandlers.handleScanMembers);
  };

  private setupEventHandlers = (): void => {
    // 새 멤버 참여 이벤트
    this.bot.on('new_chat_members', async (ctx) => {
      try {
        const newMembers = ctx.message.new_chat_members;
        const chat = ctx.chat;
        
        if (!newMembers || !chat) return;
        
        console.log(`새 멤버 참여: ${newMembers.length}명이 그룹 ${chat.id}에 참여`);
        
        for (const member of newMembers) {
          // 봇 자신은 제외
          if (member.is_bot) continue;
          
          const now = new Date();
          const userData = {
            userId: member.id,
            username: member.username,
            firstName: member.first_name,
            lastName: member.last_name,
            firstSeenAt: now,
            lastSeenAt: now
          };
          
          // 새 멤버를 데이터베이스에 추가 (메시지 카운트는 0으로 시작)
          await this.userRepository.upsertUser(userData);
          
          // 멤버 참여 활동 로그 추가
          const joinActivity = {
            userId: member.id,
            username: member.username,
            firstName: member.first_name,
            lastName: member.last_name,
            messageText: '그룹에 참여했습니다',
            messageType: 'member_joined',
            chatId: chat.id,
            chatType: chat.type,
            timestamp: now,
            commandUsed: undefined
          };
          
          await this.userRepository.addUserActivity(joinActivity);
          
          console.log(`새 멤버 추가 완료: ${member.first_name} (${member.id})`);
        }
        
        // 환영 메시지 (선택사항)
        const memberNames = newMembers
          .filter(member => !member.is_bot)
          .map(member => member.first_name)
          .join(', ');
          
        if (memberNames) {
          await ctx.reply(`🎉 ${memberNames}님, 그룹에 오신 것을 환영합니다!`);
        }
        
      } catch (error) {
        console.error('새 멤버 처리 오류:', error);
      }
    });

    // 멤버 퇴장 이벤트
    this.bot.on('left_chat_member', async (ctx) => {
      try {
        const leftMember = ctx.message.left_chat_member;
        const chat = ctx.chat;
        
        if (!leftMember || !chat || leftMember.is_bot) return;
        
        console.log(`멤버 퇴장: ${leftMember.first_name} (${leftMember.id})가 그룹 ${chat.id}에서 퇴장`);
        
        const now = new Date();
        
        // 멤버 퇴장 활동 로그 추가
        const leaveActivity = {
          userId: leftMember.id,
          username: leftMember.username,
          firstName: leftMember.first_name,
          lastName: leftMember.last_name,
          messageText: '그룹에서 퇴장했습니다',
          messageType: 'member_left',
          chatId: chat.id,
          chatType: chat.type,
          timestamp: now,
          commandUsed: undefined
        };
        
        await this.userRepository.addUserActivity(leaveActivity);
        
        console.log(`멤버 퇴장 로그 추가 완료: ${leftMember.first_name} (${leftMember.id})`);
        
      } catch (error) {
        console.error('멤버 퇴장 처리 오류:', error);
      }
    });

    // 텍스트 메시지 응답
    this.bot.on('text', async (ctx) => {
      // 명령어가 아닌 일반 텍스트 메시지에 대한 랜덤 응답
      if (!ctx.message.text.startsWith('/')) {
        const responses = [
          '메시지를 받았습니다! 📝',
          '활동이 기록되었어요! ✅',
          '메시지가 저장되었습니다 💾',
          '활동 추적이 완료되었어요! 📊'
        ];
        
        const randomResponse = responses[Math.floor(Math.random() * responses.length)];
        await ctx.reply(randomResponse);
      }
    });

    // 미디어 메시지 응답
    this.bot.on(['photo', 'video', 'audio', 'voice', 'document', 'sticker'], async (ctx) => {
      await ctx.reply('미디어가 수신되었습니다! 📎 활동이 기록되었어요.');
    });

    // 기타 메시지 유형
    this.bot.on(['location', 'contact', 'poll'], async (ctx) => {
      await ctx.reply('특별한 컨텐츠를 보내주셨네요! 🌟 기록완료!');
    });
  };

  public async start(): Promise<void> {
    try {
      // 데이터베이스 연결 및 초기화
      if (this.config.useSupabase) {
        console.log('📊 Supabase 연결을 테스트합니다...');
        const isConnected = await this.supabaseConnection!.testConnection();
        if (!isConnected) {
          throw new Error('Supabase 연결에 실패했습니다.');
        }
        
        await this.supabaseConnection!.initializeTables();
        console.log('✅ Supabase 데이터베이스 초기화 완료');
      } else {
        await this.database!.connect();
        await this.database!.initialize();
        console.log('✅ SQLite 데이터베이스 초기화 완료');
      }
      
      // 핸들러 초기화 (데이터베이스 연결 후)
      await this.initializeHandlers();
      console.log('✅ 봇 핸들러 초기화 완료');
      
      // 봇 시작
      await this.bot.launch();
      console.log(`🤖 텔레그램 봇이 시작되었습니다! (${this.config.useSupabase ? 'Supabase' : 'SQLite'} 모드)`);

      // Graceful shutdown 설정
      process.once('SIGINT', () => this.shutdown('SIGINT'));
      process.once('SIGTERM', () => this.shutdown('SIGTERM'));
      
    } catch (error) {
      console.error('봇 시작 오류:', error);
      process.exit(1);
    }
  }

  private shutdown = async (signal: string): Promise<void> => {
    console.log(`\n${signal} 신호를 받았습니다. 봇을 종료합니다...`);
    
    try {
      // 봇 정지
      this.bot.stop(signal);
      
      // 데이터베이스 연결 종료
      if (this.database) {
        await this.database.close();
      }
      
      console.log('봇이 안전하게 종료되었습니다.');
      process.exit(0);
    } catch (error) {
      console.error('종료 중 오류 발생:', error);
      process.exit(1);
    }
  };
}

// 봇 인스턴스 생성 및 시작
const bot = new TelegramBot();
bot.start().catch((error) => {
  console.error('봇 시작 실패:', error);
  process.exit(1);
}); 