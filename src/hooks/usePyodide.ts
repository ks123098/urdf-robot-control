import { useEffect, useState, useRef } from 'react';

declare global {
  interface Window {
    loadPyodide: (config?: any) => Promise<any>;
  }
}

export const usePyodide = () => {
  const [pyodide, setPyodide] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadPyodide = async () => {
      if (window.loadPyodide) {
        setIsLoading(true);
        try {
          const pyodideInstance = await window.loadPyodide({
            indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.24.1/full/',
          });
          
          if (mounted) {
            setPyodide(pyodideInstance);
            setIsReady(true);
            setIsLoading(false);
          }
        } catch (err) {
          if (mounted) {
            setError(err instanceof Error ? err.message : 'Pyodide yüklenemedi');
            setIsLoading(false);
          }
        }
      } else {
        // Pyodide script'ini yükle
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/pyodide/v0.24.1/full/pyodide.js';
        script.async = true;
        script.onload = async () => {
          try {
            const pyodideInstance = await window.loadPyodide({
              indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.24.1/full/',
            });
            
            if (mounted) {
              setPyodide(pyodideInstance);
              setIsReady(true);
              setIsLoading(false);
            }
          } catch (err) {
            if (mounted) {
              setError(err instanceof Error ? err.message : 'Pyodide yüklenemedi');
              setIsLoading(false);
            }
          }
        };
        script.onerror = () => {
          if (mounted) {
            setError('Pyodide script yüklenemedi');
            setIsLoading(false);
          }
        };
        document.head.appendChild(script);
      }
    };

    loadPyodide();

    return () => {
      mounted = false;
    };
  }, []);

  const runPython = async (code: string): Promise<any> => {
    if (!pyodide) {
      throw new Error('Pyodide henüz yüklenmedi');
    }
    return pyodide.runPython(code);
  };

  const loadPackage = async (packageName: string): Promise<void> => {
    if (!pyodide) {
      throw new Error('Pyodide henüz yüklenmedi');
    }
    await pyodide.loadPackage(packageName);
  };

  const setPythonVariable = (name: string, value: any): void => {
    if (!pyodide) {
      throw new Error('Pyodide henüz yüklenmedi');
    }
    pyodide.globals.set(name, value);
  };

  const getPythonVariable = (name: string): any => {
    if (!pyodide) {
      throw new Error('Pyodide henüz yüklenmedi');
    }
    return pyodide.globals.get(name);
  };

  return {
    pyodide,
    isReady,
    isLoading,
    error,
    runPython,
    loadPackage,
    setPythonVariable,
    getPythonVariable,
  };
};

