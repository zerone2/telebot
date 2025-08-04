-- Telegram Bot User Activity Tracking Tables
-- Run this in Supabase SQL Editor

-- Create users table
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

-- Create user_activities table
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
  CONSTRAINT fk_user_activities_user_id 
    FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_user_id ON users(user_id);
CREATE INDEX IF NOT EXISTS idx_users_last_seen_at ON users(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activities_user_id ON user_activities(user_id);
CREATE INDEX IF NOT EXISTS idx_user_activities_timestamp ON user_activities(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_user_activities_message_type ON user_activities(message_type);
CREATE INDEX IF NOT EXISTS idx_user_activities_chat_id ON user_activities(chat_id);

-- Enable Row Level Security (RLS) - 선택사항
-- ALTER TABLE users ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE user_activities ENABLE ROW LEVEL SECURITY;

-- Create policies if you want to enable RLS
-- CREATE POLICY "Allow service role to manage users" ON users
--   FOR ALL USING (auth.role() = 'service_role');

-- CREATE POLICY "Allow service role to manage user_activities" ON user_activities
--   FOR ALL USING (auth.role() = 'service_role');

-- Create a function to update the updated_at column
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger to automatically update updated_at
CREATE TRIGGER update_users_updated_at 
  BEFORE UPDATE ON users 
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Create some useful views for analytics
CREATE OR REPLACE VIEW user_stats AS
SELECT 
  u.user_id,
  u.username,
  u.first_name,
  u.last_name,
  u.message_count,
  u.first_seen_at,
  u.last_seen_at,
  COUNT(ua.id) as total_activities,
  COUNT(DISTINCT DATE(ua.timestamp)) as active_days,
  MAX(ua.timestamp) as latest_activity
FROM users u
LEFT JOIN user_activities ua ON u.user_id = ua.user_id
GROUP BY u.id, u.user_id, u.username, u.first_name, u.last_name, 
         u.message_count, u.first_seen_at, u.last_seen_at;

-- Create a view for message type statistics
CREATE OR REPLACE VIEW message_type_stats AS
SELECT 
  message_type,
  COUNT(*) as count,
  COUNT(DISTINCT user_id) as unique_users,
  MIN(timestamp) as first_occurrence,
  MAX(timestamp) as last_occurrence
FROM user_activities
GROUP BY message_type
ORDER BY count DESC; 