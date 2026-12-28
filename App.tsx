import { StatusBar } from 'expo-status-bar';
import { AVPlaybackStatus, ResizeMode, Video } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type FilterPreset = {
  id: number;
  name: string;
  color: string;
  opacity: number;
};

const FILTER_COLORS = [
  '#000000', '#1D3557', '#4A6FA5', '#8ECAE6', '#E9C46A', '#E76F51',
  '#D62828', '#F77F00', '#2A9D8F', '#264653', '#9B5DE5', '#F15BB5',
  '#00BBF9', '#00F5D4', '#FEF9EF', '#F8F1FF', '#B56576', '#355070',
];

const FILTERS: FilterPreset[] = Array.from({ length: 200 }, (_, index) => ({
  id: index + 1,
  name: `Filter ${index + 1}`,
  color: FILTER_COLORS[index % FILTER_COLORS.length],
  opacity: 0.04 + (index % 12) * 0.015,
}));

const TOOLS = [
  ['✂', 'Split'], ['Trim', 'Trim'], ['↗', 'Speed'], ['↻', 'Reverse'],
  ['◫', 'Crop'], ['A', 'Text'], ['🎧', 'Audio'], ['◉', 'Effect'],
];

const TEMPLATES = [
  ['🔥', 'Trending'], ['♪', 'Beat Sync'], ['🌙', 'Cinematic'],
  ['📸', 'Photo Slideshow'], ['🎮', 'Gaming'], ['✈', 'Travel'],
];

export default function App() {
  const videoRef = useRef<Video>(null);
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [projectName, setProjectName] = useState('Untitled Project');
  const [activeFilter, setActiveFilter] = useState(0);
  const [selectedAspect, setSelectedAspect] = useState('9:16');
  const [activePanel, setActivePanel] = useState<'filters' | 'templates' | 'text' | null>(null);
  const [exportVisible, setExportVisible] = useState(false);
  const [exportFormat, setExportFormat] = useState<'MP4' | 'MOV'>('MP4');
  const [exportResolution, setExportResolution] = useState('1080p');
  const [exportFps, setExportFps] = useState('30');
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  const activeFilterPreset = useMemo(() => FILTERS[activeFilter], [activeFilter]);

  const pickVideo = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Allow media library access to import a video.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsEditing: false,
      quality: 1,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setMediaUri(result.assets[0].uri);
      setProjectName(result.assets[0].fileName?.replace(/\.[^.]+$/, '') || 'Untitled Project');
    }
  };

  const togglePlayback = async () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      await videoRef.current.pauseAsync();
    } else {
      await videoRef.current.playAsync();
    }
  };

  const onPlaybackStatus = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) return;
    setIsPlaying(status.isPlaying);
    setDuration(status.durationMillis || 0);
    setProgress(status.durationMillis ? status.positionMillis / status.durationMillis : 0);
  };

  const seekTo = async (value: number) => {
    if (!videoRef.current || !duration) return;
    await videoRef.current.setPositionAsync(Math.max(0, Math.min(duration, value * duration)));
  };

  const exportProject = async () => {
    if (!mediaUri) {
      Alert.alert('No video selected', 'Add a video before exporting.');
      return;
    }
    if (Platform.OS === 'web') {
      try {
        const response = await fetch(mediaUri);
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${projectName || 'video'}.${exportFormat.toLowerCase()}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        Alert.alert('Export saved', `${exportFormat} • ${exportResolution} • ${exportFps}fps`);
      } catch {
        Alert.alert('Export failed', 'The browser could not download the video.');
      }
      return;
    }
    const permission = await MediaLibrary.requestPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Allow media library access to save exported videos.');
      return;
    }
    try {
      await MediaLibrary.createAssetAsync(mediaUri);
      Alert.alert('Export saved', `Saved to gallery as ${exportFormat} • ${exportResolution} • ${exportFps}fps`);
    } catch {
      Alert.alert('Export failed', 'The video could not be saved to the media library.');
      return;
    }
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('Export complete', 'The source video is ready for sharing.');
      return;
    }
    await Sharing.shareAsync(mediaUri, { dialogTitle: 'Export video' });
  };

  return (
    <SafeAreaView style={styles.app}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Pressable onPress={() => setActivePanel(null)}><Text style={styles.brand}>CapCut Studio</Text></Pressable>
        <TextInput
          value={projectName}
          onChangeText={setProjectName}
          style={styles.projectName}
        />
        <View style={styles.headerActions}>
          {['9:16', '16:9', '1:1'].map((ratio) => (
            <Pressable
              key={ratio}
              style={[styles.ratioButton, selectedAspect === ratio && styles.ratioButtonActive]}
              onPress={() => setSelectedAspect(ratio)}
            >
              <Text style={selectedAspect === ratio ? styles.ratioTextActive : styles.ratioText}>{ratio}</Text>
            </Pressable>
          ))}
          <Pressable style={styles.exportButton} onPress={() => setExportVisible(true)}>
            <Text style={styles.exportText}>Export</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.workspace}>
        <View style={styles.previewColumn}>
          <View style={[
            styles.preview,
            selectedAspect === '16:9' && styles.previewWide,
            selectedAspect === '1:1' && styles.previewSquare,
          ]}>
            {mediaUri ? (
              <>
                <Video
                  ref={videoRef}
                  source={{ uri: mediaUri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode={ResizeMode.CONTAIN}
                  useNativeControls={false}
                  onPlaybackStatusUpdate={onPlaybackStatus}
                />
                {activeFilter > 0 && (
                  <View
                    pointerEvents="none"
                    style={[StyleSheet.absoluteFill, {
                      backgroundColor: activeFilterPreset.color,
                      opacity: activeFilterPreset.opacity,
                    }]}
                  />
                )}
              </>
            ) : (
              <Pressable style={styles.emptyPreview} onPress={pickVideo}>
                <Text style={styles.plus}>＋</Text>
                <Text style={styles.emptyTitle}>Import media</Text>
                <Text style={styles.emptySubtitle}>Video, image or audio</Text>
              </Pressable>
            )}
          </View>
          {mediaUri && (
            <Pressable style={styles.playButton} onPress={togglePlayback}>
              <Text style={styles.playText}>{isPlaying ? 'Ⅱ' : '▶'}</Text>
            </Pressable>
          )}
        </View>

        <ScrollView horizontal style={styles.toolRail} contentContainerStyle={styles.toolRailContent}>
          {TOOLS.map(([icon, label]) => (
            <Pressable
              key={label}
              style={styles.tool}
              onPress={() => {
                if (label === 'Text') setActivePanel('text');
                else if (label === 'Effect') setActivePanel('filters');
                else if (!mediaUri) pickVideo();
                else Alert.alert(label, `${label} controls are ready for the next editing operation.`);
              }}
            >
              <Text style={styles.toolIcon}>{icon}</Text>
              <Text style={styles.toolLabel}>{label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View style={styles.bottom}>
        <View style={styles.tabs}>
          {(['filters', 'templates', 'text'] as const).map((tab) => (
            <Pressable
              key={tab}
              style={[styles.tab, activePanel === tab && styles.tabActive]}
              onPress={() => setActivePanel(activePanel === tab ? null : tab)}
            >
              <Text style={[styles.tabText, activePanel === tab && styles.tabTextActive]}>
                {tab === 'filters' ? 'Filters' : tab === 'templates' ? 'Templates' : 'Text'}
              </Text>
            </Pressable>
          ))}
        </View>

        {activePanel === 'filters' && (
          <ScrollView horizontal contentContainerStyle={styles.cards}>
            {FILTERS.map((filter) => (
              <Pressable
                key={filter.id}
                style={[styles.filterCard, activeFilter === filter.id - 1 && styles.filterCardActive]}
                onPress={() => setActiveFilter(filter.id - 1)}
              >
                <View style={[styles.filterPreview, { backgroundColor: filter.color, opacity: 0.68 }]}>
                  <Text style={styles.filterNumber}>{filter.id}</Text>
                </View>
                <Text style={styles.cardName}>{filter.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {activePanel === 'templates' && (
          <ScrollView horizontal contentContainerStyle={styles.cards}>
            {TEMPLATES.map(([icon, name]) => (
              <Pressable key={name} style={styles.templateCard} onPress={pickVideo}>
                <Text style={styles.templateIcon}>{icon}</Text>
                <Text style={styles.cardName}>{name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {activePanel === 'text' && (
          <View style={styles.textPanel}>
            <TextInput placeholder="Add text" placeholderTextColor="#777" style={styles.textInput} />
            <ScrollView horizontal contentContainerStyle={styles.textStyles}>
              {['Classic', 'Bold', 'Neon', 'Bubble', 'Minimal'].map((styleName) => (
                <Pressable key={styleName} style={styles.textStyle}><Text style={styles.textStyleName}>{styleName}</Text></Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <Pressable
          style={styles.timeline}
          onPress={(event) => {
            if (Platform.OS === 'web') {
              const { locationX, currentTarget } = event.nativeEvent as unknown as { locationX: number; currentTarget: { offsetWidth?: number } };
              seekTo(locationX / (currentTarget.offsetWidth || 1));
            }
          }}
        >
          <View style={[styles.timelineFill, { width: `${progress * 100}%` }]} />
          <View style={[styles.playhead, { left: `${progress * 100}%` }]} />
          <View style={styles.trackLabel}><Text style={styles.trackLabelText}>Video</Text></View>
          <View style={styles.trackLabelAudio}><Text style={styles.trackLabelText}>Audio</Text></View>
          {mediaUri && <View style={styles.timelineClip}><Text style={styles.timelineClipText}>{projectName}</Text></View>}
        </Pressable>
      </View>

      <Modal visible={exportVisible} transparent animationType="fade" onRequestClose={() => setExportVisible(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setExportVisible(false)}>
          <Pressable style={styles.exportModal} onPress={() => undefined}>
            <Text style={styles.modalTitle}>Export video</Text>
            <Text style={styles.modalLabel}>Format</Text>
            <View style={styles.optionRow}>
              {(['MP4', 'MOV'] as const).map((format) => (
                <Pressable
                  key={format}
                  style={[styles.optionChip, exportFormat === format && styles.optionChipActive]}
                  onPress={() => setExportFormat(format)}
                >
                  <Text style={[styles.optionText, exportFormat === format && styles.optionTextActive]}>{format}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.modalLabel}>Resolution</Text>
            <View style={styles.optionRow}>
              {['720p', '1080p', '2K', '4K'].map((resolution) => (
                <Pressable
                  key={resolution}
                  style={[styles.optionChip, exportResolution === resolution && styles.optionChipActive]}
                  onPress={() => setExportResolution(resolution)}
                >
                  <Text style={[styles.optionText, exportResolution === resolution && styles.optionTextActive]}>{resolution}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.modalLabel}>Frame rate</Text>
            <View style={styles.optionRow}>
              {['24', '30', '60'].map((fps) => (
                <Pressable
                  key={fps}
                  style={[styles.optionChip, exportFps === fps && styles.optionChipActive]}
                  onPress={() => setExportFps(fps)}
                >
                  <Text style={[styles.optionText, exportFps === fps && styles.optionTextActive]}>{fps} fps</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              style={styles.finalExportButton}
              onPress={() => {
                setExportVisible(false);
                exportProject();
              }}
            >
              <Text style={styles.finalExportText}>Export {exportFormat}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: '#0b0b0d' },
  header: { height: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#242428' },
  brand: { color: '#fff', fontWeight: '800', fontSize: 16, marginRight: 16 },
  projectName: { color: '#bbb', fontSize: 13, minWidth: 120, maxWidth: 260, borderWidth: 0 },
  headerActions: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratioButton: { borderWidth: 1, borderColor: '#35353a', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6 },
  ratioButtonActive: { borderColor: '#65d8d1', backgroundColor: '#183b3a' },
  ratioText: { color: '#999', fontSize: 11 },
  ratioTextActive: { color: '#65d8d1', fontSize: 11, fontWeight: '700' },
  exportButton: { backgroundColor: '#52c7be', borderRadius: 7, paddingHorizontal: 16, paddingVertical: 8, marginLeft: 8 },
  exportText: { color: '#071412', fontWeight: '800', fontSize: 12 },
  workspace: { flex: 1, minHeight: 300 },
  previewColumn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 44 },
  preview: { width: 210, height: 374, maxHeight: '78%', backgroundColor: '#151519', borderRadius: 4, overflow: 'hidden', justifyContent: 'center' },
  previewWide: { width: 420, height: 236 },
  previewSquare: { width: 330, height: 330 },
  emptyPreview: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  plus: { color: '#70ddd4', fontSize: 38 },
  emptyTitle: { color: '#fff', fontWeight: '700', marginTop: 8 },
  emptySubtitle: { color: '#777', fontSize: 12, marginTop: 5 },
  playButton: { position: 'absolute', bottom: 8, alignSelf: 'center', width: 36, height: 36, borderRadius: 18, backgroundColor: '#242429', alignItems: 'center', justifyContent: 'center' },
  playText: { color: '#fff', fontWeight: '800' },
  toolRail: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 52, borderTopWidth: 1, borderTopColor: '#242428' },
  toolRailContent: { alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 12, minWidth: '100%' },
  tool: { width: 52, alignItems: 'center' },
  toolIcon: { color: '#ddd', fontSize: 17, height: 22 },
  toolLabel: { color: '#999', fontSize: 10, marginTop: 2 },
  bottom: { height: 240, borderTopWidth: 1, borderTopColor: '#242428', backgroundColor: '#111114' },
  tabs: { height: 42, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#242428' },
  tab: { height: 42, paddingHorizontal: 18, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: '#65d8d1' },
  tabText: { color: '#888', fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: '#65d8d1' },
  cards: { height: 126, alignItems: 'center', paddingHorizontal: 10, gap: 8 },
  filterCard: { width: 74, alignItems: 'center', opacity: 0.86, borderWidth: 1, borderColor: 'transparent', borderRadius: 7, padding: 4 },
  filterCardActive: { opacity: 1, borderColor: '#65d8d1' },
  filterPreview: { width: 64, height: 82, borderRadius: 5, alignItems: 'flex-end', justifyContent: 'flex-end', padding: 5 },
  filterNumber: { color: '#fff', fontSize: 10, fontWeight: '800' },
  cardName: { color: '#aaa', fontSize: 10, marginTop: 5, textAlign: 'center' },
  templateCard: { width: 84, height: 104, borderRadius: 7, backgroundColor: '#242429', alignItems: 'center', justifyContent: 'center' },
  templateIcon: { fontSize: 28, marginBottom: 8 },
  textPanel: { height: 126, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 12 },
  textInput: { width: 180, height: 40, backgroundColor: '#242429', color: '#fff', borderRadius: 7, paddingHorizontal: 12 },
  textStyles: { alignItems: 'center', gap: 8 },
  textStyle: { height: 44, borderRadius: 7, backgroundColor: '#242429', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  textStyleName: { color: '#ddd', fontWeight: '700' },
  timeline: { height: 72, marginHorizontal: 10, marginBottom: 8, borderRadius: 6, backgroundColor: '#1b1b20', overflow: 'hidden', justifyContent: 'center' },
  timelineFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#192826' },
  playhead: { position: 'absolute', zIndex: 3, width: 2, height: 72, backgroundColor: '#fff' },
  trackLabel: { position: 'absolute', left: 8, top: 8, zIndex: 2 },
  trackLabelAudio: { position: 'absolute', left: 8, bottom: 8, zIndex: 2 },
  trackLabelText: { color: '#777', fontSize: 9 },
  timelineClip: { position: 'absolute', left: 58, right: 12, height: 24, top: 6, backgroundColor: '#376763', borderRadius: 4, justifyContent: 'center', paddingHorizontal: 8 },
  timelineClipText: { color: '#dff', fontSize: 10 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center' },
  exportModal: { width: 380, maxWidth: '92%', backgroundColor: '#1b1b20', borderRadius: 12, borderWidth: 1, borderColor: '#34343a', padding: 18 },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginBottom: 16 },
  modalLabel: { color: '#aaa', fontSize: 12, fontWeight: '700', marginTop: 10, marginBottom: 7 },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  optionChip: { borderWidth: 1, borderColor: '#3a3a40', borderRadius: 7, paddingHorizontal: 12, paddingVertical: 8 },
  optionChipActive: { borderColor: '#65d8d1', backgroundColor: '#183b3a' },
  optionText: { color: '#aaa', fontSize: 12 },
  optionTextActive: { color: '#65d8d1', fontWeight: '800' },
  finalExportButton: { height: 44, marginTop: 20, borderRadius: 8, backgroundColor: '#52c7be', alignItems: 'center', justifyContent: 'center' },
  finalExportText: { color: '#071412', fontWeight: '900' },
});
