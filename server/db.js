const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'papermaking.db');

let dbInstance = null;

async function getDB() {
  if (dbInstance) return dbInstance;

  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(buf);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run(`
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

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS paper_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      craft_id INTEGER NOT NULL,
      uniformity REAL NOT NULL,
      uniformity_index REAL,
      vibration_uniformity REAL,
      clump_degree REAL,
      fiber_orientation REAL,
      total_vibration_energy REAL,
      thickness REAL NOT NULL,
      fiber_density REAL,
      fiber_data TEXT NOT NULL,
      snapshot_image TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (craft_id) REFERENCES craft_params(id)
    )
  `);

  migrateDB(dbInstance);

  return dbInstance;
}

function migrateDB(db) {
  try {
    const cols = db.exec("PRAGMA table_info(paper_snapshots)");
    if (cols.length === 0) return;
    
    const colNames = cols[0].values.map(c => c[1]);
    const newCols = [
      {name: 'uniformity_index', type: 'REAL'},
      {name: 'vibration_uniformity', type: 'REAL'},
      {name: 'clump_degree', type: 'REAL'},
      {name: 'fiber_orientation', type: 'REAL'},
      {name: 'total_vibration_energy', type: 'REAL'},
      {name: 'fiber_density', type: 'REAL'}
    ];
    
    for (const col of newCols) {
      if (!colNames.includes(col.name)) {
        db.run(`ALTER TABLE paper_snapshots ADD COLUMN ${col.name} ${col.type}`);
        console.log(`Added column: ${col.name}`);
      }
    }
    
    db.run(`
      CREATE TABLE IF NOT EXISTS craft_references (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        dynasty TEXT,
        region TEXT,
        description TEXT,
        concentration REAL,
        technique TEXT,
        speed REAL,
        angle REAL,
        dip_depth REAL,
        shake_intensity REAL,
        expected_uniformity REAL,
        expected_thickness REAL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    const refCheck = db.exec("SELECT COUNT(*) as cnt FROM craft_references");
    if (refCheck.length === 0 || refCheck[0].values[0][0] === 0) {
      const references = [
        ['宣纸（唐代）', '唐代', '安徽宣州', '唐代宫廷用纸，质地细腻，匀度极佳', 0.4, 'diagonal', 0.6, 20, 0.7, 0.7, 88.0, 55.0],
        ['澄心堂纸（南唐）', '南唐', '安徽徽州', '南唐李后主御用，肤如卵膜，坚洁如玉', 0.35, 'horizontal', 0.5, 15, 0.65, 0.65, 92.0, 50.0],
        ['毛边纸（明代）', '明代', '福建连城', '明代书籍印刷常用纸，质地稍厚', 0.6, 'scoop', 0.4, 25, 0.75, 0.5, 72.0, 75.0],
        ['连史纸（清代）', '清代', '江西铅山', '清代公文用纸，洁白细密', 0.45, 'horizontal', 0.55, 18, 0.7, 0.6, 85.0, 48.0],
        ['高丽纸（宋代）', '宋代', '朝鲜半岛', '宋代传入，厚韧如皮，防水性好', 0.7, 'scoop', 0.45, 30, 0.8, 0.45, 68.0, 85.0],
        ['桑皮纸（汉代）', '汉代', '新疆楼兰', '汉代古纸，以桑皮为原料', 0.55, 'diagonal', 0.5, 22, 0.7, 0.55, 75.0, 65.0],
        ['竹纸（宋代）', '宋代', '浙江绍兴', '宋代开始普及，价廉物美', 0.5, 'horizontal', 0.5, 15, 0.65, 0.6, 78.0, 55.0],
        ['皮纸（元代）', '元代', '云南丽江', '纳西族东巴经专用纸', 0.5, 'diagonal', 0.45, 20, 0.7, 0.5, 70.0, 70.0]
      ];
      
      for (const ref of references) {
        db.run(
          `INSERT INTO craft_references 
           (name, dynasty, region, description, concentration, technique, speed, angle, dip_depth, shake_intensity, expected_uniformity, expected_thickness)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ref
        );
      }
      console.log('Inserted ancient craft references');
    }
    
    db.run(`
      CREATE TABLE IF NOT EXISTS uniformity_metrics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        snapshot_id INTEGER,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        phase TEXT,
        phase_progress REAL,
        uniformity REAL,
        vibration_uniformity REAL,
        clump_degree REAL,
        fiber_orientation REAL,
        vibration_energy REAL,
        fiber_count INTEGER,
        FOREIGN KEY (snapshot_id) REFERENCES paper_snapshots(id)
      )
    `);
    
  } catch(e) {
    console.log('Migration skipped or completed:', e.message);
  }
}

function saveDB() {
  if (!dbInstance) return;
  const data = dbInstance.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

function closeDB() {
  if (!dbInstance) return;
  saveDB();
  dbInstance.close();
  dbInstance = null;
}

module.exports = { getDB, saveDB, closeDB };
