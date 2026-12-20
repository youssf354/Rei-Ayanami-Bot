import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { BufferJSON, initAuthCreds, proto } from '@whiskeysockets/baileys'

export function createAuthStore(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  const db = new Database(dbPath)

  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('temp_store = MEMORY')
  db.pragma('cache_size = -16000')
  db.pragma('busy_timeout = 5000')

  db.exec(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      session_id TEXT NOT NULL,
      key_id TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (session_id, key_id)
    ) WITHOUT ROWID;
  `)

  const stmts = {
    get: db.prepare('SELECT value FROM auth_sessions WHERE session_id = ? AND key_id = ?'),
    set: db.prepare(`
      INSERT INTO auth_sessions (session_id, key_id, value, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(session_id, key_id) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `),
    del: db.prepare('DELETE FROM auth_sessions WHERE session_id = ? AND key_id = ?'),
    delSession: db.prepare('DELETE FROM auth_sessions WHERE session_id = ?'),
    hasSession: db.prepare("SELECT 1 FROM auth_sessions WHERE session_id = ? AND key_id = 'creds' LIMIT 1"),
    listSessions: db.prepare("SELECT session_id FROM auth_sessions WHERE key_id = 'creds'"),
    exportSession: db.prepare('SELECT key_id, value FROM auth_sessions WHERE session_id = ?')
  }

  return {
    db,
    dbPath,
    hasAuthSession(sessionId) {
      return Boolean(stmts.hasSession.get(String(sessionId)))
    },
    listAuthSessions() {
      return stmts.listSessions.all().map((row) => row.session_id)
    },
    exportAuthSession(sessionId) {
      return stmts.exportSession.all(String(sessionId))
    },
    deleteAuthSession(sessionId) {
      const info = stmts.delSession.run(String(sessionId))
      return info.changes > 0
    },
    writeRawKey(sessionId, keyId, rawJsonString) {
      stmts.set.run(String(sessionId), String(keyId), rawJsonString, Date.now())
    },
    writeRawKeysBatch(sessionId, entries) {
      const sid = String(sessionId)
      const now = Date.now()
      const runBatch = db.transaction((items) => {
        for (const [keyId, raw] of items) {
          stmts.set.run(sid, keyId, raw, now)
        }
      })
      runBatch(entries)
    },
    useSQLiteAuthState(sessionId) {
      const sid = String(sessionId)

      const readData = (keyId) => {
        const row = stmts.get.get(sid, keyId)
        if (!row) return null
        try {
          return JSON.parse(row.value, BufferJSON.reviver)
        } catch {
          return null
        }
      }

      const writeData = (keyId, data) => {
        const json = JSON.stringify(data, BufferJSON.replacer)
        stmts.set.run(sid, keyId, json, Date.now())
      }

      const creds = readData('creds') || initAuthCreds()

      const applyKeyBatch = db.transaction((data) => {
        const now = Date.now()
        for (const category in data) {
          for (const id in data[category]) {
            const value = data[category][id]
            const keyId = `${category}-${id}`
            if (value) {
              stmts.set.run(sid, keyId, JSON.stringify(value, BufferJSON.replacer), now)
            } else {
              stmts.del.run(sid, keyId)
            }
          }
        }
      })

      return {
        state: {
          creds,
          keys: {
            get: async (type, ids) => {
              const result = {}
              for (const id of ids) {
                let value = readData(`${type}-${id}`)
                if (type === 'app-state-sync-key' && value) {
                  value = proto.Message.AppStateSyncKeyData.fromObject(value)
                }
                result[id] = value
              }
              return result
            },
            set: async (data) => {
              applyKeyBatch(data)
            }
          }
        },
        saveCreds: async () => {
          writeData('creds', creds)
        }
      }
    },
    close() {
      try { db.close() } catch {}
    }
  }
}

let defaultStore = null

export function initAuthStore(dbPath) {
  if (defaultStore) return defaultStore.db
  defaultStore = createAuthStore(dbPath)
  return defaultStore.db
}

function ensureReady() {
  if (!defaultStore) {
    throw new Error('AuthStore not initialized. Call initAuthStore(dbPath) first.')
  }
  return defaultStore
}

export function hasAuthSession(sessionId) {
  return ensureReady().hasAuthSession(sessionId)
}

export function listAuthSessions() {
  return ensureReady().listAuthSessions()
}

export function exportAuthSession(sessionId) {
  return ensureReady().exportAuthSession(sessionId)
}

export function deleteAuthSession(sessionId) {
  return ensureReady().deleteAuthSession(sessionId)
}

export function writeRawKey(sessionId, keyId, rawJsonString) {
  return ensureReady().writeRawKey(sessionId, keyId, rawJsonString)
}

export function writeRawKeysBatch(sessionId, entries) {
  return ensureReady().writeRawKeysBatch(sessionId, entries)
}

export function useSQLiteAuthState(sessionId) {
  return ensureReady().useSQLiteAuthState(sessionId)
}

export function closeAuthStore() {
  if (defaultStore) {
    defaultStore.close()
    defaultStore = null
  }
}

export default {
  createAuthStore,
  initAuthStore,
  useSQLiteAuthState,
  hasAuthSession,
  listAuthSessions,
  exportAuthSession,
  deleteAuthSession,
  writeRawKey,
  writeRawKeysBatch,
  closeAuthStore
}