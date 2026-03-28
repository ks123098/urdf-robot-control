/**
 * ROS ve Three.js koordinat sistemi dönüşümleri
 * 
 * ROS: Z-up (Z ekseni yukarı)
 * Three.js: Y-up (Y ekseni yukarı)
 * 
 * Robot Three.js'te -90 derece X ekseni etrafında döndürülmüş durumda
 * Bu yüzden dönüşüm: ROS (X, Y, Z) -> Three.js (X, Z, Y)
 */

export interface ROSPoint {
  x: number; // ROS X
  y: number; // ROS Y
  z: number; // ROS Z
}

export interface ThreeJSPoint {
  x: number; // Three.js X
  y: number; // Three.js Y (yukarı)
  z: number; // Three.js Z (ileri/geri)
}

/**
 * ROS koordinatlarını Three.js koordinatlarına dönüştür
 */
export const rosToThreeJS = (ros: ROSPoint): ThreeJSPoint => {
  return {
    x: ros.x,   // ROS X -> Three.js X (aynı)
    y: ros.z,   // ROS Z -> Three.js Y (yukarı)
    z: ros.y,   // ROS Y -> Three.js Z (ileri/geri)
  };
};

/**
 * Three.js koordinatlarını ROS koordinatlarına dönüştür
 */
export const threeJSToROS = (threejs: ThreeJSPoint): ROSPoint => {
  return {
    x: threejs.x,   // Three.js X -> ROS X (aynı)
    y: threejs.z,   // Three.js Z -> ROS Y (ileri/geri)
    z: threejs.y,   // Three.js Y -> ROS Z (yukarı)
  };
};

/**
 * ROS koordinatlarını Three.js koordinatlarına dönüştür (array)
 */
export const rosArrayToThreeJS = (rosPoints: ROSPoint[]): ThreeJSPoint[] => {
  return rosPoints.map(rosToThreeJS);
};

/**
 * Three.js koordinatlarını ROS koordinatlarına dönüştür (array)
 */
export const threeJSArrayToROS = (threeJSPoints: ThreeJSPoint[]): ROSPoint[] => {
  return threeJSPoints.map(threeJSToROS);
};

