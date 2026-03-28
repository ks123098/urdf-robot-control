/**
 * Python script parser for extracting joint movements
 */

export interface ParsedMovement {
  step: number;
  jointAngles: Record<string, number>;
  description: string;
}

/**
 * Parse Python script to extract joint angle movements
 */
export function parsePythonScript(script: string): ParsedMovement[] {
  const movements: ParsedMovement[] = [];
  let stepCounter = 0;

  // Remove comments and clean up
  const cleanedScript = script
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => !line.startsWith('#') && line.length > 0)
    .join('\n');

  // Pattern 1: set_joint_angles({'joint_name': value})
  const setJointAnglesPattern = /set_joint_angles\s*\(\s*\{([^}]+)\}\s*\)/g;
  let match;
  
  while ((match = setJointAnglesPattern.exec(cleanedScript)) !== null) {
    stepCounter++;
    const jointAngles: Record<string, number> = {};
    const content = match[1];
    
    // Parse dictionary content: 'joint_1': 0.5, 'joint_2': -0.3
    const jointPattern = /['"]([^'"]+)['"]\s*:\s*([+-]?\d*\.?\d+)/g;
    let jointMatch;
    
    while ((jointMatch = jointPattern.exec(content)) !== null) {
      const jointName = jointMatch[1];
      const angle = parseFloat(jointMatch[2]);
      if (!isNaN(angle)) {
        jointAngles[jointName] = angle;
      }
    }
    
    if (Object.keys(jointAngles).length > 0) {
      movements.push({
        step: stepCounter,
        jointAngles,
        description: `Adım ${stepCounter}: Joint açıları ayarlandı`,
      });
    }
  }

  // Pattern 2: joint_angles['joint_name'] = value
  const directAssignmentPattern = /joint_angles\s*\[\s*['"]([^'"]+)['"]\s*\]\s*=\s*([+-]?\d*\.?\d+)/g;
  const directAssignments: Record<string, number> = {};
  let directStep = 0;
  
  while ((match = directAssignmentPattern.exec(cleanedScript)) !== null) {
    const jointName = match[1];
    const angle = parseFloat(match[2]);
    if (!isNaN(angle)) {
      directAssignments[jointName] = angle;
      directStep++;
    }
  }
  
  if (Object.keys(directAssignments).length > 0 && movements.length === 0) {
    movements.push({
      step: 1,
      jointAngles: directAssignments,
      description: 'Joint açıları ayarlandı',
    });
  }

  // Pattern 3: simulation.set_joint_angles(...)
  const simulationPattern = /simulation\.set_joint_angles\s*\(\s*\{([^}]+)\}\s*\)/g;
  stepCounter = movements.length;
  
  while ((match = simulationPattern.exec(cleanedScript)) !== null) {
    stepCounter++;
    const jointAngles: Record<string, number> = {};
    const content = match[1];
    
    const jointPattern = /['"]([^'"]+)['"]\s*:\s*([+-]?\d*\.?\d+)/g;
    let jointMatch;
    
    while ((jointMatch = jointPattern.exec(content)) !== null) {
      const jointName = jointMatch[1];
      const angle = parseFloat(jointMatch[2]);
      if (!isNaN(angle)) {
        jointAngles[jointName] = angle;
      }
    }
    
    if (Object.keys(jointAngles).length > 0) {
      movements.push({
        step: stepCounter,
        jointAngles,
        description: `Adım ${stepCounter}: Simülasyon joint açıları ayarlandı`,
      });
    }
  }

  // Pattern 4: Try to execute script and extract results (for more complex scripts)
  // This is a fallback - we'll try to run it in Pyodide if available

  return movements;
}

/**
 * Format movement report for display
 */
export function formatMovementReport(movements: ParsedMovement[]): string {
  if (movements.length === 0) {
    return 'Script\'te joint hareketi bulunamadı.';
  }

  let report = `Toplam ${movements.length} adım bulundu:\n\n`;
  
  movements.forEach((movement, index) => {
    report += `${index + 1}. ${movement.description}\n`;
    Object.entries(movement.jointAngles).forEach(([jointName, angle]) => {
      const angleDeg = (angle * 180) / Math.PI;
      report += `   - ${jointName}: ${angle.toFixed(3)} rad (${angleDeg.toFixed(2)}°)\n`;
    });
    report += '\n';
  });

  return report;
}

