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
    this.fibers = [];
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
      fiberOrientation: 0
    };

    this.phase = 'idle';
    this.phaseProgress = 0;
    this.vibrationEnergy = 0;
    this.totalVibrationEnergy = 0;
  }

  setParams(params) {
    Object.assign(this.params, params);
  }

  initializeFibers(vatBounds) {
    this.fibers = [];
    const count = Math.floor(this.params.concentration * 800);
    for (let i = 0; i < count; i++) {
      this.fibers.push({
        x: vatBounds.x + 20 + Math.random() * (vatBounds.w - 40),
        y: vatBounds.y + 30 + Math.random() * (vatBounds.h - 60),
        len: 4 + Math.random() * 10,
        angle: Math.random() * Math.PI,
        drift: {
          x: (Math.random() - 0.5) * 0.3,
          y: (Math.random() - 0.5) * 0.2
        },
        opacity: 0.4 + Math.random() * 0.4,
        settled: false,
        settling: false,
        settleTarget: {x: 0, y: 0},
        thickness: 0.5 + Math.random() * 1.5,
        id: i
      });
    }
    return this.fibers;
  }

  initializeClumpCenters(vatBounds, bambooWidth) {
    const shakeInt = this.params.shake_intensity;
    const centerCount = Math.floor(this.MAX_CLUMP_CENTERS * (1 - shakeInt * 0.8));
    this.clumpCenters = [];
    const bambooStartX = (vatBounds.w - bambooWidth) / 2 + vatBounds.x;
    
    for (let i = 0; i < centerCount; i++) {
      this.clumpCenters.push({
        x: bambooStartX + Math.random() * bambooWidth,
        y: vatBounds.y + 20 + Math.random() * (vatBounds.h - 80),
        radius: 40 + Math.random() * 60,
        strength: 0.3 + Math.random() * 0.4
      });
    }
    return this.clumpCenters;
  }

  resetGrid() {
    this.fiberGrid = Array.from({length: this.GRID_SIZE}, () => Array(this.GRID_SIZE).fill(0));
    this.capturedFibers = [];
    this.vibrationEnergy = 0;
    this.totalVibrationEnergy = 0;
  }

  updateFiberPhysics(vatBounds, bambooState, dt) {
    const shakeInt = this.params.shake_intensity;
    const clumpEffect = (1 - shakeInt * 0.9);
    const turbulence = 0.05 + shakeInt * 0.15;
    const waterSurface = vatBounds.y + 20;

    for (const f of this.fibers) {
      if (f.settled) continue;

      if (f.settling) {
        const dx = f.settleTarget.x - f.x;
        const dy = f.settleTarget.y - f.y;
        f.x += dx * 0.08;
        f.y += dy * 0.08;
        f.opacity = Math.max(0.2, f.opacity - 0.002);
        
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
          f.settled = true;
          this.capturedFibers.push(f);
          this.depositFiber(f, vatBounds);
        }
        continue;
      }

      for (const center of this.clumpCenters) {
        const dx = center.x - f.x;
        const dy = center.y - f.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < center.radius && dist > 0) {
          const influence = (1 - dist / center.radius) * center.strength * clumpEffect;
          f.x += (dx / dist) * influence * 0.3;
          f.y += (dy / dist) * influence * 0.2;
        }
      }

      const time = Date.now() / 1000;
      f.x += f.drift.x + Math.sin(time + f.x * 0.01) * turbulence;
      f.y += f.drift.y + Math.cos(time * 0.8 + f.y * 0.01) * turbulence * 0.8;
      f.angle += (Math.random() - 0.5) * 0.02;

      if (f.x < vatBounds.x + 10) { f.x = vatBounds.x + 10; f.drift.x *= -0.5; }
      if (f.x > vatBounds.x + vatBounds.w - 10) { f.x = vatBounds.x + vatBounds.w - 10; f.drift.x *= -0.5; }
      if (f.y < waterSurface) { f.y = waterSurface; f.drift.y *= -0.5; }
      if (f.y > vatBounds.y + vatBounds.h - 10) { f.y = vatBounds.y + vatBounds.h - 10; f.drift.y *= -0.5; }

      if (bambooState.isInWater && bambooState.phase === 'lifting') {
        this.tryCaptureFiber(f, bambooState, clumpEffect);
      }

      if (bambooState.shakeOffset.x !== 0 || bambooState.shakeOffset.y !== 0) {
        f.x += bambooState.shakeOffset.x * 0.2;
        f.y += bambooState.shakeOffset.y * 0.08;
      }
    }
  }

  tryCaptureFiber(fiber, bambooState, clumpEffect) {
    const inBambooX = fiber.x > bambooState.left && fiber.x < bambooState.right;
    const nearBamboo = fiber.y > bambooState.top - 15 && fiber.y < bambooState.bottom + 5;

    if (inBambooX && nearBamboo) {
      const distFactor = (1 - Math.abs(fiber.y - bambooState.top) / 30);
      const shakeBonus = 1 + this.params.shake_intensity * 0.3;
      const catchProb = this.params.concentration * 0.08 * distFactor * shakeBonus;
      
      if (Math.random() < catchProb) {
        fiber.settling = true;
        
        let targetX, targetY;
        if (clumpEffect > 0.3 && this.clumpCenters.length > 0) {
          let nearestDist = Infinity;
          let nearestCenter = null;
          for (const center of this.clumpCenters) {
            const d = Math.sqrt((center.x - fiber.x)**2 + (center.y - fiber.y)**2);
            if (d < nearestDist) {
              nearestDist = d;
              nearestCenter = center;
            }
          }
          if (nearestCenter && Math.random() < clumpEffect * 0.7) {
            targetX = nearestCenter.x + (Math.random() - 0.5) * 30;
            targetY = bambooState.top + Math.random() * 3;
          } else {
            targetX = fiber.x + (Math.random() - 0.5) * 20;
            targetY = bambooState.top + Math.random() * 3;
          }
        } else {
          targetX = bambooState.left + Math.random() * (bambooState.right - bambooState.left);
          targetY = bambooState.top + Math.random() * 3;
        }
        
        fiber.settleTarget = {
          x: Math.max(bambooState.left, Math.min(bambooState.right, targetX)),
          y: targetY
        };
      }
    }
  }

  depositFiber(fiber, vatBounds) {
    const gx = Math.floor((fiber.x - vatBounds.x) / vatBounds.w * this.GRID_SIZE);
    const gy = Math.floor((fiber.y - vatBounds.y) / vatBounds.h * this.GRID_SIZE);
    if (gx >= 0 && gx < this.GRID_SIZE && gy >= 0 && gy < this.GRID_SIZE) {
      this.fiberGrid[gy][gx] += fiber.thickness * 0.5;
    }
  }

  addVibrationEnergy(shakeOffset, dt) {
    const energy = Math.sqrt(shakeOffset.x**2 + shakeOffset.y**2);
    this.vibrationEnergy = energy;
    this.totalVibrationEnergy += energy * dt;
  }

  calculateMetrics() {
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

    const orientationScore = this.calculateOrientationScore();
    const clumpScore = this.calculateClumpScore();
    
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
    const capturedCount = this.capturedFibers.length;
    const fiberThickness = (capturedCount / 100) * concentration * 60;
    const baseThickness = totalFiber / this.GRID_SIZE / this.GRID_SIZE * 40;
    const thickness = Math.max(20, Math.min(200, 
      (fiberThickness * 0.6 + baseThickness * 0.4) * techniqueBonus * shakeBonus));

    const fiberDensity = capturedCount / (360 * 12 / 100);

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
      fiberDensity,
      grade,
      clumpDegree: clumpScore,
      fiberOrientation: orientationScore,
      totalVibrationEnergy: this.totalVibrationEnergy,
      capturedFiberCount: capturedCount,
      avgFiberDensity: avgFiber,
      stdDev: stdDev
    };

    return this.metrics;
  }

  calculateOrientationScore() {
    if (this.capturedFibers.length < 10) return 50;
    
    let directionVariance = 0;
    const angles = this.capturedFibers.map(f => f.angle);
    const avgAngle = angles.reduce((a, b) => a + b, 0) / angles.length;
    
    for (const a of angles) {
      directionVariance += (a - avgAngle) ** 2;
    }
    directionVariance /= angles.length;
    
    const normalizedVariance = Math.min(1, directionVariance / (Math.PI ** 2));
    return Math.max(0, 100 - normalizedVariance * 100);
  }

  calculateClumpScore() {
    if (this.clumpCenters.length === 0) return 0;
    
    let clumpInfluence = 0;
    for (const center of this.clumpCenters) {
      clumpInfluence += center.strength * center.radius / 100;
    }
    
    return Math.min(100, clumpInfluence * 10 * (1 - this.params.shake_intensity));
  }

  exportState() {
    return {
      params: {...this.params},
      metrics: {...this.metrics},
      fiberGrid: JSON.parse(JSON.stringify(this.fiberGrid)),
      clumpCenters: JSON.parse(JSON.stringify(this.clumpCenters)),
      capturedCount: this.capturedFibers.length,
      totalVibrationEnergy: this.totalVibrationEnergy
    };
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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AncientPapermakingModel;
}
