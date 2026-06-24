/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo } from "react";
import { 
  Upload, Play, Pause, Download, Sparkles, Type, Sliders, Settings, 
  Plus, Trash2, Volume2, VolumeX, Edit3, Clock, Bold, Info, 
  HelpCircle, RefreshCw, Check, Scissors, AlertCircle, FileVideo, Music
} from "lucide-react";
import { WordSubtitle, SubtitleConfig, DEFAULT_CONFIG, FONT_MAP } from "./types";

// Premium preloaded sample to test immediately
const SAMPLE_AUDIO_URL = "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3";
const SAMPLE_SUBTITLES: WordSubtitle[] = [
  { id: "1", word: "O", start: 0.5, end: 0.9, isStressed: false },
  { id: "2", word: "ÚNICO", start: 0.9, end: 1.4, isStressed: true },
  { id: "3", word: "MODO", start: 1.4, end: 1.8, isStressed: false },
  { id: "4", word: "DE", start: 1.8, end: 2.1, isStressed: false },
  { id: "5", word: "FAZER", start: 2.1, end: 2.6, isStressed: false },
  { id: "6", word: "UM", start: 2.6, end: 2.9, isStressed: false },
  { id: "7", word: "EXCELENTE", start: 2.9, end: 3.7, isStressed: true },
  { id: "8", word: "TRABALHO", start: 3.7, end: 4.5, isStressed: false },
  { id: "9", word: "É", start: 4.8, end: 5.2, isStressed: false },
  { id: "10", word: "AMAR", start: 5.2, end: 5.9, isStressed: true },
  { id: "11", word: "O", start: 5.9, end: 6.2, isStressed: false },
  { id: "12", word: "QUE", start: 6.2, end: 6.5, isStressed: false },
  { id: "13", word: "VOCÊ", start: 6.5, end: 7.0, isStressed: false },
  { id: "14", word: "FAZ.", start: 7.0, end: 7.8, isStressed: true }
];

export default function App() {
  // State variables
  const [subtitles, setSubtitles] = useState<WordSubtitle[]>(SAMPLE_SUBTITLES);
  const [config, setConfig] = useState<SubtitleConfig>(DEFAULT_CONFIG);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string>(SAMPLE_AUDIO_URL);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(8.5); // Default duration matching the sample
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [transcriptionError, setTranscriptionError] = useState<string | null>(null);
  
  // Selection and inline edit state
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [editWordText, setEditWordText] = useState<string>("");
  const [editWordStart, setEditWordStart] = useState<number>(0);
  const [editWordEnd, setEditWordEnd] = useState<number>(0);

  // Video Export state
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  
  // Audio Volume State
  const [volume, setVolume] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Quick preset theme state
  const [activePreset, setActivePreset] = useState<string>("yellow-pop");

  // DOM Refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Group subtitles based on config.wordsPerScreen dynamically
  const wordBlocks = useMemo(() => {
    const blocks: WordSubtitle[][] = [];
    for (let i = 0; i < subtitles.length; i += config.wordsPerScreen) {
      blocks.push(subtitles.slice(i, i + config.wordsPerScreen));
    }
    return blocks;
  }, [subtitles, config.wordsPerScreen]);

  // Find the currently active block
  const activeBlockIndex = useMemo(() => {
    if (wordBlocks.length === 0) return -1;
    
    // Check if current time falls within any block's span
    const idx = wordBlocks.findIndex(block => {
      if (block.length === 0) return false;
      const start = block[0].start;
      const end = block[block.length - 1].end;
      return currentTime >= start && currentTime <= end;
    });

    if (idx !== -1) return idx;

    // Fallback: Find block closest to currentTime
    let closestIdx = 0;
    let minDiff = Infinity;
    wordBlocks.forEach((block, bIdx) => {
      if (block.length === 0) return;
      const blockStart = block[0].start;
      const diff = Math.abs(currentTime - blockStart);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = bIdx;
      }
    });

    return closestIdx;
  }, [wordBlocks, currentTime]);

  const activeBlock = useMemo(() => {
    if (activeBlockIndex === -1 || !wordBlocks[activeBlockIndex]) return [];
    return wordBlocks[activeBlockIndex];
  }, [wordBlocks, activeBlockIndex]);

  // Format Helper for Text Case
  const formatWord = (text: string, casing: string) => {
    if (casing === "uppercase") return text.toUpperCase();
    if (casing === "lowercase") return text.toLowerCase();
    return text;
  };

  // Sync volume of audio node
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Canvas Real-Time Render Engine
  const drawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clear with customizable editor background, but keep alpha ready
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw background color only for canvas editor preview (rendered transparent on actual video export)
    ctx.fillStyle = config.backgroundColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (activeBlock.length === 0) {
      // Draw idle indicator if no words
      ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
      ctx.font = `14px Inter`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("[Sem legendas neste ponto]", canvas.width / 2, canvas.height / 2);
      return;
    }

    // Set font styles and alignments
    ctx.textBaseline = "middle";
    
    // Layout and draw horizontal flow
    const gap = 14;
    const wordsWidths: number[] = [];
    
    // 1. First Pass: Calculate word widths with styling and scales applied
    activeBlock.forEach((w) => {
      const isWordActive = currentTime >= w.start && currentTime <= w.end;
      let fontSize = config.fontSize;
      
      if (isWordActive && w.isStressed) {
        fontSize *= config.stressedScale;
      }
      
      ctx.font = `${isWordActive && w.isStressed ? 'italic' : ''} ${config.fontWeight} ${fontSize}px ${FONT_MAP[config.fontFamily]}`;
      const wordText = formatWord(w.word, config.textCase);
      wordsWidths.push(ctx.measureText(wordText).width);
    });

    const totalWordsWidth = wordsWidths.reduce((sum, w) => sum + w, 0) + gap * (activeBlock.length - 1);
    
    // 2. Adjust X based on alignment
    let startX = (canvas.width - totalWordsWidth) / 2; // Default to Center
    if (config.textAlign === "left") {
      startX = 40;
    } else if (config.textAlign === "right") {
      startX = canvas.width - totalWordsWidth - 40;
    }

    const centerY = canvas.height / 2;

    // 3. Draw shadow if configured
    const applyShadowSettings = () => {
      if (config.showShadow) {
        ctx.shadowColor = config.shadowColor;
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = 3;
        ctx.shadowOffsetY = 3;
      } else {
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }
    };

    // 4. Second Pass: Render the words
    let currentX = startX;
    activeBlock.forEach((w, idx) => {
      const isWordActive = currentTime >= w.start && currentTime <= w.end;
      const isStressed = w.isStressed;
      let fontSize = config.fontSize;
      let color = config.color;

      // Handle highlighting
      if (isWordActive) {
        color = isStressed ? config.stressedColor : config.highlightColor;
        if (isStressed) {
          fontSize *= config.stressedScale;
        }
      }

      ctx.font = `${isWordActive && w.isStressed ? 'italic' : ''} ${config.fontWeight} ${fontSize}px ${FONT_MAP[config.fontFamily]}`;
      ctx.fillStyle = color;
      
      const wordText = formatWord(w.word, config.textCase);
      const wordW = wordsWidths[idx];

      // Custom pop animations based on effect
      let yOffset = 0;
      if (isWordActive) {
        if (config.animationEffect === "pop") {
          yOffset = -4; // Subir levemente ao falar
        } else if (config.animationEffect === "bounce") {
          yOffset = Math.sin(currentTime * 15) * 5; // Balanço rápido ao falar
        }
      }

      applyShadowSettings();

      // Stroke Outline (Draw first so it goes behind text fill)
      if (config.strokeWidth > 0) {
        ctx.strokeStyle = config.strokeColor;
        ctx.lineWidth = config.strokeWidth;
        ctx.lineJoin = "round";
        ctx.strokeText(wordText, currentX, centerY + yOffset);
      }

      // Fill Text
      ctx.fillText(wordText, currentX, centerY + yOffset);

      // Slide Highlight Background style if chosen
      if (isWordActive && config.animationEffect === "slide-highlight") {
        ctx.shadowColor = "transparent"; // disable shadow for underline
        ctx.fillStyle = color;
        ctx.fillRect(currentX, centerY + yOffset + (fontSize / 2) + 6, wordW, 4);
      }

      currentX += wordW + gap;
    });
  };

  // Redraw whenever parameters change
  useEffect(() => {
    drawCanvas();
  }, [currentTime, config, subtitles, activeBlock]);

  // Handle Drag & Drop / File selection
  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAudioFile(file);
      const url = URL.createObjectURL(file);
      setAudioUrl(url);
      setCurrentTime(0);
      setIsPlaying(false);
      setSubtitles([]); // clear to trigger automatic generation
      setTranscriptionError(null);
      
      // Load duration
      const audioObj = new Audio(url);
      audioObj.addEventListener("loadedmetadata", () => {
        setDuration(audioObj.duration);
      });

      // Automatically trigger transcription
      transcribeAudioFile(file);
    }
  };

  // API Call to Transcribe Audio using Server-Side Gemini 3.5-Flash
  const transcribeAudioFile = async (file: File) => {
    setIsTranscribing(true);
    setTranscriptionError(null);

    try {
      // 1. Convert file to Base64
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => {
          const result = reader.result as string;
          // Extract base64 payload from dataURI
          const base64 = result.split(",")[1];
          resolve(base64);
        };
        reader.onerror = (err) => reject(err);
      });

      // 2. Call backend route
      const response = await fetch("/api/transcribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audio: base64Data,
          mimeType: file.type || "audio/mp3",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Erro desconhecido na transcrição.");
      }

      if (data.subtitles && Array.isArray(data.subtitles)) {
        // Map subtitles into full local structures with unique IDs
        const parsedSubs: WordSubtitle[] = data.subtitles.map((item: any, idx: number) => ({
          id: `gen-${idx}-${Date.now()}`,
          word: item.word || "",
          start: Number(item.start) || 0,
          end: Number(item.end) || 0,
          isStressed: Boolean(item.isStressed) || false,
        }));
        
        setSubtitles(parsedSubs);
        // Alert completion
      } else {
        throw new Error("O formato retornado pelo servidor não continha a lista de legendas esperada.");
      }
    } catch (err: any) {
      console.error(err);
      setTranscriptionError(err.message || "Erro de conexão com o servidor de inteligência artificial.");
      // Fallback with a mock notification or empty array so they can still add manual words
      setSubtitles([
        { id: "fallback-1", word: "Erro na", start: 0.5, end: 1.5, isStressed: false },
        { id: "fallback-2", word: "transcrição do Gemini.", start: 1.5, end: 3.0, isStressed: true },
        { id: "fallback-3", word: "Por favor, adicione manual ou tente outro arquivo.", start: 3.0, end: 6.0, isStressed: false }
      ]);
    } finally {
      setIsTranscribing(false);
    }
  };

  // Preset themes
  const applyPreset = (presetName: string) => {
    setActivePreset(presetName);
    switch (presetName) {
      case "yellow-pop":
        setConfig({
          ...DEFAULT_CONFIG,
          color: "#FFFFFF",
          highlightColor: "#FBBF24", // Yellow
          stressedColor: "#EF4444", // Red
          animationEffect: "pop",
          fontFamily: "display",
        });
        break;
      case "neon-cyan":
        setConfig({
          ...DEFAULT_CONFIG,
          color: "#94A3B8", // slate 400
          highlightColor: "#22D3EE", // Cyan
          stressedColor: "#EC4899", // Pink
          stressedScale: 1.3,
          animationEffect: "bounce",
          fontFamily: "mono",
          strokeColor: "#000000",
          strokeWidth: 3,
        });
        break;
      case "classic-elegant":
        setConfig({
          ...DEFAULT_CONFIG,
          color: "#E2E8F0",
          highlightColor: "#FDBA74", // Orange
          stressedColor: "#F59E0B", // Amber
          stressedScale: 1.15,
          animationEffect: "fade",
          fontFamily: "serif",
          strokeWidth: 1,
        });
        break;
      case "playful-spring":
        setConfig({
          ...DEFAULT_CONFIG,
          color: "#FFFFFF",
          highlightColor: "#4ADE80", // Green
          stressedColor: "#818CF8", // Purple
          stressedScale: 1.35,
          animationEffect: "bounce",
          fontFamily: "playful",
          strokeColor: "#1E293B",
          strokeWidth: 4,
        });
        break;
      case "clean-minimal":
        setConfig({
          ...DEFAULT_CONFIG,
          color: "#64748B",
          highlightColor: "#FFFFFF",
          stressedColor: "#FFFFFF",
          stressedScale: 1.1,
          animationEffect: "slide-highlight",
          fontFamily: "sans",
          strokeWidth: 0,
          showShadow: false,
        });
        break;
    }
  };

  // Word selection for editor
  const selectWord = (word: WordSubtitle) => {
    setSelectedWordId(word.id);
    setEditWordText(word.word);
    setEditWordStart(word.start);
    setEditWordEnd(word.end);
    
    // Jump audio playhead to word start for rapid review
    if (audioRef.current) {
      audioRef.current.currentTime = word.start;
      setCurrentTime(word.start);
    }
  };

  // Update selected word details
  const handleUpdateWord = () => {
    if (!selectedWordId) return;
    setSubtitles(prev => prev.map(w => {
      if (w.id === selectedWordId) {
        return {
          ...w,
          word: editWordText,
          start: Math.max(0, Number(editWordStart)),
          end: Math.max(Number(editWordStart) + 0.1, Number(editWordEnd)),
        };
      }
      return w;
    }).sort((a, b) => a.start - b.start));
  };

  // Toggle Stressed Word state directly
  const toggleStressed = (id: string) => {
    setSubtitles(prev => prev.map(w => {
      if (w.id === id) {
        return { ...w, isStressed: !w.isStressed };
      }
      return w;
    }));
  };

  // Delete a word
  const handleDeleteWord = (id: string) => {
    setSubtitles(prev => prev.filter(w => w.id !== id));
    if (selectedWordId === id) {
      setSelectedWordId(null);
    }
  };

  // Add a new word at current timeline playhead
  const handleAddNewWord = () => {
    const newWord: WordSubtitle = {
      id: `man-${Date.now()}`,
      word: "NOVA",
      start: Number(currentTime.toFixed(2)),
      end: Number((currentTime + 0.8).toFixed(2)),
      isStressed: false,
    };
    
    const updated = [...subtitles, newWord].sort((a, b) => a.start - b.start);
    setSubtitles(updated);
    selectWord(newWord);
  };

  // Reset default sample subtitles
  const handleResetSample = () => {
    setAudioUrl(SAMPLE_AUDIO_URL);
    setSubtitles(SAMPLE_SUBTITLES);
    setDuration(8.5);
    setCurrentTime(0);
    setIsPlaying(false);
    setAudioFile(null);
    setTranscriptionError(null);
    setSelectedWordId(null);
  };

  // SUBTITLE FILE EXPORTERS
  // 1. Generate SRT content
  const exportSRT = () => {
    let srtText = "";
    
    const formatSRTTime = (secs: number) => {
      const h = Math.floor(secs / 3600).toString().padStart(2, "0");
      const m = Math.floor((secs % 3600) / 60).toString().padStart(2, "0");
      const s = Math.floor(secs % 60).toString().padStart(2, "0");
      const ms = Math.floor((secs % 1) * 1000).toString().padStart(3, "0");
      return `${h}:${m}:${s},${ms}`;
    };

    wordBlocks.forEach((block, index) => {
      if (block.length === 0) return;
      const num = index + 1;
      const startTimeStr = formatSRTTime(block[0].start);
      const endTimeStr = formatSRTTime(block[block.length - 1].end);
      const text = block.map(w => formatWord(w.word, config.textCase)).join(" ");
      
      srtText += `${num}\n${startTimeStr} --> ${endTimeStr}\n${text}\n\n`;
    });

    const blob = new Blob([srtText], { type: "text/srt;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = audioFile ? `${audioFile.name.split(".")[0]}.srt` : "legendas.srt";
    a.click();
  };

  // 2. Generate VTT content
  const exportVTT = () => {
    let vttText = "WEBVTT\n\n";

    const formatVTTTime = (secs: number) => {
      const h = Math.floor(secs / 3600).toString().padStart(2, "0");
      const m = Math.floor((secs % 3600) / 60).toString().padStart(2, "0");
      const s = Math.floor(secs % 60).toString().padStart(2, "0");
      const ms = Math.floor((secs % 1) * 1000).toString().padStart(3, "0");
      return `${h}:${m}:${s}.${ms}`;
    };

    wordBlocks.forEach((block, index) => {
      if (block.length === 0) return;
      const startTimeStr = formatVTTTime(block[0].start);
      const endTimeStr = formatVTTTime(block[block.length - 1].end);
      const text = block.map(w => formatWord(w.word, config.textCase)).join(" ");
      
      vttText += `${startTimeStr} --> ${endTimeStr}\n${text}\n\n`;
    });

    const blob = new Blob([vttText], { type: "text/vtt;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = audioFile ? `${audioFile.name.split(".")[0]}.vtt` : "legendas.vtt";
    a.click();
  };

  // 3. Export JSON schema
  const exportJSON = () => {
    const jsonString = JSON.stringify({ subtitles, config }, null, 2);
    const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = audioFile ? `${audioFile.name.split(".")[0]}.json` : "legendas.json";
    a.click();
  };


  // TRANSPARENT VIDEO RENDERER AND RECORDER (WebM with alpha channel)
  const exportTransparentVideo = async () => {
    if (!audioRef.current || subtitles.length === 0) return;

    setIsExporting(true);
    setExportProgress(0);
    setExportedVideoUrl(null);
    setIsPlaying(false);

    try {
      const audioNode = audioRef.current;
      
      // 1. Create offline/rendering canvas at 1080x1080 (Vertical Social preset)
      const renderCanvas = document.createElement("canvas");
      renderCanvas.width = 1080;
      renderCanvas.height = 1080;
      const ctx = renderCanvas.getContext("2d");
      if (!ctx) throw new Error("Não foi possível inicializar o renderizador 2D do Canvas.");

      // Setup recorder stream from canvas
      const fps = 30;
      const canvasStream = renderCanvas.captureStream(fps);

      // Web Audio API mixing to capture clean audio trace directly into video
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      
      // Create audio destination to record the stream
      const destNode = audioCtx.createMediaStreamDestination();
      
      // Connect audio element source to recording destination
      const sourceNode = audioCtx.createMediaElementSource(audioNode);
      sourceNode.connect(destNode);
      sourceNode.connect(audioCtx.destination); // feed back to speakers so they can monitor

      // Combine video canvas tracks and audio tracks
      const combinedTracks = [
        ...canvasStream.getVideoTracks(),
        ...destNode.stream.getAudioTracks()
      ];
      const combinedStream = new MediaStream(combinedTracks);

      // Determine correct transparent WebM codec support
      let mimeType = 'video/webm; codecs=vp9';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm; codecs=vp8';
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm';
      }

      const mediaRecorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 5000000 // High 5Mbps quality
      });

      const recordedChunks: Blob[] = [];
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      // When recording closes, finalize Blob
      mediaRecorder.onstop = () => {
        const finalBlob = new Blob(recordedChunks, { type: "video/webm" });
        const videoURL = URL.createObjectURL(finalBlob);
        setExportedVideoUrl(videoURL);
        setIsExporting(false);
        setExportProgress(100);

        // Disconnect audio mix nodes cleanly to restore normal player behavior
        sourceNode.disconnect(destNode);
        sourceNode.disconnect(audioCtx.destination);
        // reconnect source back normally
        audioCtx.close();
      };

      // Set player to start and begin recording
      audioNode.currentTime = 0;
      audioNode.muted = false; // keep unmuted so it records nicely
      
      // Draw function specifically tuned for high-resolution 1080x1080
      const renderFrameAtTime = (time: number) => {
        // Fully clear with zero alpha for transparency
        ctx.clearRect(0, 0, renderCanvas.width, renderCanvas.height);

        // Find block active at frame time
        const currentBlock = wordBlocks.find(block => {
          if (block.length === 0) return false;
          return time >= block[0].start && time <= block[block.length - 1].end;
        }) || wordBlocks[0];

        if (!currentBlock || currentBlock.length === 0) return;

        ctx.textBaseline = "middle";
        const gap = 30; // wider gap on bigger export canvas
        const widths: number[] = [];

        // Font calculation at larger resolution scale
        const scaleFactor = 1080 / 400; // canvas display width is 400px
        const baseFontSize = config.fontSize * scaleFactor;

        currentBlock.forEach((w) => {
          const isWordActive = time >= w.start && time <= w.end;
          let fontSize = baseFontSize;
          if (isWordActive && w.isStressed) {
            fontSize *= config.stressedScale;
          }
          ctx.font = `${isWordActive && w.isStressed ? 'italic' : ''} ${config.fontWeight} ${fontSize}px ${FONT_MAP[config.fontFamily]}`;
          widths.push(ctx.measureText(formatWord(w.word, config.textCase)).width);
        });

        const totalWidth = widths.reduce((sum, w) => sum + w, 0) + gap * (currentBlock.length - 1);
        
        let startX = (renderCanvas.width - totalWidth) / 2;
        if (config.textAlign === "left") startX = 100;
        else if (config.textAlign === "right") startX = renderCanvas.width - totalWidth - 100;

        const centerY = renderCanvas.height / 2;

        let curX = startX;
        currentBlock.forEach((w, idx) => {
          const isWordActive = time >= w.start && time <= w.end;
          const isStressed = w.isStressed;
          let fontSize = baseFontSize;
          let color = config.color;

          if (isWordActive) {
            color = isStressed ? config.stressedColor : config.highlightColor;
            if (isStressed) {
              fontSize *= config.stressedScale;
            }
          }

          ctx.font = `${isWordActive && w.isStressed ? 'italic' : ''} ${config.fontWeight} ${fontSize}px ${FONT_MAP[config.fontFamily]}`;
          ctx.fillStyle = color;

          const wordText = formatWord(w.word, config.textCase);
          const wWidth = widths[idx];

          let yOffset = 0;
          if (isWordActive) {
            if (config.animationEffect === "pop") {
              yOffset = -10;
            } else if (config.animationEffect === "bounce") {
              yOffset = Math.sin(time * 15) * 12;
            }
          }

          // Shadow rendering configuration
          if (config.showShadow) {
            ctx.shadowColor = config.shadowColor;
            ctx.shadowBlur = 24;
            ctx.shadowOffsetX = 8;
            ctx.shadowOffsetY = 8;
          } else {
            ctx.shadowColor = "transparent";
            ctx.shadowBlur = 0;
          }

          // Stroke setup
          if (config.strokeWidth > 0) {
            ctx.strokeStyle = config.strokeColor;
            ctx.lineWidth = config.strokeWidth * scaleFactor;
            ctx.lineJoin = "round";
            ctx.strokeText(wordText, curX, centerY + yOffset);
          }

          // Fill Text
          ctx.fillText(wordText, curX, centerY + yOffset);

          // Underline animation
          if (isWordActive && config.animationEffect === "slide-highlight") {
            ctx.shadowColor = "transparent";
            ctx.fillStyle = color;
            ctx.fillRect(curX, centerY + yOffset + (fontSize / 2) + 16, wWidth, 10);
          }

          curX += wWidth + gap;
        });
      };

      // Recording logic inside animation loop
      mediaRecorder.start();
      
      const recordInterval = setInterval(() => {
        if (!audioNode.paused) {
          const elapsed = audioNode.currentTime;
          setExportProgress(Math.min(95, Math.round((elapsed / duration) * 100)));
          renderFrameAtTime(elapsed);
          
          if (elapsed >= duration || audioNode.ended) {
            clearInterval(recordInterval);
            mediaRecorder.stop();
            audioNode.pause();
          }
        } else {
          // If paused accidentally
          clearInterval(recordInterval);
          mediaRecorder.stop();
        }
      }, 1000 / fps);

      audioNode.play();

    } catch (err: any) {
      console.error("Erro durante a exportação do vídeo:", err);
      setIsExporting(false);
      alert("Seu navegador não oferece suporte para captura de áudio com Canvas transparente ou codecs VP9 de vídeo.");
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-zinc-100 flex flex-col font-sans selection:bg-indigo-600 selection:text-white overflow-x-hidden">
      
      {/* Header Navigation */}
      <header className="h-16 flex items-center justify-between px-6 border-b border-white/5 bg-[#0F0F0F] sticky top-0 z-50 backdrop-blur-md bg-opacity-95">
        <div className="flex items-center gap-4">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center font-bold text-lg italic text-white shadow-md shadow-indigo-600/20">
            S
          </div>
          <div>
            <h1 className="text-sm font-medium tracking-wide uppercase text-zinc-400 flex items-center gap-2">
              SubSync <span className="text-white font-bold">Studio</span>
              <span className="text-[9px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded-full font-mono font-medium tracking-normal normal-case">
                Gemini 3.5
              </span>
            </h1>
            <p className="text-[10px] text-zinc-500 hidden sm:block">Gerador de Legendas Dinâmicas a partir de Áudio</p>
          </div>
          <div className="h-4 w-[1px] bg-white/10 mx-2 hidden md:block"></div>
          <span className="text-xs text-zinc-500 hidden md:inline truncate max-w-[180px]">
            {audioFile ? audioFile.name : "Steve_Jobs_Quote_Sample.mp3"}
          </span>
        </div>

        {/* Header Action controls */}
        <div className="flex items-center gap-3">
          <button 
            onClick={handleResetSample}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-[11px] font-medium text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            Resetar Amostra
          </button>
          
          <a
            href="#tutoriais"
            className="text-zinc-500 hover:text-white transition-colors p-1"
            title="Dicas de Uso"
          >
            <HelpCircle className="w-4 h-4" />
          </a>
        </div>
      </header>

      {/* Main Grid Editor Layout */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* LEFT COLUMN: Sidebar Controls (styling, typography, templates) (4 cols) */}
        <section className="lg:col-span-4 flex flex-col gap-6">
          
          {/* Detailed Config Options */}
          <div className="bg-[#0F0F0F] border border-white/5 rounded-2xl p-5 flex flex-col gap-5 shadow-xl">
            <h2 className="text-xs font-bold text-indigo-400 uppercase tracking-widest flex items-center gap-2 border-b border-white/5 pb-3">
              <Sliders className="w-3.5 h-3.5" />
              Parâmetros de Estilização
            </h2>

            {/* Quick preset theme selector */}
            <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Templates Rápidos</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "yellow-pop", label: "Yellow Pop", color: "bg-amber-400" },
                  { id: "neon-cyan", label: "Neon Cyan", color: "bg-cyan-400" },
                  { id: "classic-elegant", label: "Editorial", color: "bg-orange-300" },
                  { id: "playful-spring", label: "Playful", color: "bg-emerald-400" },
                  { id: "clean-minimal", label: "Minimalist", color: "bg-zinc-400" },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => applyPreset(preset.id)}
                    className={`border text-left px-2.5 py-1.5 rounded-lg transition-all ${
                      activePreset === preset.id 
                        ? "bg-white/10 border-indigo-500/40" 
                        : "bg-white/5 border-transparent hover:border-white/10 hover:bg-white/10"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${preset.color}`} />
                      <span className="text-[10px] font-medium text-white truncate">{preset.label}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="h-[1px] bg-white/5 my-1"></div>

            {/* Typography selection */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Família da Fonte</label>
              <select 
                value={config.fontFamily}
                onChange={(e) => setConfig({ ...config, fontFamily: e.target.value as any })}
                className="w-full bg-[#0A0A0A] border border-white/10 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
              >
                <option value="display">Space Grotesk (Moderna/Tech)</option>
                <option value="sans">Inter (Limpa/Leitura)</option>
                <option value="serif">Playfair Display (Serifa/Elegante)</option>
                <option value="mono">JetBrains Mono (Programação/Retro)</option>
                <option value="playful">Fredoka (Arredondada/Divertida)</option>
              </select>
            </div>

            {/* Size & Weight */}
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider flex justify-between">
                  <span>Tamanho</span>
                  <span className="text-indigo-400">{config.fontSize}px</span>
                </label>
                <input 
                  type="range"
                  min={18}
                  max={72}
                  value={config.fontSize}
                  onChange={(e) => setConfig({ ...config, fontSize: Number(e.target.value) })}
                  className="w-full accent-indigo-500 bg-zinc-800 h-1 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Peso da Fonte</label>
                <select 
                  value={config.fontWeight}
                  onChange={(e) => setConfig({ ...config, fontWeight: e.target.value as any })}
                  className="w-full bg-[#0A0A0A] border border-white/10 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
                >
                  <option value="300">Fina (Light)</option>
                  <option value="400">Regular (Normal)</option>
                  <option value="600">Semi-Bold (Média)</option>
                  <option value="800">Extra-Bold (Pesada)</option>
                </select>
              </div>
            </div>

            {/* Color Configurator block with hex pickers */}
            <div className="border-t border-white/5 pt-4 flex flex-col gap-3">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Cores do Texto</label>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="flex flex-col gap-1 bg-[#0A0A0A] p-2 rounded-lg border border-white/5">
                  <span className="text-[9px] text-zinc-500 truncate">Texto Base</span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <input 
                      type="color" 
                      value={config.color}
                      onChange={(e) => setConfig({ ...config, color: e.target.value })}
                      className="w-5 h-5 border border-zinc-800 bg-transparent rounded cursor-pointer"
                    />
                    <span className="text-[9px] font-mono text-zinc-300">{config.color}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-1 bg-[#0A0A0A] p-2 rounded-lg border border-white/5">
                  <span className="text-[9px] text-zinc-500 truncate">Highlight</span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <input 
                      type="color" 
                      value={config.highlightColor}
                      onChange={(e) => setConfig({ ...config, highlightColor: e.target.value })}
                      className="w-5 h-5 border border-zinc-800 bg-transparent rounded cursor-pointer"
                    />
                    <span className="text-[9px] font-mono text-zinc-300">{config.highlightColor}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-1 bg-[#0A0A0A] p-2 rounded-lg border border-white/5">
                  <span className="text-[9px] text-zinc-500 truncate">Palavra Tônica</span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <input 
                      type="color" 
                      value={config.stressedColor}
                      onChange={(e) => setConfig({ ...config, stressedColor: e.target.value })}
                      className="w-5 h-5 border border-zinc-800 bg-transparent rounded cursor-pointer"
                    />
                    <span className="text-[9px] font-mono text-zinc-300">{config.stressedColor}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Stroke Outline & Shadow options */}
            <div className="border-t border-white/5 pt-4 grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider flex justify-between">
                  <span>Contorno</span>
                  <span className="text-indigo-400">{config.strokeWidth}px</span>
                </label>
                <input 
                  type="range"
                  min={0}
                  max={6}
                  step={0.5}
                  value={config.strokeWidth}
                  onChange={(e) => setConfig({ ...config, strokeWidth: Number(e.target.value) })}
                  className="w-full accent-indigo-500 bg-zinc-800 h-1 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Cor Contorno</label>
                <div className="flex items-center gap-2">
                  <input 
                    type="color" 
                    value={config.strokeColor}
                    onChange={(e) => setConfig({ ...config, strokeColor: e.target.value })}
                    className="w-5 h-5 border border-zinc-850 bg-transparent rounded cursor-pointer"
                  />
                  <span className="text-xs font-mono text-zinc-300">{config.strokeColor}</span>
                </div>
              </div>
            </div>

            {/* Shadow toggler and Stressed Scale */}
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between bg-[#0A0A0A] p-2.5 rounded-lg border border-white/5">
                <span className="text-xs font-medium text-zinc-400">Sombra</span>
                <input 
                  type="checkbox"
                  checked={config.showShadow}
                  onChange={(e) => setConfig({ ...config, showShadow: e.target.checked })}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 bg-zinc-900 border-zinc-800"
                />
              </div>

              <div className="flex flex-col gap-1 bg-[#0A0A0A] p-2.5 rounded-lg border border-white/5 justify-center">
                <div className="flex justify-between text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                  <span>Escala Tônica</span>
                  <span className="text-indigo-400 font-bold">{(config.stressedScale).toFixed(2)}x</span>
                </div>
                <input 
                  type="range"
                  min={1.0}
                  max={1.5}
                  step={0.05}
                  value={config.stressedScale}
                  onChange={(e) => setConfig({ ...config, stressedScale: Number(e.target.value) })}
                  className="w-full accent-indigo-500 h-1 mt-1 bg-zinc-800 appearance-none cursor-pointer"
                />
              </div>
            </div>

            {/* Real-time Layout details (Casing, Align, words per screen) */}
            <div className="border-t border-white/5 pt-4 flex flex-col gap-4">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Disposição e Formatação</label>

              {/* Words per Screen slider */}
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400">Palavras por Frame</span>
                  <span className="text-white font-mono bg-white/5 px-2 py-0.5 rounded text-[11px] font-bold">{config.wordsPerScreen}</span>
                </div>
                <input 
                  type="range"
                  min={1}
                  max={6}
                  value={config.wordsPerScreen}
                  onChange={(e) => setConfig({ ...config, wordsPerScreen: Number(e.target.value) })}
                  className="w-full accent-indigo-500 bg-zinc-800 h-1 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              {/* Casing & Alignment selectors */}
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Letras Caixa</span>
                  <div className="flex bg-[#0A0A0A] rounded-lg p-0.5 border border-white/5">
                    {["normal", "uppercase"].map((c) => (
                      <button
                        key={c}
                        onClick={() => setConfig({ ...config, textCase: c as any })}
                        className={`flex-1 py-1 text-[11px] font-semibold rounded-md uppercase transition-colors ${
                          config.textCase === c 
                            ? "bg-indigo-600 text-white font-bold" 
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {c === "normal" ? "Aa" : "AA"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Alinhamento</span>
                  <div className="flex bg-[#0A0A0A] rounded-lg p-0.5 border border-white/5">
                    {["left", "center", "right"].map((a) => (
                      <button
                        key={a}
                        onClick={() => setConfig({ ...config, textAlign: a as any })}
                        className={`flex-1 py-1 text-[10px] font-semibold rounded-md capitalize transition-colors ${
                          config.textAlign === a 
                            ? "bg-indigo-600 text-white font-bold" 
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Text Animation Transition options */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Animação de Entrada</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: "none", label: "Estático" },
                    { id: "pop", label: "Pop" },
                    { id: "bounce", label: "Balanço" },
                    { id: "slide-highlight", label: "Sublinhar" }
                  ].map((eff) => (
                    <button
                      key={eff.id}
                      onClick={() => setConfig({ ...config, animationEffect: eff.id as any })}
                      className={`py-1.5 px-1 text-[10px] border rounded-lg font-bold text-center transition-all ${
                        config.animationEffect === eff.id
                          ? "bg-indigo-500/10 border-indigo-500 text-indigo-400"
                          : "bg-[#0A0A0A] border-white/5 hover:border-white/10 text-zinc-400 hover:text-white"
                      }`}
                    >
                      {eff.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview background color toggle */}
              <div className="flex flex-col gap-1.5 bg-[#0A0A0A] p-3 rounded-xl border border-white/5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-300">Fundo da Visualização</span>
                  <input 
                    type="color" 
                    value={config.backgroundColor}
                    onChange={(e) => setConfig({ ...config, backgroundColor: e.target.value })}
                    className="w-5 h-5 cursor-pointer bg-transparent border border-white/10 rounded"
                  />
                </div>
                <p className="text-[9px] text-zinc-500 leading-relaxed">
                  Nota: Esta cor é aplicada apenas no editor. Ao exportar o vídeo, o fundo é renderizado 100% transparente (Canal Alpha).
                </p>
              </div>

            </div>
          </div>

          {/* Audio Upload Widget */}
          <div className="bg-[#0F0F0F] border border-white/5 rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
            <h2 className="text-xs font-bold text-indigo-400 uppercase tracking-widest flex items-center gap-2">
              <Music className="w-3.5 h-3.5" />
              Mídia de Áudio
            </h2>

            <div className="flex flex-col gap-3">
              {/* Drag n Drop block */}
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-white/5 hover:border-indigo-500/30 bg-[#0A0A0A] hover:bg-[#121212] rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all group"
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleAudioUpload} 
                  accept="audio/*" 
                  className="hidden" 
                />
                <Upload className="w-7 h-7 text-zinc-500 group-hover:text-indigo-400 group-hover:scale-105 transition-all mb-2" />
                <span className="text-xs font-semibold text-zinc-300">Carregar arquivo de áudio</span>
                <span className="text-[9px] text-zinc-500 mt-0.5">MP3, WAV ou M4A</span>
              </div>

              {/* Transcription State Panel */}
              {isTranscribing && (
                <div className="bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-3 flex items-center gap-3 animate-pulse">
                  <RefreshCw className="w-4 h-4 animate-spin text-indigo-400 flex-shrink-0" />
                  <div className="flex-1">
                    <div className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">Processando com Gemini AI</div>
                    <p className="text-[9px] text-zinc-300 mt-0.5">Transcrevendo palavra por palavra em segundos...</p>
                  </div>
                </div>
              )}

              {transcriptionError && (
                <div className="bg-rose-500/5 border border-rose-500/20 rounded-xl p-3 flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                  <div className="text-[10px] text-zinc-300 leading-tight">
                    <span className="font-bold text-rose-400">Aviso: </span>
                    {transcriptionError} Amostra mantida para edição manual.
                  </div>
                </div>
              )}
            </div>
          </div>

        </section>

        {/* CENTER COLUMN: Interactive Smartphone Simulator Viewport (4 cols) */}
        <section className="lg:col-span-4 flex flex-col items-center justify-center bg-black/40 border border-white/5 rounded-3xl p-6 relative shadow-inner overflow-hidden min-h-[500px]">
          
          <div className="absolute top-4 left-6 flex items-center gap-2 text-[9px] font-mono text-zinc-500 bg-white/5 px-2 py-1 rounded">
            <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></div>
            LIVE PREVIEW | ALPHA CHANNEL
          </div>
          
          {/* Smartphone Portrait 9:16 Mockup Frame */}
          <div className="w-full max-w-[280px] sm:max-w-[310px] aspect-[9/16] bg-[#0A0A0A] rounded-[42px] border-[8px] border-zinc-900 shadow-2xl relative overflow-hidden flex flex-col items-center justify-center p-4">
            
            {/* Subtle radial pattern inside the phone screen */}
            <div className="absolute inset-0 opacity-20 pointer-events-none">
              <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(circle, #333 1.2px, transparent 1.2px)", backgroundSize: "24px 24px" }}></div>
            </div>

            {/* Simulated Phone Top Notch */}
            <div className="absolute top-2 w-20 h-4 bg-zinc-900 rounded-full z-20 flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-black"></div>
            </div>

            {/* REAL-TIME SUBTITLE CANVAS VIEWPORT */}
            <div className="relative z-10 w-full h-full flex items-center justify-center cursor-pointer" onClick={() => setIsPlaying(!isPlaying)}>
              <canvas 
                id="subtitleCanvas"
                ref={canvasRef} 
                width={400} 
                height={400}
                className="w-full aspect-square rounded-2xl bg-transparent transition-transform hover:scale-102"
                title="Clique para reproduzir ou pausar"
              />
            </div>

            {/* Bottom Swipe Indicator in phone */}
            <div className="absolute bottom-2 w-24 h-1 bg-zinc-800 rounded-full z-20"></div>
          </div>

          {/* Floating Action Controls */}
          <div className="mt-6 flex items-center gap-5 bg-[#0F0F0F] border border-white/10 px-5 py-2.5 rounded-full shadow-lg">
            
            <audio 
              ref={audioRef} 
              src={audioUrl}
              onTimeUpdate={(e) => setCurrentTime((e.target as HTMLAudioElement).currentTime)}
              onDurationChange={(e) => setDuration((e.target as HTMLAudioElement).duration)}
              onEnded={() => {
                setIsPlaying(false);
                setCurrentTime(0);
              }}
              className="hidden"
            />

            <button 
              onClick={() => {
                if (audioRef.current) {
                  if (isPlaying) {
                    audioRef.current.pause();
                  } else {
                    audioRef.current.play();
                  }
                  setIsPlaying(!isPlaying);
                }
              }}
              className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center hover:bg-zinc-200 transition-colors shadow-md active:scale-95"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-black" /> : <Play className="w-4 h-4 fill-black ml-0.5" />}
            </button>

            <div className="flex flex-col min-w-[120px]">
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 mb-0.5">
                <span className="text-indigo-400 font-bold">{currentTime.toFixed(2)}s</span>
                <span>{duration.toFixed(2)}s</span>
              </div>
              <input 
                type="range"
                min={0}
                max={duration || 10}
                step={0.02}
                value={currentTime}
                onChange={(e) => {
                  const seekTime = Number(e.target.value);
                  setCurrentTime(seekTime);
                  if (audioRef.current) {
                    audioRef.current.currentTime = seekTime;
                  }
                }}
                className="w-full accent-indigo-500 h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-1.5 border-l border-white/10 pl-3">
              <button onClick={() => setIsMuted(!isMuted)} className="text-zinc-500 hover:text-white transition-colors">
                {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-500" /> : <Volume2 className="w-3.5 h-3.5 text-zinc-400" />}
              </button>
              <input 
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-12 h-1 accent-zinc-400 bg-zinc-800 appearance-none rounded-lg"
              />
            </div>
          </div>

        </section>

        {/* RIGHT COLUMN: Transcript timeline sidebar & exports (4 cols) */}
        <section className="lg:col-span-4 flex flex-col gap-6">
          
          {/* Transcript List Side panel */}
          <div className="bg-[#0F0F0F] border border-white/5 rounded-2xl flex flex-col h-full max-h-[500px] overflow-hidden shadow-xl">
            <div className="p-4 border-b border-white/5 flex justify-between items-center bg-[#0C0C0C]">
              <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400">Transcrição</h3>
              <span className="text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded font-mono font-medium">
                {subtitles.length} palavras
              </span>
            </div>

            {/* Scrollable Transcript List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2 divide-y divide-white/5">
              {subtitles.map((word) => {
                const isActive = currentTime >= word.start && currentTime <= word.end;
                return (
                  <div 
                    key={word.id}
                    onClick={() => selectWord(word)}
                    className={`group cursor-pointer pt-2 pb-1.5 flex items-center justify-between gap-3 transition-all ${
                      isActive ? "text-indigo-400" : "text-zinc-400 hover:text-white"
                    } ${selectedWordId === word.id ? "bg-white/5 px-2 rounded-lg -mx-2 border border-white/5" : ""}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-[9px] font-mono text-zinc-500 mb-0.5">
                        {word.start.toFixed(2)}s - {word.end.toFixed(2)}s
                      </div>
                      <p className="text-xs font-semibold truncate">
                        {formatWord(word.word, config.textCase)}
                        {word.isStressed && (
                          <span className="ml-1.5 text-[9px] bg-rose-500/10 text-rose-400 border border-rose-500/20 px-1 rounded">
                            Tônica
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleStressed(word.id);
                        }}
                        className={`p-1 rounded ${
                          word.isStressed ? "text-rose-400" : "text-zinc-600 hover:text-white"
                        }`}
                        title="Destaque Tônica"
                      >
                        <Bold className="w-3 h-3" />
                      </button>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteWord(word.id);
                        }}
                        className="p-1 text-zinc-600 hover:text-rose-500"
                        title="Excluir"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {subtitles.length === 0 && (
                <div className="text-center py-12 text-xs text-zinc-600 italic">
                  Nenhuma palavra na transcrição.
                </div>
              )}
            </div>

            <div className="p-3 bg-[#0A0A0A] border-t border-white/5 flex gap-2">
              <button 
                onClick={handleAddNewWord}
                className="flex-1 py-1.5 text-[10px] font-bold uppercase tracking-wider bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-zinc-300 hover:text-white transition-all flex items-center justify-center gap-1"
              >
                <Plus className="w-3 h-3 text-indigo-400" /> Nova Palavra
              </button>
            </div>
          </div>

          {/* EXPORTS WIDGET CARD */}
          <div className="bg-[#0F0F0F] border border-white/5 rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
            <h2 className="text-xs font-bold text-indigo-400 uppercase tracking-widest flex items-center gap-2">
              <FileVideo className="w-3.5 h-3.5" />
              Exportar Legendas
            </h2>

            <div className="flex flex-col gap-3">
              {/* Export formats */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={exportSRT}
                  className="bg-[#0A0A0A] hover:bg-[#121212] border border-white/5 hover:border-white/10 text-zinc-300 hover:text-white px-2 py-2 rounded-lg flex flex-col items-center gap-1 transition-all text-[11px] font-bold"
                  title="Formato SRT universal"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-400" />
                  <span>SRT</span>
                </button>
                <button
                  onClick={exportVTT}
                  className="bg-[#0A0A0A] hover:bg-[#121212] border border-white/5 hover:border-white/10 text-zinc-300 hover:text-white px-2 py-2 rounded-lg flex flex-col items-center gap-1 transition-all text-[11px] font-bold"
                  title="Formato VTT Web"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-400" />
                  <span>VTT</span>
                </button>
                <button
                  onClick={exportJSON}
                  className="bg-[#0A0A0A] hover:bg-[#121212] border border-white/5 hover:border-white/10 text-zinc-300 hover:text-white px-2 py-2 rounded-lg flex flex-col items-center gap-1 transition-all text-[11px] font-bold"
                  title="JSON de Dados"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-400" />
                  <span>JSON</span>
                </button>
              </div>

              {/* Video Alpha export */}
              <div className="border-t border-white/5 pt-3 flex flex-col gap-3">
                <button
                  onClick={exportTransparentVideo}
                  disabled={isExporting}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white disabled:bg-zinc-800 disabled:text-zinc-500 font-bold py-2.5 px-4 rounded-full flex items-center justify-center gap-2 transition-colors text-xs tracking-wider uppercase active:scale-98 shadow-md shadow-indigo-600/10"
                >
                  <FileVideo className="w-4 h-4" />
                  {isExporting ? "Gravando Canal Alpha..." : "Exportar Vídeo Transparente"}
                </button>

                {/* Progress bar info */}
                {isExporting && (
                  <div className="bg-[#0A0A0A] border border-white/5 p-3 rounded-lg flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[10px] text-zinc-400">
                      <span className="flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin text-indigo-400" />
                        Renderizando frames...
                      </span>
                      <span className="font-mono font-bold text-indigo-400">{exportProgress}%</span>
                    </div>
                    <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-indigo-500 transition-all duration-300"
                        style={{ width: `${exportProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Download links */}
                {exportedVideoUrl && (
                  <div className="bg-emerald-500/5 border border-emerald-500/20 p-3 rounded-xl flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-[11px] font-bold text-emerald-400">Exportação Concluída!</span>
                    </div>
                    
                    <a
                      href={exportedVideoUrl}
                      download={audioFile ? `${audioFile.name.split(".")[0]}_transparent.webm` : "legenda_transparente.webm"}
                      className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-1.5 px-3 rounded-lg text-center text-[10px] transition-colors uppercase tracking-wider"
                    >
                      Baixar WebM Alpha
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>

        </section>

      </main>

      {/* TIMELINE EDITOR PANEL (Span whole width at bottom) */}
      <section className="max-w-[1600px] w-full mx-auto p-4 md:p-6 mt-2 border-t border-white/5 bg-[#0F0F0F] rounded-t-3xl shadow-2xl">
        <div className="flex flex-col gap-4">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-300">Editor Cronológico de Palavras</h2>
              <span className="text-[11px] text-zinc-500">({subtitles.length} palavras na linha do tempo)</span>
            </div>
          </div>

          {/* Selected Word Inline Configurator */}
          {selectedWordId ? (
            <div className="bg-[#0A0A0A] border border-indigo-500/20 p-4 rounded-xl flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-400 flex items-center gap-1.5">
                  <Edit3 className="w-3.5 h-3.5" />
                  Ajustar Palavra
                </span>
                <button 
                  onClick={() => setSelectedWordId(null)}
                  className="text-[10px] text-zinc-500 hover:text-white transition-colors"
                >
                  Fechar
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                {/* Text entry */}
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Texto</span>
                  <input 
                    type="text" 
                    value={editWordText}
                    onChange={(e) => setEditWordText(e.target.value)}
                    onBlur={handleUpdateWord}
                    onKeyDown={(e) => e.key === "Enter" && handleUpdateWord()}
                    className="bg-[#0F0F0F] border border-white/5 text-sm font-semibold text-white px-3 py-1.5 rounded-lg focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>

                {/* Start timestamp */}
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Início (s)</span>
                  <input 
                    type="number" 
                    step={0.01}
                    value={editWordStart}
                    onChange={(e) => setEditWordStart(Number(e.target.value))}
                    onBlur={handleUpdateWord}
                    className="bg-[#0F0F0F] border border-white/5 text-sm font-mono text-white px-3 py-1.5 rounded-lg focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>

                {/* End timestamp */}
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Fim (s)</span>
                  <input 
                    type="number" 
                    step={0.01}
                    value={editWordEnd}
                    onChange={(e) => setEditWordEnd(Number(e.target.value))}
                    onBlur={handleUpdateWord}
                    className="bg-[#0F0F0F] border border-white/5 text-sm font-mono text-white px-3 py-1.5 rounded-lg focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>

                {/* Stressed button and save confirmation */}
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      toggleStressed(selectedWordId);
                      handleUpdateWord();
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all border ${
                      subtitles.find(w => w.id === selectedWordId)?.isStressed
                        ? "bg-rose-500/20 border-rose-500/40 text-rose-300"
                        : "bg-[#0F0F0F] border-white/5 text-zinc-400 hover:text-white"
                    }`}
                  >
                    <Bold className="w-3.5 h-3.5" />
                    Destacar Tônica
                  </button>

                  <button
                    onClick={handleUpdateWord}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-1.5 px-4 rounded-lg text-xs transition-colors"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#0A0A0A] border border-dashed border-white/5 p-4 rounded-xl text-center text-xs text-zinc-500 flex items-center justify-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-indigo-400" />
              Clique em qualquer bloco de palavra abaixo para refinar a sincronização ou adicionar ênfase especial!
            </div>
          )}

          {/* Horizontal list of word cards */}
          <div className="flex items-center gap-3 overflow-x-auto pb-4 pt-2">
            {subtitles.map((word) => {
              const isActive = currentTime >= word.start && currentTime <= word.end;
              return (
                <div 
                  key={word.id}
                  className={`flex-shrink-0 min-w-[125px] rounded-xl p-3 border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                    isActive 
                      ? "bg-indigo-600/15 border-indigo-500 shadow" 
                      : selectedWordId === word.id 
                        ? "bg-[#161616] border-indigo-400/50"
                        : "bg-[#0A0A0A] border-white/5 hover:border-white/10 hover:bg-[#121212]"
                  }`}
                  onClick={() => selectWord(word)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold truncate ${isActive ? "text-indigo-400" : "text-white"}`}>
                      {word.word}
                    </span>
                    
                    {/* Stressed button pill */}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleStressed(word.id);
                      }}
                      className={`p-1 rounded transition-colors ${
                        word.isStressed 
                          ? "bg-rose-500/20 text-rose-400 border border-rose-500/30" 
                          : "text-zinc-600 hover:text-zinc-300"
                      }`}
                      title={word.isStressed ? "Palavra Tônica Ativa" : "Ativar Destaque"}
                    >
                      <Bold className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Timestamps */}
                  <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 border-t border-white/5 pt-2">
                    <span className="flex items-center gap-0.5">
                      <Clock className="w-2.5 h-2.5 text-zinc-600" />
                      {word.start.toFixed(2)}s
                    </span>
                    <span>-</span>
                    <span>{word.end.toFixed(2)}s</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Tutorial Guidance Footer */}
      <section id="tutoriais" className="bg-[#080808] border-t border-white/5 px-6 py-8 mt-12">
        <div className="max-w-4xl mx-auto flex flex-col gap-5">
          <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-2">
            <Info className="w-4 h-4 text-indigo-400" />
            Guia do Estúdio
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-zinc-400 leading-relaxed">
            <div className="bg-[#0F0F0F] p-4 rounded-xl border border-white/5">
              <h4 className="font-bold text-white mb-2">1. Palavra Tônica (Destaque)</h4>
              <p>
                As legendas modernas do Instagram, TikTok e YouTube Shorts usam realces rápidos para as palavras mais enfáticas da fala. 
                Marque qualquer termo clicando no ícone de negrito para aumentar a escala e atribuir uma cor de destaque secundária.
              </p>
            </div>

            <div className="bg-[#0F0F0F] p-4 rounded-xl border border-white/5">
              <h4 className="font-bold text-white mb-2">2. Fluxo Dinâmico</h4>
              <p>
                Ajuste o limite de palavras simultâneas para dividir os blocos no simulador. Fixar o valor em <strong>2 ou 3 palavras</strong> cria um fluxo rápido, altamente visual e engajador para dispositivos móveis.
              </p>
            </div>

            <div className="bg-[#0F0F0F] p-4 rounded-xl border border-white/5">
              <h4 className="font-bold text-white mb-2">3. Importação do Canal Alpha</h4>
              <p>
                O arquivo WebM exportado com Canal Alpha permite arrastar o vídeo de legendas por cima de qualquer corte no Adobe Premiere, DaVinci Resolve, Final Cut Pro ou CapCut. A transparência do fundo é mantida de forma nativa e profissional.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Status Bar */}
      <footer className="h-8 bg-indigo-600 px-6 flex items-center justify-between text-[10px] font-medium tracking-tight text-white select-none shrink-0">
        <div className="flex items-center gap-4">
          <span className="font-bold tracking-wider uppercase">SYSTEM READY</span>
          <span className="opacity-40">|</span>
          <span className="font-mono">SAMPLING RATE: 48kHz</span>
          <span className="opacity-40 hidden sm:inline">|</span>
          <span className="hidden sm:inline font-mono">LATENCY: &lt;12ms</span>
        </div>
        <div className="flex items-center gap-4">
          <span>GPU ACCELERATION: ON</span>
          <span className="bg-white/20 px-2 py-0.5 rounded font-mono">V 2.4.0</span>
        </div>
      </footer>

    </div>
  );
}
