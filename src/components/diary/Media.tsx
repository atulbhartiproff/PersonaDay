import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { type AudioPlayer, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState, RecordingPresets, AudioModule, setAudioModeAsync } from 'expo-audio';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { randomUUID } from 'expo-crypto';
import { Body, Button, Meta, Pulse, Row, showError } from './kit';
import { useAppearance, useCalmMotion } from '../../hooks/useAppearance';
import { colour, radius, space } from '../../domain/theme';
import { importMedia, mediaFile, mediaUri } from '../../services/media';
import type { Attachment } from '../../domain/models';
import { File } from 'expo-file-system';

export function Photo({ file, compact = false }: { file: string; compact?: boolean }) {
  const { background } = useAppearance();
  const reduced = useCalmMotion();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed) return <Body muted>Image unavailable</Body>;
  return <>
    <Pressable accessibilityRole="imagebutton" accessibilityLabel="Open image" onPress={() => setOpen(true)}>
      <Image source={mediaUri(file)} style={compact ? style.thumb : style.photo} contentFit="cover"
        recyclingKey={file} onError={() => setFailed(true)} />
    </Pressable>
    {open && <Modal visible animationType={reduced ? 'none' : 'fade'} onRequestClose={() => setOpen(false)}>
      <SafeAreaView style={[style.viewer, { backgroundColor: background }]}>
        <Button label="Close image" onPress={() => setOpen(false)} />
        <Image source={mediaUri(file)} style={style.full} contentFit="contain" />
      </SafeAreaView>
    </Modal>}
  </>;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

let currentPlayer: AudioPlayer | undefined;

function Player({ file, duration }: { file: string; duration: number | null }) {
  const player = useAudioPlayer(mediaUri(file), { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const pause = useCallback(() => {
    if (currentPlayer !== player) return;
    currentPlayer = undefined;
    try { player.pause(); } catch { /* The audio hook may already have released this player. */ }
  }, [player]);
  useFocusEffect(useCallback(() => pause, [pause]));
  useEffect(() => {
    const listener = AppState.addEventListener('change', next => { if (next !== 'active') pause(); });
    return () => listener.remove();
  }, [pause]);
  const length = status.duration || (duration ?? 0) / 1000;
  const progress = length ? Math.max(0, Math.min(1, status.currentTime / length)) : 0;
  if (status.error || status.playbackState === 'failed') return <Row>
    <Meta>Recording could not be played.</Meta><Button label="Retry audio" onPress={() => player.replace(mediaUri(file))} />
  </Row>;
  return <Row>
    <Button label={status.playing ? 'Pause' : status.isLoaded ? 'Play' : 'Loading audio…'} icon={status.playing ? 'pause' : status.isLoaded ? 'play' : 'hourglass-outline'} iconOnly disabled={!status.isLoaded} onPress={() => {
      void (async () => {
        if (status.playing) { pause(); return; }
        if (!status.isLoaded) throw new Error('This recording could not be loaded.');
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
        if (status.currentTime >= length) await player.seekTo(0);
        if (currentPlayer && currentPlayer !== player) currentPlayer.pause();
        player.play();
        currentPlayer = player;
      })().catch(showError);
    }} />
    <View>
      <Text style={style.progress} accessibilityLabel="Recording progress">{clock(status.currentTime)} / {clock(length)}</Text>
      <View style={style.track}><View style={[style.bar, { width: `${progress * 100}%` }]} /></View>
    </View>
    <Button label="Back 10 seconds" icon="play-back-outline" iconOnly disabled={!status.isLoaded} onPress={() => void player.seekTo(Math.max(0, status.currentTime - 10)).catch(showError)} />
  </Row>;
}

export function Recording({ attachment }: { attachment: Attachment }) {
  return mediaFile(attachment.file).exists ? <Player file={attachment.file} duration={attachment.duration} />
    : <Body muted>Recording unavailable</Body>;
}

export function Recorder({ onAdd, onBusy, disabled, compact }: { onAdd: (item: Attachment) => void; onBusy: (busy: boolean) => void; disabled?: boolean; compact?: boolean }) {
  const complete = useRef<(stopNative: boolean, failure?: boolean) => Promise<void>>(async () => {});
  const recording = useAudioRecorder(RecordingPresets.HIGH_QUALITY, event => {
    if (event.hasError) void complete.current(false, true);
  });
  const status = useAudioRecorderState(recording, 250);
  const [stage, setStage] = useState<'idle' | 'starting' | 'recording' | 'stopping'>('idle');
  const active = useRef(false);
  const duration = useRef(0);

  useEffect(() => { duration.current = Math.max(duration.current, status.durationMillis); }, [status.durationMillis]);
  useEffect(() => {
    complete.current = async (stopNative, failure) => {
      if (!active.current) return;
      active.current = false;
      setStage('stopping');
      try {
        if (failure) throw new Error('The recording was interrupted. Try recording again.');
        if (stopNative) {
          duration.current = Math.max(duration.current, recording.getStatus().durationMillis);
          await recording.stop();
        }
        if (!recording.uri) throw new Error('The recording was interrupted before it could be saved.');
        const source = new File(recording.uri);
        const file = await importMedia(recording.uri, 'm4a');
        onAdd({ id: randomUUID(), file, duration: duration.current, kind: 'audio' });
        try { if (source.exists) source.delete(); } catch { /* cache can be reclaimed by the OS */ }
      } catch (error) { showError(error); }
      finally {
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(showError);
        setStage('idle');
        onBusy(false);
      }
    };
  }, [recording, onAdd, onBusy]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', next => {
      if (next === 'background') void complete.current(true);
    });
    return () => listener.remove();
  }, []);
  const wasRecording = useRef(false);
  useEffect(() => {
    if (stage !== 'recording') { wasRecording.current = false; return; }
    if (status.isRecording) wasRecording.current = true;
    else if ((wasRecording.current || status.mediaServicesDidReset) && active.current) void complete.current(status.canRecord);
  }, [stage, status.isRecording, status.canRecord, status.mediaServicesDidReset]);

  async function start() {
    setStage('starting');
    onBusy(true);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error('Allow microphone access in Settings to record audio.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      duration.current = 0;
      await recording.prepareToRecordAsync();
      recording.record();
      active.current = true;
      setStage('recording');
    } catch (error) {
      await setAudioModeAsync({ allowsRecording: false }).catch(showError);
      setStage('idle');
      onBusy(false);
      showError(error);
    }
  }
  return <Row>
    {stage === 'recording'
      ? <><Button label="Stop recording" icon="stop-circle-outline" iconOnly={compact} danger onPress={() => void complete.current(true)} /><Pulse><View style={style.recDot} /></Pulse><Meta>{clock(status.durationMillis / 1000)}</Meta></>
      : <Button label={stage === 'idle' ? 'Record voice' : 'Preparing audio…'} icon={stage === 'idle' ? 'mic-outline' : 'hourglass-outline'} iconOnly={compact} disabled={disabled || stage !== 'idle'} onPress={() => void start()} />}
  </Row>;
}

const style = StyleSheet.create({
  thumb: { width: 72, height: 64, borderRadius: radius.control, backgroundColor: colour.elevated },
  photo: { width: 150, height: 128, borderRadius: radius.control, backgroundColor: colour.elevated },
  full: { flex: 1, width: '100%' },
  viewer: { flex: 1, backgroundColor: colour.background, padding: space.lg, gap: space.lg },
  track: { backgroundColor: colour.border, height: 2, marginTop: space.xs },
  bar: { height: 2, backgroundColor: colour.gold },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colour.danger },
  progress: { color: colour.secondaryText, fontVariant: ['tabular-nums'] },
});
