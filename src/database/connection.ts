import sqlite3 from 'sqlite3';
import path from 'path';
import fs from 'fs';

class Database {
  private db: sqlite3.Database | null = null;
  private dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  connect = async (): Promise<void> => {
    return new Promise((resolve, reject) => {
      // 데이터베이스 디렉토리가 없으면 생성
      const dbDir = path.dirname(this.dbPath);
      if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
      }

      this.db = new sqlite3.Database(this.dbPath, (err) => {
        if (err) {
          console.error('데이터베이스 연결 오류:', err.message);
          reject(err);
        } else {
          console.log('SQLite 데이터베이스에 연결되었습니다.');
          resolve();
        }
      });
    });
  };

  initialize = async (): Promise<void> => {
    if (!this.db) {
      throw new Error('데이터베이스가 연결되지 않았습니다.');
    }

    const createUsersTable = `
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER UNIQUE NOT NULL,
        username TEXT,
        firstName TEXT,
        lastName TEXT,
        firstSeenAt DATETIME NOT NULL,
        lastSeenAt DATETIME NOT NULL,
        messageCount INTEGER DEFAULT 0,
        isBlocked BOOLEAN DEFAULT FALSE
      )
    `;

    const createActivitiesTable = `
      CREATE TABLE IF NOT EXISTS user_activities (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL,
        username TEXT,
        firstName TEXT,
        lastName TEXT,
        messageText TEXT,
        messageType TEXT NOT NULL,
        chatId INTEGER NOT NULL,
        chatType TEXT NOT NULL,
        timestamp DATETIME NOT NULL,
        commandUsed TEXT,
        FOREIGN KEY (userId) REFERENCES users (userId)
      )
    `;

    return new Promise((resolve, reject) => {
      this.db!.serialize(() => {
        this.db!.run(createUsersTable, (err) => {
          if (err) {
            console.error('사용자 테이블 생성 오류:', err.message);
            reject(err);
            return;
          }
        });

        this.db!.run(createActivitiesTable, (err) => {
          if (err) {
            console.error('활동 테이블 생성 오류:', err.message);
            reject(err);
            return;
          }
          console.log('데이터베이스 테이블이 초기화되었습니다.');
          resolve();
        });
      });
    });
  };

  getDatabase = (): sqlite3.Database => {
    if (!this.db) {
      throw new Error('데이터베이스가 연결되지 않았습니다.');
    }
    return this.db;
  };

  close = async (): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (this.db) {
        this.db.close((err) => {
          if (err) {
            console.error('데이터베이스 종료 오류:', err.message);
            reject(err);
          } else {
            console.log('데이터베이스 연결이 종료되었습니다.');
            resolve();
          }
        });
      } else {
        resolve();
      }
    });
  };
}

export default Database; 