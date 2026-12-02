// A small better-sqlite3-style database on top of sql.js (SQLite compiled to WebAssembly).
// Windows 7 builds use Electron 22 for both x64 and ia32, where a native SQLite module
// would need a separate compile per architecture; sql.js runs everywhere.
// The database lives in memory and is written to disk shortly after every change.
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const SAVE_DELAY_MS = 300;

function toBuffers(row) {
  for (const key of Object.keys(row)) {
    if (row[key] instanceof Uint8Array) row[key] = Buffer.from(row[key]);
  }
  return row;
}

async function openDatabase(filePath) {
  const SQL = await initSqlJs({
    locateFile: file => path.join(path.dirname(require.resolve('sql.js')), file),
  });
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = fs.existsSync(filePath) ? new SQL.Database(fs.readFileSync(filePath)) : new SQL.Database();
  db.exec('PRAGMA foreign_keys = ON');

  let saveTimer = null;
  let inTransaction = false;

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    const temp = `${filePath}.tmp`;
    fs.writeFileSync(temp, Buffer.from(db.export()));
    fs.renameSync(temp, filePath);
  }

  function changed() {
    if (inTransaction || saveTimer) return;
    saveTimer = setTimeout(() => {
      try {
        saveNow();
      } catch (error) {
        console.error('Could not save the local database:', error.message);
      }
    }, SAVE_DELAY_MS);
  }

  function rows(sql, params) {
    const statement = db.prepare(sql);
    try {
      statement.bind(params);
      const result = [];
      while (statement.step()) result.push(toBuffers(statement.getAsObject()));
      return result;
    } finally {
      statement.free();
    }
  }

  return {
    exec(sql) {
      db.exec(sql);
      changed();
    },
    prepare(sql) {
      return {
        run(...params) {
          db.run(sql, params);
          const changes = db.getRowsModified();
          changed();
          return { changes };
        },
        all: (...params) => rows(sql, params),
        get: (...params) => rows(sql, params)[0],
      };
    },
    transaction(fn) {
      return (...args) => {
        db.exec('BEGIN');
        inTransaction = true;
        try {
          const result = fn(...args);
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        } finally {
          inTransaction = false;
          changed();
        }
      };
    },
    // Write pending changes before the app quits.
    flush() {
      if (saveTimer) saveNow();
    },
  };
}

module.exports = { openDatabase };
