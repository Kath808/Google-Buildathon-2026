import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Activity,
  Camera,
  ShieldAlert,
  Sparkles,
  RefreshCw,
  Play,
  Square,
  Volume2,
  VolumeX,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  History,
  User,
  Download,
  Info,
  Layers,
  Settings,
  Flame,
  AlertCircle,
  Video,
  Database,
  Volume,
  ExternalLink,
} from "lucide-react";

// Structure of safety analysis result
interface AnalysisResult {
  correctionSpeech: string;
  riskLevel: "DANGER" | "CAUTION" | "OPTIMAL";
  spineAngle: number;
  neckTilt: number;
  hipPlacement: "TOO_HIGH" | "DROPPED" | "OPTIMAL";
  detectedObject: string;
  estimatedFootprint: string;
  hazardLabels: string[];
  analysisDetails: string;
}

// Structure of log history item
interface SafetyLog {
  id: string;
  timestamp: string;
  type: "info" | "warning" | "success";
  message: string;
  posture: string;
  object: string;
  score: number;
}

export default function App() {
  // Application Mode: 'simulator' or 'webcam'
  const [mode, setMode] = useState<"simulator" | "webcam">("simulator");

  // Webcam States
  const [webcamActive, setWebcamActive] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [autoScan, setAutoScan] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(4);

  // Preset Controls for Sandbox
  const [posePreset, setPosePreset] = useState<"slouch" | "crane" | "neck_strain" | "squat">("slouch");
  const [objectPreset, setObjectPreset] = useState<"heavy_crate" | "flammable_box" | "chemical_barrel" | "fragile_device">("heavy_crate");

  // Audio / Speech settings
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [voiceType, setVoiceType] = useState<"client" | "gemini">("client");
  const [clientVoices, setClientVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedClientVoice, setSelectedClientVoice] = useState<string>("");
  const [geminiVoice, setGeminiVoice] = useState<string>("Zephyr"); // Zephyr, Kore, Puck, Charon
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [speechWaveActive, setSpeechWaveActive] = useState<boolean>(false);

  // API Call States
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<SafetyLog[]>([
    {
      id: "log-1",
      timestamp: "05:15:22",
      type: "info",
      message: "OmniKinetic real-time safety co-pilot initialized.",
      posture: "Calibration",
      object: "None",
      score: 100,
    },
  ]);

  // Current analysis results (defaulting to the Slouch + Heavy Crate preset)
  const [analysis, setAnalysis] = useState<AnalysisResult>({
    correctionSpeech: "Stop, Alex! You're lifting with your lower lumbar spine. Drop your hips and lift with your legs.",
    riskLevel: "DANGER",
    spineAngle: 68,
    neckTilt: 35,
    hipPlacement: "TOO_HIGH",
    detectedObject: "Heavy Lead Crate (35kg)",
    estimatedFootprint: "45cm x 45cm x 45cm",
    hazardLabels: ["Heavy Load", "Ergonomic Risk"],
    analysisDetails: "Critical lower lumbar strain detected. Hips are positioned too high relative to load center. Spinal disc compression forces are currently 2.5x the safe industrial limit.",
  });

  // Reference for drawing the canvas snapshot
  const hiddenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load client browser speechSynthesis voices
  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        // Filter english or nice-sounding ones if possible
        const englishVoices = voices.filter((v) => v.lang.startsWith("en") || v.lang.startsWith("EN"));
        setClientVoices(englishVoices.length > 0 ? englishVoices : voices);

        // Pick a default voice
        if (englishVoices.length > 0) {
          const preferred = englishVoices.find((v) => v.name.includes("Google") || v.name.includes("Natural") || v.name.includes("Male"));
          setSelectedClientVoice(preferred ? preferred.name : englishVoices[0].name);
        } else if (voices.length > 0) {
          setSelectedClientVoice(voices[0].name);
        }
      };

      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  // Web camera setup/shutdown
  useEffect(() => {
    if (mode === "webcam" && webcamActive) {
      navigator.mediaDevices
        .getUserMedia({ video: { width: 640, height: 480 } })
        .then((stream) => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch((err) => console.error("Video play error:", err));
          }
          setError(null);
        })
        .catch((err) => {
          console.error("Camera access failed:", err);
          setError("Webcam access blocked or unavailable. Interactive preview panes restrict device hardware capture. Please click 'Open in a new tab' at the top-right of your screen to grant camera permissions.");
          setWebcamActive(false);
        });
    } else {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
        videoRef.current.srcObject = null;
      }
    }

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [mode, webcamActive]);

  // Auto-scan cycle for webcam
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (mode === "webcam" && webcamActive && autoScan) {
      if (countdown <= 0) {
        // Trigger scan!
        captureAndAnalyze();
        setCountdown(4); // Reset timer
      } else {
        timer = setTimeout(() => {
          setCountdown((prev) => prev - 1);
        }, 1000);
      }
    }
    return () => clearTimeout(timer);
  }, [mode, webcamActive, autoScan, countdown]);

  // Speaks the given coaching instruction
  const speakCoaching = async (text: string) => {
    if (!voiceEnabled || !text) return;

    // Trigger visual speech wave
    setSpeechWaveActive(true);
    setIsSpeaking(true);

    if (voiceType === "gemini") {
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voiceName: geminiVoice }),
        });
        const data = await res.json();
        if (data.audio) {
          // Play the synthesized audio
          const binaryString = window.atob(data.audio);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          const blob = new Blob([bytes], { type: "audio/wav" });
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audio.onended = () => {
            setSpeechWaveActive(false);
            setIsSpeaking(false);
          };
          audio.onerror = () => {
            // Fallback to client speech synthesis
            speakWithClientSynth(text);
          };
          await audio.play();
          return;
        } else {
          throw new Error("No audio data returned");
        }
      } catch (err) {
        console.warn("Gemini TTS failed, falling back to local voice engine", err);
        speakWithClientSynth(text);
      }
    } else {
      speakWithClientSynth(text);
    }
  };

  const speakWithClientSynth = (text: string) => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      if (selectedClientVoice) {
        const voices = window.speechSynthesis.getVoices();
        const found = voices.find((v) => v.name === selectedClientVoice);
        if (found) utterance.voice = found;
      }
      utterance.rate = 1.0;
      utterance.pitch = 0.95; // Authoritative tone
      utterance.onend = () => {
        setSpeechWaveActive(false);
        setIsSpeaking(false);
      };
      utterance.onerror = () => {
        setSpeechWaveActive(false);
        setIsSpeaking(false);
      };
      window.speechSynthesis.speak(utterance);
    } else {
      setSpeechWaveActive(false);
      setIsSpeaking(false);
    }
  };

  // Generate a local preset immediately for offline-resilience and quick interactions
  const getLocalPreset = (pose: string, obj: string): AnalysisResult => {
    const detailsMap: Record<string, any> = {
      slouch: {
        riskLevel: "DANGER",
        correctionSpeech: "Stop, Alex! You're lifting with your lower lumbar spine. Drop your hips and lift with your legs.",
        spineAngle: 68,
        neckTilt: 35,
        hipPlacement: "TOO_HIGH",
        analysisDetails: "Critical lower lumbar strain detected. Hips are positioned too high relative to load center. Spinal disc compression forces are currently 2.5x the safe industrial limit.",
      },
      crane: {
        riskLevel: "DANGER",
        correctionSpeech: "Stop, Alex! You're lifting with your lower lumbar spine. Drop your hips and lift with your legs.",
        spineAngle: 75,
        neckTilt: 15,
        hipPlacement: "TOO_HIGH",
        analysisDetails: "High-risk pelvic pivot. Lifting from the waist with straight legs transfers shear force entirely to the L4/L5 vertebral region. Higher risk of acute slip disc.",
      },
      neck_strain: {
        riskLevel: "CAUTION",
        correctionSpeech: "Alex, drop your chin and pull the load closer. Your neck is tilted under tension.",
        spineAngle: 15,
        neckTilt: 48,
        hipPlacement: "OPTIMAL",
        analysisDetails: "Excessive cervical spine forward flex. Neck angle exceeds 45 degrees, creating significant muscular strain on the upper back and trapezius muscles.",
      },
      squat: {
        riskLevel: "OPTIMAL",
        correctionSpeech: "Form corrected. Perfect posture, safe to proceed.",
        spineAngle: 8,
        neckTilt: 5,
        hipPlacement: "DROPPED",
        analysisDetails: "Excellent leg engagement. Hips are correctly dropped, line of gravity aligns within the base of support. Abdominal wall is pressurized correctly to support load.",
      },
    };

    const objectMap: Record<string, any> = {
      heavy_crate: {
        detectedObject: "Heavy Industrial Crate (35kg)",
        estimatedFootprint: "45cm x 45cm x 45cm",
        hazardLabels: ["Heavy Weight", "Team Lift Required"],
      },
      flammable_box: {
        detectedObject: "Flammable Solvents Box (12kg)",
        estimatedFootprint: "35cm x 35cm x 40cm",
        hazardLabels: ["Class 3 Flammable", "Chemical Hazard"],
      },
      chemical_barrel: {
        detectedObject: "Corrosive Chemical Barrel (25kg)",
        estimatedFootprint: "40cm Dia x 65cm H",
        hazardLabels: ["Corrosive Substance", "Protective Wear Needed"],
      },
      fragile_device: {
        detectedObject: "Fragile Optical Electronics (4kg)",
        estimatedFootprint: "30cm x 20cm x 20cm",
        hazardLabels: ["Fragile Instrument", "Shock Warning"],
      },
    };

    const basePose = detailsMap[pose] || detailsMap.slouch;
    const baseObj = objectMap[obj] || objectMap.heavy_crate;

    return {
      ...basePose,
      detectedObject: baseObj.detectedObject,
      estimatedFootprint: baseObj.estimatedFootprint,
      hazardLabels: baseObj.hazardLabels,
    };
  };

  // Capture frame from webcam or render simulator onto the canvas, then analyze
  const captureAndAnalyze = async () => {
    setIsAnalyzing(true);
    setError(null);

    try {
      const canvas = hiddenCanvasRef.current;
      if (!canvas) throw new Error("Canvas context is missing");

      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not initialize canvas graphics");

      // Set canvas size
      canvas.width = 640;
      canvas.height = 480;

      // Draw depending on mode
      if (mode === "webcam") {
        if (videoRef.current && webcamActive) {
          // Draw video frames to canvas
          ctx.drawImage(videoRef.current, 0, 0, 640, 480);
        } else {
          throw new Error("Webcam is inactive. Please start the webcam or select Simulator mode.");
        }
      } else {
        // Draw the Simulator State onto the hidden canvas so Gemini gets a real visual frame representation!
        ctx.fillStyle = "#090d16"; // Dark cyber slate
        ctx.fillRect(0, 0, 640, 480);

        // Grid overlay
        ctx.strokeStyle = "rgba(245, 158, 11, 0.08)";
        ctx.lineWidth = 1;
        for (let x = 0; x < 640; x += 40) {
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 480); ctx.stroke();
        }
        for (let y = 0; y < 480; y += 40) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(640, y); ctx.stroke();
        }

        // Title and HUD text inside the image so Gemini sees it
        ctx.fillStyle = "#f59e0b";
        ctx.font = "bold 18px monospace";
        ctx.fillText("OMNIKINETIC SIMULATOR FRAME FEED", 20, 35);

        ctx.fillStyle = "#ffffff";
        ctx.font = "14px monospace";
        ctx.fillText(`SIMULATED STATE: ${posePreset.toUpperCase()}`, 20, 60);
        ctx.fillText(`TARGET OBJECT: ${objectPreset.toUpperCase()}`, 20, 80);

        // Draw the skeletal human figure
        drawSkeletonOnContext(ctx, posePreset, objectPreset);
      }

      // Export to base64
      const base64Image = canvas.toDataURL("image/jpeg", 0.85);

      // Instantly trigger fallback local preset for amazing responsiveness,
      // and let the actual backend call update the details once it returns!
      const fallbackPreset = getLocalPreset(posePreset, objectPreset);

      // Make API call
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: base64Image,
          poseState: posePreset,
          objectType: objectPreset,
        }),
      });

      const data = await response.json();

      if (data.error) {
        // Handle gracefully, use local preset
        console.warn("Backend error returned. Using localized high-accuracy preset.", data.error);
        applyAnalysis(fallbackPreset, "Local Simulation Engine");
      } else {
        // Successful API analysis!
        applyAnalysis(data, "OmniKinetic AI Core");
      }
    } catch (err: any) {
      console.error("Analysis Pipeline Error:", err);
      setError(err.message || "Failed to process visual frame.");
      // Apply offline preset immediately so user experiences no breaks
      const fallbackPreset = getLocalPreset(posePreset, objectPreset);
      applyAnalysis(fallbackPreset, "Emergency Offline Mode");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Apply analyzed posture details, update logs and play coaching voice
  const applyAnalysis = (result: AnalysisResult, engineSource: string) => {
    setAnalysis(result);

    // Speak coaching verbal guidance (strictly respecting "Stop, Alex!" and corrected form prompts)
    speakCoaching(result.correctionSpeech);

    // Determine posture score based on risk
    const score = result.riskLevel === "OPTIMAL" ? 100 : result.riskLevel === "CAUTION" ? 65 : 20;

    // Push new safety log entry
    const timestamp = new Date().toLocaleTimeString();
    const newLog: SafetyLog = {
      id: `log-${Date.now()}`,
      timestamp,
      type: result.riskLevel === "OPTIMAL" ? "success" : result.riskLevel === "CAUTION" ? "info" : "warning",
      message: `[${engineSource}] ${result.correctionSpeech}`,
      posture: posePreset.toUpperCase(),
      object: result.detectedObject,
      score,
    };

    setLogs((prev) => [newLog, ...prev.slice(0, 19)]);
  };

  // Helper to draw skeleton figures on standard HTML5 canvas context
  const drawSkeletonOnContext = (ctx: CanvasRenderingContext2D, pose: string, object: string) => {
    // Human base position (Feet)
    const feetX = 320;
    const feetY = 400;

    let head = { x: 320, y: 150 };
    let neck = { x: 320, y: 180 };
    let shoulder = { x: 320, y: 200 };
    let spineMid = { x: 320, y: 250 };
    let hips = { x: 320, y: 300 };
    let knees = { x: 320, y: 350 };
    let hands = { x: 390, y: 340 };

    let objectX = 400;
    let objectY = 320;
    let objW = 90;
    let objH = 90;

    // Color definitions
    let spineColor = "#22c55e"; // Optimal green
    let jointColor = "#4ade80";

    if (pose === "slouch") {
      // Slouching, spine deeply curved, straight legs, high hips
      hips = { x: 260, y: 280 };
      spineMid = { x: 300, y: 230 };
      shoulder = { x: 350, y: 210 };
      neck = { x: 380, y: 190 };
      head = { x: 400, y: 170 };
      knees = { x: 260, y: 340 };
      hands = { x: 410, y: 290 };

      objectX = 390;
      objectY = 290;
      spineColor = "#ef4444"; // Dangerous red
      jointColor = "#f87171";
    } else if (pose === "crane") {
      // Crane bend, straight spine tilted aggressively forward from hips
      hips = { x: 250, y: 290 };
      spineMid = { x: 310, y: 220 };
      shoulder = { x: 370, y: 150 };
      neck = { x: 400, y: 130 };
      head = { x: 420, y: 110 };
      knees = { x: 250, y: 345 };
      hands = { x: 390, y: 280 };

      objectX = 360;
      objectY = 290;
      spineColor = "#ef4444";
      jointColor = "#f87171";
    } else if (pose === "neck_strain") {
      // Neck bent aggressively forward, spine ok
      hips = { x: 290, y: 290 };
      spineMid = { x: 295, y: 220 };
      shoulder = { x: 300, y: 170 };
      neck = { x: 340, y: 170 };
      head = { x: 380, y: 165 };
      knees = { x: 310, y: 340 };
      hands = { x: 360, y: 210 }; // carrying chest high

      objectX = 350;
      objectY = 210;
      objW = 80;
      objH = 80;
      spineColor = "#f59e0b"; // Caution orange
      jointColor = "#fbbf24";
    } else if (pose === "squat") {
      // Perfect squat: deep bent knees, dropped hips, vertical spine
      hips = { x: 250, y: 330 };
      spineMid = { x: 250, y: 260 };
      shoulder = { x: 250, y: 190 };
      neck = { x: 250, y: 165 };
      head = { x: 250, y: 130 };
      knees = { x: 320, y: 330 };
      hands = { x: 330, y: 310 };

      objectX = 330;
      objectY = 320;
      spineColor = "#10b981"; // Safe green
      jointColor = "#34d399";
    }

    // Draw the Object Box
    ctx.lineWidth = 3;
    if (object === "heavy_crate") {
      ctx.fillStyle = "rgba(71, 85, 105, 0.8)"; // gray heavy
      ctx.strokeStyle = "#94a3b8";
      ctx.fillRect(objectX, objectY, objW, objH);
      ctx.strokeRect(objectX, objectY, objW, objH);
      // Hazard Text on Crate
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px monospace";
      ctx.fillText("HEAVY 35KG", objectX + 10, objectY + objH / 2 + 5);
    } else if (object === "flammable_box") {
      ctx.fillStyle = "rgba(239, 68, 68, 0.8)"; // Red flammable
      ctx.strokeStyle = "#f87171";
      ctx.fillRect(objectX, objectY, objW, objH);
      ctx.strokeRect(objectX, objectY, objW, objH);
      // Flame Icon drawing (simple diamond)
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.moveTo(objectX + objW / 2, objectY + 20);
      ctx.lineTo(objectX + objW / 2 + 15, objectY + 45);
      ctx.lineTo(objectX + objW / 2, objectY + 65);
      ctx.lineTo(objectX + objW / 2 - 15, objectY + 45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 10px monospace";
      ctx.fillText("FLAMMABLE", objectX + 15, objectY + objH - 10);
    } else if (object === "chemical_barrel") {
      ctx.fillStyle = "rgba(168, 85, 247, 0.8)"; // Purple chemical
      ctx.strokeStyle = "#c084fc";
      // Draw cylinder barrel
      ctx.beginPath();
      ctx.ellipse(objectX + objW / 2, objectY + 15, objW / 2, 10, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();

      ctx.fillRect(objectX, objectY + 15, objW, objH - 30);

      ctx.beginPath();
      ctx.ellipse(objectX + objW / 2, objectY + objH - 15, objW / 2, 10, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 10px monospace";
      ctx.fillText("CORROSIVE", objectX + 15, objectY + objH / 2 + 4);
    } else if (object === "fragile_device") {
      ctx.fillStyle = "rgba(14, 165, 233, 0.7)"; // Cyan fragile glass
      ctx.strokeStyle = "#38bdf8";
      ctx.fillRect(objectX, objectY, objW, objH);
      ctx.strokeRect(objectX, objectY, objW, objH);
      // Wineglass fragile symbol (simple shapes)
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(objectX + objW / 2, objectY + 35, 10, 0, Math.PI, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(objectX + objW / 2, objectY + 35);
      ctx.lineTo(objectX + objW / 2, objectY + 60);
      ctx.lineTo(objectX + objW / 2 - 10, objectY + 60);
      ctx.lineTo(objectX + objW / 2 + 10, objectY + 60);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 10px monospace";
      ctx.fillText("FRAGILE", objectX + 22, objectY + objH - 10);
    }

    // DRAW SKELETON BONES
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.strokeStyle = spineColor;

    // Leg Right/Left (we combine into single clear sagittal plane view)
    ctx.beginPath();
    ctx.moveTo(feetX, feetY);
    ctx.lineTo(knees.x, knees.y);
    ctx.lineTo(hips.x, hips.y);
    ctx.stroke();

    // Spine
    ctx.beginPath();
    ctx.moveTo(hips.x, hips.y);
    ctx.bezierCurveTo(spineMid.x, spineMid.y, spineMid.x, spineMid.y, shoulder.x, shoulder.y);
    ctx.stroke();

    // Neck
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(neck.x, neck.y);
    ctx.stroke();

    // Arms extending to hand
    ctx.strokeStyle = "#38bdf8"; // Blue arms
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(hands.x, hands.y);
    ctx.stroke();

    // DRAW SKELETON JOINTS
    ctx.fillStyle = jointColor;
    const joints = [feetX, knees, hips, spineMid, shoulder, neck];
    joints.forEach((j) => {
      ctx.beginPath();
      if (typeof j === "number") {
        ctx.arc(j, feetY, 8, 0, 2 * Math.PI);
      } else {
        ctx.arc(j.x, j.y, 8, 0, 2 * Math.PI);
      }
      ctx.fill();
    });

    // Draw head sphere
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.arc(head.x, head.y, 18, 0, 2 * Math.PI);
    ctx.fill();

    // Draw eyes/visor in looking direction
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    if (pose === "squat") {
      // looking forward/up
      ctx.fillRect(head.x + 5, head.y - 8, 12, 5);
    } else {
      // looking down at object
      ctx.fillRect(head.x + 4, head.y - 2, 12, 5);
    }

    // Draw joint hazard indicator glows
    if (pose === "slouch" || pose === "crane") {
      ctx.strokeStyle = "rgba(239, 68, 68, 0.4)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hips.x, hips.y, 25, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = "rgba(239, 68, 68, 0.15)";
      ctx.fill();

      ctx.fillStyle = "#ef4444";
      ctx.font = "bold 11px monospace";
      ctx.fillText("LUMBAR PRESSURE HIGH", hips.x - 140, hips.y - 10);
    } else if (pose === "neck_strain") {
      ctx.strokeStyle = "rgba(245, 158, 11, 0.4)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(neck.x, neck.y, 20, 0, 2 * Math.PI);
      ctx.stroke();

      ctx.fillStyle = "#f59e0b";
      ctx.font = "bold 11px monospace";
      ctx.fillText("CERVICAL STRAIN", neck.x - 110, neck.y - 15);
    }
  };

  // Immediate evaluation when preset changes locally
  useEffect(() => {
    if (mode === "simulator") {
      const presetData = getLocalPreset(posePreset, objectPreset);
      setAnalysis(presetData);
      // Auto speak on changes if voice enabled
      speakCoaching(presetData.correctionSpeech);
    }
  }, [posePreset, objectPreset, mode]);

  // Export current safety log history as a text report
  const exportLogReport = () => {
    const reportText = logs
      .map((l) => `[${l.timestamp}] STATUS: ${l.type.toUpperCase()} | Posture: ${l.posture} | Object: ${l.object} | Score: ${l.score}%\nMessage: ${l.message}\n`)
      .join("\n------------------------------------------------\n");

    const blob = new Blob([`OMNIKINETIC INDUSTRIAL SAFETY COMPLIANCE REPORT\nGenerated: ${new Date().toLocaleString()}\nWorker Audited: Alex\n\n` + reportText], {
      type: "text/plain",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `omnikinetic_safety_report_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div id="omnikinetic-app" className="min-h-screen bg-[#0A0A0A] text-slate-100 font-sans selection:bg-red-500 selection:text-black flex flex-col relative">
      {/* Hidden Canvas for creating snapshots */}
      <canvas ref={hiddenCanvasRef} className="hidden" />

      {/* Modern minimalist header mimicking OMNIKINETIC design */}
      <header className="h-16 border-b border-white/10 flex items-center justify-between px-8 bg-black sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className={`w-2.5 h-2.5 rounded-full animate-pulse ${
            analysis.riskLevel === "DANGER" ? "bg-red-500" :
            analysis.riskLevel === "CAUTION" ? "bg-orange-500" : "bg-emerald-500"
          }`} />
          <span className="text-xs font-mono tracking-widest uppercase opacity-60">OMNIKINETIC // ACTIVE_SENTRY_V4</span>
        </div>
        <div className="flex gap-8 text-[10px] font-mono tracking-tighter uppercase opacity-40">
          <div>SYS_OK: 99.8%</div>
          <div>LATENCY: 12MS</div>
          <div>KINESIS_SYNC: ACTIVE</div>
        </div>
      </header>

      {/* Main minimal bento-style dashboard grid matching layout arrangement instructions */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-0 overflow-hidden">
        {/* Left Side: Worker Profile & Interactive Training Sandbox */}
        <section className="col-span-1 lg:col-span-3 border-r border-white/10 p-6 flex flex-col gap-8 bg-[#0D0D0D] overflow-y-auto">
          
          {/* Worker Profile Box */}
          <div>
            <h2 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-4">Worker Profile</h2>
            <div className="p-4 border border-white/10 rounded bg-white/5">
              <div className="text-xl font-light">Alex B.</div>
              <div className="text-[10px] text-orange-500 font-mono mt-0.5">ID: 8892-WH-4</div>
            </div>
          </div>

          {/* Mode Controls */}
          <div>
            <h2 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-3">Auditing Engine Mode</h2>
            <div className="grid grid-cols-2 gap-1 bg-black/40 p-1 rounded border border-white/10">
              <button
                id="btn-mode-simulator"
                onClick={() => {
                  setMode("simulator");
                  setError(null);
                }}
                className={`py-1.5 px-2 text-[10px] font-mono uppercase rounded transition-all duration-200 ${
                  mode === "simulator"
                    ? "bg-white/10 text-white font-bold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Sandbox
              </button>
              <button
                id="btn-mode-webcam"
                onClick={() => {
                  setMode("webcam");
                  setWebcamActive(true);
                  setError(null);
                }}
                className={`py-1.5 px-2 text-[10px] font-mono uppercase rounded transition-all duration-200 ${
                  mode === "webcam"
                    ? "bg-white/10 text-white font-bold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Live Webcam
              </button>
            </div>
          </div>

          {/* Preset Customization Sandbox */}
          {mode === "simulator" ? (
            <div className="flex-1 flex flex-col gap-6">
              <div>
                <h2 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-3">Configure Posture Preset</h2>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    onClick={() => setPosePreset("slouch")}
                    className={`px-3 py-2 rounded text-[11px] font-mono border text-left transition ${
                      posePreset === "slouch"
                        ? "bg-white/10 border-white/30 text-white"
                        : "bg-transparent border-white/5 text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="font-bold block">1. Arched Slouch</span>
                    <span className="text-[9px] opacity-60">Lumbar spine strain hazard</span>
                  </button>
                  <button
                    onClick={() => setPosePreset("crane")}
                    className={`px-3 py-2 rounded text-[11px] font-mono border text-left transition ${
                      posePreset === "crane"
                        ? "bg-white/10 border-white/30 text-white"
                        : "bg-transparent border-white/5 text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="font-bold block">2. Crane Bend</span>
                    <span className="text-[9px] opacity-60">Lifting purely with back</span>
                  </button>
                  <button
                    onClick={() => setPosePreset("neck_strain")}
                    className={`px-3 py-2 rounded text-[11px] font-mono border text-left transition ${
                      posePreset === "neck_strain"
                        ? "bg-white/10 border-white/30 text-white"
                        : "bg-transparent border-white/5 text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="font-bold block">3. Neck Tilt</span>
                    <span className="text-[9px] opacity-60">Forward cervical Head flex</span>
                  </button>
                  <button
                    onClick={() => setPosePreset("squat")}
                    className={`px-3 py-2 rounded text-[11px] font-mono border text-left transition ${
                      posePreset === "squat"
                        ? "bg-white/10 border-white/30 text-white"
                        : "bg-transparent border-white/5 text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="font-bold block">4. Perfect Squat</span>
                    <span className="text-[9px] opacity-60">Optimal leg-engaged lift</span>
                  </button>
                </div>
              </div>

              <div>
                <h2 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-3">Lift Object Preset</h2>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    onClick={() => setObjectPreset("heavy_crate")}
                    className={`px-3 py-1.5 rounded text-[11px] font-mono border text-left transition ${
                      objectPreset === "heavy_crate"
                        ? "bg-white/10 border-white/30 text-white"
                        : "bg-transparent border-white/5 text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="font-bold block">Heavy Industrial Crate</span>
                    <span className="text-[9px] opacity-60">35kg | No Labels</span>
                  </button>
                  <button
                    onClick={() => setObjectPreset("flammable_box")}
                    className={`px-3 py-1.5 rounded text-[11px] font-mono border text-left transition ${
                      objectPreset === "flammable_box"
                        ? "bg-white/10 border-white/30 text-white"
                        : "bg-transparent border-white/5 text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="font-bold block">Flammable Solvents</span>
                    <span className="text-[9px] opacity-60">12kg | Class 3 Flame Tag</span>
                  </button>
                  <button
                    onClick={() => setObjectPreset("chemical_barrel")}
                    className={`px-3 py-1.5 rounded text-[11px] font-mono border text-left transition ${
                      objectPreset === "chemical_barrel"
                        ? "bg-white/10 border-white/30 text-white"
                        : "bg-transparent border-white/5 text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="font-bold block">Acid Storage Barrel</span>
                    <span className="text-[9px] opacity-60">25kg | Corrosive Toxic Tag</span>
                  </button>
                  <button
                    onClick={() => setObjectPreset("fragile_device")}
                    className={`px-3 py-1.5 rounded text-[11px] font-mono border text-left transition ${
                      objectPreset === "fragile_device"
                        ? "bg-white/10 border-white/30 text-white"
                        : "bg-transparent border-white/5 text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="font-bold block">Fragile Optical Device</span>
                    <span className="text-[9px] opacity-60">4kg | Shock Glass Tag</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-center text-center p-4 border border-dashed border-white/10 rounded">
              <Camera className="h-8 w-8 text-slate-600 mx-auto mb-3" />
              <div className="text-[11px] font-mono text-slate-400 uppercase">Live Camera Enabled</div>
              <p className="text-[10px] text-slate-500 mt-1">Configure presets by switching back to Sandbox Mode.</p>
            </div>
          )}

          {/* Voice Guidance Module Settings */}
          <div className="border-t border-white/10 pt-4 flex flex-col gap-4">
            <h2 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Voice Synthesis</h2>
            
            <div className="flex items-center justify-between p-3 border border-white/10 rounded bg-white/5">
              <div className="flex flex-col">
                <span className="text-xs font-mono">Audio Master</span>
              </div>
              <button
                onClick={() => setVoiceEnabled(!voiceEnabled)}
                className={`px-2 py-1 text-[9px] font-mono uppercase border rounded transition ${
                  voiceEnabled ? "bg-white/10 border-white/30 text-white" : "border-white/5 text-slate-500"
                }`}
              >
                {voiceEnabled ? "Muted" : "Unmute"}
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[9px] font-mono text-slate-500">TTS Neural Engine</span>
              <div className="grid grid-cols-2 gap-1 bg-black/40 p-0.5 rounded border border-white/10">
                <button
                  onClick={() => setVoiceType("client")}
                  className={`py-1 text-[9px] font-mono uppercase rounded transition ${
                    voiceType === "client" ? "bg-white/10 text-white font-bold" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Browser
                </button>
                <button
                  onClick={() => setVoiceType("gemini")}
                  className={`py-1 text-[9px] font-mono uppercase rounded transition ${
                    voiceType === "gemini" ? "bg-white/10 text-white font-bold" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Gemini
                </button>
              </div>
            </div>

            {voiceType === "client" ? (
              <div className="flex flex-col gap-1">
                <span className="text-[9px] font-mono text-slate-500">System Local Voice</span>
                <select
                  value={selectedClientVoice}
                  onChange={(e) => setSelectedClientVoice(e.target.value)}
                  className="w-full bg-[#050505] border border-white/10 rounded px-2 py-1 text-[10px] text-slate-300 font-mono focus:border-white/35 focus:ring-0"
                >
                  {clientVoices.map((voice) => (
                    <option key={voice.name} value={voice.name}>
                      {voice.name}
                    </option>
                  ))}
                  {clientVoices.length === 0 && <option value="">Loading voices...</option>}
                </select>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <span className="text-[9px] font-mono text-slate-500">Neural Voice Tone</span>
                <div className="grid grid-cols-4 gap-1">
                  {["Zephyr", "Kore", "Puck", "Charon"].map((voice) => (
                    <button
                      key={voice}
                      onClick={() => setGeminiVoice(voice)}
                      className={`py-1 border rounded font-mono text-[9px] transition ${
                        geminiVoice === voice ? "border-white/30 text-white bg-white/10" : "border-white/5 text-slate-500"
                      }`}
                    >
                      {voice}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Audio Wave Loop Visualizer */}
            <div className="bg-[#050505] border border-white/10 rounded px-3 py-2 flex items-center justify-between gap-3">
              <span className="text-[9px] font-mono text-slate-500 uppercase">Live Output</span>
              <div className="flex items-center gap-1 h-4">
                {[1, 2, 3, 4, 5, 6].map((bar) => (
                  <motion.div
                    key={bar}
                    animate={
                      speechWaveActive
                        ? { scaleY: [1, 2.5, 0.8, 2, 1], transition: { repeat: Infinity, duration: 0.6, delay: bar * 0.05 } }
                        : { scaleY: 1 }
                    }
                    className={`w-0.5 rounded-full h-2 transition-colors duration-200 ${speechWaveActive ? "bg-red-500" : "bg-white/10"}`}
                    style={{ originY: 0.5 }}
                  />
                ))}
              </div>
              <button
                onClick={() => speakCoaching(analysis.correctionSpeech)}
                className="text-[9px] font-mono border border-white/10 hover:bg-white/5 text-slate-300 px-1.5 py-0.5 rounded"
              >
                Replay
              </button>
            </div>
          </div>
        </section>

        {/* Center Section: Stream/Sim Screen Feed & Direct Coaching Command Box */}
        <section className="col-span-1 lg:col-span-6 bg-[#050505] relative flex flex-col border-r border-white/10">
          {/* Subtle tech background radial grid */}
          <div className="absolute inset-0 opacity-15 pointer-events-none" style={{ backgroundImage: "radial-gradient(circle at 2px 2px, #fff 1px, transparent 0)", backgroundSize: "24px 24px" }} />

          {/* Stage Top Header */}
          <div className="absolute top-4 left-4 z-20 text-[10px] font-mono bg-red-600 px-2 py-0.5 text-white flex items-center gap-1.5 uppercase font-bold tracking-widest rounded-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            {mode === "webcam" ? "CAM_01: LIVE_FEED" : "SIM_01: KINESIOLOGY"}
          </div>

          {isAnalyzing && (
            <div className="absolute top-4 right-4 z-20 bg-black border border-white/10 text-white px-3 py-1 text-[10px] font-mono flex items-center gap-2 rounded">
              <RefreshCw className="h-3 w-3 animate-spin text-red-500" />
              <span>SCANNING FRAME</span>
            </div>
          )}

          {/* Interactive Screen Stage Feed */}
          <div className="flex-1 flex items-center justify-center p-8 relative min-h-[440px]">
            <div className="relative w-full h-full border border-white/10 bg-black flex items-center justify-center overflow-hidden rounded">
              
              {mode === "webcam" ? (
                <div className="w-full h-full relative flex items-center justify-center">
                  {!webcamActive ? (
                    <div className="text-center p-8 max-w-sm z-10">
                      <Camera className="h-10 w-10 text-slate-600 mx-auto mb-4" />
                      <h3 className="text-base font-light text-white mb-2">Webcam Feed Off</h3>
                      {error ? (
                        <div className="bg-red-950/30 border border-red-500/20 text-red-300 p-4 rounded text-xs mb-6 text-left leading-relaxed flex flex-col gap-2">
                          <div className="flex items-center gap-2 text-red-400 font-bold font-mono text-[9px] uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                            Hardware Capture Blocked
                          </div>
                          <p>{error}</p>
                          <div className="border-t border-white/5 pt-2 mt-1 text-[9px] text-slate-500 font-mono">
                            REASON: Browsers block device permissions inside nested sandbox iframe previews.
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 mb-6">
                          Unlock real-time physical kinesiology tracking. Allow standard camera ingestion permissions.
                        </p>
                      )}
                      <button
                        onClick={() => setWebcamActive(true)}
                        className="border border-white/20 hover:border-white/50 text-white bg-white/5 px-6 py-2 rounded text-xs font-mono font-bold uppercase tracking-widest transition-all"
                      >
                        Start Web Camera
                      </button>
                    </div>
                  ) : (
                    <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                      <video
                        ref={videoRef}
                        className="w-full h-full object-cover transform -scale-x-100"
                        playsInline
                        muted
                      />

                      {/* Sci-Fi HUD Overlay lines */}
                      <div className="absolute inset-0 pointer-events-none border border-dashed border-white/10 m-6 flex flex-col justify-between p-4">
                        <div className="flex justify-between">
                          <span className="border-t border-l border-white/40 h-4 w-4" />
                          <span className="border-t border-r border-white/40 h-4 w-4" />
                        </div>
                        {autoScan && (
                          <div className="self-center bg-black border border-red-500/40 text-red-400 px-3 py-1 rounded text-[10px] font-mono flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                            <span>NEXT ANALYTICAL PASS IN {countdown}S</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="border-b border-l border-white/40 h-4 w-4" />
                          <span className="border-b border-r border-white/40 h-4 w-4" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* TRAINING SIMULATION STAGE */
                <div className="w-full h-full flex items-center justify-center p-4">
                  <svg className="w-full max-w-[340px] h-[340px] text-white opacity-90" viewBox="0 0 100 200" fill="none" stroke="currentColor" strokeWidth="1">
                    <circle cx="50" cy="20" r="8" fill="rgba(255,255,255,0.05)" />
                    
                    {/* Spine drawing based on state */}
                    {posePreset === "slouch" && (
                      <>
                        <path d="M50 28 Q 72 64, 50 100" stroke="#ef4444" strokeWidth="2.5" strokeDasharray="3" className="animate-pulse" />
                        <path d="M50 40 L20 75" />
                        <path d="M50 40 L80 75" />
                        <path d="M50 100 L35 160" />
                        <path d="M50 100 L65 160" />
                        <circle cx="61" cy="64" r="5" fill="rgba(239, 68, 68, 0.2)" stroke="#ef4444" strokeWidth="0.5" />
                      </>
                    )}

                    {posePreset === "crane" && (
                      <>
                        <path d="M50 28 L 80 70 L 40 100" stroke="#ef4444" strokeWidth="2" />
                        <path d="M80 45 L50 85" />
                        <path d="M80 45 L90 85" />
                        <path d="M40 100 L30 160" />
                        <path d="M40 100 L50 160" />
                        <circle cx="80" cy="70" r="6" fill="rgba(239, 68, 68, 0.2)" stroke="#ef4444" strokeWidth="0.5" />
                      </>
                    )}

                    {posePreset === "neck_strain" && (
                      <>
                        <path d="M50 28 Q 62 38, 50 100" stroke="#f59e0b" strokeWidth="2" />
                        <path d="M50 40 L20 80" />
                        <path d="M50 40 L80 80" />
                        <path d="M50 100 L30 160" />
                        <path d="M50 100 L70 160" />
                        <circle cx="56" cy="33" r="4" fill="rgba(245, 158, 11, 0.2)" stroke="#f59e0b" strokeWidth="0.5" />
                      </>
                    )}

                    {posePreset === "squat" && (
                      <>
                        <path d="M50 28 L50 75 L 35 100" stroke="#10b981" strokeWidth="2" />
                        <path d="M50 40 L25 70" />
                        <path d="M50 40 L75 70" />
                        <path d="M35 100 L25 150 L 45 160" />
                        <path d="M35 100 L45 150 L 55 160" />
                        <circle cx="50" cy="50" r="4" fill="rgba(16, 185, 129, 0.2)" stroke="#10b981" strokeWidth="0.5" />
                      </>
                    )}
                  </svg>

                  {/* Warning label annotation on overlay inside Center screen */}
                  {(posePreset === "slouch" || posePreset === "crane") && (
                    <div className="absolute top-[42%] left-[55%] flex flex-col gap-1 z-10">
                      <div className="w-12 h-[1px] bg-red-500"></div>
                      <div className="text-[10px] font-mono text-red-500 font-bold uppercase tracking-widest">LUMBAR_STRAIN_DETECTED</div>
                    </div>
                  )}

                  {posePreset === "neck_strain" && (
                    <div className="absolute top-[28%] left-[53%] flex flex-col gap-1 z-10">
                      <div className="w-12 h-[1px] bg-amber-500"></div>
                      <div className="text-[10px] font-mono text-amber-500 font-bold uppercase tracking-widest">CERVICAL_STRESS_WARNING</div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Direct Verbal command feedback box mimicking OMNIKINETIC footer style */}
          <div className={`h-32 p-6 flex flex-col justify-center border-t border-white/10 ${
            analysis.riskLevel === "DANGER" ? "bg-red-950/20" :
            analysis.riskLevel === "CAUTION" ? "bg-amber-950/20" : "bg-emerald-950/10"
          }`}>
            <div className={`text-[10px] font-mono uppercase mb-2 font-bold tracking-wider ${
              analysis.riskLevel === "DANGER" ? "text-red-400" :
              analysis.riskLevel === "CAUTION" ? "text-orange-400" : "text-emerald-400"
            }`}>
              Agent Voice Output // Direct Command
            </div>
            <div className="text-lg font-light leading-snug text-white">
              "{analysis.correctionSpeech}"
            </div>
          </div>

          {/* Center Column Stage Footer Actions */}
          <div className="bg-black px-6 py-4 border-t border-white/10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {mode === "webcam" && webcamActive && (
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoScan}
                    onChange={(e) => setAutoScan(e.target.checked)}
                    className="rounded border-white/10 text-red-500 bg-black w-3.5 h-3.5 focus:ring-0"
                  />
                  <span className="font-mono text-[10px] text-slate-500 uppercase tracking-widest">Auto-Scan Feed</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-3">
              {mode === "webcam" && webcamActive && (
                <button
                  onClick={() => setWebcamActive(false)}
                  className="px-4 py-1.5 border border-white/20 text-slate-300 hover:text-white rounded text-[10px] font-mono uppercase tracking-widest transition-all"
                >
                  Mute Feed
                </button>
              )}
              <button
                id="btn-run-analysis"
                onClick={captureAndAnalyze}
                disabled={isAnalyzing || (mode === "webcam" && !webcamActive)}
                className={`flex items-center gap-2 px-6 py-2.5 rounded font-mono text-[10px] font-bold uppercase tracking-widest transition-all duration-300 border ${
                  isAnalyzing
                    ? "bg-white/5 border-white/5 text-slate-500 cursor-not-allowed"
                    : mode === "webcam" && !webcamActive
                    ? "bg-white/5 border-white/5 text-slate-500 cursor-not-allowed"
                    : "bg-white text-black border-white hover:bg-slate-200"
                }`}
              >
                {isAnalyzing ? (
                  <>
                    <RefreshCw className="h-3 w-3 animate-spin" />
                    Scanning...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3" />
                    Run Lift Analysis
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Right Section: Object Analysis specifications and compliance safety log */}
        <section className="col-span-1 lg:col-span-3 border-l border-white/10 p-6 flex flex-col gap-8 bg-[#0D0D0D] overflow-y-auto">
          {/* Object Specifications Scorecard */}
          <div>
            <h2 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-4">Object Analysis</h2>
            <div className="space-y-6">
              
              <div className="border border-white/10 p-4 rounded bg-white/5">
                <div className="text-[10px] font-mono opacity-50 mb-1">IDENTIFIED_ITEM</div>
                <div className="text-base font-bold uppercase tracking-tighter text-white">{analysis.detectedObject}</div>
                <div className="mt-2 text-[10px] flex items-center gap-2">
                  <span className={`px-1.5 py-0.5 rounded text-white ${
                    analysis.riskLevel === "DANGER" ? "bg-red-600" : "bg-orange-600"
                  }`}>
                    {analysis.riskLevel === "DANGER" ? "HEAVY_RISK" : "WARNING"}
                  </span>
                  <span className="border border-white/20 px-1.5 py-0.5 rounded text-slate-300">FRAGILE</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 border border-white/10 rounded">
                  <div className="text-[10px] opacity-40 font-mono">EST_WEIGHT</div>
                  <div className="text-lg font-mono tracking-tighter text-white">
                    {analysis.detectedObject.includes("35kg") ? "35.0kg" :
                     analysis.detectedObject.includes("12kg") ? "12.0kg" :
                     analysis.detectedObject.includes("25kg") ? "25.0kg" : "4.0kg"}
                  </div>
                </div>
                <div className="p-3 border border-white/10 rounded">
                  <div className="text-[10px] opacity-40 font-mono">FOOTPRINT</div>
                  <div className="text-base font-mono tracking-tighter text-white truncate" title={analysis.estimatedFootprint}>
                    {analysis.estimatedFootprint}
                  </div>
                </div>
              </div>

              <div className={`p-4 border rounded ${
                analysis.riskLevel === "DANGER"
                  ? "border-red-500/20 bg-red-500/5"
                  : "border-orange-500/20 bg-orange-500/5"
              }`}>
                <div className={`text-[10px] font-bold mb-1 ${
                  analysis.riskLevel === "DANGER" ? "text-red-400" : "text-orange-400"
                }`}>
                  HAZARD_FLAG_REPORT
                </div>
                <div className="text-xs leading-relaxed text-slate-300">
                  {analysis.analysisDetails}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Live Alert Posture Warning Banner */}
          {/* Real-time Kinesiology bar levels */}
          <div className="border-t border-white/10 pt-6">
            <h2 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-4">Real-Time Kinesiology</h2>
            <div className="space-y-4">
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[10px] uppercase font-bold tracking-tight text-red-500">
                  <span>Spine Angle</span>
                  <span>{analysis.spineAngle}° {analysis.spineAngle > 50 ? "[CRITICAL]" : "OPTIMAL"}</span>
                </div>
                <div className="h-1 bg-white/5 w-full">
                  <div
                    className={`h-full ${analysis.spineAngle > 50 ? "bg-red-500" : "bg-emerald-400"}`}
                    style={{ width: `${Math.min(100, (analysis.spineAngle / 90) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[10px] uppercase font-bold tracking-tight text-orange-400">
                  <span>Neck Tilt</span>
                  <span>{analysis.neckTilt}° {analysis.neckTilt > 30 ? "[WARNING]" : "OPTIMAL"}</span>
                </div>
                <div className="h-1 bg-white/5 w-full">
                  <div
                    className={`h-full ${analysis.neckTilt > 30 ? "bg-orange-400" : "bg-emerald-400"}`}
                    style={{ width: `${Math.min(100, (analysis.neckTilt / 90) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[10px] uppercase font-bold tracking-tight text-emerald-400">
                  <span>Hip Displacement</span>
                  <span className={analysis.hipPlacement === "TOO_HIGH" ? "text-red-500" : "text-emerald-400"}>
                    {analysis.hipPlacement === "TOO_HIGH" ? "HIGH" : "OPTIMAL"}
                  </span>
                </div>
                <div className="h-1 bg-white/5 w-full">
                  <div
                    className={`h-full ${analysis.hipPlacement === "TOO_HIGH" ? "bg-red-500" : "bg-emerald-400"}`}
                    style={{ width: analysis.hipPlacement === "TOO_HIGH" ? "80%" : "20%" }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Compliance safety logs */}
          <div className="mt-auto p-4 bg-white/5 rounded border border-white/10 flex flex-col gap-2.5 max-h-[200px]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                <span className="text-[10px] font-mono uppercase text-slate-400">Compliance Audit Log</span>
              </div>
              <button
                onClick={exportLogReport}
                className="text-slate-500 hover:text-white transition"
                title="Download report"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 text-[10px] font-mono text-slate-400 leading-normal custom-scrollbar select-text text-left">
              {logs.map((log) => (
                <div key={log.id} className="border-b border-white/5 pb-1.5 last:border-0">
                  <div className="flex items-center justify-between text-[9px] text-slate-500 mb-0.5">
                    <span>{log.timestamp}</span>
                    <span className={log.type === "warning" ? "text-red-400 font-bold" : log.type === "success" ? "text-emerald-400 font-bold" : "text-orange-400"}>
                      {log.type.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-normal">{log.message}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Elegant high-contrast minimal industrial footer */}
      <footer className="h-10 bg-black border-t border-white/10 flex items-center px-8 justify-between text-[9px] font-mono opacity-50 uppercase tracking-widest mt-auto shrink-0 font-bold">
        <div>Industrial Safety Protocol 119-B Activated</div>
        <div>©2026 OMNIKINETIC SYSTEMS INC.</div>
      </footer>
    </div>
  );
}
