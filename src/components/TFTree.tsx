import { useURDFStore, type ManualRobotDefinition } from '../store/urdfStore';
import type { URDFRobot, URDFLink, URDFJoint } from 'urdf-loader';

interface TFNode {
  name: string;
  children: TFNode[];
  jointName?: string;
  jointType?: string;
}

const buildTFTreeFromURDF = (robot: URDFRobot): TFNode[] => {
  const nodes: Map<string, TFNode> = new Map();
  const rootLinks: string[] = [];
  const jointMap: Map<string, { parent: string; child: string; type: string }> =
    new Map();

  // Tüm linkleri oluştur
  Object.values(robot.links).forEach((link: URDFLink) => {
    nodes.set(link.urdfName, {
      name: link.urdfName,
      children: [],
    });
  });

  // Joint'lerin parent-child ilişkilerini Three.js scene graph'ından bul
  Object.values(robot.joints).forEach((joint: URDFJoint) => {
    const parent = joint.parent;
    const children = joint.children;

    if (parent && children.length > 0) {
      // Parent'ın URDFLink olup olmadığını kontrol et
      let parentName: string | null = null;
      if ('urdfName' in parent) {
        parentName = (parent as URDFLink).urdfName;
      }

      // Child'ların URDFLink olup olmadığını kontrol et
      children.forEach((child) => {
        if ('urdfName' in child) {
          const childName = (child as URDFLink).urdfName;
          if (parentName) {
            jointMap.set(childName, {
              parent: parentName,
              child: childName,
              type: joint.jointType,
            });
          }
        }
      });
    }
  });

  // Joint map'i kullanarak ağacı oluştur
  jointMap.forEach((info, childName) => {
    const parentNode = nodes.get(info.parent);
    const childNode = nodes.get(childName);

    if (parentNode && childNode) {
      // Joint adını bul
      let jointName = '';
      Object.values(robot.joints).forEach((joint: URDFJoint) => {
        const jointChildren = joint.children;
        jointChildren.forEach((c) => {
          if ('urdfName' in c && (c as URDFLink).urdfName === childName) {
            jointName = joint.urdfName;
          }
        });
      });

      parentNode.children.push({
        name: childNode.name,
        children: childNode.children,
        jointName: jointName || 'unknown',
        jointType: info.type,
      });
    }
  });

  // Root linkleri bul (jointMap'te child olarak geçmeyen linkler)
  Object.values(robot.links).forEach((link: URDFLink) => {
    if (!jointMap.has(link.urdfName)) {
      rootLinks.push(link.urdfName);
    }
  });

  // Eğer root link yoksa, robot'un kendisini root yap
  if (rootLinks.length === 0 && robot.urdfName) {
    rootLinks.push(robot.urdfName);
  }

  return rootLinks.map((name) => {
    const node = nodes.get(name);
    if (node) {
      // Deep copy yaparak children'ı düzgün şekilde kopyala
      const copyNode = (n: TFNode): TFNode => ({
        name: n.name,
        children: n.children.map(copyNode),
        jointName: n.jointName,
        jointType: n.jointType,
      });
      return copyNode(node);
    }
    return null;
  }).filter(Boolean) as TFNode[];
};

const buildTFTreeFromManual = (definition: ManualRobotDefinition): TFNode[] => {
  const nodes: Map<string, TFNode> = new Map();
  const rootLinks: string[] = [];
  
  // Tüm linkleri oluştur
  definition.links.forEach((link, index) => {
    nodes.set(link.name, {
      name: link.name,
      children: [],
      jointName: index > 0 ? link.name : undefined, // İlk link'te joint yok
      jointType: index > 0 ? link.jointType : undefined,
    });
  });

  // Parent-child ilişkilerini oluştur (sıralı olarak)
  for (let i = 1; i < definition.links.length; i++) {
    const parentLink = definition.links[i - 1];
    const childLink = definition.links[i];
    
    const parentNode = nodes.get(parentLink.name);
    const childNode = nodes.get(childLink.name);
    
    if (parentNode && childNode) {
      parentNode.children.push({
        name: childNode.name,
        children: childNode.children,
        jointName: childLink.name, // Joint adı link adıyla aynı
        jointType: childLink.jointType,
      });
    }
  }

  // Root link'i bul (ilk link)
  if (definition.links.length > 0) {
    const rootNode = nodes.get(definition.links[0].name);
    if (rootNode) {
      rootLinks.push(rootNode.name);
    }
  }

  return rootLinks.map((name) => {
    const node = nodes.get(name);
    if (node) {
      // Deep copy yaparak children'ı düzgün şekilde kopyala
      const copyNode = (n: TFNode): TFNode => ({
        name: n.name,
        children: n.children.map(copyNode),
        jointName: n.jointName,
        jointType: n.jointType,
      });
      return copyNode(node);
    }
    return null;
  }).filter(Boolean) as TFNode[];
};

const TreeNode = ({
  node,
  level = 0,
  selectedLink,
  setSelectedLink,
}: {
  node: TFNode;
  level?: number;
  selectedLink: string | null;
  setSelectedLink: (linkName: string | null) => void;
}) => {
  const isSelected = selectedLink === node.name;

  return (
    <div className="tf-node">
      <div
        className={`tf-node-content ${isSelected ? 'selected' : ''}`}
        style={{ paddingLeft: `${level * 1.5}rem` }}
        onClick={() => setSelectedLink(isSelected ? null : node.name)}
      >
        {level > 0 && <span className="tf-connector">└─</span>}
        <span className="tf-link-name">{node.name}</span>
        {node.jointName && (
          <span className="tf-joint-info">
            {' '}
            via {node.jointName} ({node.jointType})
          </span>
        )}
      </div>
      {node.children.length > 0 && (
        <div className="tf-children">
          {node.children.map((child) => (
            <TreeNode
              key={child.name}
              node={child}
              level={level + 1}
              selectedLink={selectedLink}
              setSelectedLink={setSelectedLink}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const TFTree = () => {
  const { robot, selectedLink, setSelectedLink, robotMode, manualRobotDefinition } = useURDFStore();

  // Manuel robot modunda manuel robot TF ağacını oluştur
  if (robotMode === 'manual' && manualRobotDefinition) {
    const tree = buildTFTreeFromManual(manualRobotDefinition);
    
    return (
      <div className="tf-tree">
        <h4>TF Ağacı</h4>
        <div className="tf-tree-content">
          {tree.map((node) => (
            <TreeNode
              key={node.name}
              node={node}
              selectedLink={selectedLink}
              setSelectedLink={setSelectedLink}
            />
          ))}
        </div>
      </div>
    );
  }

  // URDF robot modunda URDF TF ağacını oluştur
  if (!robot) {
    return (
      <div className="tf-tree">
        <h4>TF Ağacı</h4>
        <p>URDF dosyası yükleyin veya manuel robot oluşturun</p>
      </div>
    );
  }

  const tree = buildTFTreeFromURDF(robot);

  return (
    <div className="tf-tree">
      <h4>TF Ağacı</h4>
      <div className="tf-tree-content">
        {tree.map((node) => (
          <TreeNode
            key={node.name}
            node={node}
            selectedLink={selectedLink}
            setSelectedLink={setSelectedLink}
          />
        ))}
      </div>
    </div>
  );
};

