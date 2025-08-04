import dotenv from 'dotenv';
import { BotConfig } from '../types';

dotenv.config();

const getConfig = (): BotConfig => {
  const token = process.env.BOT_TOKEN;
  if (!token) {
    throw new Error('BOT_TOKEN 환경 변수가 설정되지 않았습니다.');
  }

  const useSupabase = process.env.USE_SUPABASE === 'true';
  
  let supabaseConfig;
  if (useSupabase) {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    
    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      throw new Error('USE_SUPABASE가 true일 때 SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY 환경 변수가 필요합니다.');
    }
    
    supabaseConfig = {
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
      serviceRoleKey: supabaseServiceRoleKey
    };
  }

  return {
    token,
    databasePath: process.env.DATABASE_PATH || './data/bot.db',
    nodeEnv: process.env.NODE_ENV || 'development',
    supabase: supabaseConfig,
    useSupabase
  };
};

export default getConfig; 