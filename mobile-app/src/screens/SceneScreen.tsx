import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Image, TextInput, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BigButton from '../components/BigButton';
import colors from '../styles/colors';
import { Camera, CameraType, CameraCapturedPicture } from 'expo-camera';
const CameraAny: any = Camera;
import * as Speech from 'expo-speech';
// require expo-av only when available (native). Avoid top-level import to prevent web bundler errors when expo-av isn't installed.
import { Platform } from 'react-native';
let Audio: any = null;
try {
  // eslint-disable-next-line global-require
  Audio = require('expo-av').Audio;
} catch (e) {
  Audio = null;
}
import AsyncStorage from '@react-native-async-storage/async-storage';
import AudioVisualizer from '../components/AudioVisualizer';

// avoid relying on navigation stack types in this file to keep the example simple
export default function SceneScreen({ navigation }: any) {
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  // separate state for bridge-provided preview (object URL)
  const [bridgePreviewUrl, setBridgePreviewUrl] = useState<string | null>(null);
  const [lastDescription, setLastDescription] = useState<string | null>(null);
  const [objectQuery, setObjectQuery] = useState<string>('');
  const [cameraType, setCameraType] = useState<CameraType>(CameraType.back);
  const cameraRef = useRef<any>(null);
  // Microphone refs/state
  const [micListening, setMicListening] = useState(false);
  const [amplitude, setAmplitude] = useState<number>(0);
  const [peakAmplitude, setPeakAmplitude] = useState<number>(0);
  const audioContextRef = useRef<any>(null);
  const analyserRef = useRef<any>(null);
  const mediaStreamRef = useRef<any>(null);
  const recordingRef = useRef<any>(null);
  const micIntervalRef = useRef<any>(null);
  const peakIntervalRef = useRef<any>(null);
  const SMOOTH_ALPHA = 0.18; // exponential smoothing factor
  const [useBridge, setUseBridge] = useState<boolean>(false);
  const [bridgeUrl, setBridgeUrl] = useState<string>('http://192.168.1.100:8090');
  const [bridgeAvailable, setBridgeAvailable] = useState<boolean>(false);
  const [availablePorts, setAvailablePorts] = useState<any[]>([]);
  const [selectedPort, setSelectedPort] = useState<string | null>(null);

  // map 0..1 amplitude to a smooth color gradient (green -> yellow -> red)
  function amplitudeToColor(a: number) {
    const v = Math.max(0, Math.min(1, Number.isFinite(a) ? a : 0));
    if (v < 0.5) {
      const t = v / 0.5;
      // green (92,184,92) -> yellow (240,173,78)
      const r = Math.round(92 * (1 - t) + 240 * t);
      const g = Math.round(184 * (1 - t) + 173 * t);
      const b = Math.round(92 * (1 - t) + 78 * t);
      return `rgb(${r},${g},${b})`;
    }
    const t = (v - 0.5) / 0.5;
    // yellow -> red (217,83,79)
    const r = Math.round(240 * (1 - t) + 217 * t);
    const g = Math.round(173 * (1 - t) + 83 * t);
    const b = Math.round(78 * (1 - t) + 79 * t);
    return `rgb(${r},${g},${b})`;
  }

  useEffect(() => {
    (async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      setHasPermission(status === 'granted');
    })();

    // load last description if available
    (async () => {
      try {
        const raw = await AsyncStorage.getItem('@last_description');
        if (raw) setLastDescription(raw);
      } catch (e) {
        // ignore
      }
    })();
  }, []);

  // Poll bridge if enabled
  useEffect(() => {
    let timer: any = null;
    async function poll() {
      if (!useBridge || !bridgeUrl) return;
      try {
        const res = await fetch(`${bridgeUrl.replace(/\/+$/, '')}/latest.jpg`);
        if (res.ok) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          // release previous object URL to avoid memory leaks
          if (bridgePreviewUrl) {
            try { URL.revokeObjectURL(bridgePreviewUrl); } catch (e) { /* ignore */ }
          }
          setBridgePreviewUrl(url);
        }
      } catch (e) {
        // ignore
      }
      timer = setTimeout(poll, 800);
    }
    poll();
    return () => { if (timer) clearTimeout(timer); };
  }, [useBridge, bridgeUrl]);

  // Probe bridge availability separately so we can enable/disable the Connect button
  useEffect(() => {
    let probeTimer: any = null;
    async function probe() {
      if (!bridgeUrl) {
        setBridgeAvailable(false);
        probeTimer = setTimeout(probe, 3000);
        return;
      }
      const base = bridgeUrl.replace(/\/+$/, '');
      try {
        // Prefer querying the bridge for available serial ports
        const portsRes = await fetch(`${base}/ports`, { method: 'GET' });
        if (portsRes && portsRes.ok) {
          const body = await portsRes.json();
          const ports = body && body.ports ? body.ports : [];
          // consider bridge 'available' for connection if any COM path exists
          const hasCOM = Array.isArray(ports) && ports.length > 0;
          setBridgeAvailable(!!hasCOM);
          probeTimer = setTimeout(probe, 3000);
          return;
        }
      } catch (e) {
        // ignore and fallback to probing latest.jpg
      }

      // Fallback: probe the latest.jpg endpoint (older bridge versions)
      try {
        const url = `${base}/latest.jpg`;
        let ok = false;
        try {
          const head = await fetch(url, { method: 'HEAD' });
          ok = head.ok;
        } catch (e) {
          const controller = new AbortController();
          const id = setTimeout(() => controller.abort(), 2000);
          try {
            const r = await fetch(url, { method: 'GET', signal: controller.signal });
            ok = r.ok;
          } catch (ee) {
            ok = false;
          } finally {
            clearTimeout(id);
          }
        }
        setBridgeAvailable(ok);
      } catch (e) {
        setBridgeAvailable(false);
      }
      probeTimer = setTimeout(probe, 3000);
    }
    probe();
    return () => { if (probeTimer) clearTimeout(probeTimer); };
  }, [bridgeUrl]);

  // Fetch list of ports on demand (called by UI)
  async function fetchPorts() {
    if (!bridgeUrl) return;
    try {
      const res = await fetch(`${bridgeUrl.replace(/\/+$/, '')}/ports`);
      if (!res.ok) {
        setAvailablePorts([]);
        return;
      }
      const body = await res.json();
      const ports = body && body.ports ? body.ports : [];
      setAvailablePorts(ports);
      // default-select first
      if (Array.isArray(ports) && ports.length > 0) {
        const first = ports[0];
        // choose a sensible identifier (path or comName)
        const id = first.path || first.comName || first.serialNumber || JSON.stringify(first);
        setSelectedPort(id);
      }
    } catch (e) {
      setAvailablePorts([]);
    }
  }

  async function openSelectedPort() {
    if (!bridgeUrl || !selectedPort) return;
    try {
      await fetch(`${bridgeUrl.replace(/\/+$/, '')}/open`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ port: selectedPort })
      });
      // re-probe availability after open
      setTimeout(() => { /* allow bridge a moment */ fetchPorts(); }, 800);
    } catch (e) {
      // ignore
    }
  }

  async function captureAndDescribe() {
    if (!cameraRef.current) return;
    setBusy(true);
    try {
  const pic: CameraCapturedPicture = await cameraRef.current.takePictureAsync({ quality: 0.6 });
  const uri = pic.uri;
  // capturing a photo should update the captured-photo state, not overwrite bridge preview
  setPhotoUri(uri);

      // Placeholder for a vision API call using the captured image URI
      const description = await mockDescribeSceneFromUri(uri);

      // Persist last description
      try {
        await AsyncStorage.setItem('@last_description', description);
        setLastDescription(description);
      } catch (e) {
        console.warn('Failed to save last description', e);
      }

      // Read settings
      let rate = 1.0;
      try {
        const raw = await AsyncStorage.getItem('@user_settings');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.speechRate) rate = parsed.speechRate;
        }
      } catch (e) {
        // ignore and use default
      }

      // Speak the description
      Speech.speak(description, { language: 'en', rate });
    } catch (e) {
      console.warn('Failed to capture photo', e);
    } finally {
      setBusy(false);
    }
  }

  async function repeatLast() {
    try {
      const raw = await AsyncStorage.getItem('@last_description');
      if (raw) {
        let rate = 1.0;
        const sraw = await AsyncStorage.getItem('@user_settings');
        if (sraw) {
          const parsed = JSON.parse(sraw);
          if (parsed && parsed.speechRate) rate = parsed.speechRate;
        }
        Speech.speak(raw, { rate });
        setLastDescription(raw);
        return;
      }
      Speech.speak('No previous description available. Please describe a scene first.', { rate: 1.0 });
    } catch (e) {
      console.warn('Error repeating last description', e);
    }
  }

  async function searchLastForObject() {
    if (!objectQuery || objectQuery.trim().length === 0) {
      Speech.speak('Please enter an object name to search for.');
      return;
    }
    try {
      const raw = lastDescription || (await AsyncStorage.getItem('@last_description'));
      if (!raw) {
        Speech.speak('No previous description available. Please describe a scene first.');
        return;
      }
      const found = raw.toLowerCase().includes(objectQuery.trim().toLowerCase());
      if (found) {
        Speech.speak(`I detected ${objectQuery} in the last scene.`);
      } else {
        Speech.speak(`I did not detect ${objectQuery} in the last scene.`);
      }
    } catch (e) {
      console.warn('Error searching last description', e);
      Speech.speak('An error occurred while searching.');
    }
  }

  async function mockDescribeSceneFromUri(_uri: string) {
    // TODO: replace with real model call. For now return a simple placeholder scene description.
    await new Promise((r) => setTimeout(r, 600));
    return 'I see a living room. There is a couch to your left, a coffee table in front of you, and a door on the far wall.';
  }

  // Microphone helpers
  async function startMic() {
    try {
      if (Platform.OS === 'web') {
        if (!audioContextRef.current) audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        const stream = await (navigator.mediaDevices as any).getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const src = audioContextRef.current.createMediaStreamSource(stream);
        const analyser = audioContextRef.current.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        analyserRef.current = analyser;
        setMicListening(true);
        const data = new Uint8Array(analyser.frequencyBinCount);
        function tick() {
          analyser.getByteFrequencyData(data);
          // approximate amplitude 0..1
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const raw = sum / data.length / 255;
          // exponential smoothing
          setAmplitude((prev) => {
            const sm = prev * (1 - SMOOTH_ALPHA) + raw * SMOOTH_ALPHA;
            setPeakAmplitude((p) => Math.max(p, sm));
            return sm;
          });
          micIntervalRef.current = requestAnimationFrame(tick);
        }
        tick();
        // start peak decay loop
        if (peakIntervalRef.current) {
          try { cancelAnimationFrame(peakIntervalRef.current); } catch (e) { /* ignore */ }
          peakIntervalRef.current = null;
        }
        const decay = () => {
          setPeakAmplitude((p) => Math.max(0, p - 0.008));
          peakIntervalRef.current = requestAnimationFrame(decay);
        };
        peakIntervalRef.current = requestAnimationFrame(decay);
      } else {
        // native fallback using expo-av Recording status (no direct amplitude, poll duration as proxy)
        await Audio.requestPermissionsAsync();
        const recording = new Audio.Recording();
        await recording.prepareToRecordAsync(Audio.RECORDING_OPTIONS_PRESET_LOW_QUALITY);
        await recording.startAsync();
        recordingRef.current = recording;
        setMicListening(true);
        micIntervalRef.current = setInterval(async () => {
          try {
            const status = await recording.getStatusAsync();
            const amp = ((status.durationMillis % 500) / 500) * 0.6;
            setAmplitude((prev) => {
              const sm = prev * (1 - SMOOTH_ALPHA) + amp * SMOOTH_ALPHA;
              setPeakAmplitude((p) => Math.max(p, sm));
              return sm;
            });
          } catch (e) {
            // ignore
          }
        }, 100);
        // native peak decay
        if (peakIntervalRef.current) { clearInterval(peakIntervalRef.current); }
        peakIntervalRef.current = setInterval(() => {
          setPeakAmplitude((p) => Math.max(0, p - 0.02));
        }, 150);
      }
    } catch (e) {
      console.warn('Failed to start mic', e);
    }
  }

  async function stopMic() {
    try {
      if (Platform.OS === 'web') {
        if (micIntervalRef.current) cancelAnimationFrame(micIntervalRef.current);
        micIntervalRef.current = null;
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t: any) => t.stop());
          mediaStreamRef.current = null;
        }
        if (analyserRef.current) analyserRef.current.disconnect();
        analyserRef.current = null;
        setAmplitude(0);
        if (peakIntervalRef.current) { try { cancelAnimationFrame(peakIntervalRef.current); } catch(e){ } }
        peakIntervalRef.current = null;
        setPeakAmplitude(0);
        setMicListening(false);
      } else {
        if (micIntervalRef.current) clearInterval(micIntervalRef.current);
        micIntervalRef.current = null;
        if (recordingRef.current) {
          try { await recordingRef.current.stopAndUnloadAsync(); } catch (e) { /* ignore */ }
          recordingRef.current = null;
        }
        setAmplitude(0);
        if (peakIntervalRef.current) clearInterval(peakIntervalRef.current);
        peakIntervalRef.current = null;
        setPeakAmplitude(0);
        setMicListening(false);
      }
    } catch (e) {
      console.warn('Failed to stop mic', e);
    }
  }

  if (hasPermission === null) return <View style={styles.center}><ActivityIndicator /></View>;
  if (hasPermission === false) return <View style={styles.center}><Text>No access to camera</Text></View>;

  return (
    <View style={styles.container}>
      <View style={styles.cameraContainer}>
        {/* Keep the device camera component mounted when possible so preview stays on-page */}
        <CameraAny style={styles.camera} ref={(ref: any) => (cameraRef.current = ref)} type={cameraType} />
        {/* Speaker overlay for deaf/hard-of-hearing UX: centered and pulses when mic active */}
        {micListening ? (
          <View style={[styles.speakerOverlay, { transform: [{ scale: 1 + amplitude * 0.6 }], opacity: 0.9 }]}> 
            <Text style={styles.speakerIcon}>🔊</Text>
          </View>
        ) : null}
        {/* If bridge mode is enabled, overlay the latest bridge frame inside the same camera area */}
        {useBridge && bridgePreviewUrl ? (
          <Image source={{ uri: bridgePreviewUrl }} style={[styles.camera, { position: 'absolute', top: 0, left: 0 }]} />
        ) : null}
        {useBridge && !bridgePreviewUrl ? (
          <View style={[styles.camera, { position: 'absolute', top: 0, left: 0, alignItems: 'center', justifyContent: 'center' }]}>
            <Text style={{ textAlign: 'center', padding: 8 }}>Connecting to bridge at {bridgeUrl}...</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.controls}>
        <BigButton title="find bathroom" onPress={() => setCameraType((t) => (t === CameraType.back ? CameraType.front : CameraType.back))} />
        <BigButton title={busy ? 'Working...' : 'Capture & Describe'} onPress={captureAndDescribe} />
        <BigButton title="Repeat Last" onPress={repeatLast} />
      </View>

      {/* Microphone control + visualizer */}
      <View style={styles.microphoneRow}>
        <BigButton title={micListening ? 'Stop Mic' : 'Start Mic'} onPress={() => {
          if (micListening) stopMic(); else startMic();
        }} />
        <View style={styles.meterContainer}>
          <View style={[styles.meterBar, { width: `${Math.min(100, Math.max(0, amplitude * 100))}%`, backgroundColor: amplitudeToColor(amplitude) }]} />
          {/* peak indicator */}
          <View style={[styles.peakMarker, { left: `${Math.min(100, Math.max(0, peakAmplitude * 100))}%` }]} />
        </View>
      </View>

      {/* Audio spectrum visualizer (uses AnalyserNode on web; fallback levels on native) */}
      <View style={{ paddingHorizontal: 12, paddingTop: 6 }}>
        <AudioVisualizer analyser={analyserRef.current} audioContext={audioContextRef.current} mediaStream={mediaStreamRef.current} levels={new Array(24).fill(amplitude)} barCount={24} />
      </View>

      {photoUri ? (
        <Image source={{ uri: photoUri }} style={styles.preview} />
      ) : null}

      <View style={styles.searchBox}>
        <TextInput
          placeholder="Enter object to find (e.g., chair)"
          value={objectQuery}
          onChangeText={setObjectQuery}
          style={styles.input}
          accessibilityLabel="Object to find"
        />
        <BigButton title="Search" onPress={searchLastForObject} />

        
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  cameraContainer: { flex: 1 },
  camera: { flex: 1 },
  controls: { padding: 12, flexDirection: 'row', justifyContent: 'space-around', flexWrap: 'wrap', gap: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  preview: { width: '100%', height: 200, resizeMode: 'cover' },
  searchBox: { padding: 12, borderTopWidth: 1, borderColor: '#ddd' },
  input: { borderWidth: 1, borderColor: '#ccc', padding: 8, marginBottom: 8, borderRadius: 6 },
  portRow: { padding: 10, borderRadius: 6, borderWidth: 1, borderColor: '#ccc', marginBottom: 6 },
  portRowSelected: { backgroundColor: '#007aff', borderColor: '#007aff' },
  microphoneRow: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  meterContainer: { flex: 1, height: 18, backgroundColor: '#eee', borderRadius: 6, overflow: 'hidden' },
  meterBar: { height: '100%', width: '0%', backgroundColor: '#5cb85c' },
  peakMarker: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: '#222', opacity: 0.9 },
  speakerOverlay: { position: 'absolute', alignSelf: 'center', top: '42%', width: 96, height: 96, borderRadius: 48, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  speakerIcon: { fontSize: 36 },
});
