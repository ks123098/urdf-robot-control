import { useState, useRef, useEffect, useCallback } from 'react';
import { FileUploader, ResetButton } from './components/FileUploader';
import { URDFViewer } from './components/URDFViewer';
import { JointPanel } from './components/JointPanel';
import { TFTree } from './components/TFTree';
import { SimulationPanel } from './components/SimulationPanel';
import { LabPanel } from './components/LabPanel';
import { RobotTransformPanel } from './components/RobotTransformPanel';
import { WorkspacePanel } from './components/WorkspacePanel';
import { ScriptPanel } from './components/ScriptPanel';
import { STEPModelLoader } from './components/STEPModelLoader';
import { TeachPendant } from './components/TeachPendant';
import { ROS2Panel } from './components/ROS2Panel';
import { PhysicalRobotPanel } from './components/PhysicalRobotPanel';
import { useURDFStore } from './store/urdfStore';
import './App.css';

function App() {
  const { urdfUrl } = useURDFStore();
  const [activeTab, setActiveTab] = useState<'controls' | 'simulation' | 'lab' | 'workspace' | 'script' | 'pendant' | 'ros2' | 'robot'>('controls');
  const [panelWidth, setPanelWidth] = useState(380);
  const isResizing = useRef(false);
  const panelRef = useRef<HTMLElement>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isResizing.current = true;
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing.current) return;
      
      e.preventDefault();
      const newWidth = window.innerWidth - e.clientX;
      const minWidth = 300;
      const maxWidth = Math.min(800, window.innerWidth * 0.7);
      
      if (newWidth >= minWidth && newWidth <= maxWidth) {
        setPanelWidth(newWidth);
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (!isResizing.current) return;
      e.preventDefault();
      isResizing.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    // Event listener'ları her zaman ekle
      document.addEventListener('mousemove', handleMouseMove, { passive: false });
      document.addEventListener('mouseup', handleMouseUp, { passive: false });
      document.addEventListener('mouseleave', handleMouseUp, { passive: false });

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-content">
          <div className="header-title-group">
            <h1>URDF Viewer</h1>
            <span className="header-subtitle">Professional Robot Visualization</span>
          </div>
          <div className="header-controls">
            <FileUploader />
          {urdfUrl && <ResetButton />}
          </div>
        </div>
      </header>
      <main className="app-main">
        <div className="viewer-container">
          <URDFViewer />
        </div>
        <aside className="control-panel" ref={panelRef} style={{ width: `${panelWidth}px` }}>
          <div 
            className="panel-resizer" 
            onMouseDown={handleMouseDown}
            style={{ zIndex: 1000 }}
          >
            <div className="resizer-handle"></div>
          </div>
          <div className="panel-tabs">
            <button
              className={`tab-button ${activeTab === 'controls' ? 'active' : ''}`}
              onClick={() => setActiveTab('controls')}
            >
              Kontroller
            </button>
            <button
              className={`tab-button ${activeTab === 'simulation' ? 'active' : ''}`}
              onClick={() => setActiveTab('simulation')}
            >
              Simülasyon
            </button>
            <button
              className={`tab-button ${activeTab === 'lab' ? 'active' : ''}`}
              onClick={() => setActiveTab('lab')}
            >
              Lab
            </button>
            <button
              className={`tab-button ${activeTab === 'workspace' ? 'active' : ''}`}
              onClick={() => setActiveTab('workspace')}
            >
              Workspace
            </button>
            <button
              className={`tab-button ${activeTab === 'script' ? 'active' : ''}`}
              onClick={() => setActiveTab('script')}
            >
              Script
            </button>
            <button
              className={`tab-button ${activeTab === 'pendant' ? 'active' : ''}`}
              onClick={() => setActiveTab('pendant')}
            >
              Pendant
            </button>
            <button
              className={`tab-button ${activeTab === 'ros2' ? 'active' : ''}`}
              onClick={() => setActiveTab('ros2')}
            >
              ROS2
            </button>
            <button
              className={`tab-button ${activeTab === 'robot' ? 'active' : ''}`}
              onClick={() => setActiveTab('robot')}
            >
              Robot
            </button>
          </div>
          <div className="panel-content">
            {activeTab === 'controls' && (
              <>
                <RobotTransformPanel />
                <STEPModelLoader />
                <JointPanel />
                <TFTree />
              </>
            )}
            {activeTab === 'simulation' && <SimulationPanel />}
            {activeTab === 'lab' && <LabPanel />}
            {activeTab === 'workspace' && <WorkspacePanel />}
            {activeTab === 'script' && <ScriptPanel />}
            {activeTab === 'pendant' && <TeachPendant />}
            {activeTab === 'ros2' && <ROS2Panel />}
            {activeTab === 'robot' && <PhysicalRobotPanel />}
          </div>
        </aside>
      </main>
    </div>
  );
}

export default App;
