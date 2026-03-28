import type { ManualRobotDefinition, ManualLink } from '../store/urdfStore';

/**
 * Manuel robot tanımını URDF formatına dönüştürür
 */
export function exportToURDF(definition: ManualRobotDefinition): string {
  const lines: string[] = [];
  
  // XML header
  lines.push('<?xml version="1.0"?>');
  lines.push(`<robot name="${escapeXml(definition.name)}">`);
  lines.push('');
  
  // Açıklama varsa comment olarak ekle
  if (definition.description) {
    lines.push(`  <!-- ${definition.description} -->`);
    lines.push('');
  }
  
  // Base link (world/base_footprint)
  lines.push('  <link name="base_link"/>');
  lines.push('');
  
  // Her link için URDF oluştur
  definition.links.forEach((link, index) => {
    const prevLink = index > 0 ? definition.links[index - 1] : null;
    
    // Link tanımı
    lines.push(`  <link name="${escapeXml(link.name)}">`);
    
    // Visual
    if (link.visual) {
      lines.push('    <visual>');
      if (link.visual.origin) {
        const origin = link.visual.origin;
        lines.push(`      <origin rpy="${origin.roll || 0} ${origin.pitch || 0} ${origin.yaw || 0}" xyz="${origin.x} ${origin.y} ${origin.z}"/>`);
      }
      lines.push('      <geometry>');
      if (link.visual.geometry === 'box' && link.visual.size) {
        lines.push(`        <box size="${link.visual.size.x || 0.1} ${link.visual.size.y || 0.1} ${link.visual.size.z || 0.1}"/>`);
      } else if (link.visual.geometry === 'cylinder' && link.visual.size) {
        lines.push(`        <cylinder radius="${link.visual.size.radius || 0.05}" length="${link.visual.size.length || 0.1}"/>`);
      } else if (link.visual.geometry === 'sphere' && link.visual.size) {
        lines.push(`        <sphere radius="${link.visual.size.radius || 0.05}"/>`);
      } else {
        // Varsayılan: basit parametrelerden cylinder oluştur
        const length = link.simplifiedParams?.linkLength || link.dhParams?.a || 0.1;
        lines.push(`        <cylinder radius="0.02" length="${length}"/>`);
      }
      lines.push('      </geometry>');
      if (link.visual.color) {
        lines.push('      <material name="material">');
        lines.push(`        <color rgba="${link.visual.color.r} ${link.visual.color.g} ${link.visual.color.b} ${link.visual.color.a || 1}"/>`);
        lines.push('      </material>');
      }
      lines.push('    </visual>');
    } else {
      // Varsayılan visual
      const length = link.simplifiedParams?.linkLength || link.dhParams?.a || 0.1;
      lines.push('    <visual>');
      lines.push('      <geometry>');
      lines.push(`        <cylinder radius="0.02" length="${length}"/>`);
      lines.push('      </geometry>');
      lines.push('      <material name="blue">');
      lines.push('        <color rgba="0 0 0.8 1"/>');
      lines.push('      </material>');
      lines.push('    </visual>');
    }
    
    // Collision
    if (link.collision) {
      lines.push('    <collision>');
      if (link.collision.origin) {
        const origin = link.collision.origin;
        lines.push(`      <origin rpy="${origin.roll || 0} ${origin.pitch || 0} ${origin.yaw || 0}" xyz="${origin.x} ${origin.y} ${origin.z}"/>`);
      }
      lines.push('      <geometry>');
      if (link.collision.geometry === 'box' && link.collision.size) {
        lines.push(`        <box size="${link.collision.size.x || 0.1} ${link.collision.size.y || 0.1} ${link.collision.size.z || 0.1}"/>`);
      } else if (link.collision.geometry === 'cylinder' && link.collision.size) {
        lines.push(`        <cylinder radius="${link.collision.size.radius || 0.05}" length="${link.collision.size.length || 0.1}"/>`);
      } else if (link.collision.geometry === 'sphere' && link.collision.size) {
        lines.push(`        <sphere radius="${link.collision.size.radius || 0.05}"/>`);
      }
      lines.push('      </geometry>');
      lines.push('    </collision>');
    } else if (link.visual) {
      // Visual'dan collision oluştur
      lines.push('    <collision>');
      if (link.visual.origin) {
        const origin = link.visual.origin;
        lines.push(`      <origin rpy="${origin.roll || 0} ${origin.pitch || 0} ${origin.yaw || 0}" xyz="${origin.x} ${origin.y} ${origin.z}"/>`);
      }
      lines.push('      <geometry>');
      if (link.visual.geometry === 'box' && link.visual.size) {
        lines.push(`        <box size="${link.visual.size.x || 0.1} ${link.visual.size.y || 0.1} ${link.visual.size.z || 0.1}"/>`);
      } else if (link.visual.geometry === 'cylinder' && link.visual.size) {
        lines.push(`        <cylinder radius="${link.visual.size.radius || 0.05}" length="${link.visual.size.length || 0.1}"/>`);
      } else if (link.visual.geometry === 'sphere' && link.visual.size) {
        lines.push(`        <sphere radius="${link.visual.size.radius || 0.05}"/>`);
      }
      lines.push('      </geometry>');
      lines.push('    </collision>');
    }
    
    // Inertial
    if (link.inertial) {
      lines.push('    <inertial>');
      if (link.inertial.origin) {
        const origin = link.inertial.origin;
        lines.push(`      <origin rpy="${origin.roll || 0} ${origin.pitch || 0} ${origin.yaw || 0}" xyz="${origin.x} ${origin.y} ${origin.z}"/>`);
      }
      lines.push(`      <mass value="${link.inertial.mass}"/>`);
      if (link.inertial.inertia) {
        const i = link.inertial.inertia;
        lines.push(`      <inertia ixx="${i.ixx}" ixy="${i.ixy}" ixz="${i.ixz}" iyy="${i.iyy}" iyz="${i.iyz}" izz="${i.izz}"/>`);
      } else {
        // Varsayılan inertia
        lines.push('      <inertia ixx="0.01" ixy="0" ixz="0" iyy="0.01" iyz="0" izz="0.01"/>');
      }
      lines.push('    </inertial>');
    } else {
      // Varsayılan inertial
      lines.push('    <inertial>');
      lines.push('      <mass value="1.0"/>');
      lines.push('      <inertia ixx="0.01" ixy="0" ixz="0" iyy="0.01" iyz="0" izz="0.01"/>');
      lines.push('    </inertial>');
    }
    
    lines.push('  </link>');
    lines.push('');
    
    // Joint tanımı (ilk link hariç)
    if (index > 0 && prevLink) {
      const jointName = `joint_${index}`;
      lines.push(`  <joint name="${jointName}" type="${link.jointType}">`);
      
      // Parent ve child
      lines.push(`    <parent link="${escapeXml(prevLink.name)}"/>`);
      lines.push(`    <child link="${escapeXml(link.name)}"/>`);
      
      // Origin
      if (link.jointOrigin) {
        const origin = link.jointOrigin;
        lines.push(`    <origin rpy="${origin.roll || 0} ${origin.pitch || 0} ${origin.yaw || 0}" xyz="${origin.x} ${origin.y} ${origin.z}"/>`);
      } else {
        // DH parametrelerinden veya basitleştirilmiş parametrelerden origin hesapla
        let x = 0, y = 0, z = 0, roll = 0, pitch = 0, yaw = 0;
        
        if (link.dhParams) {
          x = link.dhParams.a;
          z = link.dhParams.d;
          pitch = link.dhParams.alpha;
          yaw = link.dhParams.theta;
        } else if (link.simplifiedParams) {
          x = link.simplifiedParams.linkOffsetX || 0;
          y = link.simplifiedParams.linkOffsetY || 0;
          z = link.simplifiedParams.linkOffsetZ || 0;
          yaw = link.simplifiedParams.jointOffset || 0;
        }
        
        lines.push(`    <origin rpy="${roll} ${pitch} ${yaw}" xyz="${x} ${y} ${z}"/>`);
      }
      
      // Axis (fixed hariç)
      if (link.jointType !== 'fixed') {
        const axis = link.jointAxis || { x: 0, y: 0, z: 1 };
        lines.push(`    <axis xyz="${axis.x} ${axis.y} ${axis.z}"/>`);
      }
      
      // Limits (revolute ve prismatic için)
      if ((link.jointType === 'revolute' || link.jointType === 'prismatic') && link.jointLimits) {
        const effort = link.jointEffort || 300;
        const velocity = link.jointVelocity || 2.0;
        lines.push(`    <limit lower="${link.jointLimits.lower}" upper="${link.jointLimits.upper}" effort="${effort}" velocity="${velocity}"/>`);
      }
      
      // Dynamics
      if (link.jointDynamics) {
        lines.push('    <dynamics>');
        if (link.jointDynamics.damping !== undefined) {
          lines.push(`      <damping value="${link.jointDynamics.damping}"/>`);
        }
        if (link.jointDynamics.friction !== undefined) {
          lines.push(`      <friction value="${link.jointDynamics.friction}"/>`);
        }
        lines.push('    </dynamics>');
      } else if (link.jointType !== 'fixed') {
        // Varsayılan dynamics
        lines.push('    <dynamics damping="0.7"/>');
      }
      
      lines.push('  </joint>');
      lines.push('');
    }
  });
  
  // Base joint (ilk link'i base'e bağla)
  if (definition.links.length > 0) {
    lines.push('  <joint name="base_joint" type="fixed">');
    lines.push('    <parent link="base_link"/>');
    lines.push(`    <child link="${escapeXml(definition.links[0].name)}"/>`);
    lines.push('    <origin rpy="0 0 0" xyz="0 0 0"/>');
    lines.push('  </joint>');
    lines.push('');
  }
  
  lines.push('</robot>');
  
  return lines.join('\n');
}

/**
 * XML'de özel karakterleri escape eder
 */
function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

