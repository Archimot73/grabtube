import { useState, useEffect } from "react";
import { 
  Download, 
  Youtube, 
  Music, 
  Video, 
  BookOpen, 
  Sparkles, 
  MessageSquare, 
  AlertCircle, 
  CheckCircle, 
  Copy, 
  FileText, 
  ExternalLink,
  RefreshCw,
  HelpCircle,
  Clock,
  ArrowRight,
  ShieldCheck,
  Zap,
  Info,
  Lightbulb
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import Markdown from "react-markdown";

interface VideoInfo {
  id: string;
  title: string;
  author: string;
  thumbnail: string;
  provider: string;
}

export default function App() {
  const [url, setUrl] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [videoInfo, setVideoInfo] = useState<VideoInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Downloader settings
  const [isAudioOnly, setIsAudioOnly] = useState(false);
  const [quality, setQuality] = useState("1080");
  const [audioFormat, setAudioFormat] = useState("mp3");

  // Download Action State
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState("");
  const [downloadResult, setDownloadResult] = useState<{ url?: string; status?: string; text?: string } | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Layout UI State
  const [activeTab, setActiveTab] = useState<"download" | "ai-companion" | "fallbacks">("download");

  // AI State
  const [aiMode, setAiMode] = useState<"summary" | "study-guide" | "chat">("summary");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [summaryText, setSummaryText] = useState("");
  const [studyGuideText, setStudyGuideText] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<Array<{ sender: "user" | "ai"; text: string }>>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Pre-fill input if there's a URL in hash or state (handy for testing)
  useEffect(() => {
    const handleHash = () => {
      const hashUrl = window.location.hash.substring(1);
      if (hashUrl && hashUrl.startsWith("http")) {
        setUrl(decodeURIComponent(hashUrl));
      }
    };
    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  // Quick URL clear
  const resetAll = () => {
    setUrl("");
    setVideoInfo(null);
    setError(null);
    setDownloadResult(null);
    setDownloadError(null);
    setSummaryText("");
    setStudyGuideText("");
    setChatHistory([]);
    setAiError(null);
    setActiveTab("download");
  };

  // Extract video ID safely
  const getVideoId = (link: string): string | null => {
    try {
      const trimmed = link.trim();
      const patterns = [
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([^&\s]+)/i,
        /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([^?\s]+)/i,
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([^?\s]+)/i,
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/shorts\/([^?\s]+)/i,
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/live\/([^?\s]+)/i,
      ];
      for (const pattern of patterns) {
        const match = trimmed.match(pattern);
        if (match && match[1]) return match[1];
      }
    } catch {}
    return null;
  };

  // 1. Fetch Video Metadata
  const handleAnalyzeLink = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!url.trim()) return;

    setAnalyzing(true);
    setError(null);
    setVideoInfo(null);
    setDownloadResult(null);
    setDownloadError(null);
    setSummaryText("");
    setStudyGuideText("");
    setChatHistory([]);

    try {
      const res = await fetch(`/api/video-info?url=${encodeURIComponent(url.trim())}`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to analyze this URL. Please check the address.");
      }
      const data = await res.json();
      setVideoInfo(data);
      setActiveTab("download");
    } catch (err: any) {
      setError(err.message || "Could not retrieve video details. Make sure it is a valid YouTube URL.");
    } finally {
      setAnalyzing(false);
    }
  };

  // 2. Perform safe proxied video / audio download via Cobalt
  const handleDownload = async () => {
    if (!videoInfo) return;
    setDownloading(true);
    setDownloadProgress("Contacting conversion engine...");
    setDownloadResult(null);
    setDownloadError(null);

    const steps = [
      "Securing connection tunnel...",
      "Negotiating YouTube video format properties...",
      "Extracting content streams cleanly...",
      "Finalizing media asset packaging...",
    ];

    let currentStep = 0;
    const interval = setInterval(() => {
      if (currentStep < steps.length) {
        setDownloadProgress(steps[currentStep]);
        currentStep++;
      }
    }, 1500);

    try {
      const payload = {
        url: url.trim(),
        quality: isAudioOnly ? "1080" : quality, // quality parameter in Cobalt
        format: audioFormat,
        isAudioOnly: isAudioOnly,
      };

      const res = await fetch("/api/download-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      clearInterval(interval);

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "The main conversion stream failed.");
      }

      const data = await res.json();

      if (data.status === "error") {
        throw new Error(data.text || "Cobalt downloader reported a stream issue.");
      }

      setDownloadResult(data);
      
      // Auto trigger download if single URL result is returned
      if (data.url) {
        setDownloadProgress("Download link generated successfully!");
        const anchor = document.createElement("a");
        anchor.href = data.url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        // Attempt to click to trigger browser download
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
      } else {
        setDownloadProgress("Dynamic asset picker loaded successfully.");
      }

    } catch (err: any) {
      clearInterval(interval);
      setDownloadError(err.message || "An unexpected error occurred during direct processing.");
    } finally {
      setDownloading(false);
    }
  };

  // 3. Initiate Gemini analysis for Summary/Study Guid/Chat
  const handleGeminiAnalyze = async (mode: "summary" | "study-guide" | "chat", inputChat?: string) => {
    if (!videoInfo) return;
    setAiGenerating(true);
    setAiError(null);

    // Prepare prompt payload or historical chat context
    const currentChatText = inputChat || chatInput;
    let nextChatHistory = [...chatHistory];
    
    if (mode === "chat") {
      if (!currentChatText.trim()) return;
      nextChatHistory.push({ sender: "user", text: currentChatText });
      setChatHistory(nextChatHistory);
      setChatInput("");
    }

    try {
      const payload = {
        url: url.trim(),
        title: videoInfo.title,
        author: videoInfo.author,
        mode: mode,
        chatHistory: mode === "chat" ? nextChatHistory : [],
      };

      const res = await fetch("/api/gemini-analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Gemini was unable to process the notes at this moment.");
      }

      const data = await res.json();

      if (mode === "summary") {
        setSummaryText(data.result);
      } else if (mode === "study-guide") {
        setStudyGuideText(data.result);
      } else {
        setChatHistory([...nextChatHistory, { sender: "ai", text: data.result }]);
      }
    } catch (err: any) {
      setAiError(err.message || "Could not retrieve AI notes. Ensure GEMINI_API_KEY is configured.");
    } finally {
      setAiGenerating(false);
    }
  };

  // Save AI Notes or summaries locally as a text file
  const handleSaveNotes = (content: string, filename: string) => {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const localUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = localUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(localUrl);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const hasLoadedVideo = !!videoInfo;
  const extractedId = videoInfo ? videoInfo.id : getVideoId(url);

  // Alternative fallback websites
  const fallbackLinks = [
    {
      name: "Y2Mate Engine",
      description: "Direct conversion stream with versatile MP4 resolution buttons.",
      url: url ? `https://y2mate.is/en86/?url=${encodeURIComponent(url)}` : "",
    },
    {
      name: "YT1s Converter",
      description: "Extremely popular mirror featuring fast safe extraction.",
      url: url ? `https://yt1s.com/en310?q=${encodeURIComponent(url)}` : "",
    },
    {
      name: "SaveFrom Network",
      description: "Instant web extraction fallback (no download code required).",
      url: url ? `https://en.savefrom.net/1-youtube-video-downloader-525.html?url=${encodeURIComponent(url)}` : "",
    }
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased selection:bg-red-500/25 selection:text-red-400">
      
      {/* Header Banner - Premium Obsidian Dark Mode */}
      <header className="border-b border-slate-900 bg-slate-950/80 sticky top-0 z-40 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 py-4.5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-red-500/10 text-red-500 rounded-xl border border-red-500/20 shadow-[0_0_15px_rgba(239,68,68,0.1)]" id="app_logo">
              <Youtube className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <h1 className="font-bold tracking-tight text-lg text-white flex items-center gap-1.5 leading-none">
                GrabTube
                <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 bg-slate-900 text-slate-300 rounded-full border border-slate-800 uppercase tracking-widest">
                  PRO
                </span>
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Fast web stream extractor &amp; intelligent Gemini AI study companion
              </p>
            </div>
          </div>
          
          {/* Trust indicators (Humbler than Slop metrics) */}
          <div className="flex items-center gap-4 text-xs font-medium text-slate-400">
            <div className="flex items-center gap-1">
              <ShieldCheck className="w-4.5 h-4.5 text-emerald-500" />
              <span>Proxy Secured</span>
            </div>
            <div className="flex items-center gap-1 border-l border-slate-800 pl-4">
              <Zap className="w-4.2 h-4.2 text-red-500" />
              <span>Unlimited Downloads</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-5xl mx-auto px-4 py-8">
        
        {/* Step 1: Input URL bar */}
        <section className="bg-slate-900 rounded-2xl border border-slate-800 p-6 mb-8 shadow-xl" id="url-search-bar">
          <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wider mb-3 flex items-center gap-2">
            <span className="w-1.5 h-3 bg-red-600 rounded-full"></span>
            Enter YouTube Video Address
          </h2>
          <form onSubmit={handleAnalyzeLink} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                <Youtube className="w-5 h-5 animate-pulse" />
              </div>
              <input
                id="youtube-url-input"
                type="text"
                placeholder="Paste YouTube Link (e.g. https://www.youtube.com/watch?v=dQw4w9WgXcQ)"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="block w-full pl-11 pr-10 py-3.5 text-sm md:text-base text-white bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all font-sans placeholder:text-slate-500"
              />
              {url && (
                <button
                  type="button"
                  onClick={resetAll}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs text-slate-500 hover:text-slate-300 font-mono transition-colors"
                >
                  Clear
                </button>
              )}
            </div>
            <button
              id="analyze-submit-button"
              type="submit"
              disabled={analyzing || !url.trim()}
              className="px-6 py-3.5 bg-red-600 hover:bg-red-500 text-white font-medium rounded-xl text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(239,68,68,0.1)] flex items-center justify-center gap-2"
            >
              {analyzing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-white/80" />
                  <span>Analyzing Video...</span>
                </>
              ) : (
                <>
                  <ArrowRight className="w-4.5 h-4.5" />
                  <span>Fetch Details</span>
                </>
              )}
            </button>
          </form>

          {/* Quick instructions / Info notice */}
          {!hasLoadedVideo && !error && (
            <div className="mt-4 flex items-start gap-2.5 bg-amber-500/5 border border-amber-500/20 rounded-xl p-3.5 text-xs text-amber-200">
              <Info className="w-4.5 h-4.5 text-amber-500 mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold text-amber-400">Support for all major video structures</p>
                <p className="text-slate-300 leading-relaxed font-normal">
                  Easily download Standard Videos, YouTube Shorts, and Live Streams. Our backend proxy bypasses default CORS constraints, packaging them smoothly for your browser.
                </p>
              </div>
            </div>
          )}

          {/* Verification Errors */}
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: 5 }} 
              animate={{ opacity: 1, y: 0 }} 
              className="mt-4 p-4 bg-red-500/5 border border-red-500/20 text-red-200 text-xs md:text-sm rounded-xl flex items-start gap-3"
              id="analysis-error-banner"
            >
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-red-400">Unable to fetch video details</p>
                <p className="opacity-90">{error}</p>
                <div className="pt-2 text-[11px] font-medium text-slate-300 flex flex-wrap gap-1.5 items-center">
                  <span>Pro-tip: Try clicking</span>
                  <button 
                    type="button"
                    onClick={() => {
                      // Forced manual placeholder generation
                      setVideoInfo({
                        id: getVideoId(url) || "custom",
                        title: "Discovered Content Stream",
                        author: "YouTube Link Channel",
                        thumbnail: getVideoId(url) ? `https://img.youtube.com/vi/${getVideoId(url)}/hqdefault.jpg` : "https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=600&auto=format&fit=crop&q=60",
                        provider: "client-direct-override"
                      });
                      setError(null);
                      setActiveTab("download");
                    }}
                    className="underline text-red-400 font-bold hover:text-red-300 focus:outline-none cursor-pointer"
                  >
                    Force direct entry anyway
                  </button>
                  <span>to unlock download options immediately.</span>
                </div>
              </div>
            </motion.div>
          )}
        </section>

        {/* Step 2: Content Hub - Displayed only after URL is parsed */}
        <AnimatePresence mode="wait">
          {hasLoadedVideo && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 15 }}
              transition={{ duration: 0.35 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8"
              id="downloader-dashboard"
            >
              {/* LEFT SIDE: Preview & Primary Controls (7 cols) */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                
                {/* Visual Video Preview Card */}
                <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
                  {/* Aspect-ratio aspect grid */}
                  <div className="relative aspect-video bg-slate-950 flex items-center justify-center group overflow-hidden">
                    {extractedId ? (
                      <img
                        src={`https://img.youtube.com/vi/${extractedId}/sddefault.jpg`}
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.src = videoInfo.thumbnail || "https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=600&auto=format&fit=crop&q=60";
                        }}
                        alt={videoInfo.title}
                        className="w-full h-full object-cover group-hover:scale-[1.01] transition-transform duration-500"
                        referrerPolicy="no-referrer"
                        id="video_thumbnail_img"
                      />
                    ) : (
                      <div className="p-8 text-center text-slate-500">
                        <Video className="w-12 h-12 mx-auto stroke-1 mb-2 text-slate-600" />
                        <span>Visual Preview Offline</span>
                      </div>
                    )}
                    <div className="absolute top-3 left-3 bg-red-600 text-white font-mono text-[10px] uppercase font-bold tracking-widest px-2.5 py-1 rounded-md shadow-md flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse"></span>
                      Active Video
                    </div>
                  </div>

                  <div className="p-5">
                    <span className="text-[11px] font-mono font-semibold px-2 py-0.5 bg-slate-950 text-slate-300 rounded-md border border-slate-800">
                      Channel: {videoInfo.author || "Unknown Channel"}
                    </span>
                    <h3 className="text-base md:text-lg font-bold text-white mt-2 leading-snug">
                      {videoInfo.title}
                    </h3>
                  </div>
                </div>

                {/* Navigation inside Console Hub */}
                <div className="flex border border-slate-800 bg-slate-950 p-1.5 rounded-xl gap-1">
                  <button
                    id="tab-downloader"
                    onClick={() => setActiveTab("download")}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs md:text-sm font-semibold rounded-lg transition-all focus:outline-none ${
                      activeTab === "download"
                        ? "bg-slate-800 text-white shadow-md border border-slate-700/50"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
                     }`}
                  >
                    <Download className="w-4.5 h-4.5 stroke-[2.2]" />
                    <span>Download Options</span>
                  </button>
                  <button
                    id="tab-ai"
                    onClick={() => setActiveTab("ai-companion")}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs md:text-sm font-semibold rounded-lg transition-all focus:outline-none ${
                      activeTab === "ai-companion"
                        ? "bg-slate-800 text-white shadow-md border border-slate-700/50"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
                    }`}
                  >
                    <Sparkles className="w-4.5 h-4.5 text-red-400 fill-red-500/10" />
                    <span>Gemini AI Study Notes</span>
                  </button>
                  <button
                    id="tab-fallbacks"
                    onClick={() => setActiveTab("fallbacks")}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs md:text-sm font-semibold rounded-lg transition-all focus:outline-none ${
                      activeTab === "fallbacks"
                        ? "bg-slate-800 text-white shadow-md border border-slate-700/50"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
                    }`}
                  >
                    <HelpCircle className="w-4.5 h-4.5 text-amber-400 font-medium" />
                    <span>Direct Alternates</span>
                  </button>
                </div>

                {/* Sub Tab Panel 1: Main Downloader Console */}
                {activeTab === "download" && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-slate-900 rounded-2xl border border-slate-800 p-6 shadow-xl flex flex-col gap-5"
                    id="download-console-panel"
                  >
                    <div className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                      <h4 className="font-bold text-white text-sm md:text-base">Configure Your Download</h4>
                      <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                        Ready to extract
                      </span>
                    </div>

                    {/* Quality Form Selection */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      
                      {/* Extraction Target Mode */}
                      <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                          Media Type Extraction
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setIsAudioOnly(false)}
                            className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                              !isAudioOnly
                                ? "bg-red-500/10 border-red-500/30 text-red-400"
                                : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                            }`}
                          >
                            <Video className="w-4 h-4" />
                            <span>Video (MP4)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsAudioOnly(true)}
                            className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                              isAudioOnly
                                ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-400"
                                : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                            }`}
                          >
                            <Music className="w-4 h-4" />
                            <span>Audio (MP3)</span>
                          </button>
                        </div>
                      </div>

                      {/* Format Detail / Resolution Choices */}
                      <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                          {isAudioOnly ? "Audio Format Output" : "Video Resolution Target"}
                        </label>
                        
                        {!isAudioOnly ? (
                          <select
                            id="video-quality-select"
                            value={quality}
                            onChange={(e) => setQuality(e.target.value)}
                            className="block w-full py-2.5 px-3 border border-slate-800 rounded-xl text-sm font-medium bg-slate-950 focus:outline-none focus:ring-1 focus:ring-red-500/30 focus:border-red-500/60 transition-all text-slate-200"
                          >
                            <option value="1080">1080p (Full High Definition)</option>
                            <option value="720">720p (High Definition)</option>
                            <option value="480">480p (Standard Definition)</option>
                            <option value="360">360p (Mobile Optimization)</option>
                          </select>
                        ) : (
                          <select
                            id="audio-format-select"
                            value={audioFormat}
                            onChange={(e) => setAudioFormat(e.target.value)}
                            className="block w-full py-2.5 px-3 border border-slate-800 rounded-xl text-sm font-medium bg-slate-950 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 focus:border-indigo-500/65 transition-all text-slate-200"
                          >
                            <option value="mp3">MPEG Audio Layer III (.mp3)</option>
                            <option value="wav">Waveform Audio File Format (.wav)</option>
                            <option value="ogg">Ogg Vorbis Audio (.ogg)</option>
                            <option value="opus">Opus Interactive Audio (.opus)</option>
                          </select>
                        )}
                      </div>

                    </div>

                    {/* Download Trigger */}
                    <button
                      id="downloader-action-button"
                      onClick={handleDownload}
                      disabled={downloading}
                      className={`w-full py-4 rounded-xl font-bold text-sm tracking-wide transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer ${
                        isAudioOnly
                          ? "bg-indigo-600 hover:bg-indigo-500 text-white disabled:bg-indigo-900/40 disabled:text-indigo-300"
                          : "bg-red-600 hover:bg-red-500 text-white disabled:bg-red-900/40 disabled:text-red-300"
                      }`}
                    >
                      {downloading ? (
                        <>
                          <RefreshCw className="w-5 h-5 animate-spin" />
                          <span>Processing Download streams...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-5 h-5" />
                          <span>Generate Download Direct Link</span>
                        </>
                      )}
                    </button>

                    {/* Downloading HUD Status */}
                    {downloading && (
                      <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-4 text-center">
                        <span className="inline-block px-2.5 py-1 bg-slate-900 rounded-md font-mono text-[10px] text-slate-400 uppercase tracking-widest font-bold mb-2 border border-slate-800">
                          Extraction Progress
                        </span>
                        <p className="text-xs font-semibold text-white animate-pulse">
                          {downloadProgress}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1 font-normal">
                          Our secure cloud service processes the extraction to isolate video files safely.
                        </p>
                      </div>
                    )}

                    {/* Direct Success Link Panel */}
                    {downloadResult && downloadResult.url && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-5"
                        id="download-success-box"
                      >
                        <div className="flex items-start gap-3">
                          <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                          <div className="flex-1 space-y-1">
                            <h5 className="font-bold text-emerald-400 text-sm">Download Ready!</h5>
                            <p className="text-xs text-slate-300 leading-relaxed font-normal">
                              Your download was successfully compiled by our proxy tunnel. If the file did not download automatically, click the primary button below.
                            </p>
                            <div className="pt-3 flex flex-wrap gap-2.5">
                              <a
                                href={downloadResult.url}
                                download
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-lg transition-all shadow-md inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Get Your File</span>
                              </a>
                              <button
                                onClick={() => copyToClipboard(downloadResult.url || "")}
                                className="px-3 py-2 bg-slate-950 hover:bg-slate-850 text-slate-300 border border-slate-800 hover:border-slate-700 font-semibold text-xs rounded-lg transition-all inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copied ? "Copied!" : "Copy Link"}
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {/* Download Errors & Fallback Suggestion */}
                    {downloadError && (
                      <motion.div
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-amber-500/5 border border-amber-500/20 text-amber-200 rounded-xl p-5"
                        id="download-error-box"
                      >
                        <div className="flex items-start gap-3">
                          <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <h5 className="font-bold text-amber-400 text-sm">Primary downloader is blocklisted</h5>
                            <p className="text-xs text-slate-300 leading-relaxed font-normal">
                              Due to YouTube&apos;s strict proxy IP limits, public extraction tunnels like Cobalt can occasionally be ratelimited or temporarily blocked by Google.
                            </p>
                            <p className="text-xs text-amber-300 font-semibold pt-1">
                              Don&apos;t worry! Click on the &quot;Direct Alternates&quot; tab above. I have pre-calculated instant conversion templates for other websites preloaded with your link so you can download without any code!
                            </p>
                            <div className="pt-3">
                              <button
                                onClick={() => setActiveTab("fallbacks")}
                                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-lg transition-all cursor-pointer"
                              >
                                View Direct Backup Links
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}

                  </motion.div>
                )}

                {/* Sub Tab Panel 2: Alternates / Fallbacks */}
                {activeTab === "fallbacks" && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-slate-900 rounded-2xl border border-slate-800 p-6 shadow-xl flex flex-col gap-5"
                    id="alternatives-panel"
                  >
                    <div className="pb-2 border-b border-slate-800">
                      <h4 className="font-bold text-white text-sm md:text-base">Direct Backup Gateways</h4>
                      <p className="text-xs text-slate-400 mt-1">
                        If direct server transfers are busy, these popular public engines will download your link instantly. No signups or configurations needed.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5">
                      {fallbackLinks.map((item, index) => (
                        <div key={index} className="p-4 border border-slate-800 hover:border-slate-700 rounded-xl bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all">
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase bg-slate-800 px-2 py-0.5 rounded-md border border-slate-750">
                              Route {index + 1}
                            </span>
                            <h5 className="font-bold text-white text-sm mt-1">{item.name}</h5>
                            <p className="text-xs text-slate-400 mt-0.5 font-normal">{item.description}</p>
                          </div>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4.5 py-2 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-semibold rounded-lg shadow-md inline-flex items-center justify-center gap-1.5 tracking-wide uppercase transition-colors shrink-0 cursor-pointer"
                          >
                            <span>Convert link</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      ))}
                    </div>

                    <div className="p-4 bg-slate-950 border border-slate-850 rounded-xl text-xs text-slate-400 flex items-start gap-2.5">
                      <Lightbulb className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">
                        <b>Pro tip</b>: Browser extensions or browser settings block automatically popping up tabs. Simply paste other valid links directly to extract them smoothly.
                      </p>
                    </div>
                  </motion.div>
                )}

                {/* Sub Tab Panel 3: Gemini AI Study Companion */}
                {activeTab === "ai-companion" && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-slate-900 rounded-2xl border border-slate-800 p-6 shadow-xl flex flex-col gap-5"
                    id="ai-companion-panel"
                  >
                    <div className="pb-2 border-b border-slate-800 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                      <div>
                        <h4 className="font-bold text-white text-sm md:text-base flex items-center gap-1.5">
                          <Sparkles className="w-5 h-5 text-red-500 fill-red-500/10 shrink-0" />
                          <span>Gemini Study Assistant</span>
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5 font-normal">
                          Generate notes, summaries and quiz reviews using Google Search Grounding.
                        </p>
                      </div>

                      {/* Mode selection buttons */}
                      <div className="flex gap-1 border border-slate-800 p-0.5 bg-slate-950 rounded-lg">
                        <button
                          onClick={() => setAiMode("summary")}
                          className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                            aiMode === "summary" ? "bg-slate-800 text-red-400 shadow-md border border-slate-700/50" : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          Summary
                        </button>
                        <button
                          onClick={() => setAiMode("study-guide")}
                          className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                            aiMode === "study-guide" ? "bg-slate-800 text-red-400 shadow-md border border-slate-700/50" : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          Study Guide
                        </button>
                        <button
                          onClick={() => {
                            setAiMode("chat");
                            if (chatHistory.length === 0) {
                              setChatHistory([{ sender: "ai", text: `Hi! I'm Gemini, your learning assistant. Ask me anything about the contents of "${videoInfo.title}"!` }]);
                            }
                          }}
                          className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                            aiMode === "chat" ? "bg-slate-800 text-red-400 shadow-md border border-slate-700/50" : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          Interactive Q&amp;A
                        </button>
                      </div>
                    </div>

                    {/* Mode content display */}
                    <div className="space-y-4">
                      
                      {/* Summary generation trigger */}
                      {aiMode === "summary" && !summaryText && (
                        <div className="text-center py-8 bg-slate-950/40 border border-dashed border-slate-800 rounded-xl space-y-4 font-normal">
                          <BookOpen className="w-10 h-10 text-slate-600 mx-auto stroke-1" />
                          <div className="max-w-sm mx-auto space-y-1">
                            <p className="text-sm font-bold text-slate-200">Review Full Learning Outline</p>
                            <p className="text-xs text-slate-400 leading-relaxed font-normal">
                              Leverage Gemini to parse search parameters, outline video concepts, and output an extensive structured summary of chapters.
                            </p>
                          </div>
                          <button
                            id="trigger-summary-button"
                            onClick={() => handleGeminiAnalyze("summary")}
                            disabled={aiGenerating}
                            className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg transition-all shadow-md cursor-pointer"
                          >
                            Generate Extensive Summary
                          </button>
                        </div>
                      )}

                      {/* Study Guide generation trigger */}
                      {aiMode === "study-guide" && !studyGuideText && (
                        <div className="text-center py-8 bg-slate-950/40 border border-dashed border-slate-800 rounded-xl space-y-4 font-normal">
                          <FileText className="w-10 h-10 text-slate-600 mx-auto stroke-1" />
                          <div className="max-w-sm mx-auto space-y-1">
                            <p className="text-sm font-bold text-slate-200 font-sans">Compile Study Cheat-Sheet</p>
                            <p className="text-xs text-slate-400 leading-relaxed font-normal">
                              Construct defined terminology logs, formula summaries, framework steps, and an interactive quiz template.
                            </p>
                          </div>
                          <button
                            id="trigger-guide-button"
                            onClick={() => handleGeminiAnalyze("study-guide")}
                            disabled={aiGenerating}
                            className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg transition-all shadow-md cursor-pointer"
                          >
                            Compile Study Guide
                          </button>
                        </div>
                      )}

                      {/* Active generative Loader */}
                      {aiGenerating && (
                        <div className="py-12 bg-red-500/5 border border-red-500/20 rounded-xl text-center space-y-4 font-normal">
                          <div className="flex justify-center items-center gap-1.5">
                            <span className="w-2.5 h-2.5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                            <span className="w-2.5 h-2.5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                            <span className="w-2.5 h-2.5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                          </div>
                          <div className="space-y-1.5">
                            <p className="text-xs font-bold text-red-500 uppercase tracking-widest font-mono">Gemini Reasoning Active</p>
                            <p className="text-xs text-slate-300 animate-pulse">
                              Retrieving real-time details &amp; compiling grounded knowledge summaries...
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Display Markdown results */}
                      {((aiMode === "summary" && summaryText) || (aiMode === "study-guide" && studyGuideText)) && !aiGenerating && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="space-y-3 font-normal"
                        >
                          {/* Note controls toolbar */}
                          <div className="flex flex-wrap items-center justify-between gap-2.5 p-2 bg-slate-950 border border-slate-800 rounded-xl text-xs">
                            <span className="font-mono text-[10px] text-slate-400 font-semibold uppercase">
                              Compiled Notes Source: Gemini 3.5 Grounding
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => copyToClipboard(aiMode === "summary" ? summaryText : studyGuideText)}
                                className="px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-md hover:bg-slate-700 text-slate-200 hover:text-white transition-colors font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>{copied ? "Copied!" : "Copy Content"}</span>
                              </button>
                              <button
                                onClick={() => {
                                  const text = aiMode === "summary" ? summaryText : studyGuideText;
                                  const label = aiMode === "summary" ? "Summary" : "Study_Guide";
                                  handleSaveNotes(text, `${videoInfo.title.substring(0, 30).replace(/\s+/g, "_")}_${label}.md`);
                                }}
                                className="px-3 py-1.5 bg-red-500/10 border border-red-500/20 hover:bg-red-500/25 text-red-400 rounded-md transition-colors font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Save .MD File</span>
                              </button>
                            </div>
                          </div>

                          {/* Markdown scroll card */}
                          <div className="border border-slate-800 bg-slate-950 rounded-xl p-5 max-h-96 overflow-y-auto text-sm leading-relaxed prose prose-invert max-w-none">
                            <div className="markdown-body text-slate-300 space-y-4">
                              <Markdown>{aiMode === "summary" ? summaryText : studyGuideText}</Markdown>
                            </div>
                          </div>
                        </motion.div>
                      )}

                      {/* Interactive Q&A chat */}
                      {aiMode === "chat" && (
                        <div className="space-y-4" id="gemini-chat-module">
                          <div className="border border-slate-800 rounded-xl p-4 bg-slate-950 max-h-72 overflow-y-auto space-y-3.5">
                            {chatHistory.map((item, index) => (
                              <div
                                key={index}
                                className={`flex ${item.sender === "user" ? "justify-end" : "justify-start"}`}
                              >
                                <div
                                  className={`max-w-[85%] rounded-2xl p-4 text-xs md:text-sm shadow-md ${
                                    item.sender === "user"
                                      ? "bg-red-600 text-white rounded-tr-none shadow-[0_0_12px_rgba(239,68,68,0.1)]"
                                      : "bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-none leading-relaxed"
                                  }`}
                                >
                                  {item.sender === "ai" ? (
                                    <div className="markdown-body space-y-2 prose prose-invert font-normal text-slate-200 text-xs md:text-sm">
                                      <Markdown>{item.text}</Markdown>
                                    </div>
                                  ) : (
                                    <p className="whitespace-pre-line font-normal">{item.text}</p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleGeminiAnalyze("chat");
                            }}
                            className="flex gap-2"
                          >
                            <input
                              id="chat-user-input"
                              type="text"
                              placeholder="Ask Gemini about this video topic..."
                              value={chatInput}
                              onChange={(e) => setChatInput(e.target.value)}
                              disabled={aiGenerating}
                              className="flex-1 px-4 py-2.5 text-xs md:text-sm border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all bg-slate-950 text-white placeholder-slate-500"
                            />
                            <button
                              id="chat-send-button"
                              type="submit"
                              disabled={aiGenerating || !chatInput.trim()}
                              className="px-4.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white border border-slate-755 font-bold rounded-xl text-xs md:text-sm hover:scale-[0.99] transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                            >
                              <MessageSquare className="w-4 h-4" />
                              <span>Ask</span>
                            </button>
                          </form>
                        </div>
                      )}

                      {/* Dynamic AI Companion errors */}
                      {aiError && (
                        <div className="p-4 bg-amber-500/5 border border-amber-500/20 text-amber-200 text-xs rounded-xl flex items-start gap-3">
                          <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="font-semibold text-amber-400">AI Assistant Unavailable</p>
                            <p className="opacity-95">{aiError}</p>
                            <p className="text-[10px] opacity-80 pt-1 font-normal text-slate-400">
                              If compiling from a local workspace, double check that your API keys are added securely in the Secrets config.
                            </p>
                          </div>
                        </div>
                      )}

                    </div>
                  </motion.div>
                )}

              </div>

              {/* RIGHT SIDE: Dynamic Info Cards & Statistics (5 cols) */}
              <div className="lg:col-span-5 flex flex-col gap-6" id="dashboard-metadata-rail">
                
                {/* Advanced download settings log */}
                <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5.5 shadow-xl space-y-4">
                  <h4 className="font-bold text-white text-sm flex items-center gap-2">
                    <Info className="w-4.5 h-4.5 text-slate-400" />
                    <span>Quick Format Stats</span>
                  </h4>

                  <ul className="space-y-3.5 text-xs text-slate-400 font-medium">
                    <li className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                      <span className="text-slate-400 font-normal">Target Resolution</span>
                      <span className="font-mono text-slate-200 uppercase">
                        {isAudioOnly ? "None (M4A stream)" : `${quality}p HD`}
                      </span>
                    </li>
                    <li className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                      <span className="text-slate-400 font-normal">Container Wrapper</span>
                      <span className="font-mono text-slate-200 uppercase">
                        {isAudioOnly ? audioFormat : "mp4"}
                      </span>
                    </li>
                    <li className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                      <span className="text-slate-400 font-normal">Audio Bitrate</span>
                      <span className="font-mono text-slate-200">320kbps Dual</span>
                    </li>
                    <li className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                      <span className="text-slate-400 font-normal">Platform Tunnel</span>
                      <span className="font-mono text-slate-200">Cobalt (v10)</span>
                    </li>
                    <li className="flex justify-between items-center">
                      <span className="text-slate-400 font-normal">Server Host Link</span>
                      <span className="font-mono text-[9px] text-slate-300 bg-slate-950 border border-slate-800 px-1.5 py-0.5 rounded-md truncate max-w-[150px]">
                        api.cobalt.tools
                      </span>
                    </li>
                  </ul>
                </div>

                {/* Intelligent AI Companion Sidecar teaser */}
                <div className="bg-gradient-to-br from-red-950/30 via-slate-900 to-slate-950 text-white rounded-2xl p-6.5 shadow-xl border border-slate-800 relative overflow-hidden">
                  
                  {/* Decorative background visual glow */}
                  <div className="absolute -bottom-12 -right-12 w-40 h-40 bg-red-650 rounded-full blur-3xl opacity-20 pointer-events-none"></div>

                  <div className="relative space-y-4.5">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-500/10 rounded-md font-mono text-[10px] uppercase font-bold tracking-widest text-red-400 border border-red-500/10">
                      Featured Companion
                    </span>

                    <h4 className="font-bold text-base md:text-lg tracking-tight leading-snug">
                      Analyze while you wait! ⚡
                    </h4>

                    <p className="text-xs text-slate-300 leading-relaxed font-normal">
                      Turn any YouTube video into your own personalized study guide instantly. Our integrated Gemini AI reads the video context, organizes key lessons, and builds custom review materials.
                    </p>

                    <div className="space-y-2.5 pt-1 font-normal">
                      <div className="flex items-center gap-2.5 text-xs text-slate-300">
                        <CheckCircle className="w-4 h-4 text-red-500 shrink-0" />
                        <span>Interactive Cheat Sheets &amp; Quizzes</span>
                      </div>
                      <div className="flex items-center gap-2.5 text-xs text-slate-300">
                        <CheckCircle className="w-4 h-4 text-red-500 shrink-0" />
                        <span>One-click custom markdown download</span>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setActiveTab("ai-companion");
                        if (!summaryText && !studyGuideText) {
                          handleGeminiAnalyze(aiMode);
                        }
                      }}
                      className="w-full py-2.5 bg-red-600 hover:bg-red-550 text-white font-bold text-xs rounded-xl transition-all shadow-md flex items-center justify-center gap-1 uppercase tracking-wide cursor-pointer"
                    >
                      <span>Unlock AI companion notes</span>
                      <Sparkles className="w-3.5 h-3.5 text-white fill-white/10" />
                    </button>
                  </div>
                </div>

                {/* Fast conversion guide */}
                <div className="bg-slate-950 border border-slate-850 rounded-xl p-5 space-y-3">
                  <h5 className="font-bold text-slate-200 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-slate-400" />
                    <span>How it works</span>
                  </h5>
                  <ol className="text-xs text-slate-400 space-y-2.5 list-decimal list-inside pl-1 font-normal leading-relaxed">
                    <li>Paste your YouTube link and press <b>Fetch Details</b>.</li>
                    <li>Choose either high-quality Video or high-bitrate Audio (MP3).</li>
                    <li>Hit <b>Generate Direct Link</b> to download.</li>
                    <li>Read, save or quiz yourself on notes with <b>Gemini Assistant</b>.</li>
                  </ol>
                </div>

              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Empty State: Prompting User to Paste Link */}
        {!hasLoadedVideo && (
          <motion.section
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center text-center py-24 px-6 bg-slate-900 border border-slate-800 rounded-3xl shadow-xl"
            id="empty-state-card"
          >
            <div className="w-16 h-16 bg-red-950/45 text-red-500 border border-red-500/25 rounded-2xl flex items-center justify-center mb-5 animate-pulse">
              <Youtube className="w-8 h-8 stroke-[1.8]" />
            </div>
            
            <h3 className="font-extrabold text-white text-xl md:text-2xl tracking-tight max-w-sm leading-snug">
              Instant YouTube Media Downloader &amp; AI Advisor
            </h3>
            
            <p className="text-xs md:text-sm text-slate-400 mt-2 max-w-md leading-relaxed font-normal">
              Paste any public YouTube URL above in the input bar to unlock high-resolutions downloads (MP4/MP3) and activate the Gemini AI course-notes companion.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-xl mt-8">
              {[
                "Study Materials",
                "Podcasts & Music",
                "Offgrid Archives",
                "Creator Tunnels"
              ].map((text, i) => (
                <div key={i} className="px-3.5 py-2 border border-slate-800 rounded-xl bg-slate-950 text-[11px] font-bold text-slate-300 uppercase tracking-wide">
                  {text}
                </div>
              ))}
            </div>
          </motion.section>
        )}

      </main>

      {/* Footer copyright and license details */}
      <footer className="mt-24 border-t border-slate-850 bg-slate-950/80 py-12 text-center text-xs text-slate-500">
        <div className="max-w-5xl mx-auto px-4 space-y-2.5">
          <p className="font-semibold text-slate-400">
            GrabTube YouTube Media Downloader Utility &copy; {new Date().getFullYear()}
          </p>
          <p className="max-w-2xl mx-auto text-slate-500 leading-normal font-normal">
            Designed for personal study use and backup storage. Respect original artists and licensing criteria. All assets processed through secure HTTPS tunnels.
          </p>
        </div>
      </footer>

    </div>
  );
}
