import { useState, useEffect, useRef, useCallback } from 'react';
// @ts-expect-error lamejs has no type declarations
import lamejs from 'lamejs';

// ====================================================================
// PROCEDURAL AUDIO ENGINE (STANDALONE FUNCTIONS FOR RUNTIME & OFFLINE)
// ====================================================================

// Nature sound types that have local MP3 files bundled in /sounds/
const NATURE_SOUND_FILES: Record<string, string> = {
  ocean: '/sounds/ocean.mp3',
  rain: '/sounds/rain.mp3',
  fire: '/sounds/fire.mp3',
  thunder: '/sounds/thunder.mp3',
  forest: '/sounds/forest.mp3',
};

// Load and decode a local MP3 file into an AudioBuffer
const loadSoundFile = async (
  ctx: AudioContext | OfflineAudioContext,
  url: string
): Promise<AudioBuffer> => {
  const response = await fetch(url);
  const arrayBuffer = await response.arrayBuffer();
  return ctx.decodeAudioData(arrayBuffer);
};

// Create a looping AudioBufferSourceNode from a decoded AudioBuffer
const createBufferSource = (
  ctx: AudioContext | OfflineAudioContext,
  buffer: AudioBuffer
): AudioBufferSourceNode => {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
};

// White noise processor
const createWhiteNoise = (ctx: AudioContext | OfflineAudioContext) => {
  const bufferSize = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
};

// Pink noise processor (Paul Kellet's algorithm)
const createPinkNoise = (ctx: AudioContext | OfflineAudioContext) => {
  const bufferSize = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    data[i] *= 0.11; // gain correction
    b6 = white * 0.115926;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
};

// Brown noise processor
const createBrownNoise = (ctx: AudioContext | OfflineAudioContext) => {
  const bufferSize = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    const out = (lastOut + 0.02 * white) / 1.02;
    data[i] = out * 3.5; // gain correction
    lastOut = out;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
};

// Procedural Nature Sound Synths
const setupProceduralNature = (ctx: AudioContext | OfflineAudioContext, type: string) => {
  const gain = ctx.createGain();
  gain.gain.value = 0;

  let source: AudioBufferSourceNode | OscillatorNode | null = null;
  let filter: BiquadFilterNode | null = null;
  let lfo: OscillatorNode | null = null;
  let lfoGain: GainNode | null = null;

  switch (type) {
    case 'rain': {
      source = createPinkNoise(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 800;
      source.connect(filter);
      filter.connect(gain);
      break;
    }
    case 'fire': {
      source = createWhiteNoise(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1000;
      filter.Q.value = 1;

      // Crackle simulation
      const crackleGain = ctx.createGain();
      crackleGain.gain.value = 0.05;
      
      source.connect(filter);
      filter.connect(crackleGain);
      crackleGain.connect(gain);
      break;
    }
    case 'ocean': {
      source = createPinkNoise(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1000;

      lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.1; // 10s wave cycle
      
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.5;
      
      const waveVca = ctx.createGain();
      waveVca.gain.value = 0.5;

      source.connect(filter);
      filter.connect(waveVca);
      waveVca.connect(gain);
      
      lfo.connect(lfoGain);
      lfoGain.connect(waveVca.gain);
      break;
    }
    case 'river': {
      source = createPinkNoise(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;

      lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 2;
      
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 200;

      source.connect(filter);
      filter.connect(gain);
      
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      break;
    }
    case 'wind': {
      source = createPinkNoise(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 5;
      filter.frequency.value = 600;

      lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.05;

      lfoGain = ctx.createGain();
      lfoGain.gain.value = 400;

      source.connect(filter);
      filter.connect(gain);

      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      break;
    }
    case 'snow': {
      source = createWhiteNoise(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 3000;
      source.connect(filter);
      filter.connect(gain);
      break;
    }
    case 'space': {
      source = createBrownNoise(ctx);
      const spaceOsc = ctx.createOscillator();
      spaceOsc.type = 'sine';
      spaceOsc.frequency.value = 40; // Sub drone

      const spaceGain = ctx.createGain();
      spaceGain.gain.value = 0.5;
      
      spaceOsc.connect(spaceGain);
      spaceGain.connect(gain);
      
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 300;
      source.connect(filter);
      filter.connect(gain);
      
      spaceOsc.start();
      break;
    }
    case 'bowl': {
      // Tibetan bowl simulation with multi sine
      const baseFreq = 220;
      const bowlGain = ctx.createGain();
      
      for(let i=1; i<=4; i++) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = baseFreq * i * (1 + (i-1)*0.002); // slight detuning
        const g = ctx.createGain();
        g.gain.value = 0.2 / i;
        osc.connect(g);
        g.connect(bowlGain);
        osc.start();
      }
      bowlGain.connect(gain);
      break;
    }
    case 'heart': {
      const heartOsc = ctx.createOscillator();
      heartOsc.type = 'square';
      heartOsc.frequency.value = 1.2; // 72 bpm
      
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 80;

      heartOsc.connect(filter);
      filter.connect(gain);
      heartOsc.start();
      break;
    }
    case 'forest': {
      source = createPinkNoise(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;

      // Random bird chirps via sine sweeps
      const birdOsc = ctx.createOscillator();
      birdOsc.type = 'sine';
      birdOsc.frequency.value = 2500;
      
      const birdVca = ctx.createGain();
      birdVca.gain.value = 0.05;

      birdOsc.connect(birdVca);
      birdVca.connect(gain);
      birdOsc.start();

      source.connect(filter);
      filter.connect(gain);
      break;
    }
    case 'thunder': {
      source = createBrownNoise(ctx);
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 200;
      source.connect(filter);
      filter.connect(gain);
      break;
    }
  }

  if (source && 'start' in source) source.start();
  if (lfo) lfo.start();

  return { gain, source, filter, lfo };
};


// ====================================================================
// WAV EXPORTER LOGIC (stereo-aware)
// ====================================================================

const encodeWAV = (audioBuffer: AudioBuffer) => {
  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length;
  const totalSamples = length * numChannels;
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;

  /* RIFF identifier */
  writeString(view, 0, 'RIFF');
  /* file length */
  view.setUint32(4, 36 + totalSamples * 2, true);
  /* RIFF type */
  writeString(view, 8, 'WAVE');
  /* format chunk identifier */
  writeString(view, 12, 'fmt ');
  /* format chunk length */
  view.setUint32(16, 16, true);
  /* sample format (raw) */
  view.setUint16(20, 1, true);
  /* channel count */
  view.setUint16(22, numChannels, true);
  /* sample rate */
  view.setUint32(24, sampleRate, true);
  /* byte rate */
  view.setUint32(28, byteRate, true);
  /* block align */
  view.setUint16(32, blockAlign, true);
  /* bits per sample */
  view.setUint16(34, 16, true);
  /* data chunk identifier */
  writeString(view, 36, 'data');
  /* data chunk length */
  view.setUint32(40, totalSamples * 2, true);

  // Interleave channels and write samples
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return buffer;
};

const writeString = (view: DataView, offset: number, string: string) => {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
};


// ====================================================================
// TRANSLATIONS
// ====================================================================

const translations = {
  en: {
    appTitle: 'NeuroSync Audio Lab',
    frequencyLab: 'Frequency Lab',
    noiseNatureMixer: 'Noise & Nature Mixer',
    mainFreq: 'Main Frequency',
    freqVol: 'Frequency Volume',
    binauralSys: 'Intelligent Binaural System',
    binauralToggle: 'Split Stereo / Binaural',
    leftEar: 'Left Ear (Hz)',
    rightEar: 'Right Ear (Hz)',
    isochronicPulse: 'Isochronic Pulse Intelligence',
    activatePulse: 'Activate Isochronic Pulse',
    pulseRate: 'Pulse Rate (Hz)',
    coloredNoise: 'Colored Noise Engine',
    whiteNoise: 'White Noise',
    pinkNoise: 'Pink Noise',
    brownNoise: 'Brown Noise',
    natureScenes: 'Expanded Nature Scenes',
    masterSys: 'Master Control & Download',
    play: 'Play / Stop Frequency',
    playNature: 'Play / Stop Nature Mixer',
    downloadFreq: 'Download Frequency Engine',
    downloadNature: 'Download Nature Engine',
    solfeggio: 'Solfeggio Quick Presets',
    mp3Popup: 'Choose Output Format',
    rain: 'Heavy Rain',
    fire: 'Fire Crackling',
    river: 'River Flow',
    forest: 'Tropical Forest',
    wind: 'Mountain Wind',
    snow: 'Snowfall',
    space: 'Deep Space',
    bowl: 'Tibetan Bowl',
    heart: 'Calm Heartbeat',
    ocean: 'Ocean Waves',
    thunder: 'Distant Thunder',
    scopeLabel: 'Live Audio Scope',
  },
  ar: {
    appTitle: 'مختبر الصوت NeuroSync',
    frequencyLab: 'مختبر الترددات',
    noiseNatureMixer: 'خلاط الضوضاء والطبيعة',
    mainFreq: 'التردد الأساسي',
    freqVol: 'حجم صوت التردد',
    binauralSys: 'نظام النبضات الثنائية الذكي',
    binauralToggle: 'تفعيل التردد الثنائي (بينورال)',
    leftEar: 'الأذن اليسرى (هرتز)',
    rightEar: 'الأذن اليمنى (هرتز)',
    isochronicPulse: 'النبض الأيزوكروني الذكي',
    activatePulse: 'تفعيل النبض الأيزوكروني',
    pulseRate: 'معدل النبض (هرتز)',
    coloredNoise: 'محرك الضوضاء الملونة',
    whiteNoise: 'ضوضاء بيضاء',
    pinkNoise: 'ضوضاء وردية',
    brownNoise: 'ضوضاء بنية',
    natureScenes: 'مشاهد الطبيعة الموسعة',
    masterSys: 'التحكم العام والتحميل',
    play: 'تشغيل / إيقاف التردد',
    playNature: 'تشغيل / إيقاف الطبيعة',
    downloadFreq: 'تحميل محرك الترددات فقط',
    downloadNature: 'تحميل محرك الطبيعة والضوضاء فقط',
    solfeggio: 'إعدادات سولفيجيو السريعة',
    mp3Popup: 'اختر تنسيق الإخراج',
    rain: 'مطر غزير',
    fire: 'فرقعة النار',
    river: 'تدفق النهر',
    forest: 'غابة استوائية',
    wind: 'رياح الجبال',
    snow: 'تساقط الثلوج',
    space: 'الفضاء العميق',
    bowl: 'وعاء تبتي',
    heart: 'ضربات قلب هادئة',
    ocean: 'أمواج المحيط',
    thunder: 'رعد بعيد',
    scopeLabel: 'النطاق الحي',
  }
};

const solfeggioPresets = [
  { f: 174, l: '174Hz Pain Relief' },
  { f: 285, l: '285Hz Healing Tissue' },
  { f: 396, l: '396Hz Grief/Fear' },
  { f: 417, l: '417Hz Change/Trauma' },
  { f: 528, l: '528Hz Transformation/DNA' },
  { f: 639, l: '639Hz Relationships' },
  { f: 741, l: '741Hz Intuition/Toxins' },
  { f: 852, l: '852Hz Spiritual Return' },
  { f: 963, l: '963Hz Cosmic Unity' },
];

export default function App() {
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const t = translations[lang];

  // Frequency Lab States
  const [mainFreq, setMainFreq] = useState(440.0);
  const [freqVol, setFreqVol] = useState(0.8);
  const [isBinaural, setIsBinaural] = useState(false);
  const [binauralGap, setBinauralGap] = useState(8.0); // Derived Gap
  const [leftFreq, setLeftFreq] = useState(440.0);
  const [rightFreq, setRightFreq] = useState(448.0);
  
  const [isIsochronic, setIsIsochronic] = useState(false);
  const [pulseRate, setPulseRate] = useState(10.0); // 10Hz Alpha

  // Noise & Nature States
  const [noiseVol, setNoiseVol] = useState({ white: 0, pink: 0, brown: 0 });
  const [natureStates, setNatureStates] = useState({
    rain: { active: false, vol: 0.5 },
    fire: { active: false, vol: 0.5 },
    river: { active: false, vol: 0.5 },
    forest: { active: false, vol: 0.5 },
    wind: { active: false, vol: 0.5 },
    snow: { active: false, vol: 0.5 },
    space: { active: false, vol: 0.5 },
    bowl: { active: false, vol: 0.5 },
    heart: { active: false, vol: 0.5 },
    ocean: { active: false, vol: 0.5 },
    thunder: { active: false, vol: 0.5 },
  });

  const [freqPlaying, setFreqPlaying] = useState(false);
  const [naturePlaying, setNaturePlaying] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [showExportModal, setShowExportModal] = useState<{type: 'freq' | 'nature', isOpen: boolean}>({type: 'freq', isOpen: false});
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // Track online/offline status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // AUDIO GRAPH REFS
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterAnalyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  // Freq Nodes
  const leftOscRef = useRef<OscillatorNode | null>(null);
  const rightOscRef = useRef<OscillatorNode | null>(null);
  const leftPannerRef = useRef<StereoPannerNode | null>(null);
  const rightPannerRef = useRef<StereoPannerNode | null>(null);
  const freqMainGainRef = useRef<GainNode | null>(null);
  const isochronicLfoRef = useRef<OscillatorNode | null>(null);
  const isochronicLfoGainRef = useRef<GainNode | null>(null);

  // Noise Nodes
  const whiteNoiseNodeRef = useRef<any>(null);
  const pinkNoiseNodeRef = useRef<any>(null);
  const brownNoiseNodeRef = useRef<any>(null);

  // Nature Nodes
  const natureNodesRef = useRef<Record<string, any>>({});
  const natureMasterGainRef = useRef<GainNode | null>(null);
  const soundBuffersRef = useRef<Record<string, AudioBuffer>>({});

  const initAudioCtx = () => {
    if (audioCtxRef.current) return;
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    audioCtxRef.current = ctx;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.85;
    analyser.connect(ctx.destination);
    masterAnalyserRef.current = analyser;

    // FREQ GRAPH Setup
    const freqGain = ctx.createGain();
    freqGain.gain.value = 0; // Starts muted
    freqGain.connect(analyser);
    freqMainGainRef.current = freqGain;

    const lGain = ctx.createStereoPanner();
    lGain.pan.value = -1;
    lGain.connect(freqGain);
    leftPannerRef.current = lGain;

    const rGain = ctx.createStereoPanner();
    rGain.pan.value = 1;
    rGain.connect(freqGain);
    rightPannerRef.current = rGain;

    // Isochronic LFO (Modulates freqGain.gain)
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = pulseRate;
    
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.5; // modulate volume by half

    lfo.connect(lfoGain);
    // don't connect to parameter yet, only connect when isochronic toggled ON

    isochronicLfoRef.current = lfo;
    isochronicLfoGainRef.current = lfoGain;
    lfo.start();

    // NOISE GRAPH Setup
    whiteNoiseNodeRef.current = createWhiteNoise(ctx);
    pinkNoiseNodeRef.current = createPinkNoise(ctx);
    brownNoiseNodeRef.current = createBrownNoise(ctx);

    const whiteGain = ctx.createGain();
    const pinkGain = ctx.createGain();
    const brownGain = ctx.createGain();

    whiteGain.gain.value = 0;
    pinkGain.gain.value = 0;
    brownGain.gain.value = 0;

    whiteNoiseNodeRef.current.connect(whiteGain);
    pinkNoiseNodeRef.current.connect(pinkGain);
    brownNoiseNodeRef.current.connect(brownGain);

    const noiseMaster = ctx.createGain();
    noiseMaster.gain.value = 0; // master nature running
    if (masterAnalyserRef.current) {
      noiseMaster.connect(masterAnalyserRef.current);
    } else {
      noiseMaster.connect(ctx.destination);
    }
    natureMasterGainRef.current = noiseMaster;

    whiteGain.connect(noiseMaster);
    pinkGain.connect(noiseMaster);
    brownGain.connect(noiseMaster);

    whiteNoiseNodeRef.current.start();
    pinkNoiseNodeRef.current.start();
    brownNoiseNodeRef.current.start();

    whiteNoiseNodeRef.current._gain = whiteGain;
    pinkNoiseNodeRef.current._gain = pinkGain;
    brownNoiseNodeRef.current._gain = brownGain;

    // Nature nodes are lazy-initialized on first activation (see sync effect)
  };

  // Sync Audio Settings when React state changes
  useEffect(() => {
    if (!audioCtxRef.current) return;
    
    // 1. Update Gain for Frequencies
    if (freqMainGainRef.current) {
      freqMainGainRef.current.gain.linearRampToValueAtTime(
        freqPlaying ? freqVol : 0,
        audioCtxRef.current.currentTime + 0.1
      );
    }

    // 2. Clear out old oscillators for tone generator if freq changes
    if (freqPlaying) {
      if (leftOscRef.current) { leftOscRef.current.stop(); leftOscRef.current = null; }
      if (rightOscRef.current) { rightOscRef.current.stop(); rightOscRef.current = null; }

      const ctx = audioCtxRef.current;
      const oL = ctx.createOscillator();
      const oR = ctx.createOscillator();
      oL.type = 'sine';
      oR.type = 'sine';

      if (isBinaural) {
        oL.frequency.value = leftFreq;
        oR.frequency.value = rightFreq;
      } else {
        oL.frequency.value = mainFreq;
        oR.frequency.value = mainFreq;
      }

      if (leftPannerRef.current) oL.connect(leftPannerRef.current);
      if (rightPannerRef.current) oR.connect(rightPannerRef.current);

      oL.start();
      oR.start();

      leftOscRef.current = oL;
      rightOscRef.current = oR;
    } else {
      if (leftOscRef.current) { leftOscRef.current.stop(); leftOscRef.current = null; }
      if (rightOscRef.current) { rightOscRef.current.stop(); rightOscRef.current = null; }
    }
  }, [freqPlaying, mainFreq, leftFreq, rightFreq, isBinaural, freqVol]);

  // Sync Isochronic Pulse
  useEffect(() => {
    if (!audioCtxRef.current || !isochronicLfoRef.current || !isochronicLfoGainRef.current || !freqMainGainRef.current) return;
    
    isochronicLfoRef.current.frequency.value = pulseRate;

    isochronicLfoGainRef.current.disconnect();
    
    if (isIsochronic && freqPlaying) {
      // Modulate master volume node
      // We map the square wave LFO [-1, 1] through LFO gain into the main gain param.
      isochronicLfoGainRef.current.gain.value = freqVol / 2; // swing +- half volume
      isochronicLfoGainRef.current.connect(freqMainGainRef.current.gain);
    }
  }, [isIsochronic, pulseRate, freqVol, freqPlaying]);

  // Sync Noises and Natures
  useEffect(() => {
    if (!audioCtxRef.current || !natureMasterGainRef.current) return;

    natureMasterGainRef.current.gain.value = naturePlaying ? 1.0 : 0;

    if (whiteNoiseNodeRef.current._gain) whiteNoiseNodeRef.current._gain.gain.value = noiseVol.white;
    if (pinkNoiseNodeRef.current._gain) pinkNoiseNodeRef.current._gain.gain.value = noiseVol.pink;
    if (brownNoiseNodeRef.current._gain) brownNoiseNodeRef.current._gain.gain.value = noiseVol.brown;

    Object.keys(natureStates).forEach((key) => {
      const state = natureStates[key as keyof typeof natureStates];
      let node = natureNodesRef.current[key];

      // Lazy-init: create the nature node only when first activated
      if (state.active && !node && audioCtxRef.current && natureMasterGainRef.current) {
        const ctx = audioCtxRef.current;
        const masterGain = natureMasterGainRef.current;
        const soundFile = NATURE_SOUND_FILES[key];

        if (soundFile && !soundBuffersRef.current[key]) {
          // Load local MP3 file, decode to AudioBuffer, then wire up
          const gain = ctx.createGain();
          gain.gain.value = state.vol;
          gain.connect(masterGain);
          natureNodesRef.current[key] = { gain, source: null, filter: null, lfo: null, loading: true };

          loadSoundFile(ctx, soundFile)
            .then((audioBuffer) => {
              soundBuffersRef.current[key] = audioBuffer;
              const source = createBufferSource(ctx, audioBuffer);
              source.connect(gain);
              source.start();
              natureNodesRef.current[key] = { gain, source, filter: null, lfo: null };
            })
            .catch((err) => {
              console.warn(`Failed to load ${soundFile}, using procedural:`, err);
              const result = setupProceduralNature(ctx, key);
              result.gain.connect(masterGain);
              natureNodesRef.current[key] = result;
              natureNodesRef.current[key].gain.gain.value = state.vol;
            });
          return;
        } else if (soundFile && soundBuffersRef.current[key]) {
          const gain = ctx.createGain();
          gain.gain.value = state.vol;
          gain.connect(masterGain);
          const source = createBufferSource(ctx, soundBuffersRef.current[key]);
          source.connect(gain);
          source.start();
          natureNodesRef.current[key] = { gain, source, filter: null, lfo: null };
          node = natureNodesRef.current[key];
        } else {
          const result = setupProceduralNature(ctx, key);
          result.gain.connect(masterGain);
          natureNodesRef.current[key] = result;
          node = natureNodesRef.current[key];
        }
      }

      if (node && node.gain && !node.loading) {
        node.gain.gain.value = state.active ? state.vol : 0;
      }
    });

  }, [naturePlaying, noiseVol, natureStates]);

  // Visualizer Animation Loop (enhanced with gradient, glow, mirrored wave)
  useEffect(() => {
    let animationId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dataArray = new Uint8Array(2048);

    const draw = (timestamp: number) => {
      animationId = requestAnimationFrame(draw);
      
      const width = canvas.width = canvas.clientWidth;
      const height = canvas.height = canvas.clientHeight;

      ctx.fillStyle = 'rgba(10, 10, 15, 0.4)';
      ctx.fillRect(0, 0, width, height);

      // Create gradient stroke
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, '#6ee7b7');
      gradient.addColorStop(0.5, '#10b981');
      gradient.addColorStop(1, '#6ee7b7');

      // Glow effect
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 8;

      if (masterAnalyserRef.current && (freqPlaying || naturePlaying)) {
        masterAnalyserRef.current.getByteTimeDomainData(dataArray);
        const bufferLength = masterAnalyserRef.current.frequencyBinCount;
        const sliceWidth = width / bufferLength;

        // Primary waveform
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = gradient;
        ctx.beginPath();
        let x = 0;
        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 128.0;
          const y = (v * height) / 2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }
        ctx.lineTo(width, height / 2);
        ctx.stroke();

        // Secondary mirrored wave (faint, below center)
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.2;
        ctx.strokeStyle = gradient;
        ctx.beginPath();
        x = 0;
        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 128.0;
          const deviation = (v * height) / 2 - height / 2;
          const y = height / 2 - deviation; // mirror
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }
        ctx.lineTo(width, height / 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        // Smooth idle sine animation using timestamp
        const speed = timestamp / 200;

        // Primary idle wave
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = gradient;
        ctx.beginPath();
        for (let x = 0; x < width; x++) {
          const y = height / 2 + Math.sin(x * 0.1 + speed) * 5;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Secondary mirrored idle wave
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.15;
        ctx.strokeStyle = gradient;
        ctx.beginPath();
        for (let x = 0; x < width; x++) {
          const y = height / 2 - Math.sin(x * 0.1 + speed) * 5;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Reset shadow
      ctx.shadowBlur = 0;
    };

    animationId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animationId);
  }, [freqPlaying, naturePlaying]);

  const handleSolfeggio = useCallback((hz: number) => {
    initAudioCtx();
    setMainFreq(hz);
    setLeftFreq(hz);
    setRightFreq(hz + binauralGap);
    if (!freqPlaying) setFreqPlaying(true);
  }, [binauralGap, freqPlaying]);

  const adjustMainFreq = useCallback((val: number) => {
    initAudioCtx();
    const nextFreq = parseFloat((mainFreq + val).toFixed(1));
    setMainFreq(nextFreq);
    setLeftFreq(nextFreq);
    setRightFreq(nextFreq + binauralGap);
  }, [mainFreq, binauralGap]);

  const adjustLeft = useCallback((val: number) => {
    initAudioCtx();
    const nextLeft = parseFloat((leftFreq + val).toFixed(1));
    setLeftFreq(nextLeft);
    setBinauralGap(rightFreq - nextLeft);
  }, [leftFreq, rightFreq]);

  const adjustRight = useCallback((val: number) => {
    initAudioCtx();
    const nextRight = parseFloat((rightFreq + val).toFixed(1));
    setRightFreq(nextRight);
    setBinauralGap(nextRight - leftFreq);
  }, [rightFreq, leftFreq]);

  const toggleFreqPlay = useCallback(() => {
    initAudioCtx();
    setFreqPlaying(prev => !prev);
  }, []);

  const toggleNaturePlay = useCallback(() => {
    initAudioCtx();
    setNaturePlaying(prev => !prev);
  }, []);

  const toggleNatureTrack = useCallback((key: keyof typeof natureStates) => {
    initAudioCtx();
    setNatureStates((prev) => ({
      ...prev,
      [key]: { ...prev[key], active: !prev[key].active }
    }));
  }, []);

  const updateNatureVol = useCallback((key: keyof typeof natureStates, vol: number) => {
    setNatureStates((prev) => ({
      ...prev,
      [key]: { ...prev[key], vol }
    }));
  }, []);

  const getIsochronicText = () => {
    if (pulseRate < 4) return 'Delta (0.1 - 4Hz)';
    if (pulseRate < 8) return 'Theta (4 - 8Hz)';
    if (pulseRate < 13) return 'Alpha (8 - 13Hz)';
    if (pulseRate < 30) return 'Beta (13 - 30Hz)';
    return 'Gamma (30 - 60Hz)';
  };

  // RENDERING OFFLINE WEB AUDIO (stereo, 10 minutes)
  const runOfflineRender = (renderType: 'freq' | 'nature', format: 'wav' | 'mp3') => {
    setIsRendering(true);
    setShowExportModal({isOpen: false, type: 'freq'});

    const sampleRate = 44100;
    const duration = 600; // 10 minutes
    const offlineCtx = new OfflineAudioContext(2, sampleRate * duration, sampleRate);

    if (renderType === 'freq') {
      const toneGain = offlineCtx.createGain();
      toneGain.connect(offlineCtx.destination);

      if (isBinaural) {
        // Stereo binaural: left osc panned fully left, right osc panned fully right
        const panL = offlineCtx.createStereoPanner();
        panL.pan.value = -1;
        panL.connect(toneGain);

        const panR = offlineCtx.createStereoPanner();
        panR.pan.value = 1;
        panR.connect(toneGain);

        const oscL = offlineCtx.createOscillator();
        oscL.type = 'sine';
        oscL.frequency.value = leftFreq;
        oscL.connect(panL);
        oscL.start();

        const oscR = offlineCtx.createOscillator();
        oscR.type = 'sine';
        oscR.frequency.value = rightFreq;
        oscR.connect(panR);
        oscR.start();

        // Set base gain for binaural (each channel gets full volume)
        toneGain.gain.value = freqVol;
      } else {
        const osc = offlineCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = mainFreq;
        osc.connect(toneGain);
        osc.start();
        toneGain.gain.value = freqVol;
      }

      if (isIsochronic) {
        // Fix clipping: set base gain to half, LFO swings between 0 and freqVol
        toneGain.gain.value = freqVol / 2;
        const lfo = offlineCtx.createOscillator();
        lfo.type = 'square';
        lfo.frequency.value = pulseRate;
        const lfoG = offlineCtx.createGain();
        lfoG.gain.value = freqVol / 2; // swings +/- freqVol/2 around the base
        lfo.connect(lfoG);
        lfoG.connect(toneGain.gain);
        lfo.start();
      }
    } else {
      const master = offlineCtx.createGain();
      master.gain.value = 1.0;
      master.connect(offlineCtx.destination);

      const whiteSrc = createWhiteNoise(offlineCtx);
      const whiteG = offlineCtx.createGain();
      whiteG.gain.value = noiseVol.white;
      whiteSrc.connect(whiteG);
      whiteG.connect(master);
      whiteSrc.start();

      const pinkSrc = createPinkNoise(offlineCtx);
      const pinkG = offlineCtx.createGain();
      pinkG.gain.value = noiseVol.pink;
      pinkSrc.connect(pinkG);
      pinkG.connect(master);
      pinkSrc.start();

      const brownSrc = createBrownNoise(offlineCtx);
      const brownG = offlineCtx.createGain();
      brownG.gain.value = noiseVol.brown;
      brownSrc.connect(brownG);
      brownG.connect(master);
      brownSrc.start();

      Object.keys(natureStates).forEach((key) => {
        const state = natureStates[key as keyof typeof natureStates];
        if (state.active) {
          const cachedBuffer = soundBuffersRef.current[key];
          if (cachedBuffer) {
            const numCh = cachedBuffer.numberOfChannels;
            const offBuf = offlineCtx.createBuffer(numCh, cachedBuffer.length, cachedBuffer.sampleRate);
            for (let ch = 0; ch < numCh; ch++) {
              offBuf.copyToChannel(cachedBuffer.getChannelData(ch), ch);
            }
            const src = offlineCtx.createBufferSource();
            src.buffer = offBuf;
            src.loop = true;
            const g = offlineCtx.createGain();
            g.gain.value = state.vol;
            src.connect(g);
            g.connect(master);
            src.start();
          } else {
            const { gain } = setupProceduralNature(offlineCtx, key);
            gain.gain.value = state.vol;
            gain.connect(master);
          }
        }
      });
    }

    offlineCtx.startRendering().then((renderedBuffer) => {
      if (format === 'mp3') {
        encodeMp3(renderedBuffer, renderType);
      } else {
        const buffer = encodeWAV(renderedBuffer);
        const blob = new Blob([buffer], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = renderType === 'freq' ? 'neurosync_frequency.wav' : 'neurosync_nature.wav';
        link.click();
        URL.revokeObjectURL(url);
        setIsRendering(false);
      }
    }).catch(err => {
      console.error(err);
      setIsRendering(false);
    });
  };

  // Real MP3 encoding using lamejs with chunked processing
  const encodeMp3 = (renderedBuffer: AudioBuffer, renderType: 'freq' | 'nature') => {
    const sampleRate = renderedBuffer.sampleRate;
    const numChannels = renderedBuffer.numberOfChannels;
    const kbps = 192;
    const encoder = new lamejs.Mp3Encoder(numChannels, sampleRate, kbps);
    const mp3Data: Uint8Array[] = [];

    // Convert Float32 [-1,1] to Int16
    const floatToInt16 = (float32: Float32Array): Int16Array => {
      const int16 = new Int16Array(float32.length);
      for (let i = 0; i < float32.length; i++) {
        const s = Math.max(-1, Math.min(1, float32[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return int16;
    };

    const leftF32 = renderedBuffer.getChannelData(0);
    const rightF32 = numChannels > 1 ? renderedBuffer.getChannelData(1) : leftF32;
    const leftInt16 = floatToInt16(leftF32);
    const rightInt16 = floatToInt16(rightF32);

    const totalSamples = leftInt16.length;
    const chunkSize = 1152;
    let offset = 0;

    // Chunked encoding via setTimeout to avoid UI freeze
    const encodeChunk = () => {
      const end = Math.min(offset + chunkSize * 50, totalSamples); // 50 chunks per tick
      while (offset < end) {
        const remaining = totalSamples - offset;
        const len = Math.min(chunkSize, remaining);
        const leftChunk = leftInt16.subarray(offset, offset + len);
        const rightChunk = rightInt16.subarray(offset, offset + len);

        let mp3buf: Uint8Array;
        if (numChannels === 2) {
          mp3buf = encoder.encodeBuffer(leftChunk, rightChunk);
        } else {
          mp3buf = encoder.encodeBuffer(leftChunk);
        }
        if (mp3buf.length > 0) {
          mp3Data.push(mp3buf);
        }
        offset += len;
      }

      if (offset < totalSamples) {
        setTimeout(encodeChunk, 0);
      } else {
        // Flush remaining data
        const flushed: Uint8Array = encoder.flush();
        if (flushed.length > 0) {
          mp3Data.push(flushed);
        }

        const blob = new Blob(mp3Data as BlobPart[], { type: 'audio/mp3' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = renderType === 'freq' ? 'neurosync_frequency.mp3' : 'neurosync_nature.mp3';
        link.click();
        URL.revokeObjectURL(url);
        setIsRendering(false);
      }
    };

    encodeChunk();
  };

  return (
    <div className={`min-h-screen font-sans bg-gradient-to-br from-neutral-900 via-neutral-950 to-zinc-900 text-white pb-20 overflow-x-hidden ${lang === 'ar' ? 'rtl' : 'ltr'}`}>
      
      {/* HEADER BAR */}
      <header className="sticky top-0 z-30 w-full p-4 backdrop-blur-xl bg-neutral-900/60 border-b border-white/10 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-emerald-400 rounded-full animate-pulse shadow-[0_0_10px_#10b981]" />
          <h1 className="text-xl font-bold tracking-wider text-emerald-400">NEUROSYNC</h1>
          <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full border ${isOnline ? 'text-emerald-400/70 border-emerald-500/30 bg-emerald-500/10' : 'text-amber-400/70 border-amber-500/30 bg-amber-500/10'}`}>
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>

        <button 
          onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
          className="bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/20 text-sm font-medium hover:bg-white/20 transition-all cursor-pointer"
        >
          {lang === 'en' ? 'AR | العربية' : 'EN | English'}
        </button>
      </header>

      {isRendering && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex flex-col items-center justify-center">
          <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
          <h3 className="text-emerald-400 mt-4 font-bold text-lg">Rendering 10-minute track...</h3>
        </div>
      )}

      {showExportModal.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex flex-center items-center justify-center p-4">
          <div className="bg-neutral-900 border border-white/10 rounded-3xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="text-lg font-bold mb-4">{t.mp3Popup}</h3>
            <button 
              onClick={() => runOfflineRender(showExportModal.type, 'wav')}
              className="w-full bg-emerald-500 hover:bg-emerald-600 font-bold py-3 rounded-xl mb-3 transition-all cursor-pointer"
            >
              Export as High-Quality WAV
            </button>
            <button 
              onClick={() => runOfflineRender(showExportModal.type, 'mp3')}
              className="w-full bg-white/10 hover:bg-white/20 font-bold py-3 rounded-xl transition-all cursor-pointer"
            >
              Export as Dynamic MP3
            </button>
            <button 
              onClick={() => setShowExportModal({ isOpen: false, type: 'freq' })}
              className="w-full mt-4 text-neutral-400 text-sm cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <main className="px-4 max-w-md mx-auto mt-6 flex flex-col gap-6">

        {/* SECTION: FREQUENCY LAB */}
        <section className="bg-neutral-900/50 backdrop-blur-xl border border-purple-500/20 rounded-3xl p-5 shadow-2xl section-enter">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full bg-purple-500 shadow-[0_0_8px_#a855f7]" />
            <h2 className="text-lg font-bold text-purple-400">{t.frequencyLab}</h2>
          </div>

          {/* VISUALIZER SCREEN */}
          <div className="mb-5 bg-black/80 rounded-2xl p-2 border border-emerald-500/30 h-32 flex items-center justify-center relative overflow-hidden shadow-[inset_0_0_15px_rgba(0,0,0,0.5)]">
            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
            <div className="absolute top-1 left-2 text-[10px] text-emerald-400/50 uppercase font-mono tracking-wider">{t.scopeLabel}</div>
          </div>

          {/* MAIN FREQ */}
          <div className="mb-5">
            <div className="flex justify-between items-center mb-1">
              <span className="text-sm font-medium text-neutral-300">{t.mainFreq}</span>
              <span className="text-emerald-400 font-mono font-bold text-lg">{mainFreq.toFixed(1)}Hz</span>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => adjustMainFreq(-0.1)} className="bg-white/10 h-10 w-10 flex items-center justify-center font-bold text-xl rounded-xl border border-white/20 active:scale-95 transition-transform cursor-pointer">-</button>
              <input 
                type="range" min="20" max="1000" step="0.1" 
                value={mainFreq} 
                onChange={(e) => {
                  initAudioCtx();
                  const val = parseFloat(e.target.value);
                  setMainFreq(val);
                  setLeftFreq(val);
                  setRightFreq(val + binauralGap);
                }} 
                className="w-full accent-emerald-500 h-2 bg-neutral-800 rounded-lg cursor-pointer"
              />
              <button onClick={() => adjustMainFreq(0.1)} className="bg-white/10 h-10 w-10 flex items-center justify-center font-bold text-xl rounded-xl border border-white/20 active:scale-95 transition-transform cursor-pointer">+</button>
            </div>
          </div>

          {/* FREQ VOL */}
          <div className="mb-5">
            <div className="flex justify-between items-center mb-1">
              <span className="text-sm font-medium text-neutral-300">{t.freqVol}</span>
              <span className="text-neutral-400 font-mono font-bold">{Math.round(freqVol * 100)}%</span>
            </div>
            <input 
              type="range" min="0" max="1" step="0.01" 
              value={freqVol} 
              onChange={(e) => setFreqVol(parseFloat(e.target.value))} 
              className="w-full accent-emerald-500 h-2 bg-neutral-800 rounded-lg cursor-pointer"
            />
          </div>

          {/* BINAURAL LAB */}
          <div className="border-t border-white/10 pt-4 mb-4">
            <div className="flex justify-between items-center mb-3">
              <span className="text-sm font-bold text-white">{t.binauralSys}</span>
              <div className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${isBinaural ? 'bg-emerald-500' : 'bg-neutral-800'}`} onClick={() => setIsBinaural(!isBinaural)}>
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isBinaural ? 'translate-x-6' : 'translate-x-1'}`} />
              </div>
            </div>

            {isBinaural && (
              <div className="flex flex-col gap-4 bg-black/30 p-3 rounded-2xl animate-fade-in">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs text-neutral-400">{t.leftEar}</span>
                    <span className="text-xs text-emerald-400 font-mono">{leftFreq.toFixed(1)}Hz</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => adjustLeft(-0.1)} className="bg-white/10 h-8 w-8 flex items-center justify-center font-bold text-lg rounded-lg border border-white/10 cursor-pointer">-</button>
                    <input type="range" min="20" max="1000" step="0.1" value={leftFreq} onChange={(e) => { initAudioCtx(); setLeftFreq(parseFloat(e.target.value)); setBinauralGap(rightFreq - parseFloat(e.target.value)); }} className="w-full accent-emerald-500 h-2 bg-neutral-800 rounded-lg cursor-pointer" />
                    <button onClick={() => adjustLeft(0.1)} className="bg-white/10 h-8 w-8 flex items-center justify-center font-bold text-lg rounded-lg border border-white/10 cursor-pointer">+</button>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs text-neutral-400">{t.rightEar}</span>
                    <span className="text-xs text-emerald-400 font-mono">{rightFreq.toFixed(1)}Hz</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => adjustRight(-0.1)} className="bg-white/10 h-8 w-8 flex items-center justify-center font-bold text-lg rounded-lg border border-white/10 cursor-pointer">-</button>
                    <input type="range" min="20" max="1000" step="0.1" value={rightFreq} onChange={(e) => { initAudioCtx(); setRightFreq(parseFloat(e.target.value)); setBinauralGap(parseFloat(e.target.value) - leftFreq); }} className="w-full accent-emerald-500 h-2 bg-neutral-800 rounded-lg cursor-pointer" />
                    <button onClick={() => adjustRight(0.1)} className="bg-white/10 h-8 w-8 flex items-center justify-center font-bold text-lg rounded-lg border border-white/10 cursor-pointer">+</button>
                  </div>
                </div>
                <div className="text-center text-xs text-emerald-400 font-bold bg-emerald-500/10 py-1 rounded-lg">Gap: {Math.abs(rightFreq - leftFreq).toFixed(1)}Hz</div>
              </div>
            )}
          </div>

          {/* ISOCHRONIC LAB */}
          <div className="border-t border-white/10 pt-4">
            <div className="flex justify-between items-center mb-3">
              <span className="text-sm font-bold text-white">{t.isochronicPulse}</span>
              <div className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${isIsochronic ? 'bg-emerald-500' : 'bg-neutral-800'}`} onClick={() => setIsIsochronic(!isIsochronic)}>
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isIsochronic ? 'translate-x-6' : 'translate-x-1'}`} />
              </div>
            </div>

            {isIsochronic && (
              <div className="bg-black/30 p-3 rounded-2xl animate-fade-in">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-neutral-400">{t.pulseRate}</span>
                  <span className="text-xs font-bold text-emerald-400 font-mono">{pulseRate.toFixed(1)}Hz</span>
                </div>
                <input 
                  type="range" min="0.1" max="60" step="0.1" 
                  value={pulseRate} 
                  onChange={(e) => setPulseRate(parseFloat(e.target.value))} 
                  className="w-full accent-emerald-500 h-2 bg-neutral-800 rounded-lg cursor-pointer"
                />
                <div className="mt-2 text-center text-xs text-emerald-400 font-bold bg-emerald-500/10 py-1 rounded-lg">
                  {getIsochronicText()}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SECTION: SOLFEGGIO PRESETS */}
        <section className="bg-neutral-900/50 backdrop-blur-xl border border-white/10 rounded-3xl p-5 shadow-2xl section-enter">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full bg-sky-500" />
            <h2 className="text-sm font-bold text-neutral-200">{t.solfeggio}</h2>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {solfeggioPresets.map((p) => (
              <button 
                key={p.f}
                onClick={() => handleSolfeggio(p.f)}
                className={`text-xs py-2.5 px-2 rounded-xl border transition-all text-left flex flex-col justify-center font-medium cursor-pointer active:scale-95 ${mainFreq === p.f ? 'bg-emerald-500 text-black border-emerald-500 font-bold shadow-[0_0_10px_#10b981]' : 'bg-white/10 text-neutral-200 border-white/20'}`}
              >
                <span className="font-mono font-bold text-sm">{p.f}Hz</span>
                <span className="opacity-80 text-[10px] truncate">{p.l}</span>
              </button>
            ))}
          </div>
        </section>

        {/* SECTION: NOISE & NATURE MIXER */}
        <section className="bg-neutral-900/50 backdrop-blur-xl border border-orange-500/20 rounded-3xl p-5 shadow-2xl section-enter">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full bg-orange-500 shadow-[0_0_8px_#f97316]" />
            <h2 className="text-lg font-bold text-orange-400">{t.noiseNatureMixer}</h2>
          </div>

          <div className="mb-5 bg-black/30 p-3 rounded-2xl">
            <h3 className="text-xs font-bold text-white mb-2">{t.coloredNoise}</h3>
            {(['white', 'pink', 'brown'] as const).map((type) => (
              <div key={type} className="mb-3 last:mb-0">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-neutral-300">{type === 'white' ? t.whiteNoise : type === 'pink' ? t.pinkNoise : t.brownNoise}</span>
                  <span className="text-xs text-emerald-400 font-mono">{Math.round(noiseVol[type] * 100)}%</span>
                </div>
                <input 
                  type="range" min="0" max="1" step="0.01" 
                  value={noiseVol[type]} 
                  onChange={(e) => {
                    initAudioCtx();
                    setNoiseVol(prev => ({ ...prev, [type]: parseFloat(e.target.value) }));
                    if (!naturePlaying) setNaturePlaying(true);
                  }} 
                  className="w-full accent-emerald-500 h-2 bg-neutral-800 rounded-lg cursor-pointer"
                />
              </div>
            ))}
          </div>

          <h3 className="text-xs font-bold text-white mb-2">{t.natureScenes}</h3>
          <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
            {Object.keys(natureStates).map((key) => {
              const state = natureStates[key as keyof typeof natureStates];
              return (
                <div key={key} className="bg-black/30 p-3 rounded-xl border border-white/5 flex flex-col gap-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium text-neutral-300">{t[key as keyof typeof translations.en]}</span>
                    <button 
                      onClick={() => toggleNatureTrack(key as keyof typeof natureStates)}
                      className={`h-7 w-12 rounded-full relative transition-colors cursor-pointer ${state.active ? 'bg-emerald-500' : 'bg-neutral-800'}`}
                    >
                      <span className={`h-5 w-5 bg-white rounded-full absolute top-1 transition-all ${state.active ? 'right-1' : 'left-1'}`} />
                    </button>
                  </div>
                  {state.active && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-neutral-500 font-mono">{Math.round(state.vol * 100)}%</span>
                      <input 
                        type="range" min="0" max="1" step="0.01" 
                        value={state.vol} 
                        onChange={(e) => updateNatureVol(key as keyof typeof natureStates, parseFloat(e.target.value))} 
                        className="w-full accent-emerald-500 h-2 bg-neutral-800 rounded-lg cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION: MASTER AND DOWNLOAD SYSTEMS */}
        <section className="bg-neutral-900/50 backdrop-blur-xl border border-emerald-500/20 rounded-3xl p-5 mb-10 shadow-2xl section-enter">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]" />
            <h2 className="text-lg font-bold text-emerald-400">{t.masterSys}</h2>
          </div>

          <div className="flex flex-col gap-3">
            <button 
              onClick={toggleFreqPlay}
              className={`w-full py-4 font-bold rounded-2xl flex items-center justify-center gap-2 border shadow-lg transition-all active:scale-95 cursor-pointer ${freqPlaying ? 'bg-emerald-500 text-black border-emerald-400 shadow-[0_0_20px_#10b981]' : 'bg-white/10 text-neutral-300 border-white/20'}`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              {t.play}
            </button>

            <button 
              onClick={toggleNaturePlay}
              className={`w-full py-4 font-bold rounded-2xl flex items-center justify-center gap-2 border shadow-lg transition-all active:scale-95 cursor-pointer ${naturePlaying ? 'bg-emerald-500 text-black border-emerald-400 shadow-[0_0_20px_#10b981]' : 'bg-white/10 text-neutral-300 border-white/20'}`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              {t.playNature}
            </button>

            <div className="border-t border-white/10 my-1"></div>

            <button 
              onClick={() => { initAudioCtx(); setShowExportModal({ type: 'freq', isOpen: true }); }}
              className="w-full py-3.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-2xl flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              {t.downloadFreq}
            </button>

            <button 
              onClick={() => { initAudioCtx(); setShowExportModal({ type: 'nature', isOpen: true }); }}
              className="w-full py-3.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-2xl flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              {t.downloadNature}
            </button>
          </div>
        </section>

      </main>
    </div>
  );
}
