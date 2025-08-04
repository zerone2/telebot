import sqlite3 from 'sqlite3';
import { User, UserActivity } from '../types';

export class UserRepository {
  private db: sqlite3.Database;

  constructor(database: sqlite3.Database) {
    this.db = database;
  }

  upsertUser = async (user: Omit<User, 'id' | 'messageCount' | 'isBlocked'>): Promise<void> => {
    return new Promise((resolve, reject) => {
      const query = `
        INSERT INTO users (userId, username, firstName, lastName, firstSeenAt, lastSeenAt)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(userId) DO UPDATE SET
          username = excluded.username,
          firstName = excluded.firstName,
          lastName = excluded.lastName,
          lastSeenAt = excluded.lastSeenAt,
          messageCount = messageCount + 1
      `;

      this.db.run(
        query,
        [user.userId, user.username, user.firstName, user.lastName, user.firstSeenAt, user.lastSeenAt],
        function(err) {
          if (err) {
            console.error('사용자 업서트 오류:', err.message);
            reject(err);
          } else {
            resolve();
          }
        }
      );
    });
  };

  getUserByUserId = async (userId: number): Promise<User | null> => {
    return new Promise((resolve, reject) => {
      const query = 'SELECT * FROM users WHERE userId = ?';
      
      this.db.get(query, [userId], (err, row: any) => {
        if (err) {
          console.error('사용자 조회 오류:', err.message);
          reject(err);
        } else {
          if (row) {
            const user: User = {
              id: row.id,
              userId: row.userId,
              username: row.username,
              firstName: row.firstName,
              lastName: row.lastName,
              firstSeenAt: new Date(row.firstSeenAt),
              lastSeenAt: new Date(row.lastSeenAt),
              messageCount: row.messageCount,
              isBlocked: Boolean(row.isBlocked)
            };
            resolve(user);
          } else {
            resolve(null);
          }
        }
      });
    });
  };

  getAllUsers = async (): Promise<User[]> => {
    return new Promise((resolve, reject) => {
      const query = 'SELECT * FROM users ORDER BY lastSeenAt DESC';
      
      this.db.all(query, [], (err, rows: any[]) => {
        if (err) {
          console.error('모든 사용자 조회 오류:', err.message);
          reject(err);
        } else {
          const users: User[] = rows.map(row => ({
            id: row.id,
            userId: row.userId,
            username: row.username,
            firstName: row.firstName,
            lastName: row.lastName,
            firstSeenAt: new Date(row.firstSeenAt),
            lastSeenAt: new Date(row.lastSeenAt),
            messageCount: row.messageCount,
            isBlocked: Boolean(row.isBlocked)
          }));
          resolve(users);
        }
      });
    });
  };

  // 그룹별 사용자 조회 (관리자 전용)
  getUsersByChat = async (chatId: number): Promise<User[]> => {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT DISTINCT u.* FROM users u
        INNER JOIN user_activities ua ON u.userId = ua.userId
        WHERE ua.chatId = ?
        ORDER BY u.lastSeenAt DESC
      `;
      
      console.log(`SQL 쿼리 실행: getUsersByChat`);
      console.log(`chatId: ${chatId}`);
      console.log(`쿼리: ${query.trim()}`);
      
      this.db.all(query, [chatId], (err, rows: any[]) => {
        if (err) {
          console.error('그룹별 사용자 조회 SQL 오류:', err.message);
          reject(err);
        } else {
          console.log(`SQL 결과: ${rows.length}개 행 반환`);
          
          if (rows.length > 0) {
            console.log('첫 번째 결과:', {
              id: rows[0].id,
              userId: rows[0].userId,
              firstName: rows[0].firstName,
              messageCount: rows[0].messageCount
            });
          }
          
          const users: User[] = rows.map(row => ({
            id: row.id,
            userId: row.userId,
            username: row.username,
            firstName: row.firstName,
            lastName: row.lastName,
            firstSeenAt: new Date(row.firstSeenAt),
            lastSeenAt: new Date(row.lastSeenAt),
            messageCount: row.messageCount,
            isBlocked: Boolean(row.isBlocked)
          }));
          resolve(users);
        }
      });
    });
  };

  // 그룹 내 특정 사용자 활동 조회 (관리자 전용)
  getUserActivitiesInChat = async (userId: number, chatId: number, limit: number = 50): Promise<UserActivity[]> => {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT * FROM user_activities 
        WHERE userId = ? AND chatId = ?
        ORDER BY timestamp DESC 
        LIMIT ?
      `;
      
      this.db.all(query, [userId, chatId, limit], (err, rows: any[]) => {
        if (err) {
          console.error('그룹 내 사용자 활동 조회 오류:', err.message);
          reject(err);
        } else {
          const activities: UserActivity[] = rows.map(row => ({
            id: row.id,
            userId: row.userId,
            username: row.username,
            firstName: row.firstName,
            lastName: row.lastName,
            messageText: row.messageText,
            messageType: row.messageType,
            chatId: row.chatId,
            chatType: row.chatType,
            timestamp: new Date(row.timestamp),
            commandUsed: row.commandUsed
          }));
          resolve(activities);
        }
      });
    });
  };

  // 그룹 전체 활동 통계 (관리자 전용)
  getChatActivityStats = async (chatId: number): Promise<{
    totalUsers: number;
    totalMessages: number;
    messageTypeStats: Array<{ messageType: string; count: number }>;
    activeUsersToday: number;
  }> => {
    return new Promise((resolve, reject) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // 총 사용자 수
      const userCountQuery = `
        SELECT COUNT(DISTINCT userId) as totalUsers FROM user_activities WHERE chatId = ?
      `;
      
      // 총 메시지 수  
      const messageCountQuery = `
        SELECT COUNT(*) as totalMessages FROM user_activities WHERE chatId = ?
      `;
      
      // 메시지 유형별 통계
      const messageTypeQuery = `
        SELECT messageType, COUNT(*) as count 
        FROM user_activities 
        WHERE chatId = ? 
        GROUP BY messageType 
        ORDER BY count DESC
      `;
      
      // 오늘 활성 사용자 수
      const activeUsersQuery = `
        SELECT COUNT(DISTINCT userId) as activeUsersToday 
        FROM user_activities 
        WHERE chatId = ? AND DATE(timestamp) = DATE('now')
      `;

      Promise.all([
        new Promise<number>((res, rej) => {
          this.db.get(userCountQuery, [chatId], (err, row: any) => {
            if (err) rej(err);
            else res(row?.totalUsers || 0);
          });
        }),
        new Promise<number>((res, rej) => {
          this.db.get(messageCountQuery, [chatId], (err, row: any) => {
            if (err) rej(err);
            else res(row?.totalMessages || 0);
          });
        }),
        new Promise<Array<{ messageType: string; count: number }>>((res, rej) => {
          this.db.all(messageTypeQuery, [chatId], (err, rows: any[]) => {
            if (err) rej(err);
            else res(rows || []);
          });
        }),
        new Promise<number>((res, rej) => {
          this.db.get(activeUsersQuery, [chatId], (err, row: any) => {
            if (err) rej(err);
            else res(row?.activeUsersToday || 0);
          });
        })
      ]).then(([totalUsers, totalMessages, messageTypeStats, activeUsersToday]) => {
        resolve({
          totalUsers,
          totalMessages,
          messageTypeStats,
          activeUsersToday
        });
      }).catch(reject);
    });
  };

  addUserActivity = async (activity: Omit<UserActivity, 'id'>): Promise<void> => {
    return new Promise((resolve, reject) => {
      const query = `
        INSERT INTO user_activities 
        (userId, username, firstName, lastName, messageText, messageType, chatId, chatType, timestamp, commandUsed)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      this.db.run(
        query,
        [
          activity.userId,
          activity.username,
          activity.firstName,
          activity.lastName,
          activity.messageText,
          activity.messageType,
          activity.chatId,
          activity.chatType,
          activity.timestamp,
          activity.commandUsed
        ],
        function(err) {
          if (err) {
            console.error('사용자 활동 추가 오류:', err.message);
            reject(err);
          } else {
            resolve();
          }
        }
      );
    });
  };

  getUserActivities = async (userId: number, limit: number = 50): Promise<UserActivity[]> => {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT * FROM user_activities 
        WHERE userId = ? 
        ORDER BY timestamp DESC 
        LIMIT ?
      `;
      
      this.db.all(query, [userId, limit], (err, rows: any[]) => {
        if (err) {
          console.error('사용자 활동 조회 오류:', err.message);
          reject(err);
        } else {
          const activities: UserActivity[] = rows.map(row => ({
            id: row.id,
            userId: row.userId,
            username: row.username,
            firstName: row.firstName,
            lastName: row.lastName,
            messageText: row.messageText,
            messageType: row.messageType,
            chatId: row.chatId,
            chatType: row.chatType,
            timestamp: new Date(row.timestamp),
            commandUsed: row.commandUsed
          }));
          resolve(activities);
        }
      });
    });
  };

  // 디버깅용: 특정 채팅의 모든 활동 조회
  getActivitiesByChat = async (chatId: number, limit: number = 50): Promise<UserActivity[]> => {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT * FROM user_activities 
        WHERE chatId = ? 
        ORDER BY timestamp DESC 
        LIMIT ?
      `;
      
      console.log(`UserRepository.getActivitiesByChat 시작`);
      console.log(`파라미터: chatId=${chatId}, limit=${limit}`);
      console.log(`쿼리: ${query.trim()}`);
      
      this.db.all(query, [chatId, limit], (err, rows: any[]) => {
        if (err) {
          console.error('채팅별 활동 조회 SQL 오류:', err.message);
          console.error('오류 상세:', err);
          reject(err);
        } else {
          console.log(`SQL 실행 완료: ${rows.length}개 행 반환`);
          
          if (rows.length > 0) {
            console.log('첫 번째 활동:', {
              userId: rows[0].userId,
              messageType: rows[0].messageType,
              chatId: rows[0].chatId,
              timestamp: rows[0].timestamp
            });
            console.log('마지막 활동:', {
              userId: rows[rows.length - 1].userId,
              messageType: rows[rows.length - 1].messageType,
              chatId: rows[rows.length - 1].chatId,
              timestamp: rows[rows.length - 1].timestamp
            });
          } else {
            console.log(`chatId ${chatId}에 대한 활동이 없습니다`);
            
            // 전체 테이블에서 이 chatId가 있는지 확인
            this.db.get('SELECT COUNT(*) as count FROM user_activities WHERE chatId = ?', [chatId], (countErr, countRow: any) => {
              if (countErr) {
                console.error('chatId 존재 확인 오류:', countErr);
              } else {
                console.log(`전체 테이블에서 chatId ${chatId}의 레코드 수: ${countRow?.count || 0}`);
              }
            });
          }
          
          const activities: UserActivity[] = rows.map(row => ({
            id: row.id,
            userId: row.userId,
            username: row.username,
            firstName: row.firstName,
            lastName: row.lastName,
            messageText: row.messageText,
            messageType: row.messageType,
            chatId: row.chatId,
            chatType: row.chatType,
            timestamp: new Date(row.timestamp),
            commandUsed: row.commandUsed
          }));
          
          console.log(`getActivitiesByChat 완료: ${activities.length}개 UserActivity 객체 생성`);
          resolve(activities);
        }
      });
    });
  };

  // 디버깅용: 전체 user_activities 테이블 요약 정보
  getActivitiesSummary = async (): Promise<{
    totalActivities: number;
    uniqueUsers: number;
    uniqueChats: number;
    latestActivity?: any;
  }> => {
    return new Promise((resolve, reject) => {
      console.log('UserRepository.getActivitiesSummary 시작');
      
      const queries = {
        total: 'SELECT COUNT(*) as count FROM user_activities',
        users: 'SELECT COUNT(DISTINCT userId) as count FROM user_activities',
        chats: 'SELECT COUNT(DISTINCT chatId) as count FROM user_activities',
        latest: 'SELECT * FROM user_activities ORDER BY timestamp DESC LIMIT 1'
      };

      console.log('쿼리 정의:', queries);

      Promise.all([
        new Promise<number>((res, rej) => {
          console.log('총 활동 수 쿼리 실행 중...');
          this.db.get(queries.total, (err, row: any) => {
            if (err) {
              console.error('총 활동 수 쿼리 오류:', err);
              rej(err);
            } else {
              console.log('총 활동 수 결과:', row);
              res(row?.count || 0);
            }
          });
        }),
        new Promise<number>((res, rej) => {
          console.log('고유 사용자 수 쿼리 실행 중...');
          this.db.get(queries.users, (err, row: any) => {
            if (err) {
              console.error('고유 사용자 수 쿼리 오류:', err);
              rej(err);
            } else {
              console.log('고유 사용자 수 결과:', row);
              res(row?.count || 0);
            }
          });
        }),
        new Promise<number>((res, rej) => {
          console.log('고유 채팅 수 쿼리 실행 중...');
          this.db.get(queries.chats, (err, row: any) => {
            if (err) {
              console.error('고유 채팅 수 쿼리 오류:', err);
              rej(err);
            } else {
              console.log('고유 채팅 수 결과:', row);
              res(row?.count || 0);
            }
          });
        }),
        new Promise<any>((res, rej) => {
          console.log('최신 활동 쿼리 실행 중...');
          this.db.get(queries.latest, (err, row: any) => {
            if (err) {
              console.error('최신 활동 쿼리 오류:', err);
              rej(err);
            } else {
              console.log('최신 활동 결과:', row);
              res(row || null);
            }
          });
        })
      ]).then(([totalActivities, uniqueUsers, uniqueChats, latestActivity]) => {
        console.log('모든 쿼리 완료:', { totalActivities, uniqueUsers, uniqueChats, latestActivity });
        
        console.log('=== user_activities 테이블 요약 ===');
        console.log(`총 활동: ${totalActivities}`);
        console.log(`고유 사용자: ${uniqueUsers}`);
        console.log(`고유 채팅: ${uniqueChats}`);
        if (latestActivity) {
          console.log('최신 활동:', {
            userId: latestActivity.userId,
            chatId: latestActivity.chatId,
            messageType: latestActivity.messageType,
            timestamp: latestActivity.timestamp
          });
        }
        console.log('================================');
        
        const result = {
          totalActivities,
          uniqueUsers,
          uniqueChats,
          latestActivity
        };
        
        console.log('getActivitiesSummary 최종 결과:', result);
        resolve(result);
      }).catch((error) => {
        console.error('getActivitiesSummary Promise.all 오류:', error);
        reject(error);
      });
    });
  };
} 