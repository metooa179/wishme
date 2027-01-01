import { useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Volume2 } from 'lucide-react';
import type { HoloTheme, Language } from '../types';

interface VoiceGreetingControlProps {
  lang: Language;
  theme: HoloTheme;
  recipient: string;
  sender: string;
  message: string;
  year: number;
  onSpeakingEnergy: (energy: number) => void;
  onCelebrate: () => void;
}

/**
 * Dual-mode voice greeting control:
 * 1) Built-in AI-free browser SpeechSynthesis reading the custom wish in Hindi or English
 * 2) Real MediaRecorder microphone recording (up to 12 seconds) with live speaking-aura playback
 */
export function VoiceGreetingControl({
  lang,
  theme,
  recipient,
  sender,
  message,
  year,
  onSpeakingEnergy,
  onCelebrate,
}: VoiceGreetingControlProps) {
  const isHi = lang === 'hi';
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [playingRecording, setPlayingRecording] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const synthPulseRef = useRef<number | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordedUrlRef = useRef<string | null>(null);
  recordedUrlRef.current = recordedUrl;

  useEffect(() => {
    return () => {
      if (synthPulseRef.current !== null) window.clearInterval(synthPulseRef.current);
      if (recordTimerRef.current !== null) window.clearTimeout(recordTimerRef.current);
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
      }
      onSpeakingEnergy(0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopPulse = () => {
    if (synthPulseRef.current !== null) {
      window.clearInterval(synthPulseRef.current);
      synthPulseRef.current = null;
    }
    onSpeakingEnergy(0);
  };

  const startSpeakingPulse = () => {
    stopPulse();
    let tick = 0;
    synthPulseRef.current = window.setInterval(() => {
      tick += 0.45;
      const e = 0.48 + 0.36 * Math.abs(Math.sin(tick)) + Math.random() * 0.16;
      onSpeakingEnergy(Math.min(1, e));
    }, 60);
  };

  const handleSpeakWish = () => {
    setErrorMsg(null);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setErrorMsg(isHi ? 'इस ब्राउज़र में वॉइस उपलब्ध नहीं है।' : 'Voice playback is not supported in this browser.');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      stopPulse();
      return;
    }

    const toName = recipient.trim();
    const fromName = sender.trim();
    const body = message.trim() || (isHi ? `नव वर्ष ${year} की हार्दिक शुभकामनाएँ!` : `Happy New Year ${year}!`);
    const spokenText = isHi
      ? `${toName ? `प्रिय ${toName}, ` : ''}नव वर्ष ${year} की हार्दिक शुभकामनाएँ! ${body}${fromName ? ` — सप्रेम, ${fromName}।` : ''}`
      : `${toName ? `Dear ${toName}, ` : ''}Happy New Year ${year}! ${body}${fromName ? ` With love from ${fromName}.` : ''}`;

    const utter = new SpeechSynthesisUtterance(spokenText);
    utter.lang = isHi ? 'hi-IN' : 'en-US';
    utter.rate = isHi ? 0.94 : 0.96;
    utter.pitch = 1.04;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith(isHi ? 'hi' : 'en')
    );
    if (matchedVoice) utter.voice = matchedVoice;

    utter.onstart = () => {
      setIsSpeaking(true);
      startSpeakingPulse();
      onCelebrate();
    };
    utter.onend = () => {
      setIsSpeaking(false);
      stopPulse();
    };
    utter.onerror = () => {
      setIsSpeaking(false);
      stopPulse();
    };

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  };

  const handleToggleRecord = async () => {
    setErrorMsg(null);
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      if (recordTimerRef.current !== null) window.clearTimeout(recordTimerRef.current);
      stopPulse();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg(isHi ? 'माइक्रोफ़ोन रिकॉर्डिंग उपलब्ध नहीं है।' : 'Microphone recording is unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((tr) => tr.stop());
        setIsRecording(false);
        stopPulse();
      };

      recorder.start();
      setIsRecording(true);
      startSpeakingPulse();

      // Auto-stop after 12 seconds to keep greeting snappy
      recordTimerRef.current = window.setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, 12000);
    } catch {
      setErrorMsg(isHi ? 'माइक्रोफ़ोन की अनुमति दें।' : 'Please allow microphone access to record a voice wish.');
    }
  };

  const handlePlayRecording = () => {
    if (!recordedUrl) return;
    if (playingRecording && audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      setPlayingRecording(false);
      stopPulse();
      return;
    }
    const audio = new Audio(recordedUrl);
    audioElRef.current = audio;
    audio.onplay = () => {
      setPlayingRecording(true);
      startSpeakingPulse();
    };
    audio.onended = () => {
      setPlayingRecording(false);
      stopPulse();
    };
    audio.onerror = () => {
      setPlayingRecording(false);
      stopPulse();
    };
    void audio.play().catch(() => {
      setPlayingRecording(false);
      stopPulse();
      setErrorMsg(isHi ? 'रिकॉर्डिंग चलने में समस्या आई।' : 'Could not play recorded audio on this device.');
    });
  };

  return (
    <div className="mt-8 border-t border-white/10 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-white">
            {isHi ? 'वॉइस ग्रीटिंग और बोलने वाला ऑरा' : 'Voice Greeting & Speaking Aura'}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {isHi
              ? 'शुभकामनाएँ आवाज़ में सुनें या अपनी खुद की 12 सेकंड की आवाज़ रिकॉर्ड करें।'
              : 'Play the spoken New Year wish or record your own 12-second voice message.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSpeakWish}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/20 bg-white/[0.06] px-4 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/35 hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            {isSpeaking ? (
              <Square className="h-3.5 w-3.5 fill-current" style={{ color: theme.accent }} />
            ) : (
              <Volume2 className="h-3.5 w-3.5" style={{ color: theme.accent }} />
            )}
            <span>
              {isSpeaking
                ? isHi
                  ? 'बोलना रोकें'
                  : 'Stop Voice'
                : isHi
                  ? 'आवाज़ में विश सुनें'
                  : 'Speak Wish'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleRecord}
            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
              isRecording
                ? 'border-rose-400/70 bg-rose-500/20 text-rose-100'
                : 'border-white/15 bg-transparent text-slate-200 hover:border-white/30 hover:text-white'
            }`}
          >
            {isRecording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-3.5 w-3.5" />}
            <span>
              {isRecording
                ? isHi
                  ? 'रिकॉर्डिंग रोकें'
                  : 'Stop Recording'
                : isHi
                  ? 'वॉइस रिकॉर्ड करें'
                  : 'Record Voice'}
            </span>
          </button>

          {recordedUrl && (
            <button
              type="button"
              onClick={handlePlayRecording}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-[#02050c] whitespace-nowrap transition-transform hover:opacity-95"
              style={{ backgroundColor: theme.accent }}
            >
              {playingRecording ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
              <span>
                {playingRecording
                  ? isHi
                    ? 'रोकें'
                    : 'Stop'
                  : isHi
                    ? 'मेरी आवाज़ सुनें'
                    : 'Play Recording'}
              </span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && <p className="mt-2.5 text-xs text-amber-300">{errorMsg}</p>}
    </div>
  );
}
