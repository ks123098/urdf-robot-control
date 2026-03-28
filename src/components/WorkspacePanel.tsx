import { useState, useCallback } from 'react';
import { useURDFStore } from '../store/urdfStore';
import { analyzeWorkspace } from '../utils/workspaceAnalysis';

export const WorkspacePanel = () => {
  const {
    joints,
    urdfUrl,
    workspaceAnalysis,
    isAnalyzingWorkspace,
    setWorkspaceAnalysis,
    setIsAnalyzingWorkspace,
  } = useURDFStore();

  const [sampleCount, setSampleCount] = useState(5000);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = useCallback(async () => {
    if (joints.length === 0) {
      alert('URDF dosyası yükleyin ve joint\'ler yüklensin');
      return;
    }

    setIsAnalyzingWorkspace(true);
    setProgress(0);
    setError(null);

    try {
      const analysis = await analyzeWorkspace(
        joints,
        sampleCount,
        (prog) => setProgress(prog)
      );
      setWorkspaceAnalysis(analysis);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Bilinmeyen hata';
      setError(errorMsg);
      console.error('Workspace analizi hatası:', err);
    } finally {
      setIsAnalyzingWorkspace(false);
      setProgress(0);
    }
  }, [joints, sampleCount, setWorkspaceAnalysis, setIsAnalyzingWorkspace]);

  const handleClear = useCallback(() => {
    setWorkspaceAnalysis(null);
    setError(null);
  }, [setWorkspaceAnalysis]);

  if (!urdfUrl) {
    return (
      <div className="workspace-panel">
        <h3>Workspace Analizi</h3>
        <p>URDF dosyası yükleyin</p>
      </div>
    );
  }

  return (
    <div className="workspace-panel">
      <h3>Workspace Analizi</h3>

      <div className="workspace-controls">
        <div className="form-group">
          <label>
            Sample Sayısı
            <span className="hint">(Daha fazla = daha doğru, daha yavaş)</span>
          </label>
          <input
            type="number"
            min="1000"
            max="50000"
            step="1000"
            value={sampleCount}
            onChange={(e) => setSampleCount(parseInt(e.target.value) || 5000)}
            disabled={isAnalyzingWorkspace}
          />
          <div className="sample-presets">
            <button
              onClick={() => setSampleCount(2000)}
              disabled={isAnalyzingWorkspace}
              className="preset-btn-small"
            >
              Hızlı (2K)
            </button>
            <button
              onClick={() => setSampleCount(5000)}
              disabled={isAnalyzingWorkspace}
              className="preset-btn-small"
            >
              Normal (5K)
            </button>
            <button
              onClick={() => setSampleCount(10000)}
              disabled={isAnalyzingWorkspace}
              className="preset-btn-small"
            >
              Detaylı (10K)
            </button>
          </div>
        </div>

        <div className="workspace-actions">
          <button
            onClick={handleAnalyze}
            disabled={isAnalyzingWorkspace || joints.length === 0}
            className="analyze-btn"
          >
            {isAnalyzingWorkspace ? (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="spinning">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
                  <path d="M12 6v6l4 2" stroke="currentColor" strokeWidth="2" fill="none"/>
                </svg>
                Analiz Ediliyor... ({Math.round(progress)}%)
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                </svg>
                Workspace Analiz Et
              </>
            )}
          </button>
          {workspaceAnalysis && (
            <button
              onClick={handleClear}
              className="clear-btn"
              disabled={isAnalyzingWorkspace}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
              </svg>
              Temizle
            </button>
          )}
        </div>

        {isAnalyzingWorkspace && (
          <div className="progress-bar-container">
            <div className="progress-bar-fill" style={{ width: `${progress}%` }}></div>
          </div>
        )}

        {error && (
          <div className="error-message">
            <strong>Hata:</strong> {error}
          </div>
        )}
      </div>

      {workspaceAnalysis && (
        <div className="workspace-results">
          <h4>Analiz Sonuçları</h4>
          
          <div className="workspace-metrics">
            <div className="metric-item">
              <span className="metric-label">Sample Sayısı:</span>
              <span className="metric-value">{workspaceAnalysis.sampleCount.toLocaleString()}</span>
            </div>
            
            <div className="metric-item">
              <span className="metric-label">Maksimum Uzanma:</span>
              <span className="metric-value">{workspaceAnalysis.maxReach.toFixed(3)} m</span>
            </div>
            
            <div className="metric-item">
              <span className="metric-label">Minimum Uzanma:</span>
              <span className="metric-value">{workspaceAnalysis.minReach.toFixed(3)} m</span>
            </div>
            
            <div className="metric-item">
              <span className="metric-label">Yaklaşık Hacim:</span>
              <span className="metric-value">{workspaceAnalysis.volume.toFixed(3)} m³</span>
            </div>
            
            <div className="metric-item">
              <span className="metric-label">Workspace Merkezi:</span>
              <span className="metric-value">
                ({workspaceAnalysis.centerX.toFixed(3)}, {workspaceAnalysis.centerY.toFixed(3)}, {workspaceAnalysis.centerZ.toFixed(3)})
              </span>
            </div>
            
            <div className="metric-item">
              <span className="metric-label">X Aralığı:</span>
              <span className="metric-value">
                [{workspaceAnalysis.minX.toFixed(3)}, {workspaceAnalysis.maxX.toFixed(3)}]
              </span>
            </div>
            
            <div className="metric-item">
              <span className="metric-label">Y Aralığı:</span>
              <span className="metric-value">
                [{workspaceAnalysis.minY.toFixed(3)}, {workspaceAnalysis.maxY.toFixed(3)}]
              </span>
            </div>
            
            <div className="metric-item">
              <span className="metric-label">Z Aralığı:</span>
              <span className="metric-value">
                [{workspaceAnalysis.minZ.toFixed(3)}, {workspaceAnalysis.maxZ.toFixed(3)}]
              </span>
            </div>
          </div>
          
          <div className="workspace-info">
            <p>
              <strong>Not:</strong> Workspace görselleştirmesi için "Eksenleri Göster" panelindeki 
              "Workspace Göster" seçeneğini aktifleştirin.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

