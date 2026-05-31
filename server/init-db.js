const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'papermaking.db');

async function initDB() {
  const SQL = await initSqlJs();

  let db;
  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS craft_params (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      concentration REAL NOT NULL,
      technique TEXT NOT NULL,
      speed REAL NOT NULL,
      angle REAL NOT NULL,
      dip_depth REAL NOT NULL,
      shake_intensity REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS paper_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      craft_id INTEGER NOT NULL,
      uniformity REAL NOT NULL,
      thickness REAL NOT NULL,
      fiber_data TEXT NOT NULL,
      snapshot_image TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (craft_id) REFERENCES craft_params(id)
    )
  `);

  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
  db.close();

  console.log('Database initialized at', DB_PATH);
}

initDB().catch(err => {
  console.error('DB init error:', err);
  process.exit(1);
});
