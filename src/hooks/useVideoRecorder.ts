import { useRef, useState, useCallback } from 'react';

export interface VideoRecorderState {
  isRecording: boolean;
  recordingTime: number;
  error: string | null;
}

export const useVideoRecorder = (canvasRef: React.RefObject<HTMLCanvasElement>) => {
  const [state, setState] = useState<VideoRecorderState>({
    isRecording: false,
    recordingTime: 0,
    error: null,
  });
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  const startRecording = useCallback(async () => {
    try {
      if (!canvasRef.current) {
        throw new Error('Canvas bulunamadı');
      }

      const canvas = canvasRef.current;
      
      // Canvas'tan stream al
      let stream: MediaStream;
      if (canvas.captureStream) {
        // 30 FPS ile kayıt
        stream = canvas.captureStream(30);
      } else {
        throw new Error('Tarayıcı video kaydını desteklemiyor');
      }

      streamRef.current = stream;

      // MediaRecorder oluştur
      const options: MediaRecorderOptions = {
        mimeType: 'video/webm;codecs=vp9',
        videoBitsPerSecond: 2500000, // 2.5 Mbps
      };

      // Fallback codec'ler
      let recorder: MediaRecorder;
      if (MediaRecorder.isTypeSupported(options.mimeType!)) {
        recorder = new MediaRecorder(stream, options);
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8')) {
        recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
      } else if (MediaRecorder.isTypeSupported('video/webm')) {
        recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      } else {
        throw new Error('Tarayıcı video kaydını desteklemiyor');
      }

      chunksRef.current = [];
      
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = (event) => {
        console.error('MediaRecorder hatası:', event);
        setState((prev) => ({ ...prev, error: 'Kayıt sırasında hata oluştu' }));
      };

      recorder.onstop = () => {
        // Timer'ı durdur
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }

        // Stream'i durdur
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      };

      mediaRecorderRef.current = recorder;
      startTimeRef.current = Date.now();
      
      // Kayıt süresini takip et
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setState((prev) => ({ ...prev, recordingTime: elapsed }));
      }, 1000);

      recorder.start(1000); // Her 1 saniyede bir chunk al
      
      setState({
        isRecording: true,
        recordingTime: 0,
        error: null,
      });
    } catch (error) {
      console.error('Kayıt başlatma hatası:', error);
      setState({
        isRecording: false,
        recordingTime: 0,
        error: error instanceof Error ? error.message : 'Bilinmeyen hata',
      });
    }
  }, [canvasRef]);

  const stopRecording = useCallback((): Blob | null => {
    if (!mediaRecorderRef.current || !state.isRecording) {
      return null;
    }

    mediaRecorderRef.current.stop();
    
    setState((prev) => ({ ...prev, isRecording: false }));

    // Chunk'ları birleştir
    if (chunksRef.current.length > 0) {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      chunksRef.current = [];
      return blob;
    }

    return null;
  }, [state.isRecording]);

  const downloadVideo = useCallback((blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const formatTime = useCallback((seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, []);

  return {
    ...state,
    startRecording,
    stopRecording,
    downloadVideo,
    formatTime,
  };
};

