import type { PathPoint } from '../store/urdfStore';

export interface TrajectoryOptions {
  maxVelocity?: number; // m/s
  maxAcceleration?: number; // m/s²
  maxJerk?: number; // m/s³
  duration?: number; // saniye
  useMinimumJerk?: boolean;
}

export interface TrajectoryPoint extends PathPoint {
  time: number;
  velocity?: { x: number; y: number; z: number };
  acceleration?: { x: number; y: number; z: number };
}

/**
 * Minimum jerk trajectory oluşturur
 * 5. derece polinom kullanarak minimum jerk ile smooth trajectory
 */
export const generateMinimumJerkTrajectory = (
  start: PathPoint,
  end: PathPoint,
  duration: number,
  numPoints: number = 100
): TrajectoryPoint[] => {
  const points: TrajectoryPoint[] = [];
  const dt = duration / (numPoints - 1);

  // Başlangıç ve bitiş koordinatları
  const x0 = start.x;
  const y0 = start.y;
  const z0 = start.z;
  const xf = end.x;
  const yf = end.y;
  const zf = end.z;

  // Minimum jerk için 5. derece polinom katsayıları
  // q(t) = a0 + a1*t + a2*t² + a3*t³ + a4*t⁴ + a5*t⁵
  // Boundary conditions: q(0)=q0, q(T)=qf, q'(0)=0, q'(T)=0, q''(0)=0, q''(T)=0
  
  const T = duration;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;
  const T5 = T4 * T;

  // Her eksen için ayrı katsayılar hesapla
  // X ekseni katsayıları
  const ax0 = x0;
  const ax1 = 0;
  const ax2 = 0;
  const ax3 = (20 * (xf - x0)) / (2 * T3);
  const ax4 = (-30 * (xf - x0)) / T4;
  const ax5 = (12 * (xf - x0)) / T5;

  // Y ekseni katsayıları
  const ay0 = y0;
  const ay1 = 0;
  const ay2 = 0;
  const ay3 = (20 * (yf - y0)) / (2 * T3);
  const ay4 = (-30 * (yf - y0)) / T4;
  const ay5 = (12 * (yf - y0)) / T5;

  // Z ekseni katsayıları
  const az0 = z0;
  const az1 = 0;
  const az2 = 0;
  const az3 = (20 * (zf - z0)) / (2 * T3);
  const az4 = (-30 * (zf - z0)) / T4;
  const az5 = (12 * (zf - z0)) / T5;

  for (let i = 0; i < numPoints; i++) {
    const t = i * dt;
    const t2 = t * t;
    const t3 = t2 * t;
    const t4 = t3 * t;
    const t5 = t4 * t;

    // Pozisyon - her eksen için ayrı hesapla
    const x = ax0 + ax1 * t + ax2 * t2 + ax3 * t3 + ax4 * t4 + ax5 * t5;
    const y = ay0 + ay1 * t + ay2 * t2 + ay3 * t3 + ay4 * t4 + ay5 * t5;
    const z = az0 + az1 * t + az2 * t2 + az3 * t3 + az4 * t4 + az5 * t5;

    // Hız (türev) - her eksen için ayrı hesapla
    const vx = ax1 + 2 * ax2 * t + 3 * ax3 * t2 + 4 * ax4 * t3 + 5 * ax5 * t4;
    const vy = ay1 + 2 * ay2 * t + 3 * ay3 * t2 + 4 * ay4 * t3 + 5 * ay5 * t4;
    const vz = az1 + 2 * az2 * t + 3 * az3 * t2 + 4 * az4 * t3 + 5 * az5 * t4;

    // İvme (ikinci türev) - her eksen için ayrı hesapla
    const ax = 2 * ax2 + 6 * ax3 * t + 12 * ax4 * t2 + 20 * ax5 * t3;
    const ay = 2 * ay2 + 6 * ay3 * t + 12 * ay4 * t2 + 20 * ay5 * t3;
    const az = 2 * az2 + 6 * az3 * t + 12 * az4 * t2 + 20 * az5 * t3;

    points.push({
      x,
      y,
      z,
      time: t,
      velocity: { x: vx, y: vy, z: vz },
      acceleration: { x: ax, y: ay, z: az },
      roll: start.roll,
      pitch: start.pitch,
      yaw: start.yaw,
    });
  }

  return points;
};

/**
 * Hız ve ivme limitlerini kontrol eder ve gerekirse zamanı ayarlar
 */
export const applyVelocityAccelerationLimits = (
  points: TrajectoryPoint[],
  maxVelocity: number,
  maxAcceleration: number
): TrajectoryPoint[] => {
  if (points.length < 2) return points;

  // Her segment için hız ve ivme kontrolü
  const newPoints: TrajectoryPoint[] = [points[0]];
  
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    
    const dt = curr.time - prev.time;
    if (dt <= 0) continue;

    // Mesafe
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const dz = curr.z - prev.z;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

    // Mevcut hız
    const velocity = distance / dt;
    
    // Hız limitini kontrol et
    if (velocity > maxVelocity) {
      // Hızı sınırla - zamanı artır
      const newDt = distance / maxVelocity;
      const newTime = prev.time + newDt;
      
      newPoints.push({
        ...curr,
        time: newTime,
        velocity: {
          x: (dx / newDt),
          y: (dy / newDt),
          z: (dz / newDt),
        },
      });
    } else {
      newPoints.push(curr);
    }
  }

  // İvme kontrolü
  const finalPoints: TrajectoryPoint[] = [newPoints[0]];
  
  for (let i = 1; i < newPoints.length; i++) {
    const prev = finalPoints[finalPoints.length - 1];
    const curr = newPoints[i];
    
    const dt = curr.time - prev.time;
    if (dt <= 0) continue;

    // İvme hesapla
    const prevVel = prev.velocity || { x: 0, y: 0, z: 0 };
    const currVel = curr.velocity || { x: 0, y: 0, z: 0 };
    
    const ax = (currVel.x - prevVel.x) / dt;
    const ay = (currVel.y - prevVel.y) / dt;
    const az = (currVel.z - prevVel.z) / dt;
    const acceleration = Math.sqrt(ax * ax + ay * ay + az * az);

    if (acceleration > maxAcceleration) {
      // İvme limitini aşarsa, hızı yavaşça değiştir
      const scale = maxAcceleration / acceleration;
      const newVelX = prevVel.x + (currVel.x - prevVel.x) * scale;
      const newVelY = prevVel.y + (currVel.y - prevVel.y) * scale;
      const newVelZ = prevVel.z + (currVel.z - prevVel.z) * scale;
      
      // Yeni pozisyonu hesapla
      const newX = prev.x + newVelX * dt;
      const newY = prev.y + newVelY * dt;
      const newZ = prev.z + newVelZ * dt;

      finalPoints.push({
        ...curr,
        x: newX,
        y: newY,
        z: newZ,
        velocity: { x: newVelX, y: newVelY, z: newVelZ },
        acceleration: { x: ax * scale, y: ay * scale, z: az * scale },
      });
    } else {
      finalPoints.push({
        ...curr,
        acceleration: { x: ax, y: ay, z: az },
      });
    }
  }

  return finalPoints;
};

/**
 * Yol yumuşatma - moving average filter
 */
export const smoothPath = (
  points: PathPoint[],
  windowSize: number = 5
): PathPoint[] => {
  if (points.length < windowSize) return points;

  const smoothed: PathPoint[] = [];
  
  for (let i = 0; i < points.length; i++) {
    const start = Math.max(0, i - Math.floor(windowSize / 2));
    const end = Math.min(points.length, i + Math.ceil(windowSize / 2));
    
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    let count = 0;

    for (let j = start; j < end; j++) {
      sumX += points[j].x;
      sumY += points[j].y;
      sumZ += points[j].z;
      count++;
    }

    smoothed.push({
      x: sumX / count,
      y: sumY / count,
      z: sumZ / count,
      roll: points[i].roll,
      pitch: points[i].pitch,
      yaw: points[i].yaw,
    });
  }

  return smoothed;
};

/**
 * Optimize edilmiş trajectory oluşturur
 */
export const generateOptimizedTrajectory = (
  start: PathPoint,
  end: PathPoint,
  options: TrajectoryOptions = {}
): TrajectoryPoint[] => {
  const {
    maxVelocity = 1.0, // m/s
    maxAcceleration = 0.5, // m/s²
    duration = 5.0, // saniye
    useMinimumJerk = true,
  } = options;

  let points: TrajectoryPoint[];

  if (useMinimumJerk) {
    // Minimum jerk trajectory
    points = generateMinimumJerkTrajectory(start, end, duration, 100);
  } else {
    // Basit linear interpolation (zaman bilgisi ile)
    const numPoints = 100;
    points = [];
    for (let i = 0; i < numPoints; i++) {
      const t = i / (numPoints - 1);
      const time = t * duration;
      points.push({
        x: start.x + (end.x - start.x) * t,
        y: start.y + (end.y - start.y) * t,
        z: start.z + (end.z - start.z) * t,
        time,
        velocity: {
          x: (end.x - start.x) / duration,
          y: (end.y - start.y) / duration,
          z: (end.z - start.z) / duration,
        },
        acceleration: { x: 0, y: 0, z: 0 },
      });
    }
  }

  // Hız ve ivme limitlerini uygula
  return applyVelocityAccelerationLimits(points, maxVelocity, maxAcceleration);
};

