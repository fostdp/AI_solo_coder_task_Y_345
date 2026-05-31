class AncientPapermakingModel {
  constructor(config = {}) {
    this.GRID_SIZE = config.gridSize || 40;
    this.MAX_CLUMP_CENTERS = config.maxClumpCenters || 8;
    
    this.params = {
      concentration: config.concentration || 0.5,
      technique: config.technique || 'horizontal',
      speed: config.speed || 0.5,
      angle: config.angle || 15,
      dip_depth: config.dip_depth || 0.6,
      shake_intensity: config.shake_intensity || 0.3
    };

    this.fiberGrid = Array.from({length: this.GRID_SIZE}, () => Array(this.GRID_SIZE).fill(0));
    this.clumpCenters = [];
    this.capturedFibers = [];

    this.metrics = {
      uniformity: 0,
      uniformityIndex: 0,
      vibrationUniformity: 0,
      thickness: 0,
      fiberDensity: 0,
      grade: '未评估',
      clumpDegree: 0,
      fiberOrientation: 0,
      totalVibrationEnergy: 0,
      capturedFiberCount: 0
    };

    this.totalVibrationEnergy = 0;
  }

  setParams(params) {
    Object.assign(this.params, params);
  }

  loadFromSnapshot(snapshotData) {
    if (snapshotData.fiber_data) {
      this.fiberGrid = JSON.parse(snapshotData.fiber_data);
      this.GRID_SIZE = this.fiberGrid.length;
    }
    if (snapshotData.uniformity !== undefined) {
      this.metrics.uniformity = snapshotData.uniformity;
    }
    if (snapshotData.thickness !== undefined) {
      this.metrics.thickness = snapshotData.thickness;
    }
    if (snapshotData.uniformity_index !== undefined) {
      this.metrics.uniformityIndex = snapshotData.uniformity_index;
    }
    if (snapshotData.vibration_uniformity !== undefined) {
      this.metrics.vibrationUniformity = snapshotData.vibration_uniformity;
    }
    if (snapshotData.clump_degree !== undefined) {
      this.metrics.clumpDegree = snapshotData.clump_degree;
    }
    if (snapshotData.fiber_orientation !== undefined) {
      this.metrics.fiberOrientation = snapshotData.fiber_orientation;
    }
    if (snapshotData.total_vibration_energy !== undefined) {
      this.metrics.totalVibrationEnergy = snapshotData.total_vibration_energy;
    }
    if (snapshotData.fiber_density !== undefined) {
      this.metrics.fiberDensity = snapshotData.fiber_density;
    }
  }

  calculateMetricsFromGrid() {
    let totalFiber = 0;
    let cellCount = 0;
    let maxFiber = 0;
    let minFiber = Infinity;

    for (let y = 0; y < this.GRID_SIZE; y++) {
      for (let x = 0; x < this.GRID_SIZE; x++) {
        const v = this.fiberGrid[y][x];
        totalFiber += v;
        cellCount++;
        if (v > maxFiber) maxFiber = v;
        if (v < minFiber) minFiber = v;
      }
    }

    const avgFiber = totalFiber / cellCount;
    let variance = 0;
    for (let y = 0; y < this.GRID_SIZE; y++) {
      for (let x = 0; x < this.GRID_SIZE; x++) {
        variance += (this.fiberGrid[y][x] - avgFiber) ** 2;
      }
    }
    variance /= cellCount;
    const stdDev = Math.sqrt(variance);

    const cv = avgFiber > 0 ? stdDev / avgFiber : 1;
    const baseUniformity = Math.max(0, Math.min(100, 100 - cv * 60));

    const shakeInt = this.params.shake_intensity;
    const energyBonus = Math.min(30, this.totalVibrationEnergy * 0.5);
    const vibrationUniformity = baseUniformity * 0.7 + (shakeInt * 30 + energyBonus) * 0.3;

    const rawUniformity = baseUniformity + shakeInt * 25;
    const uniformity = Math.max(0, Math.min(100, rawUniformity));

    const orientationScore = 50;
    const clumpScore = (1 - shakeInt) * 50;
    
    const uniformityIndex = uniformity * 0.4 + 
                           vibrationUniformity * 0.3 +
                           orientationScore * 0.15 +
                           (100 - clumpScore) * 0.15;

    const concentration = this.params.concentration;
    const technique = this.params.technique;
    let techniqueBonus = 1.0;
    if (technique === 'horizontal') techniqueBonus = 1.05;
    else if (technique === 'diagonal') techniqueBonus = 0.95;
    else techniqueBonus = 0.85;

    const shakeBonus = 1 + shakeInt * 0.25;
    const baseThickness = totalFiber / this.GRID_SIZE / this.GRID_SIZE * 100;
    const thickness = Math.max(20, Math.min(200, baseThickness * techniqueBonus * shakeBonus));

    let grade;
    if (uniformityIndex > 85 && thickness > 50) grade = '上品';
    else if (uniformityIndex > 70) grade = '中上';
    else if (uniformityIndex > 55) grade = '中品';
    else if (uniformityIndex > 40) grade = '中下';
    else grade = '下品';

    this.metrics = {
      uniformity,
      uniformityIndex,
      vibrationUniformity,
      thickness,
      fiberDensity: avgFiber * 10,
      grade,
      clumpDegree: clumpScore,
      fiberOrientation: orientationScore,
      totalVibrationEnergy: this.totalVibrationEnergy,
      capturedFiberCount: Math.floor(totalFiber * 20),
      avgFiberDensity: avgFiber,
      stdDev: stdDev
    };

    return this.metrics;
  }

  getQualityReport() {
    const m = this.metrics;
    return {
      overall: m.grade,
      scores: {
        匀度: m.uniformity.toFixed(1),
        匀度指数: m.uniformityIndex.toFixed(1),
        振动匀度: m.vibrationUniformity.toFixed(1),
        纤维取向: m.fiberOrientation.toFixed(1),
        团聚度: m.clumpDegree.toFixed(1)
      },
      physical: {
        厚度: m.thickness.toFixed(1) + 'μm',
        纤维密度: m.fiberDensity.toFixed(2),
        振动能量: m.totalVibrationEnergy.toFixed(2)
      }
    };
  }
}

module.exports = AncientPapermakingModel;
