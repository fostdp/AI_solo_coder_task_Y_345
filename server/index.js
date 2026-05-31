const express = require('express');
const path = require('path');
const { getDB, saveDB, closeDB } = require('./db');
const AncientPapermakingModel = require('./papermaking-model');

const app = express();
const PORT = 3095;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/crafts', async (req, res) => {
  try {
    const db = await getDB();
    const rows = db.exec('SELECT * FROM craft_params ORDER BY created_at DESC');
    if (rows.length === 0) {
      return res.json([]);
    }
    const cols = rows[0].columns;
    const result = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => obj[c] = row[i]);
      return obj;
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/crafts', async (req, res) => {
  try {
    const { name, concentration, technique, speed, angle, dip_depth, shake_intensity } = req.body;
    const db = await getDB();
    db.run(
      'INSERT INTO craft_params (name, concentration, technique, speed, angle, dip_depth, shake_intensity) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name || '未命名', concentration, technique, speed, angle, dip_depth, shake_intensity]
    );
    const result = db.exec('SELECT last_insert_rowid() as id');
    const id = result[0].values[0][0];
    saveDB();
    res.json({ id, message: '工艺参数已保存' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/snapshots', async (req, res) => {
  try {
    const db = await getDB();
    const rows = db.exec('SELECT * FROM paper_snapshots ORDER BY created_at DESC');
    if (rows.length === 0) {
      return res.json([]);
    }
    const cols = rows[0].columns;
    const numericFields = ['uniformity', 'uniformity_index', 'vibration_uniformity', 
                          'clump_degree', 'fiber_orientation', 'total_vibration_energy',
                          'thickness', 'fiber_density'];
    const result = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => {
        obj[c] = row[i];
        if (numericFields.includes(c) && obj[c] !== null) {
          obj[c] = parseFloat(obj[c]);
        }
      });
      return obj;
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/snapshots', async (req, res) => {
  try {
    const { 
      craft_id, uniformity, uniformity_index, vibration_uniformity,
      clump_degree, fiber_orientation, total_vibration_energy,
      thickness, fiber_density, fiber_data, snapshot_image 
    } = req.body;
    
    const db = await getDB();
    db.run(
      `INSERT INTO paper_snapshots 
       (craft_id, uniformity, uniformity_index, vibration_uniformity, 
        clump_degree, fiber_orientation, total_vibration_energy,
        thickness, fiber_density, fiber_data, snapshot_image) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [craft_id, uniformity, uniformity_index || null, vibration_uniformity || null,
       clump_degree || null, fiber_orientation || null, total_vibration_energy || null,
       thickness, fiber_density || null, fiber_data, snapshot_image || null]
    );
    const result = db.exec('SELECT last_insert_rowid() as id');
    const id = result[0].values[0][0];
    saveDB();
    res.json({ id, message: '湿纸快照已保存' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/snapshots/:id', async (req, res) => {
  try {
    const db = await getDB();
    const rows = db.exec('SELECT * FROM paper_snapshots WHERE id = ?', [req.params.id]);
    if (rows.length === 0 || rows[0].values.length === 0) {
      return res.status(404).json({ error: '快照不存在' });
    }
    const cols = rows[0].columns;
    const numericFields = ['uniformity', 'uniformity_index', 'vibration_uniformity', 
                          'clump_degree', 'fiber_orientation', 'total_vibration_energy',
                          'thickness', 'fiber_density'];
    const obj = {};
    cols.forEach((c, i) => {
      obj[c] = rows[0].values[0][i];
      if (numericFields.includes(c) && obj[c] !== null) {
        obj[c] = parseFloat(obj[c]);
      }
    });
    res.json(obj);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/snapshots/:id/report', async (req, res) => {
  try {
    const db = await getDB();
    const rows = db.exec('SELECT * FROM paper_snapshots WHERE id = ?', [req.params.id]);
    if (rows.length === 0 || rows[0].values.length === 0) {
      return res.status(404).json({ error: '快照不存在' });
    }
    
    const cols = rows[0].columns;
    const snapshot = {};
    cols.forEach((c, i) => snapshot[c] = rows[0].values[0][i]);
    
    const model = new AncientPapermakingModel();
    model.loadFromSnapshot(snapshot);
    model.calculateMetricsFromGrid();
    
    res.json(model.getQualityReport());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/snapshots/:id', async (req, res) => {
  try {
    const db = await getDB();
    db.run('DELETE FROM paper_snapshots WHERE id = ?', [req.params.id]);
    saveDB();
    res.json({ message: '快照已删除' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/crafts/:id', async (req, res) => {
  try {
    const db = await getDB();
    const rows = db.exec('SELECT * FROM craft_params WHERE id = ?', [req.params.id]);
    if (rows.length === 0 || rows[0].values.length === 0) {
      return res.status(404).json({ error: '工艺不存在' });
    }
    const cols = rows[0].columns;
    const obj = {};
    cols.forEach((c, i) => obj[c] = rows[0].values[0][i]);
    res.json(obj);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/crafts/:id', async (req, res) => {
  try {
    const db = await getDB();
    db.run('DELETE FROM paper_snapshots WHERE craft_id = ?', [req.params.id]);
    db.run('DELETE FROM craft_params WHERE id = ?', [req.params.id]);
    saveDB();
    res.json({ message: '工艺及相关快照已删除' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/references', async (req, res) => {
  try {
    const db = await getDB();
    const rows = db.exec('SELECT * FROM craft_references ORDER BY id');
    if (rows.length === 0) {
      return res.json([]);
    }
    const cols = rows[0].columns;
    const result = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => obj[c] = row[i]);
      return obj;
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/references/:id', async (req, res) => {
  try {
    const db = await getDB();
    const rows = db.exec('SELECT * FROM craft_references WHERE id = ?', [req.params.id]);
    if (rows.length === 0 || rows[0].values.length === 0) {
      return res.status(404).json({ error: '参考工艺不存在' });
    }
    const cols = rows[0].columns;
    const obj = {};
    cols.forEach((c, i) => obj[c] = rows[0].values[0][i]);
    res.json(obj);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/snapshots/analysis/trend', async (req, res) => {
  try {
    const db = await getDB();
    const limit = parseInt(req.query.limit) || 20;
    const rows = db.exec(
      `SELECT id, created_at, uniformity, uniformity_index, vibration_uniformity, 
              clump_degree, fiber_orientation, thickness, fiber_density, total_vibration_energy
       FROM paper_snapshots 
       WHERE uniformity_index IS NOT NULL
       ORDER BY created_at DESC 
       LIMIT ?`,
      [limit]
    );
    
    if (rows.length === 0) {
      return res.json({ trend: [], stats: null });
    }
    
    const cols = rows[0].columns;
    const data = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => {
        obj[c] = typeof row[i] === 'string' && !isNaN(parseFloat(row[i])) ? parseFloat(row[i]) : row[i];
      });
      return obj;
    }).reverse();
    
    const stats = calculateStatistics(data);
    
    res.json({ trend: data, stats });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/snapshots/analysis/compare', async (req, res) => {
  try {
    const { ids } = req.query;
    if (!ids) {
      return res.status(400).json({ error: '请提供快照ID列表' });
    }
    
    const idList = ids.split(',').map(Number);
    if (idList.length < 2) {
      return res.status(400).json({ error: '至少需要2个快照进行对比' });
    }
    
    const db = await getDB();
    const placeholders = idList.map(() => '?').join(',');
    const rows = db.exec(
      `SELECT id, created_at, uniformity, uniformity_index, vibration_uniformity, 
              clump_degree, fiber_orientation, thickness, fiber_density, total_vibration_energy,
              craft_id
       FROM paper_snapshots 
       WHERE id IN (${placeholders})
       ORDER BY id`,
      idList
    );
    
    if (rows.length === 0) {
      return res.json({ comparison: [], radar: [] });
    }
    
    const cols = rows[0].columns;
    const snapshots = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => {
        obj[c] = typeof row[i] === 'string' && !isNaN(parseFloat(row[i])) ? parseFloat(row[i]) : row[i];
      });
      return obj;
    });
    
    const metrics = ['uniformity', 'uniformity_index', 'vibration_uniformity', 
                     'fiber_orientation', 'thickness', 'fiber_density'];
    const metricNames = {
      uniformity: '基础匀度',
      uniformity_index: '匀度指数',
      vibration_uniformity: '振动匀度',
      fiber_orientation: '纤维取向',
      thickness: '厚度',
      fiber_density: '纤维密度'
    };
    
    const radarData = metrics.map(m => {
      const item = { metric: metricNames[m] || m };
      snapshots.forEach(s => {
        let val = s[m];
        if (m === 'thickness') {
          val = Math.min(100, (val / 200) * 100);
        } else if (m === 'fiber_density') {
          val = Math.min(100, val * 50);
        }
        item[`snapshot_${s.id}`] = val;
      });
      return item;
    });
    
    const comparison = snapshots.map(s => ({
      id: s.id,
      created_at: s.created_at,
      metrics: {
        uniformity: s.uniformity,
        uniformity_index: s.uniformity_index,
        vibration_uniformity: s.vibration_uniformity,
        clump_degree: s.clump_degree,
        fiber_orientation: s.fiber_orientation,
        thickness: s.thickness,
        fiber_density: s.fiber_density,
        total_vibration_energy: s.total_vibration_energy
      }
    }));
    
    res.json({ comparison, radar: radarData });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/metrics/batch', async (req, res) => {
  try {
    const { snapshot_id, metrics } = req.body;
    
    if (!snapshot_id || !metrics || !Array.isArray(metrics)) {
      return res.status(400).json({ error: '参数不完整' });
    }
    
    const db = await getDB();
    
    for (const m of metrics) {
      db.run(
        `INSERT INTO uniformity_metrics 
         (snapshot_id, phase, phase_progress, uniformity, vibration_uniformity, 
          clump_degree, fiber_orientation, vibration_energy, fiber_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          snapshot_id,
          m.phase || null,
          m.phase_progress !== undefined ? m.phase_progress : null,
          m.uniformity !== undefined ? m.uniformity : null,
          m.vibration_uniformity !== undefined ? m.vibration_uniformity : null,
          m.clump_degree !== undefined ? m.clump_degree : null,
          m.fiber_orientation !== undefined ? m.fiber_orientation : null,
          m.vibration_energy !== undefined ? m.vibration_energy : null,
          m.fiber_count !== undefined ? m.fiber_count : null
        ]
      );
    }
    
    saveDB();
    res.json({ message: `已保存 ${metrics.length} 条指标数据` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/metrics/snapshot/:id', async (req, res) => {
  try {
    const db = await getDB();
    const rows = db.exec(
      'SELECT * FROM uniformity_metrics WHERE snapshot_id = ? ORDER BY id',
      [req.params.id]
    );
    
    if (rows.length === 0) {
      return res.json([]);
    }
    
    const cols = rows[0].columns;
    const result = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => {
        obj[c] = typeof row[i] === 'string' && !isNaN(parseFloat(row[i])) ? parseFloat(row[i]) : row[i];
      });
      return obj;
    });
    
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function calculateStatistics(data) {
  if (data.length === 0) return null;
  
  const fields = ['uniformity', 'uniformity_index', 'vibration_uniformity', 
                  'clump_degree', 'fiber_orientation', 'thickness', 'fiber_density'];
  
  const stats = {};
  fields.forEach(field => {
    const values = data.map(d => d[field]).filter(v => v !== null && v !== undefined);
    if (values.length === 0) {
      stats[field] = { avg: 0, max: 0, min: 0, latest: 0, trend: 0 };
      return;
    }
    
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const max = Math.max(...values);
    const min = Math.min(...values);
    const latest = values[values.length - 1];
    
    let trend = 0;
    if (values.length >= 2) {
      const firstHalf = values.slice(0, Math.floor(values.length / 2));
      const secondHalf = values.slice(Math.floor(values.length / 2));
      const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
      const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
      trend = secondAvg - firstAvg;
    }
    
    stats[field] = { avg, max, min, latest, trend };
  });
  
  return stats;
}

process.on('SIGINT', () => {
  closeDB();
  process.exit(0);
});

app.listen(PORT, () => {
  console.log(`古代抄纸工艺模拟服务器运行在 http://localhost:${PORT}`);
});
