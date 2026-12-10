/**
 * AddSourceModal Component - Kontrast Live Studio
 * Complete categorized "Adicionar input" dialog matching the studio input catalog:
 * - Left rail with search ("Buscar tipo (câmera, vídeo, link...)") and 7 categories
 * - Right landing grid ("Escolha o tipo de input" + 9 "MAIS COMUNS" cards)
 * - Dedicated form controls, device enumeration, SRT URL builder, QR/PIN generator,
 *   playlist/slideshow managers, visual scoreboard cards, and drag-and-drop import.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Search,
  Plus,
  Video,
  Radio,
  Navigation,
  Mic,
  Globe,
  Film,
  Play,
  Layers,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
  Type,
  Pencil,
  Palette,
  AppWindow,
  Volume2,
  Music,
  ListMusic,
  Download,
  Folder,
  Check,
  RefreshCw,
  Trash2,
  ChevronUp,
  ChevronDown,
  Upload,
  PanelTop,
  PanelBottom,
  Maximize2,
} from 'lucide-react';
import {
  MediaSourceConfig,
  PowerPointDeckConfig,
  SourceTransform,
  SourceType,
  StudioSource,
} from '../../types';
import { DEFAULT_COLOR_GRADING, DEFAULT_FILTERS } from '../../engine/sampleMedia';
import { parsePptxFile, parseSlideImagesAsDeck } from '../../engine/pptxParser';
import { RangeSlider } from '../common/RangeSlider';

interface AddSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddSource: (source: StudioSource, stream?: MediaStream) => void;
  editingSource?: StudioSource | null;
  onUpdateSource?: (updatedSource: StudioSource, newStream?: MediaStream) => void;
  initialVerticalSlotPreset?: 'full' | 'top_half' | 'bottom_half' | 'custom';
  initialVerticalTransform?: Partial<SourceTransform>;
  targetVerticalLabel?: string;
}

type InputTypeId =
  // CÂMERAS E PLACAS
  | 'usb_camera'
  // REDE E INTERNET
  | 'stream_srt_rtmp'
  | 'drone_dji'
  | 'smix_call_guest'
  // VÍDEOS E IMAGENS
  | 'arquivo_video'
  | 'lista_videos'
  | 'imagem'
  | 'sequencia_fotos'
  | 'apresentacao'
  // TÍTULOS E CORES
  | 'texto_simples'
  | 'titulo_animado'
  | 'placar_esportes'
  | 'telestrator'
  | 'legenda_ao_vivo'
  | 'cor_solida'
  // CAPTURA DO COMPUTADOR
  | 'captura_tela'
  | 'captura_janela'
  // ÁUDIO
  | 'microfone_linha'
  | 'som_computador'
  | 'musica_arquivo'
  | 'lista_musicas'
  | 'audio_aplicativo'
  | 'cabo_virtual';

type CategoryId =
  | 'cameras'
  | 'network'
  | 'media'
  | 'titles'
  | 'capture'
  | 'audio';

interface InputCatalogDef {
  id: InputTypeId;
  category: CategoryId;
  sourceType: SourceType;
  title: string;
  defaultName: string;
  desc: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  locked?: boolean;
  common?: boolean;
}

const CATEGORY_ORDER: { id: CategoryId; label?: string }[] = [
  { id: 'cameras' },
  { id: 'network', label: 'REDE E CHAMADAS' },
  { id: 'media', label: 'VÍDEOS E IMAGENS' },
  { id: 'titles', label: 'TÍTULOS E CORES' },
  { id: 'capture', label: 'CAPTURA DO COMPUTADOR' },
  { id: 'audio', label: 'ÁUDIO' },
];

const INPUT_CATALOG: InputCatalogDef[] = [
  // CÂMERAS E PLACAS
  {
    id: 'usb_camera',
    category: 'cameras',
    sourceType: 'camera',
    title: 'Câmera ou placa USB',
    defaultName: 'Câmera',
    desc: 'Webcam, câmera ou placa de captura USB/HDMI ligada a este computador.',
    keywords: 'camera webcam usb hdmi placa captura video',
    icon: Video,
    common: true,
  },

  // REDE E CHAMADAS
  {
    id: 'stream_srt_rtmp',
    category: 'network',
    sourceType: 'stream_srt',
    title: 'Stream de rede (HLS / MP4 / WebM)',
    defaultName: 'Stream',
    desc: 'Recebe um stream de vídeo diretamente pela rede via HTTP/HTTPS (HLS .m3u8, MP4 ou WebM compatível com CORS).',
    keywords: 'stream hls m3u8 mp4 webm http link rede relay',
    icon: Radio,
  },
  {
    id: 'drone_dji',
    category: 'network',
    sourceType: 'stream_srt',
    title: 'Drone DJI',
    defaultName: 'Drone',
    desc: 'Recebe a imagem de um drone ou controle DJI ligado via captura USB/HDMI (UVC) ou via relay HTTP/HLS local.',
    keywords: 'drone dji fly goggles osmo fpv hls hdmi usb uvc',
    icon: Navigation,
  },
  {
    id: 'smix_call_guest',
    category: 'network',
    sourceType: 'video_call',
    title: 'Chamada / Convidado (Aba ou Janela)',
    defaultName: 'Chamada',
    desc: 'Captura ao vivo o vídeo e o áudio de uma chamada no navegador (Zoom, Meet, WhatsApp Web, Discord) direto para a mesa e mixer.',
    keywords: 'call convidado chamada zoom meet whatsapp discord webrtc entrevista',
    icon: Globe,
    common: true,
  },

  // VÍDEOS E IMAGENS
  {
    id: 'arquivo_video',
    category: 'media',
    sourceType: 'media_video',
    title: 'Arquivo de vídeo',
    defaultName: 'Vídeo',
    desc: 'Um arquivo de vídeo deste computador (MP4, WebM, MOV...).',
    keywords: 'video arquivo mp4 mov webm filme vinheta',
    icon: Film,
    common: true,
  },
  {
    id: 'lista_videos',
    category: 'media',
    sourceType: 'video_playlist',
    title: 'Lista de vídeos',
    defaultName: 'Lista',
    desc: 'Vários vídeos MP4 ou WebM tocados em sequência na fila.',
    keywords: 'lista videos playlist sequencia fila',
    icon: Layers,
  },
  {
    id: 'imagem',
    category: 'media',
    sourceType: 'image',
    title: 'Imagem',
    defaultName: 'Imagem',
    desc: 'Uma imagem fixa (PNG, JPG, GIF, SVG, WebP). PNG com transparência serve de overlay.',
    keywords: 'imagem foto png jpg gif webp overlay logo banner',
    icon: ImageIcon,
    common: true,
  },
  {
    id: 'sequencia_fotos',
    category: 'media',
    sourceType: 'photos',
    title: 'Sequência de fotos',
    defaultName: 'Fotos',
    desc: 'Fotos que trocam sozinhas, com transição entre elas.',
    keywords: 'sequencia fotos slideshow galeria imagens album',
    icon: LayoutGrid,
  },
  {
    id: 'apresentacao',
    category: 'media',
    sourceType: 'powerpoint',
    title: 'Apresentação (.pptx ou Imagens)',
    defaultName: 'Apresentação',
    desc: 'Uma apresentação PowerPoint (.pptx) ou lote de imagens de slides para passar ao vivo.',
    keywords: 'apresentacao powerpoint pptx slides imagens',
    icon: Monitor,
  },

  // TÍTULOS E CORES
  {
    id: 'texto_simples',
    category: 'titles',
    sourceType: 'text',
    title: 'Texto (título simples)',
    defaultName: 'Texto',
    desc: 'Um texto simples na tela, com fonte, cor e fundo.',
    keywords: 'texto titulo simples fonte cor contorno',
    icon: Type,
  },
  {
    id: 'titulo_animado',
    category: 'titles',
    sourceType: 'lower_third',
    title: 'Título animado',
    defaultName: 'Título',
    desc: 'Nomes, manchete, letreiro e cartelas animadas sobre o vídeo.',
    keywords: 'titulo animado lower third terco inferior manchete letreiro',
    icon: Type,
    common: true,
  },
  {
    id: 'placar_esportes',
    category: 'titles',
    sourceType: 'text',
    title: 'Placar de esportes',
    defaultName: 'Placar',
    desc: 'O placar ao vivo conectado ao painel Scoreboard & Ticker (times, gols/pontos, período e cronômetro).',
    keywords: 'placar esportes futebol jogo relogio tempo',
    icon: LayoutGrid,
  },
  {
    id: 'telestrator',
    category: 'titles',
    sourceType: 'telestrator',
    title: 'Telestrator (desenhar na tela)',
    defaultName: 'Telestrator',
    desc: 'Camada transparente de desenho livre com setas, destaques e caixas diretamente sobre o monitor.',
    keywords: 'telestrator desenho caneta anotacao esporte aula',
    icon: Pencil,
  },
  {
    id: 'legenda_ao_vivo',
    category: 'titles',
    sourceType: 'text',
    title: 'Legenda ao vivo',
    defaultName: 'Legenda',
    desc: 'Transcrição de voz em tempo real na tela via Web Speech API do navegador.',
    keywords: 'legenda ao vivo closed caption acessibilidade transcricao',
    icon: Type,
  },
  {
    id: 'cor_solida',
    category: 'titles',
    sourceType: 'color_bars',
    title: 'Cor sólida',
    defaultName: 'Cor',
    desc: 'Uma tela de cor sólida, para fundo ou separador.',
    keywords: 'cor solida fundo separador',
    icon: Palette,
  },

  // CAPTURA DO COMPUTADOR
  {
    id: 'captura_tela',
    category: 'capture',
    sourceType: 'screen',
    title: 'Captura de tela',
    defaultName: 'Tela',
    desc: 'Compartilha a tela inteira de um monitor deste computador via seletor do navegador.',
    keywords: 'captura tela monitor desktop display',
    icon: Monitor,
    common: true,
  },
  {
    id: 'captura_janela',
    category: 'capture',
    sourceType: 'window',
    title: 'Captura de janela',
    defaultName: 'Janela',
    desc: 'Captura uma janela ou aba aberta neste computador via seletor do navegador.',
    keywords: 'captura janela programa aplicativo aba navegador',
    icon: AppWindow,
    common: true,
  },

  // ÁUDIO
  {
    id: 'microfone_linha',
    category: 'audio',
    sourceType: 'audio_input',
    title: 'Microfone ou linha',
    defaultName: 'Áudio',
    desc: 'Microfone, interface USB ou entrada de linha ligada a este computador.',
    keywords: 'microfone linha mic audio interface mesa som raw bruto',
    icon: Mic,
    common: true,
  },
  {
    id: 'som_computador',
    category: 'audio',
    sourceType: 'audio_input',
    title: 'Som do computador',
    defaultName: 'Áudio PC',
    desc: 'O som que este computador está tocando (navegador, player, chamadas).',
    keywords: 'som computador desktop loopback sistema',
    icon: Volume2,
  },
  {
    id: 'musica_arquivo',
    category: 'audio',
    sourceType: 'media_audio',
    title: 'Música ou arquivo de áudio',
    defaultName: 'Música',
    desc: 'Um arquivo de som deste computador (MP3, WAV, M4A, FLAC...): trilha, vinheta de áudio ou efeito.',
    keywords: 'musica arquivo audio mp3 wav m4a flac efeito trilha',
    icon: Music,
  },
  {
    id: 'lista_musicas',
    category: 'audio',
    sourceType: 'media_audio',
    title: 'Lista de músicas (trilhas)',
    defaultName: 'Trilhas',
    desc: 'Várias músicas em sequência ou embaralhadas para reprodução no estúdio.',
    keywords: 'lista musicas trilhas playlist audio crossfade',
    icon: ListMusic,
  },
  {
    id: 'audio_aplicativo',
    category: 'audio',
    sourceType: 'audio_input',
    title: 'Áudio de um aplicativo',
    defaultName: 'Aplicativo',
    desc: 'Captura o áudio de uma aba do navegador ou áudio do sistema via seletor de compartilhamento.',
    keywords: 'audio aplicativo programa zoom discord spotify navegador aba',
    icon: Music,
  },
  {
    id: 'cabo_virtual',
    category: 'audio',
    sourceType: 'audio_input',
    title: 'Cabo virtual',
    defaultName: 'Cabo',
    desc: 'O som que outro programa envia para um cabo de áudio virtual instalado (VB-Cable, BlackHole, Voicemeeter).',
    keywords: 'cabo virtual vb-cable voicemeeter blackhole audio',
    icon: Download,
  },
];

const MAIS_COMUNS_IDS: InputTypeId[] = [
  'usb_camera',
  'smix_call_guest',
  'arquivo_video',
  'imagem',
  'titulo_animado',
  'captura_tela',
  'captura_janela',
  'microfone_linha',
];

const DJI_EQUIPMENTS = [
  {
    id: 'goggles_3',
    label: 'DJI Goggles 3 no USB deste PC (UVC)',
    mode: 'uvc' as const,
    protocol: 'UVC' as const,
    guide: 'Conecte o DJI Goggles 3 via cabo USB-C e ative o modo UVC / Live View. Depois selecione o dispositivo UVC real listado abaixo.',
  },
  {
    id: 'hdmi_rc',
    label: 'Controle com saída HDMI (Placa USB)',
    mode: 'uvc' as const,
    protocol: 'UVC' as const,
    guide: 'Ligue a saída HDMI do DJI RC Pro / Smart Controller a uma placa de captura USB/HDMI e selecione-a na lista abaixo.',
  },
  {
    id: 'osmo_usb',
    label: 'Osmo Pocket / Action no USB (Webcam)',
    mode: 'uvc' as const,
    protocol: 'UVC' as const,
    guide: 'Conecte o Osmo via cabo USB-C, selecione "Webcam" na tela do equipamento e escolha-o na lista de câmeras abaixo.',
  },
  {
    id: 'dji_fly',
    label: 'Stream via rede / HLS (.m3u8)',
    mode: 'stream' as const,
    protocol: 'HLS' as const,
    guide: 'Informe um endpoint HTTP/HLS (.m3u8) ou MP4/WebM acessível com CORS habilitado (via servidor relay local/MediaMTX).',
  },
  {
    id: 'other_goggles',
    label: 'Outros óculos DJI via captura USB/HDMI',
    mode: 'uvc' as const,
    protocol: 'UVC' as const,
    guide: 'Ligue a saída de vídeo dos óculos a um adaptador HDMI para USB e selecione a placa na lista de dispositivos abaixo.',
  },
  {
    id: 'raspberry_pi',
    label: 'Relay de rede Raspberry Pi (HLS/WebM)',
    mode: 'stream' as const,
    protocol: 'HLS' as const,
    guide: 'Informe abaixo a URL HTTP/HLS (.m3u8) ou WebM servida pelo seu Raspberry Pi ou gateway local.',
  },
];

// Reusable Studio Check & Stepper matching SettingsModal
const StudioCheck: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}> = ({ checked, onChange, label, disabled = false }) => (
  <label
    className={`inline-flex items-center gap-2.5 select-none ${
      disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
    }`}
  >
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`w-[17px] h-[17px] rounded-[4px] border flex items-center justify-center transition-colors shrink-0 ${
        checked
          ? 'bg-sky-500 border-sky-400 text-[#070a0f]'
          : 'bg-[#080a0f] border-neutral-700 hover:border-neutral-500 text-transparent'
      }`}
    >
      <Check className="w-3 h-3 stroke-[3]" />
    </button>
    {label && <span className="text-xs text-slate-200">{label}</span>}
  </label>
);

const NumberUnitStepper: React.FC<{
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (val: number) => void;
}> = ({ value, min, max, step, suffix = '', onChange }) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');
  const clamp = (n: number) => Math.max(min, Math.min(max, n));

  return (
    <div className="flex items-stretch h-9 rounded-lg border border-neutral-800 hover:border-neutral-700 focus-within:border-sky-500 bg-[#080a0f] overflow-hidden transition-colors">
      <input
        type="text"
        value={focused ? draft : suffix ? `${value}${suffix}` : `${value}`}
        onFocus={() => {
          setFocused(true);
          setDraft(String(value));
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const num = parseInt(e.target.value.replace(/[^\d-]/g, ''), 10);
          if (Number.isFinite(num)) onChange(clamp(num));
        }}
        onBlur={() => {
          const num = parseInt(draft.replace(/[^\d-]/g, ''), 10);
          if (Number.isFinite(num)) onChange(clamp(num));
          setFocused(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(clamp(value + (e.shiftKey ? step * 5 : step)));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(clamp(value - (e.shiftKey ? step * 5 : step)));
          } else if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="flex-1 min-w-0 bg-transparent px-3 text-xs font-mono text-slate-100 tabular-nums focus:outline-none"
      />
      <div className="flex flex-col w-6 border-l border-neutral-800 bg-[#111620] shrink-0">
        <button
          type="button"
          onClick={(e) => onChange(clamp(value + (e.shiftKey ? step * 5 : step)))}
          className="flex-1 flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-sky-300"
          tabIndex={-1}
        >
          <ChevronUp className="w-3 h-3" />
        </button>
        <div className="h-px bg-slate-800" />
        <button
          type="button"
          onClick={(e) => onChange(clamp(value - (e.shiftKey ? step * 5 : step)))}
          className="flex-1 flex items-center justify-center text-slate-400 hover:bg-slate-800 hover:text-sky-300"
          tabIndex={-1}
        >
          <ChevronDown className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

const FormRow: React.FC<{
  label: string;
  children: React.ReactNode;
  alignTop?: boolean;
}> = ({ label, children, alignTop = false }) => (
  <div
    className={`grid grid-cols-1 sm:grid-cols-[175px_1fr] gap-2 sm:gap-4 ${
      alignTop ? 'items-start' : 'items-center'
    }`}
  >
    <span className={`text-xs text-slate-300 ${alignTop ? 'sm:pt-2' : ''}`}>{label}</span>
    <div className="min-w-0">{children}</div>
  </div>
);

const selectClass =
  'w-full h-9 bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 rounded-lg px-3 text-xs text-slate-100 focus:outline-none transition-colors';
const inputClass =
  'w-full h-9 bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 rounded-lg px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none transition-colors';

function resolveInputTypeId(source: StudioSource): InputTypeId {
  if (source.inputTypeId && INPUT_CATALOG.some((item) => item.id === source.inputTypeId)) {
    return source.inputTypeId as InputTypeId;
  }

  if (source.type === 'color_bars') return 'cor_solida';
  if (source.scoreboardConfig) return 'placar_esportes';
  if (source.droneConfig) return 'drone_dji';
  if (source.callConfig?.platform === 'SMIX Call' || source.callConfig?.platform === 'Chamada no Navegador') {
    return 'smix_call_guest';
  }
  if (source.liveCaptionConfig) return 'legenda_ao_vivo';
  if (source.audioCaptureConfig?.mode) {
    switch (source.audioCaptureConfig.mode) {
      case 'mic':
      case 'asio':
      case 'aes67':
        return 'microfone_linha';
      case 'desktop':
        return 'som_computador';
      case 'app':
        return 'audio_aplicativo';
      case 'virtual_cable':
        return 'cabo_virtual';
    }
  }

  switch (source.type) {
    case 'camera':
      return 'usb_camera';
    case 'media_video':
      return 'arquivo_video';
    case 'video_playlist':
      return 'lista_videos';
    case 'image':
      return 'imagem';
    case 'photos':
    case 'image_sequence':
      return 'sequencia_fotos';
    case 'powerpoint':
      return 'apresentacao';
    case 'lower_third':
      return 'titulo_animado';
    case 'text':
      return 'texto_simples';
    case 'telestrator':
      return 'telestrator';
    case 'screen':
      return 'captura_tela';
    case 'window':
      return 'captura_janela';
    case 'stream_srt':
    case 'rtmp_feed':
      return 'stream_srt_rtmp';
    case 'media_audio':
      return source.playlistItems?.length ? 'lista_musicas' : 'musica_arquivo';
    case 'audio_input':
      return 'microfone_linha';
    default:
      return 'usb_camera';
  }
}

export const AddSourceModal: React.FC<AddSourceModalProps> = ({
  isOpen,
  onClose,
  onAddSource,
  editingSource = null,
  onUpdateSource,
  initialVerticalSlotPreset,
  initialVerticalTransform,
  targetVerticalLabel,
}) => {
  const isEditing = Boolean(editingSource);
  const [selectedTypeId, setSelectedTypeId] = useState<InputTypeId | null>(null);
  const [forceRecapture, setForceRecapture] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Device enumeration (cameras & microphones/outputs)
  const [videoDevices, setVideoDevices] = useState<
    { deviceId: string; label: string; isPlaceholder?: boolean }[]
  >([]);
  const [audioInputDevices, setAudioInputDevices] = useState<
    { deviceId: string; label: string; isPlaceholder?: boolean }[]
  >([]);
  const [audioOutputDevices, setAudioOutputDevices] = useState<
    { deviceId: string; label: string; isPlaceholder?: boolean }[]
  >([]);
  const [isDetectingDevices, setIsDetectingDevices] = useState(false);
  const [camPermissionState, setCamPermissionState] = useState<
    'unknown' | 'granted' | 'denied' | 'unsupported'
  >('unknown');
  const [isCameraPreviewLive, setIsCameraPreviewLive] = useState(false);
  const [cameraStatusNote, setCameraStatusNote] = useState('');
  const previewStreamRef = useRef<MediaStream | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  // 1. USB Camera
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState('default');
  const [camDeactivateInvisible, setCamDeactivateInvisible] = useState(false);
  const [camResMode, setCamResMode] = useState<'Personalizada' | 'Padrão do dispositivo'>('Personalizada');
  const [camResolution, setCamResolution] = useState('1920x1080');
  const [camFps, setCamFps] = useState('Igualar ao FPS de saída');
  const [camFlipVertical, setCamFlipVertical] = useState(false);
  const [camAudioMode, setCamAudioMode] = useState('Capturar apenas o áudio');
  const [camCustomAudio, setCamCustomAudio] = useState(false);
  const [camCustomAudioDev, setCamCustomAudioDev] = useState('Padrão');

  // 2. Network Stream (HTTP/HLS/MP4/WebM)
  const [streamRestartActive, setStreamRestartActive] = useState(false);
  const [streamInputUrl, setStreamInputUrl] = useState('');
  const [streamReconnectSec, setStreamReconnectSec] = useState(10);
  const [streamHideOnEnd, setStreamHideOnEnd] = useState(true);
  const [streamCloseInactive, setStreamCloseInactive] = useState(false);

  // 3. Drone DJI
  const [selectedDroneId, setSelectedDroneId] = useState<string>('');

  // 4. Chamada / Convidado (Aba ou Janela do Navegador)
  const [guestName, setGuestName] = useState('Convidado');
  const [guestVideoMode, setGuestVideoMode] = useState('Automática (o aparelho do convidado decide)');

  // 5. Vídeo / Imagem / Fotos / PowerPoint
  const [videoLocalFile, setVideoLocalFile] = useState(true);
  const [videoUrlOrPath, setVideoUrlOrPath] = useState('');
  const [mediaFileName, setMediaFileName] = useState('');
  const [mediaMimeType, setMediaMimeType] = useState('');
  const [videoLoop, setVideoLoop] = useState(false);
  const [videoRestartActive, setVideoRestartActive] = useState(false);
  const [videoHideOnEnd, setVideoHideOnEnd] = useState(true);
  const [videoCloseInactive, setVideoCloseInactive] = useState(false);
  const [videoSpeedPct, setVideoSpeedPct] = useState(100);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);

  const [videoPlaylist, setVideoPlaylist] = useState<{ id: string; name: string; url: string }[]>([]);
  const [selectedVideoPlIdx, setSelectedVideoPlIdx] = useState<number | null>(null);
  const videoPlaylistInputRef = useRef<HTMLInputElement | null>(null);

  const [imgFileUrl, setImgFileUrl] = useState('');
  const [imgFileName, setImgFileName] = useState('');
  const [imgUnloadInvisible, setImgUnloadInvisible] = useState(false);
  const [imgAspectFit, setImgAspectFit] = useState<'contain' | 'fill'>('contain');
  const [imgVerticalLayout, setImgVerticalLayout] = useState<
    'full' | 'top_half' | 'bottom_half' | 'custom'
  >('full');
  const imgFileInputRef = useRef<HTMLInputElement | null>(null);

  // Sequência de fotos
  const [photosVisibility, setPhotosVisibility] = useState('Sempre reproduzir, mesmo quando não visível');
  const [photosMode, setPhotosMode] = useState('Reprodução automática');
  const [photosTransition, setPhotosTransition] = useState('Esmaecer');
  const [photosSlideMs, setPhotosSlideMs] = useState(2000);
  const [photosTransMs, setPhotosTransMs] = useState(700);
  const [photosPlaybackMode, setPhotosPlaybackMode] = useState('Loop');
  const [photosHideAtEnd, setPhotosHideAtEnd] = useState(false);
  const [photosAspectSize, setPhotosAspectSize] = useState('1920x1080');
  const [photoItems, setPhotoItems] = useState<{ id: string; name: string; url: string; file?: File }[]>([]);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState<number | null>(null);
  const [photoUrlDraft, setPhotoUrlDraft] = useState('');
  const [showPhotoUrlInput, setShowPhotoUrlInput] = useState(false);
  const photoFilesInputRef = useRef<HTMLInputElement | null>(null);

  // Apresentação (.pptx / Imagens)
  const [pptFileName, setPptFileName] = useState('');
  const [pptDeck, setPptDeck] = useState<PowerPointDeckConfig | null>(null);
  const [isParsingPpt, setIsParsingPpt] = useState(false);
  const pptFileInputRef = useRef<HTMLInputElement | null>(null);

  // 6. Títulos e Cores
  const [txtFontFamily, setTxtFontFamily] = useState('Arial');
  const [txtFontSize, setTxtFontSize] = useState(256);
  const [txtLoadFile, setTxtLoadFile] = useState(false);
  const [txtBody, setTxtBody] = useState('');
  const [txtAntiAlias, setTxtAntiAlias] = useState(true);
  const [txtTransform, setTxtTransform] = useState<'none' | 'uppercase' | 'lowercase' | 'capitalize'>('none');
  const [txtVertical, setTxtVertical] = useState(false);
  const [txtColor, setTxtColor] = useState('#FFFFFF');
  const [txtOpacity, setTxtOpacity] = useState(100);
  const [txtGradient, setTxtGradient] = useState(false);
  const [txtBgColor, setTxtBgColor] = useState('#000000');
  const [txtBgOpacity, setTxtBgOpacity] = useState(0);
  const [txtAlign, setTxtAlign] = useState<'left' | 'center' | 'right'>('left');
  const [txtValign, setTxtValign] = useState<'top' | 'middle' | 'bottom'>('top');
  const [txtOutline, setTxtOutline] = useState(false);
  const [txtChatMode, setTxtChatMode] = useState(false);
  const [txtCustomDims, setTxtCustomDims] = useState(false);
  const txtFileInputRef = useRef<HTMLInputElement | null>(null);

  // Título animado
  const [animTemplate, setAnimTemplate] = useState('Nomes na tela · Nome com barra');
  const [animTheme, setAnimTheme] = useState('SMIX (verde-limão)');
  const [animHeadline, setAnimHeadline] = useState('KONTRAST STUDIO · AO VIVO');

  // Placar de esportes
  const [scoreboardLayout, setScoreboardLayout] = useState<
    'compact_bar' | 'large_scoreboard' | 'clock_only'
  >('compact_bar');

  // Telestrator
  const [telestratorBg, setTelestratorBg] = useState<'program' | 'preview' | 'none'>('program');

  // Legenda ao vivo
  const [captionLang, setCaptionLang] = useState('Português (Brasil)');
  const [captionPos, setCaptionPos] = useState('Embaixo');

  // Cor sólida
  const [solidColorHex, setSolidColorHex] = useState('#D1D1D1');
  const [solidWidth, setSolidWidth] = useState(1920);
  const [solidHeight, setSolidHeight] = useState(1080);

  // 7. Captura de Tela / Janela (áudio compartilhado)
  const [displayIncludeAudio, setDisplayIncludeAudio] = useState(true);

  // 8. Áudio
  const [micDeviceId, setMicDeviceId] = useState('default');
  const [micUseTimestamp, setMicUseTimestamp] = useState(false);
  const [micRawAudio, setMicRawAudio] = useState(false);
  const [pcAudioDevice, setPcAudioDevice] = useState('Padrão');
  const [pcAudioTimestamp, setPcAudioTimestamp] = useState(true);

  const [musicUrl, setMusicUrl] = useState('');
  const [musicFileName, setMusicFileName] = useState('');
  const [musicLoop, setMusicLoop] = useState(false);
  const [musicFadeInMs, setMusicFadeInMs] = useState(0);
  const [musicFadeOutMs, setMusicFadeOutMs] = useState(0);
  const musicInputRef = useRef<HTMLInputElement | null>(null);

  const [musicList, setMusicList] = useState<{ id: string; name: string; url: string }[]>([]);
  const [selectedMusicIdx, setSelectedMusicIdx] = useState<number | null>(null);
  const [musicListUrlDraft, setMusicListUrlDraft] = useState('');
  const [showMusicUrlInput, setShowMusicUrlInput] = useState(false);
  const [musicShuffle, setMusicShuffle] = useState(false);
  const [musicRepeatList, setMusicRepeatList] = useState(false);
  const [musicRepeatOne, setMusicRepeatOne] = useState(false);
  const [musicCrossfadeMs, setMusicCrossfadeMs] = useState(3000);
  const [musicListFadeInMs, setMusicListFadeInMs] = useState(1000);
  const [musicListFadeOutMs, setMusicListFadeOutMs] = useState(1500);
  const musicListInputRef = useRef<HTMLInputElement | null>(null);

  const [appAudioScope, setAppAudioScope] = useState<'single_app' | 'all_except_smix'>('single_app');

  const [showVirtualCableHelp, setShowVirtualCableHelp] = useState(false);
  const [selectedVirtualCable, setSelectedVirtualCable] = useState('');

  const isRealHardwareId = (id?: string) =>
    Boolean(
      id &&
        id !== 'default' &&
        id !== 'Padrão' &&
        !id.startsWith('__pending_') &&
        !id.startsWith('cam_') &&
        !id.startsWith('mic_') &&
        !id.startsWith('out_')
    );

  const stopModalCameraPreview = () => {
    if (previewStreamRef.current) {
      previewStreamRef.current.getTracks().forEach((track) => track.stop());
      previewStreamRef.current = null;
    }
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
    setIsCameraPreviewLive(false);
  };

  const mapCameraErrorToPt = (err: unknown): string => {
    const e = err as { name?: string; message?: string };
    const name = e?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      return 'Permissão de câmera bloqueada pelo navegador. Clique no ícone de cadeado/câmera na barra de endereço para permitir o acesso e clique em "Detectar câmeras".';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'Nenhuma câmera conectada foi detectada neste PC. Verifique o cabo USB ou se a câmera está ativada no Windows/Mac e tente novamente.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
      return 'A câmera está conectada, mas está em uso ou travada por outro programa (Zoom, Meet, Teams, OBS ou outra aba). Feche o outro aplicativo e tente novamente.';
    }
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      return 'A câmera não suportou a resolução/FPS selecionados. Mude "Resolução/Tipo de FPS" para "Padrão do dispositivo" ou selecione 1280x720 e tente novamente.';
    }
    return `Não foi possível acessar a câmera do PC${e?.message ? ` (${e.message})` : ''}.`;
  };

  const refreshMediaDevices = async (options?: {
    requestVideoPermission?: boolean;
    requestAudioPermission?: boolean;
    startPreview?: boolean;
    preferredVideoId?: string;
  }) => {
    const reqVideo = Boolean(options?.requestVideoPermission);
    const reqAudio = Boolean(options?.requestAudioPermission);
    const wantPreview = Boolean(options?.startPreview);

    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      setCamPermissionState('unsupported');
      setCameraStatusNote(
        'Este navegador ou contexto sem HTTPS bloqueou o acesso a dispositivos de câmera.'
      );
      return;
    }

    if (reqVideo || reqAudio) {
      setIsDetectingDevices(true);
      setErrorMsg('');
    }

    let openedPreviewStream: MediaStream | null = null;
    try {
      if (reqVideo) {
        if (!navigator.mediaDevices.getUserMedia) {
          setCamPermissionState('unsupported');
          setCameraStatusNote('getUserMedia não está disponível neste contexto.');
          return;
        }
        stopModalCameraPreview();
        const targetId = options?.preferredVideoId ?? selectedVideoDeviceId;
        const videoConstraint: boolean | MediaTrackConstraints = isRealHardwareId(targetId)
          ? { deviceId: { ideal: targetId } }
          : true;
        try {
          const probeStream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: false,
          });
          setCamPermissionState('granted');
          if (wantPreview) {
            openedPreviewStream = probeStream;
            previewStreamRef.current = probeStream;
            setIsCameraPreviewLive(true);
          } else {
            probeStream.getTracks().forEach((t) => t.stop());
          }
        } catch (err) {
          const name = (err as { name?: string })?.name;
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setCamPermissionState('denied');
          }
          setCameraStatusNote(mapCameraErrorToPt(err));
          if (wantPreview) {
            setErrorMsg(mapCameraErrorToPt(err));
          }
        }
      }

      if (reqAudio && navigator.mediaDevices.getUserMedia) {
        try {
          const audioProbe = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
          audioProbe.getTracks().forEach((t) => t.stop());
        } catch (err) {
          if (!reqVideo) {
            setErrorMsg(mapCameraErrorToPt(err).replace(/câmera/gi, 'microfone'));
          }
        }
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      const rawVids = devices.filter((d) => d.kind === 'videoinput');
      const rawMics = devices.filter((d) => d.kind === 'audioinput');
      const rawOuts = devices.filter((d) => d.kind === 'audiooutput');

      const vids = rawVids.map((d, i) => ({
        deviceId: d.deviceId || `__pending_cam_${i}`,
        label:
          d.label ||
          (d.deviceId ? `Câmera USB ${i + 1}` : `Câmera ${i + 1} (clique em Detectar câmeras)`),
        isPlaceholder: !d.deviceId,
      }));
      const mics = rawMics.map((d, i) => ({
        deviceId: d.deviceId || `__pending_mic_${i}`,
        label:
          d.label ||
          (d.deviceId ? `Microfone ${i + 1}` : `Microfone ${i + 1} (autorize para identificar)`),
        isPlaceholder: !d.deviceId,
      }));
      const outs = rawOuts.map((d, i) => ({
        deviceId: d.deviceId || `__pending_out_${i}`,
        label: d.label || `Saída de áudio ${i + 1}`,
        isPlaceholder: !d.deviceId,
      }));

      setVideoDevices(vids);
      setAudioInputDevices(mics);
      setAudioOutputDevices(outs);

      if (vids.some((v) => !v.isPlaceholder)) {
        setCamPermissionState('granted');
        const activeTrack = openedPreviewStream?.getVideoTracks()[0];
        const activeDeviceId = activeTrack?.getSettings()?.deviceId;
        if (activeDeviceId && vids.some((v) => v.deviceId === activeDeviceId)) {
          setSelectedVideoDeviceId((prev) =>
            prev === 'default' || prev.startsWith('__pending_') || prev.startsWith('cam_')
              ? activeDeviceId
              : prev
          );
        } else if (
          selectedVideoDeviceId.startsWith('__pending_') ||
          selectedVideoDeviceId.startsWith('cam_')
        ) {
          setSelectedVideoDeviceId(vids[0]?.deviceId || 'default');
        }
        setCameraStatusNote(
          `${vids.length} ${vids.length === 1 ? 'câmera detectada' : 'câmeras detectadas'} no computador.`
        );
      } else if (vids.length === 0) {
        setCameraStatusNote(
          'Nenhuma câmera listada pelo navegador ainda. Conecte a webcam USB e clique em "Detectar câmeras".'
        );
      } else {
        setCameraStatusNote(
          'Câmera encontrada, aguardando permissão do navegador para liberar o vídeo.'
        );
      }
    } catch {
      // keep graceful fallback defaults
    } finally {
      setIsDetectingDevices(false);
    }
  };

  useEffect(() => {
    if (isCameraPreviewLive && previewVideoRef.current && previewStreamRef.current) {
      previewVideoRef.current.srcObject = previewStreamRef.current;
      previewVideoRef.current.play().catch(() => {});
    }
  }, [isCameraPreviewLive, selectedVideoDeviceId, selectedTypeId]);

  useEffect(() => {
    return () => {
      stopModalCameraPreview();
    };
  }, []);

  // Reset or hydrate form fields when modal opens
  useEffect(() => {
    if (!isOpen) {
      stopModalCameraPreview();
      return;
    }

    // 1) Reset all transient & type-specific form fields cleanly
    setSearchQuery('');
    setErrorMsg('');
    setCameraStatusNote('');
    setIsDraggingFiles(false);
    setForceRecapture(false);

    setSelectedVideoDeviceId('default');
    setCamDeactivateInvisible(false);
    setCamResMode('Personalizada');
    setCamResolution('1920x1080');
    setCamFps('Igualar ao FPS de saída');
    setCamFlipVertical(false);
    setCamAudioMode('Capturar apenas o áudio');
    setCamCustomAudio(false);
    setCamCustomAudioDev('Padrão');

    setStreamRestartActive(false);
    setStreamInputUrl('');
    setStreamReconnectSec(10);
    setStreamHideOnEnd(true);
    setStreamCloseInactive(false);

    setSelectedDroneId('');

    setGuestName('Convidado');
    setGuestVideoMode('Automática (o aparelho do convidado decide)');

    setVideoLocalFile(true);
    setVideoUrlOrPath('');
    setMediaFileName('');
    setMediaMimeType('');
    setVideoLoop(false);
    setVideoRestartActive(false);
    setVideoHideOnEnd(true);
    setVideoCloseInactive(false);
    setVideoSpeedPct(100);

    setVideoPlaylist([]);
    setSelectedVideoPlIdx(null);

    setImgFileUrl('');
    setImgFileName('');
    setImgUnloadInvisible(false);
    setImgAspectFit('contain');
    setImgVerticalLayout(initialVerticalSlotPreset ?? 'full');

    setPhotosVisibility('Sempre reproduzir, mesmo quando não visível');
    setPhotosMode('Reprodução automática');
    setPhotosTransition('Esmaecer');
    setPhotosSlideMs(2000);
    setPhotosTransMs(700);
    setPhotosPlaybackMode('Loop');
    setPhotosHideAtEnd(false);
    setPhotosAspectSize('1920x1080');
    setPhotoItems([]);
    setSelectedPhotoIdx(null);
    setPhotoUrlDraft('');
    setShowPhotoUrlInput(false);

    setPptFileName('');
    setPptDeck(null);

    setTxtFontFamily('Arial');
    setTxtFontSize(256);
    setTxtLoadFile(false);
    setTxtBody('');
    setTxtAntiAlias(true);
    setTxtTransform('none');
    setTxtVertical(false);
    setTxtColor('#FFFFFF');
    setTxtOpacity(100);
    setTxtGradient(false);
    setTxtBgColor('#000000');
    setTxtBgOpacity(0);
    setTxtAlign('left');
    setTxtValign('top');
    setTxtOutline(false);
    setTxtChatMode(false);
    setTxtCustomDims(false);

    setAnimTemplate('Nomes na tela · Nome com barra');
    setAnimTheme('SMIX (verde-limão)');
    setAnimHeadline('KONTRAST STUDIO · AO VIVO');
    setScoreboardLayout('compact_bar');
    setTelestratorBg('program');
    setCaptionLang('Português (Brasil)');
    setCaptionPos('Embaixo');

    setSolidColorHex('#D1D1D1');
    setSolidWidth(1920);
    setSolidHeight(1080);

    setDisplayIncludeAudio(true);

    setMicDeviceId('default');
    setMicUseTimestamp(false);
    setMicRawAudio(false);
    setPcAudioDevice('Padrão');
    setPcAudioTimestamp(true);
    setMusicUrl('');
    setMusicFileName('');
    setMusicLoop(false);
    setMusicFadeInMs(0);
    setMusicFadeOutMs(0);
    setMusicList([]);
    setSelectedMusicIdx(null);
    setMusicListUrlDraft('');
    setShowMusicUrlInput(false);
    setMusicShuffle(false);
    setMusicRepeatList(false);
    setMusicRepeatOne(false);
    setMusicCrossfadeMs(3000);
    setMusicListFadeInMs(1000);
    setMusicListFadeOutMs(1500);
    setAppAudioScope('single_app');
    setShowVirtualCableHelp(false);
    setSelectedVirtualCable('');

    // 2) If editing an existing source, hydrate exact type & options
    if (editingSource) {
      const resolvedId = resolveInputTypeId(editingSource);
      setSelectedTypeId(resolvedId);
      setSourceName(editingSource.name || '');

      if (resolvedId === 'cor_solida') {
        setSolidColorHex((editingSource.solidColor || '#D1D1D1').toUpperCase());
        setSolidWidth(Math.max(16, Math.round(editingSource.horizontalTransform?.width || 1920)));
        setSolidHeight(Math.max(16, Math.round(editingSource.horizontalTransform?.height || 1080)));
      }

      if (editingSource.captureConfig) {
        const cap = editingSource.captureConfig;
        if (resolvedId === 'usb_camera' || resolvedId === 'drone_dji') {
          if (cap.deviceId) setSelectedVideoDeviceId(cap.deviceId);
          if (cap.resolutionMode === 'Personalizada' || cap.resolutionMode === 'Padrão do dispositivo') {
            setCamResMode(cap.resolutionMode);
          }
          if (cap.resolution) setCamResolution(cap.resolution);
          if (cap.fps) setCamFps(cap.fps);
          if (typeof cap.flipVertical === 'boolean') setCamFlipVertical(cap.flipVertical);
          if (cap.audioOutputMode) setCamAudioMode(cap.audioOutputMode);
          if (typeof cap.useCustomAudioDevice === 'boolean') setCamCustomAudio(cap.useCustomAudioDevice);
          if (cap.customAudioDevice) setCamCustomAudioDev(cap.customAudioDevice);
        } else if (resolvedId === 'captura_tela' || resolvedId === 'captura_janela') {
          if (typeof cap.captureAudioBeta === 'boolean') setDisplayIncludeAudio(cap.captureAudioBeta);
        }
      }

      if (editingSource.streamConfig) {
        setStreamInputUrl(editingSource.streamConfig.url || '');
      }

      if (editingSource.droneConfig) {
        const matchedDrone = DJI_EQUIPMENTS.find(
          (d) => d.label === editingSource.droneConfig?.equipment
        );
        if (matchedDrone) setSelectedDroneId(matchedDrone.id);
      }

      if (editingSource.callConfig && resolvedId === 'smix_call_guest') {
        if (editingSource.callConfig.guestName) setGuestName(editingSource.callConfig.guestName);
        if (editingSource.callConfig.guestVideoMode) {
          setGuestVideoMode(editingSource.callConfig.guestVideoMode);
        }
      }

      if (resolvedId === 'imagem') {
        setImgFileUrl(editingSource.mediaUrl || '');
        setImgFileName(editingSource.mediaConfig?.fileName || editingSource.name || '');
        setImgAspectFit(
          editingSource.mediaConfig?.aspectFit === 'fill' ? 'fill' : 'contain'
        );
        const vt = editingSource.verticalTransform;
        if (
          vt.x === 0 &&
          vt.y === 0 &&
          vt.width === 1080 &&
          vt.height === 960 &&
          vt.scaleX === 1 &&
          vt.scaleY === 1
        ) {
          setImgVerticalLayout('top_half');
        } else if (
          vt.x === 0 &&
          vt.y === 960 &&
          vt.width === 1080 &&
          vt.height === 960 &&
          vt.scaleX === 1 &&
          vt.scaleY === 1
        ) {
          setImgVerticalLayout('bottom_half');
        } else if (
          vt.x === 0 &&
          vt.y === 0 &&
          vt.width === 1080 &&
          vt.height === 1920 &&
          vt.scaleX === 1 &&
          vt.scaleY === 1
        ) {
          setImgVerticalLayout('full');
        } else {
          setImgVerticalLayout('custom');
        }
      }

      if (resolvedId === 'arquivo_video') {
        setVideoUrlOrPath(editingSource.mediaUrl || '');
        setMediaFileName(editingSource.mediaConfig?.fileName || '');
        setMediaMimeType(editingSource.mediaConfig?.mimeType || '');
        setVideoLoop(Boolean(editingSource.mediaConfig?.loop));
      }

      if (resolvedId === 'lista_videos' && editingSource.playlistItems) {
        setVideoPlaylist(editingSource.playlistItems);
      }

      if (resolvedId === 'sequencia_fotos') {
        if (editingSource.powerpointConfig) {
          setPptDeck(editingSource.powerpointConfig);
          setPhotoItems(
            editingSource.powerpointConfig.slides.map((sl) => ({
              id: sl.id,
              name: sl.title,
              url: sl.fullSlideImageUrl || '',
            }))
          );
        }
      }

      if (resolvedId === 'apresentacao' && editingSource.powerpointConfig) {
        setPptDeck(editingSource.powerpointConfig);
        setPptFileName(editingSource.powerpointConfig.fileName || '');
      }

      if (editingSource.mediaExtraConfig) {
        const mx = editingSource.mediaExtraConfig;
        if (resolvedId === 'stream_srt_rtmp') {
          if (typeof mx.restartOnActive === 'boolean') setStreamRestartActive(mx.restartOnActive);
          if (typeof mx.hideOnEnd === 'boolean') setStreamHideOnEnd(mx.hideOnEnd);
          if (typeof mx.closeWhenInactive === 'boolean') setStreamCloseInactive(mx.closeWhenInactive);
        } else if (resolvedId === 'arquivo_video') {
          if (typeof mx.isLocalFile === 'boolean') setVideoLocalFile(mx.isLocalFile);
          if (typeof mx.restartOnActive === 'boolean') setVideoRestartActive(mx.restartOnActive);
          if (typeof mx.hideOnEnd === 'boolean') setVideoHideOnEnd(mx.hideOnEnd);
          if (typeof mx.closeWhenInactive === 'boolean') setVideoCloseInactive(mx.closeWhenInactive);
          if (typeof mx.speedPct === 'number') setVideoSpeedPct(mx.speedPct);
        } else if (resolvedId === 'sequencia_fotos') {
          if (mx.visibilityBehavior) setPhotosVisibility(mx.visibilityBehavior);
          if (mx.presentationMode) setPhotosMode(mx.presentationMode);
          if (mx.transition) setPhotosTransition(mx.transition);
          if (typeof mx.slideDurationMs === 'number') setPhotosSlideMs(mx.slideDurationMs);
          if (typeof mx.transitionSpeedMs === 'number') setPhotosTransMs(mx.transitionSpeedMs);
          if (mx.playbackMode) setPhotosPlaybackMode(mx.playbackMode);
          if (typeof mx.hideAtEnd === 'boolean') setPhotosHideAtEnd(mx.hideAtEnd);
          if (mx.aspectSize) setPhotosAspectSize(mx.aspectSize);
        } else if (resolvedId === 'musica_arquivo') {
          if (typeof mx.fadeInMs === 'number') setMusicFadeInMs(mx.fadeInMs);
          if (typeof mx.fadeOutMs === 'number') setMusicFadeOutMs(mx.fadeOutMs);
        } else if (resolvedId === 'lista_musicas') {
          if (typeof mx.fadeInMs === 'number') setMusicListFadeInMs(mx.fadeInMs);
          if (typeof mx.fadeOutMs === 'number') setMusicListFadeOutMs(mx.fadeOutMs);
          if (typeof mx.crossfadeMs === 'number') setMusicCrossfadeMs(mx.crossfadeMs);
          if (typeof mx.shuffle === 'boolean') setMusicShuffle(mx.shuffle);
          if (typeof mx.repeatCurrent === 'boolean') setMusicRepeatOne(mx.repeatCurrent);
        }
      }

      if (resolvedId === 'texto_simples') {
        setTxtBody(editingSource.textContent || '');
        if (editingSource.textStyle) {
          const ts = editingSource.textStyle;
          setTxtFontFamily(ts.fontFamily || 'Arial');
          setTxtFontSize(ts.fontSize || 256);
          setTxtColor(ts.color || '#FFFFFF');
          setTxtBgColor(ts.bgColor || '#000000');
          setTxtAlign(ts.align || 'left');
          setTxtOpacity(ts.opacity ?? 100);
          setTxtBgOpacity(ts.bgOpacity ?? 0);
          setTxtValign(ts.verticalAlign || 'top');
          setTxtAntiAlias(ts.antiAliasing ?? true);
          setTxtTransform(ts.transformCase || 'none');
          setTxtVertical(Boolean(ts.verticalText));
          setTxtGradient(Boolean(ts.gradient));
          setTxtOutline(Boolean(ts.outline));
          setTxtChatMode(Boolean(ts.chatMode));
          setTxtCustomDims(Boolean(ts.customDimensions));
        }
      } else if (resolvedId === 'titulo_animado') {
        setAnimHeadline(editingSource.textContent || 'KONTRAST STUDIO · AO VIVO');
        if (editingSource.animatedTitleConfig) {
          setAnimTemplate(editingSource.animatedTitleConfig.template);
          setAnimTheme(editingSource.animatedTitleConfig.theme);
        }
      } else if (resolvedId === 'placar_esportes' && editingSource.scoreboardConfig) {
        setScoreboardLayout(editingSource.scoreboardConfig.layout);
      } else if (resolvedId === 'telestrator' && editingSource.telestratorBackground) {
        setTelestratorBg(editingSource.telestratorBackground);
      } else if (resolvedId === 'legenda_ao_vivo' && editingSource.liveCaptionConfig) {
        setCaptionLang(editingSource.liveCaptionConfig.language);
        setCaptionPos(editingSource.liveCaptionConfig.position);
      }

      if (resolvedId === 'musica_arquivo') {
        setMusicUrl(editingSource.mediaUrl || '');
        setMusicFileName(editingSource.mediaConfig?.fileName || '');
        setMusicLoop(Boolean(editingSource.mediaConfig?.loop));
      } else if (resolvedId === 'lista_musicas') {
        if (editingSource.playlistItems) setMusicList(editingSource.playlistItems);
        setMusicRepeatList(Boolean(editingSource.mediaConfig?.loop));
      }

      if (editingSource.audioCaptureConfig) {
        const ac = editingSource.audioCaptureConfig;
        if (resolvedId === 'microfone_linha') {
          if (ac.deviceId) setMicDeviceId(ac.deviceId);
          setMicUseTimestamp(Boolean(ac.useDeviceTimestamp));
          setMicRawAudio(ac.mode === 'asio');
        } else if (resolvedId === 'som_computador') {
          if (ac.deviceId) setPcAudioDevice(ac.deviceId);
          if (typeof ac.useDeviceTimestamp === 'boolean') setPcAudioTimestamp(ac.useDeviceTimestamp);
        } else if (resolvedId === 'audio_aplicativo') {
          if (ac.appScope) setAppAudioScope(ac.appScope);
        } else if (resolvedId === 'cabo_virtual') {
          if (ac.deviceId) setSelectedVirtualCable(ac.deviceId);
        }
      }
    } else {
      setSelectedTypeId(null);
      setSourceName('');
    }

    void refreshMediaDevices({ requestVideoPermission: false });

    const mediaDevices = navigator.mediaDevices;
    const handleDeviceChange = () => {
      void refreshMediaDevices({ requestVideoPermission: false });
    };
    mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);
    return () => {
      mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
    };
  }, [isOpen, editingSource, initialVerticalSlotPreset]);

  const activeDef = useMemo(
    () => (selectedTypeId ? INPUT_CATALOG.find((c) => c.id === selectedTypeId) ?? null : null),
    [selectedTypeId]
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return INPUT_CATALOG;
    return INPUT_CATALOG.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const selectType = (id: InputTypeId) => {
    const def = INPUT_CATALOG.find((c) => c.id === id);
    if (!def) return;
    if (id !== 'usb_camera' && id !== 'drone_dji') {
      stopModalCameraPreview();
    }
    setSelectedTypeId(id);
    setSourceName(def.defaultName);
    setErrorMsg('');

    if (id === 'usb_camera') {
      void refreshMediaDevices({
        requestVideoPermission: true,
        startPreview: true,
      });
    } else if (id === 'drone_dji') {
      void refreshMediaDevices({ requestVideoPermission: false });
    } else if (id === 'microfone_linha' || id === 'cabo_virtual') {
      void refreshMediaDevices({
        requestAudioPermission: true,
      });
    }
  };

  const virtualCableDevices = useMemo(
    () =>
      audioInputDevices.filter((d) =>
        /cable|virtual|voicemeeter|blackhole|loopback/i.test(d.label)
      ),
    [audioInputDevices]
  );

  // Can add current selected input only when real requirements are satisfied
  const canAdd = useMemo(() => {
    if (!activeDef || activeDef.locked) return false;
    switch (activeDef.id) {
      case 'drone_dji': {
        const eq = DJI_EQUIPMENTS.find((d) => d.id === selectedDroneId);
        if (!eq) return false;
        return eq.mode === 'stream' ? streamInputUrl.trim().length > 5 : true;
      }
      case 'stream_srt_rtmp':
        return streamInputUrl.trim().length > 4;
      case 'arquivo_video':
        return Boolean(videoUrlOrPath.trim());
      case 'lista_videos':
        return videoPlaylist.length > 0;
      case 'imagem':
        return Boolean(imgFileUrl.trim());
      case 'sequencia_fotos':
        return photoItems.length > 0;
      case 'apresentacao':
        return Boolean(pptDeck && pptDeck.slides.length > 0);
      case 'musica_arquivo':
        return Boolean(musicUrl.trim());
      case 'lista_musicas':
        return musicList.length > 0;
      case 'cabo_virtual':
        return isRealHardwareId(selectedVirtualCable);
      default:
        return true;
    }
  }, [
    activeDef,
    selectedDroneId,
    streamInputUrl,
    videoUrlOrPath,
    videoPlaylist.length,
    imgFileUrl,
    photoItems.length,
    pptDeck,
    musicUrl,
    musicList.length,
    selectedVirtualCable,
  ]);

  if (!isOpen) return null;

  const createDefaultTransform = (zIndex: number, isLowerThird = false) => ({
    x: 0,
    y: isLowerThird ? 820 : 0,
    width: 1920,
    height: isLowerThird ? 180 : 1080,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    cropTop: 0,
    cropBottom: 0,
    cropLeft: 0,
    cropRight: 0,
    opacity: 1,
    zIndex,
    locked: false,
    visible: true,
  });

  const createDefaultVerticalTransform = (zIndex: number, isLowerThird = false) => ({
    x: 0,
    y: isLowerThird ? 1500 : 0,
    width: 1080,
    height: isLowerThird ? 200 : 1920,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    cropTop: 0,
    cropBottom: 0,
    cropLeft: 0,
    cropRight: 0,
    opacity: 1,
    zIndex,
    locked: false,
    visible: true,
  });

  const handlePptFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg('');
    setIsParsingPpt(true);
    try {
      const files = Array.from(fileList);
      setPptFileName(files.map((f) => f.name).join(', '));
      if (files.length === 1 && /\.pptx$/i.test(files[0].name)) {
        const deck = await parsePptxFile(files[0]);
        setPptDeck(deck);
        if (!sourceName.trim() || sourceName === 'Apresentação') {
          setSourceName(deck.fileName.replace(/\.pptx$/i, ''));
        }
      } else {
        const imgs = files.filter((f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name));
        if (imgs.length > 0) {
          const deck = await parseSlideImagesAsDeck(imgs);
          setPptDeck(deck);
        } else {
          setPptDeck(null);
          setErrorMsg(
            'Para abrir slides reais no navegador, envie um arquivo .pptx ou selecione as imagens dos slides (PNG/JPG). Arquivos .pdf/.ppt antigos não possuem conversor nativo nesta sessão.'
          );
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Não foi possível ler o arquivo.';
      setErrorMsg(msg);
    } finally {
      setIsParsingPpt(false);
    }
  };

  const handleDropModal = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;
    const arr = Array.from(files);
    const first = arr[0];
    const lower = first.name.toLowerCase();

    if (/\.(pptx|ppt|pdf)$/.test(lower)) {
      selectType('apresentacao');
      await handlePptFiles(files);
    } else if (arr.length > 1 && arr.every((f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name))) {
      selectType('sequencia_fotos');
      const mapped = arr.map((f, idx) => ({
        id: `ph_${Date.now()}_${idx}`,
        name: f.name,
        url: URL.createObjectURL(f),
        file: f,
      }));
      setPhotoItems(mapped);
    } else if (first.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(lower)) {
      selectType('imagem');
      setImgFileUrl(URL.createObjectURL(first));
      setImgFileName(first.name);
      setSourceName(first.name.replace(/\.[^/.]+$/, ''));
    } else if (arr.length > 1 && arr.every((f) => f.type.startsWith('video/'))) {
      selectType('lista_videos');
      setVideoPlaylist(
        arr.map((f, idx) => ({ id: `pl_${Date.now()}_${idx}`, name: f.name, url: URL.createObjectURL(f) }))
      );
    } else if (first.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv)$/i.test(lower)) {
      selectType('arquivo_video');
      setVideoUrlOrPath(URL.createObjectURL(first));
      setMediaFileName(first.name);
      setMediaMimeType(first.type || 'video/mp4');
      setSourceName(first.name.replace(/\.[^/.]+$/, ''));
    } else if (first.type.startsWith('audio/') || /\.(mp3|wav|ogg|aac|m4a|flac)$/i.test(lower)) {
      selectType('musica_arquivo');
      setMusicUrl(URL.createObjectURL(first));
      setMusicFileName(first.name);
      setMediaMimeType(first.type || 'audio/mpeg');
      setSourceName(first.name.replace(/\.[^/.]+$/, ''));
    }
  };

  const acquireCameraStream = async (): Promise<MediaStream> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw Object.assign(
        new Error('API de câmera indisponível neste navegador ou conexão sem HTTPS.'),
        { name: 'NotSupportedError' }
      );
    }

    const [wStr, hStr] = camResolution.split('x');
    const reqW = parseInt(wStr, 10) || 1280;
    const reqH = parseInt(hStr, 10) || 720;
    const parsedFps = parseInt(camFps, 10);
    const useCustomRes = camResMode === 'Personalizada';
    const hasSpecificCam = isRealHardwareId(selectedVideoDeviceId);

    const buildVideoConstraints = (
      mode: 'exact_res' | 'ideal_res' | 'device_only' | 'any'
    ): boolean | MediaTrackConstraints => {
      if (mode === 'any') return true;
      const c: MediaTrackConstraints = {};
      if (hasSpecificCam) {
        c.deviceId =
          mode === 'exact_res'
            ? { exact: selectedVideoDeviceId }
            : { ideal: selectedVideoDeviceId };
      }
      if ((mode === 'exact_res' || mode === 'ideal_res') && useCustomRes) {
        c.width = { ideal: reqW };
        c.height = { ideal: reqH };
      }
      if ((mode === 'exact_res' || mode === 'ideal_res') && !Number.isNaN(parsedFps)) {
        c.frameRate = { ideal: parsedFps };
      }
      return Object.keys(c).length > 0 ? c : true;
    };

    const wantsAudio = camAudioMode !== 'Somente vídeo (mudo)';
    const audioConstraint: boolean | MediaTrackConstraints = !wantsAudio
      ? false
      : camCustomAudio && isRealHardwareId(camCustomAudioDev)
      ? { deviceId: { exact: camCustomAudioDev } }
      : true;

    const attempts: MediaStreamConstraints[] = [
      { video: buildVideoConstraints('exact_res'), audio: audioConstraint },
      { video: buildVideoConstraints('ideal_res'), audio: audioConstraint },
      { video: buildVideoConstraints('device_only'), audio: audioConstraint },
    ];

    // If audio constraint fails (e.g. webcam has no mic or mic permission denied), fall back to video-only
    if (audioConstraint !== false) {
      attempts.push({ video: buildVideoConstraints('exact_res'), audio: false });
      attempts.push({ video: buildVideoConstraints('device_only'), audio: false });
    }

    if (!hasSpecificCam) {
      attempts.push({ video: true, audio: false });
    } else {
      // Last-chance fallback if saved USB deviceId changed between sessions
      attempts.push({ video: true, audio: false });
    }

    let lastError: unknown = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (stream.getVideoTracks().length > 0) {
          return stream;
        }
        stream.getTracks().forEach((t) => t.stop());
      } catch (err) {
        lastError = err;
        const errName = (err as { name?: string })?.name;
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          // If combined audio+video was denied, try video-only before giving up
          if (constraints.audio !== false) continue;
          throw err;
        }
      }
    }
    throw lastError || new Error('Falha ao iniciar captura da câmera');
  };

  const handleSubmit = async () => {
    if (!activeDef || !canAdd) return;
    setErrorMsg('');

    const finalType = activeDef.sourceType;
    const selectedDroneEq =
      activeDef.id === 'drone_dji'
        ? DJI_EQUIPMENTS.find((d) => d.id === selectedDroneId)
        : undefined;
    let capturedStream: MediaStream | undefined;

    const shouldCaptureCamera =
      (activeDef.id === 'usb_camera' ||
        (activeDef.id === 'drone_dji' && selectedDroneEq?.mode === 'uvc')) &&
      (!isEditing ||
        forceRecapture ||
        !editingSource?.mediaStream ||
        selectedVideoDeviceId !== (editingSource?.captureConfig?.deviceId || 'default'));

    const shouldCaptureDisplayVideo =
      (activeDef.id === 'captura_tela' ||
        activeDef.id === 'captura_janela' ||
        activeDef.id === 'smix_call_guest') &&
      (!isEditing || forceRecapture || !editingSource?.mediaStream);

    const shouldCaptureSystemAudio =
      (activeDef.id === 'som_computador' || activeDef.id === 'audio_aplicativo') &&
      (!isEditing || forceRecapture || !editingSource?.mediaStream);

    const shouldCaptureMic =
      (activeDef.id === 'microfone_linha' || activeDef.id === 'cabo_virtual') &&
      (!isEditing ||
        forceRecapture ||
        !editingSource?.mediaStream ||
        (activeDef.id === 'microfone_linha' ? micDeviceId : selectedVirtualCable) !==
          (editingSource?.audioCaptureConfig?.deviceId || 'default'));

    if (shouldCaptureCamera) {
      setIsCapturing(true);
      const hadPreview = Boolean(previewStreamRef.current);
      stopModalCameraPreview();
      if (hadPreview) {
        // Give Windows/macOS camera driver a brief moment to release exclusive device lock
        await new Promise((resolve) => setTimeout(resolve, 90));
      }
      try {
        capturedStream = await acquireCameraStream();
        setCamPermissionState('granted');
        void refreshMediaDevices({ requestVideoPermission: false });
      } catch (err: unknown) {
        setIsCapturing(false);
        const friendly = mapCameraErrorToPt(err);
        setErrorMsg(friendly);
        setCameraStatusNote(friendly);
        return;
      }
      setIsCapturing(false);
    } else if (shouldCaptureDisplayVideo) {
      setIsCapturing(true);
      try {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          throw new Error('Captura de tela/janela indisponível neste navegador.');
        }
        capturedStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio:
            activeDef.id === 'captura_tela' || activeDef.id === 'captura_janela'
              ? displayIncludeAudio
              : true,
        });
      } catch (err: unknown) {
        setIsCapturing(false);
        const errName = (err as { name?: string })?.name;
        setErrorMsg(
          errName === 'NotAllowedError'
            ? 'Captura cancelada pelo navegador.'
            : 'Não foi possível iniciar a captura.'
        );
        return;
      }
      setIsCapturing(false);
    } else if (shouldCaptureSystemAudio) {
      setIsCapturing(true);
      try {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          throw new Error('Captura de áudio do sistema indisponível neste navegador.');
        }
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        const audioTracks = displayStream.getAudioTracks();
        if (audioTracks.length === 0) {
          displayStream.getTracks().forEach((t) => t.stop());
          setIsCapturing(false);
          setErrorMsg(
            'Nenhuma faixa de áudio foi compartilhada. Na janela do navegador, selecione uma aba ou tela e marque "Também compartilhar o áudio".'
          );
          return;
        }
        displayStream.getVideoTracks().forEach((vt) => {
          vt.stop();
          displayStream.removeTrack(vt);
        });
        capturedStream = displayStream;
      } catch (err: unknown) {
        setIsCapturing(false);
        const errName = (err as { name?: string })?.name;
        setErrorMsg(
          errName === 'NotAllowedError'
            ? 'Compartilhamento de áudio cancelado pelo usuário.'
            : 'Não foi possível capturar o áudio do sistema/aplicativo.'
        );
        return;
      }
      setIsCapturing(false);
    } else if (shouldCaptureMic) {
      setIsCapturing(true);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Captura de áudio indisponível neste contexto.');
        }
        const rawDevId =
          activeDef.id === 'microfone_linha' ? micDeviceId : selectedVirtualCable;
        const rawMode = activeDef.id === 'cabo_virtual' || micRawAudio;
        const audioConstraints: MediaTrackConstraints | boolean = isRealHardwareId(rawDevId)
          ? rawMode
            ? {
                deviceId: { exact: rawDevId },
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
              }
            : { deviceId: { exact: rawDevId } }
          : rawMode
          ? {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            }
          : true;

        capturedStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: false,
        });
      } catch (err: unknown) {
        setIsCapturing(false);
        setErrorMsg(mapCameraErrorToPt(err).replace(/câmera/gi, 'dispositivo de áudio'));
        return;
      }
      setIsCapturing(false);
    } else {
      stopModalCameraPreview();
    }

    const finalName = sourceName.trim() || activeDef.defaultName;

    // Build Photo Slideshow deck if Sequência de fotos
    let finalDeck = pptDeck;
    if (activeDef.id === 'sequencia_fotos') {
      const files = photoItems.map((p) => p.file).filter((f): f is File => Boolean(f));
      if (files.length > 0) {
        finalDeck = await parseSlideImagesAsDeck(files);
      } else if (photoItems.length > 0) {
        finalDeck = {
          fileName: finalName,
          currentSlideIndex: 0,
          autoAdvanceSec: Math.max(1, Math.round(photosSlideMs / 1000)),
          isAutoPlaying: photosMode === 'Reprodução automática',
          aspectFit: 'contain',
          slides: photoItems.map((p, idx) => ({
            id: p.id,
            index: idx,
            title: p.name,
            bullets: [],
            fullSlideImageUrl:
              p.url.startsWith('http') || p.url.startsWith('blob:') || p.url.startsWith('data:')
                ? p.url
                : undefined,
          })),
        };
      }
      if (finalDeck) {
        finalDeck.autoAdvanceSec = Math.max(1, Math.round(photosSlideMs / 1000));
        finalDeck.isAutoPlaying = photosMode === 'Reprodução automática';
      }
    }

    const mediaCfg: MediaSourceConfig | undefined =
      activeDef.id === 'arquivo_video' ||
      activeDef.id === 'lista_videos' ||
      activeDef.id === 'imagem' ||
      activeDef.id === 'musica_arquivo' ||
      activeDef.id === 'lista_musicas'
        ? {
            fileName:
              activeDef.id === 'imagem'
                ? imgFileName || finalName
                : activeDef.id === 'musica_arquivo'
                ? musicFileName || finalName
                : mediaFileName || finalName,
            mimeType: mediaMimeType || 'application/octet-stream',
            aspectFit:
              activeDef.id === 'imagem'
                ? imgAspectFit
                : isEditing && editingSource?.mediaConfig?.aspectFit
                ? editingSource.mediaConfig.aspectFit
                : 'contain',
            loop:
              activeDef.id === 'arquivo_video'
                ? videoLoop
                : activeDef.id === 'musica_arquivo'
                ? musicLoop
                : activeDef.id === 'lista_musicas'
                ? musicRepeatList || musicRepeatOne
                : true,
            isPlaying: true,
          }
        : undefined;

    const selectedDrone = DJI_EQUIPMENTS.find((d) => d.id === selectedDroneId);

    const isOverlay =
      finalType === 'text' ||
      finalType === 'lower_third' ||
      finalType === 'telestrator';

    const resolvedMediaUrl =
      activeDef.id === 'imagem'
        ? imgFileUrl || undefined
        : activeDef.id === 'arquivo_video'
        ? videoUrlOrPath || undefined
        : activeDef.id === 'lista_videos'
        ? videoPlaylist[0]?.url || undefined
        : activeDef.id === 'musica_arquivo'
        ? musicUrl || undefined
        : activeDef.id === 'lista_musicas'
        ? musicList[0]?.url || undefined
        : undefined;

    const defaultHTransform = createDefaultTransform(
      isOverlay ? 5 : 1,
      finalType === 'lower_third'
    );
    if (activeDef.id === 'cor_solida') {
      defaultHTransform.width = solidWidth;
      defaultHTransform.height = solidHeight;
    }

    const baseSource: StudioSource = {
      id:
        isEditing && editingSource
          ? editingSource.id
          : `src_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: finalName,
      type: finalType,
      inputTypeId: activeDef.id,
      horizontalTransform:
        isEditing && editingSource
          ? activeDef.id === 'cor_solida'
            ? {
                ...editingSource.horizontalTransform,
                width: solidWidth,
                height: solidHeight,
              }
            : editingSource.horizontalTransform
          : defaultHTransform,
      verticalTransform: (() => {
        const baseV =
          isEditing && editingSource
            ? editingSource.verticalTransform
            : createDefaultVerticalTransform(isOverlay ? 5 : 1, finalType === 'lower_third');
        if (!isEditing && initialVerticalTransform) {
          if (
            activeDef.id !== 'imagem' ||
            imgVerticalLayout === 'custom' ||
            imgVerticalLayout === initialVerticalSlotPreset
          ) {
            return {
              ...baseV,
              ...initialVerticalTransform,
            };
          }
        }
        if (activeDef.id !== 'imagem') return baseV;
        if (imgVerticalLayout === 'top_half') {
          return {
            ...baseV,
            x: 0,
            y: 0,
            width: 1080,
            height: 960,
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            cropLeft: 0,
            cropRight: 0,
            cropTop: 0,
            cropBottom: 0,
            alignment: 'top_left',
            boundsType: 'none',
            cropToBounds: false,
          };
        }
        if (imgVerticalLayout === 'bottom_half') {
          return {
            ...baseV,
            x: 0,
            y: 960,
            width: 1080,
            height: 960,
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            cropLeft: 0,
            cropRight: 0,
            cropTop: 0,
            cropBottom: 0,
            alignment: 'top_left',
            boundsType: 'none',
            cropToBounds: false,
          };
        }
        if (imgVerticalLayout === 'full') {
          return {
            ...baseV,
            x: 0,
            y: 0,
            width: 1080,
            height: 1920,
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            cropLeft: 0,
            cropRight: 0,
            cropTop: 0,
            cropBottom: 0,
            alignment: 'top_left',
            boundsType: 'none',
            cropToBounds: false,
          };
        }
        return baseV;
      })(),
      colorGrading:
        isEditing && editingSource ? editingSource.colorGrading : { ...DEFAULT_COLOR_GRADING },
      filters: isEditing && editingSource ? editingSource.filters : { ...DEFAULT_FILTERS },
      audioChannelId: isEditing && editingSource ? editingSource.audioChannelId : undefined,
      mediaElement: isEditing && editingSource ? editingSource.mediaElement : undefined,
      mediaStream: capturedStream || (isEditing ? editingSource?.mediaStream : null) || null,
      mediaUrl: resolvedMediaUrl,
      mediaConfig: mediaCfg,
      playlistItems:
        activeDef.id === 'lista_videos'
          ? videoPlaylist
          : activeDef.id === 'lista_musicas'
          ? musicList
          : undefined,
      powerpointConfig: finalDeck || undefined,
      textContent:
        activeDef.id === 'texto_simples'
          ? txtBody || finalName
          : activeDef.id === 'titulo_animado'
          ? animHeadline
          : activeDef.id === 'legenda_ao_vivo'
          ? `Legenda ao vivo (${captionLang})`
          : undefined,
      textStyle:
        finalType === 'text' || finalType === 'lower_third'
          ? {
              fontSize: activeDef.id === 'texto_simples' ? txtFontSize : 46,
              color: activeDef.id === 'texto_simples' ? txtColor : '#FFFFFF',
              bgColor:
                activeDef.id === 'texto_simples'
                  ? txtBgColor
                  : activeDef.id === 'titulo_animado'
                  ? '#0b0e14'
                  : 'rgba(11,14,20,0.8)',
              fontFamily: activeDef.id === 'texto_simples' ? txtFontFamily : 'Plus Jakarta Sans',
              bold: true,
              align: activeDef.id === 'texto_simples' ? txtAlign : 'left',
              opacity: activeDef.id === 'texto_simples' ? txtOpacity : 100,
              bgOpacity: activeDef.id === 'texto_simples' ? txtBgOpacity : 85,
              verticalAlign: activeDef.id === 'texto_simples' ? txtValign : 'middle',
              antiAliasing: txtAntiAlias,
              transformCase: txtTransform,
              verticalText: txtVertical,
              gradient: txtGradient,
              outline: txtOutline,
              chatMode: txtChatMode,
              customDimensions: txtCustomDims,
            }
          : undefined,
      scoreboardConfig:
        activeDef.id === 'placar_esportes' ? { layout: scoreboardLayout } : undefined,
      animatedTitleConfig:
        activeDef.id === 'titulo_animado'
          ? { template: animTemplate, theme: animTheme }
          : undefined,
      liveCaptionConfig:
        activeDef.id === 'legenda_ao_vivo'
          ? { language: captionLang, style: 'Barra padrão', position: captionPos }
          : undefined,
      telestratorBackground: activeDef.id === 'telestrator' ? telestratorBg : undefined,
      colorPattern: finalType === 'color_bars' ? 'solid' : undefined,
      solidColor:
        finalType === 'color_bars'
          ? solidColorHex
          : finalType === 'telestrator'
          ? '#38bdf8'
          : undefined,
      streamConfig:
        activeDef.id === 'stream_srt_rtmp'
          ? {
              protocol: 'HLS',
              url: streamInputUrl.trim(),
              latencyMs: 250,
            }
          : activeDef.id === 'drone_dji' && selectedDrone && selectedDrone.mode === 'stream'
          ? {
              protocol: selectedDrone.protocol,
              url: streamInputUrl.trim(),
              latencyMs: 80,
            }
          : undefined,
      droneConfig:
        activeDef.id === 'drone_dji' && selectedDrone
          ? { equipment: selectedDrone.label }
          : undefined,
      callConfig:
        activeDef.id === 'smix_call_guest'
          ? {
              platform: 'Chamada no Navegador',
              roomName: finalName,
              guestName: guestName || 'Convidado',
              guestVideoMode,
            }
          : undefined,
      mediaExtraConfig:
        activeDef.id === 'arquivo_video' || activeDef.id === 'stream_srt_rtmp'
          ? {
              isLocalFile: activeDef.id === 'arquivo_video' ? videoLocalFile : false,
              restartOnActive:
                activeDef.id === 'arquivo_video' ? videoRestartActive : streamRestartActive,
              hideOnEnd: activeDef.id === 'arquivo_video' ? videoHideOnEnd : streamHideOnEnd,
              closeWhenInactive:
                activeDef.id === 'arquivo_video' ? videoCloseInactive : streamCloseInactive,
              speedPct: videoSpeedPct,
            }
          : activeDef.id === 'sequencia_fotos'
          ? {
              visibilityBehavior: photosVisibility,
              presentationMode: photosMode,
              transition: photosTransition,
              slideDurationMs: photosSlideMs,
              transitionSpeedMs: photosTransMs,
              playbackMode: photosPlaybackMode,
              hideAtEnd: photosHideAtEnd,
              aspectSize: photosAspectSize,
            }
          : activeDef.id === 'musica_arquivo' || activeDef.id === 'lista_musicas'
          ? {
              fadeInMs:
                activeDef.id === 'musica_arquivo' ? musicFadeInMs : musicListFadeInMs,
              fadeOutMs:
                activeDef.id === 'musica_arquivo' ? musicFadeOutMs : musicListFadeOutMs,
              crossfadeMs: musicCrossfadeMs,
              shuffle: musicShuffle,
              repeatCurrent: musicRepeatOne,
            }
          : undefined,
      captureConfig:
        activeDef.id === 'usb_camera' ||
        (activeDef.id === 'drone_dji' && selectedDrone?.mode === 'uvc')
          ? {
              deviceId:
                capturedStream?.getVideoTracks()[0]?.getSettings()?.deviceId ||
                selectedVideoDeviceId,
              deviceLabel:
                capturedStream?.getVideoTracks()[0]?.label ||
                videoDevices.find((d) => d.deviceId === selectedVideoDeviceId)?.label ||
                'Padrão',
              resolutionMode: camResMode,
              resolution: camResolution,
              fps: camFps,
              flipVertical: camFlipVertical,
              audioOutputMode: camAudioMode,
              useCustomAudioDevice: camCustomAudio,
              customAudioDevice: camCustomAudioDev,
            }
          : activeDef.id === 'captura_tela' || activeDef.id === 'captura_janela'
          ? {
              captureAudioBeta: displayIncludeAudio,
            }
          : undefined,
      audioCaptureConfig:
        finalType === 'audio_input'
          ? {
              mode:
                activeDef.id === 'microfone_linha'
                  ? micRawAudio
                    ? 'asio'
                    : 'mic'
                  : activeDef.id === 'som_computador'
                  ? 'desktop'
                  : activeDef.id === 'audio_aplicativo'
                  ? 'app'
                  : 'virtual_cable',
              deviceId:
                activeDef.id === 'microfone_linha'
                  ? micDeviceId
                  : activeDef.id === 'cabo_virtual'
                  ? selectedVirtualCable
                  : pcAudioDevice,
              useDeviceTimestamp:
                activeDef.id === 'microfone_linha' ? micUseTimestamp : pcAudioTimestamp,
              appScope: appAudioScope,
              targetApp:
                capturedStream?.getAudioTracks()[0]?.label ||
                (appAudioScope === 'all_except_smix' ? 'Áudio do sistema' : 'Aba/Janela compartilhada'),
            }
          : undefined,
    };

    if (isEditing && editingSource && onUpdateSource) {
      onUpdateSource(baseSource, capturedStream);
    } else {
      onAddSource(baseSource, capturedStream);
    }
    onClose();
  };

  const renderRightContent = () => {
    // 1) Initial Landing View: "Escolha o tipo de input" + MAIS COMUNS
    if (!activeDef) {
      const commonItems = MAIS_COMUNS_IDS.map((id) =>
        INPUT_CATALOG.find((c) => c.id === id)
      ).filter((c): c is InputCatalogDef => Boolean(c));

      return (
        <div className="space-y-6">
          {targetVerticalLabel && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
              <PanelTop className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Destino na Tela Vertical 9:16: <strong>{targetVerticalLabel}</strong>
              </span>
            </div>
          )}
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0 mt-0.5">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Escolha o tipo de input</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Nada é aberto até você escolher. Câmeras e placas só são procuradas quando você escolhe esse tipo.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              MAIS COMUNS
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {commonItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectType(item.id)}
                    className="group flex flex-col items-center justify-center text-center p-4 rounded-xl border border-neutral-800 bg-[#0b0e14] hover:bg-[#111622] hover:border-sky-500/60 transition-all min-h-[108px]"
                  >
                    <div className="w-10 h-10 rounded-xl bg-sky-500/12 border border-sky-500/20 flex items-center justify-center text-sky-400 mb-2.5 group-hover:scale-105 transition-transform">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-medium text-slate-200 leading-snug">
                      {item.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-neutral-800 bg-[#0b0e14] p-3.5 flex items-center gap-3">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <p className="text-xs text-slate-400 leading-relaxed">
              Todos os tipos estão na lista à esquerda. Digite no campo de busca para achar pelo nome ou pelo uso (webcam, celular, YouTube, slides).
            </p>
          </div>
        </div>
      );
    }

    const HeaderIcon = activeDef.icon;

    return (
      <div className="space-y-5">
        {targetVerticalLabel && !isEditing && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
            <PanelTop className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Será adicionada diretamente no layout 9:16: <strong>{targetVerticalLabel}</strong>
            </span>
          </div>
        )}
        {/* Selected Input Header */}
        <div className="flex items-start gap-3">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
              activeDef.locked
                ? 'bg-slate-800 text-slate-400'
                : 'bg-sky-500/15 border border-sky-500/30 text-sky-400'
            }`}
          >
            <HeaderIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white leading-tight">{activeDef.title}</h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">{activeDef.desc}</p>
          </div>
        </div>

        {/* Common Row: Nome do input */}
        <FormRow label="Nome do input">
          <input
            type="text"
            value={sourceName}
            onChange={(e) => setSourceName(e.target.value)}
            placeholder={activeDef.defaultName}
            className={inputClass}
          />
        </FormRow>

        {isEditing &&
          (activeDef.id === 'usb_camera' ||
            activeDef.id === 'drone_dji' ||
            activeDef.id === 'smix_call_guest' ||
            activeDef.id === 'captura_tela' ||
            activeDef.id === 'captura_janela' ||
            activeDef.id === 'microfone_linha' ||
            activeDef.id === 'som_computador' ||
            activeDef.id === 'audio_aplicativo' ||
            activeDef.id === 'cabo_virtual') && (
            <div className="rounded-lg border border-neutral-800 bg-[#080a0f] px-3 py-2 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-300">
                {editingSource?.mediaStream
                  ? 'Captura ativa mantida. Marque para abrir nova seleção do navegador ao salvar.'
                  : 'Solicitar nova captura ao salvar alterações.'}
              </span>
              <StudioCheck
                checked={forceRecapture}
                onChange={setForceRecapture}
                label="Nova captura"
              />
            </div>
          )}

        {/* === TYPE-SPECIFIC FORMS === */}

        {/* 1. Câmera ou placa USB */}
        {activeDef.id === 'usb_camera' && (
          <div className="space-y-3.5">
            {/* Hardware Detection + Live Camera Test Preview */}
            <div className="rounded-xl border border-neutral-800 bg-[#080a0f] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isCameraPreviewLive
                          ? 'bg-emerald-400 animate-pulse'
                          : camPermissionState === 'denied'
                          ? 'bg-red-400'
                          : 'bg-sky-400'
                      }`}
                    />
                    {isCameraPreviewLive
                      ? 'Sinal ao vivo da câmera conectado'
                      : 'Detecção de câmera do computador'}
                  </div>
                  {cameraStatusNote && (
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                      {cameraStatusNote}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isDetectingDevices}
                    onClick={() =>
                      void refreshMediaDevices({
                        requestVideoPermission: true,
                        startPreview: true,
                      })
                    }
                    className="h-8 px-2.5 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isDetectingDevices ? 'animate-spin' : ''}`}
                    />
                    {isDetectingDevices ? 'Detectando...' : 'Detectar câmeras'}
                  </button>
                  {isCameraPreviewLive && (
                    <button
                      type="button"
                      onClick={stopModalCameraPreview}
                      className="h-8 px-2.5 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-[11px] text-slate-300 transition-colors"
                    >
                      Parar teste
                    </button>
                  )}
                </div>
              </div>

              {isCameraPreviewLive && (
                <div className="relative rounded-lg overflow-hidden border border-neutral-800 bg-black aspect-video max-h-44 mx-auto">
                  <video
                    ref={previewVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover ${
                      camFlipVertical ? '-scale-y-100' : ''
                    }`}
                  />
                </div>
              )}
            </div>

            <FormRow label="Dispositivo">
              <select
                value={selectedVideoDeviceId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedVideoDeviceId(nextId);
                  setErrorMsg('');
                  if (isCameraPreviewLive) {
                    void refreshMediaDevices({
                      requestVideoPermission: true,
                      startPreview: true,
                      preferredVideoId: nextId,
                    });
                  }
                }}
                className={selectClass}
              >
                <option value="default">Padrão do sistema (Webcam)</option>
                {videoDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </FormRow>

            <StudioCheck
              checked={camDeactivateInvisible}
              onChange={setCamDeactivateInvisible}
              label="Desativar quando não estiver visível"
            />

            <FormRow label="Resolução/Tipo de FPS">
              <select
                value={camResMode}
                onChange={(e) =>
                  setCamResMode(e.target.value as 'Personalizada' | 'Padrão do dispositivo')
                }
                className={selectClass}
              >
                <option value="Personalizada">Personalizada</option>
                <option value="Padrão do dispositivo">Padrão do dispositivo</option>
              </select>
            </FormRow>

            <FormRow label="Resolução">
              <select
                value={camResolution}
                onChange={(e) => setCamResolution(e.target.value)}
                className={selectClass}
              >
                <option value="3840x2160">3840x2160</option>
                <option value="2560x1440">2560x1440</option>
                <option value="1920x1080">1920x1080</option>
                <option value="1280x960">1280x960</option>
                <option value="1280x720">1280x720</option>
                <option value="960x540">960x540</option>
              </select>
            </FormRow>

            <FormRow label="FPS">
              <select
                value={camFps}
                onChange={(e) => setCamFps(e.target.value)}
                className={selectClass}
              >
                <option value="Igualar ao FPS de saída">Igualar ao FPS de saída</option>
                <option value="60">60 fps</option>
                <option value="30">30 fps</option>
                <option value="24">24 fps</option>
              </select>
            </FormRow>

            <div className="space-y-2.5 pt-1">
              <StudioCheck
                checked={camFlipVertical}
                onChange={setCamFlipVertical}
                label="Inverter verticalmente"
              />
            </div>

            <FormRow label="Modo da saída de áudio">
              <select
                value={camAudioMode}
                onChange={(e) => setCamAudioMode(e.target.value)}
                className={selectClass}
              >
                <option value="Capturar apenas o áudio">Capturar apenas o áudio</option>
                <option value="Somente vídeo (mudo)">Somente vídeo (mudo)</option>
                <option value="Monitorar e enviar para saída">Monitorar e enviar para saída</option>
              </select>
            </FormRow>

            <StudioCheck
              checked={camCustomAudio}
              onChange={(checked) => {
                setCamCustomAudio(checked);
                if (checked && audioInputDevices.every((m) => m.isPlaceholder)) {
                  void refreshMediaDevices({ requestAudioPermission: true });
                }
              }}
              label="Usar dispositivo de áudio personalizado"
            />
            {camCustomAudio && (
              <FormRow label="Dispositivo de áudio">
                <select
                  value={camCustomAudioDev}
                  onChange={(e) => setCamCustomAudioDev(e.target.value)}
                  className={selectClass}
                >
                  <option value="Padrão">Padrão</option>
                  {audioInputDevices.map((m) => (
                    <option key={m.deviceId} value={m.deviceId}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </FormRow>
            )}
          </div>
        )}

        {/* 2. Stream de rede (HLS / MP4 / WebM) */}
        {activeDef.id === 'stream_srt_rtmp' && (
          <div className="space-y-3.5">
            <FormRow label="URL do stream">
              <input
                type="text"
                value={streamInputUrl}
                onChange={(e) => setStreamInputUrl(e.target.value)}
                placeholder="https://servidor.local/live/stream.m3u8 ou .mp4"
                className={inputClass}
              />
            </FormRow>

            <div className="space-y-2">
              <StudioCheck
                checked={streamRestartActive}
                onChange={setStreamRestartActive}
                label="Reiniciar reprodução quando a fonte se tornar ativa"
              />
              <div>
                <StudioCheck
                  checked={streamHideOnEnd}
                  onChange={setStreamHideOnEnd}
                  label="Não mostrar nada quando terminar a reprodução"
                />
              </div>
              <div>
                <StudioCheck
                  checked={streamCloseInactive}
                  onChange={setStreamCloseInactive}
                  label="Fechar stream quando inativo"
                />
              </div>
            </div>

            <FormRow label="Atraso de reconexão">
              <div className="flex items-center gap-3">
                <RangeSlider
                  min={1}
                  max={60}
                  step={1}
                  value={streamReconnectSec}
                  onChange={(e) => setStreamReconnectSec(Number(e.target.value))}
                  onReset={() => setStreamReconnectSec(10)}
                  className="flex-1"
                />
                <div className="w-28 shrink-0">
                  <NumberUnitStepper
                    value={streamReconnectSec}
                    min={1}
                    max={60}
                    step={1}
                    suffix=" S"
                    onChange={setStreamReconnectSec}
                  />
                </div>
              </div>
            </FormRow>

            <div className="rounded-xl border border-neutral-800 bg-[#080a0f] p-3 text-[11px] text-slate-400 leading-relaxed">
              Navegadores reproduzem diretamente fluxos <strong>HTTP/HTTPS (.m3u8, .mp4, .webm)</strong> com cabeçalho CORS liberado. Fontes RTMP/SRT brutas precisam passar antes por um gateway local (como MediaMTX) convertendo para HLS/HTTPS.
            </div>
          </div>
        )}

        {/* 6. Drone DJI */}
        {activeDef.id === 'drone_dji' && (
          <div className="space-y-4">
            <div className="text-sm font-semibold text-white">Qual é o seu equipamento?</div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DJI_EQUIPMENTS.map((eq) => {
                const selected = selectedDroneId === eq.id;
                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => setSelectedDroneId(eq.id)}
                    className={`h-10 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                      selected
                        ? 'bg-sky-500/15 border-sky-500 text-sky-300'
                        : 'bg-[#080a0f] border-neutral-800 hover:border-neutral-700 text-slate-200'
                    }`}
                  >
                    <Navigation className="w-3.5 h-3.5 opacity-80 shrink-0" />
                    <span className="truncate">{eq.label}</span>
                  </button>
                );
              })}
            </div>

            {selectedDroneId ? (
              (() => {
                const eq = DJI_EQUIPMENTS.find((d) => d.id === selectedDroneId);
                if (!eq) return null;
                return (
                  <div className="rounded-xl border border-sky-500/40 bg-[#080a0f] p-3.5 space-y-3">
                    <div>
                      <div className="text-xs font-semibold text-sky-300">{eq.label}</div>
                      <p className="text-xs text-slate-300 leading-relaxed mt-1">{eq.guide}</p>
                    </div>
                    {eq.mode === 'uvc' ? (
                      <FormRow label="Placa / Dispositivo UVC">
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedVideoDeviceId}
                            onChange={(e) => setSelectedVideoDeviceId(e.target.value)}
                            className={`${selectClass} flex-1`}
                          >
                            <option value="default">Padrão do sistema</option>
                            {videoDevices.map((d) => (
                              <option key={d.deviceId} value={d.deviceId}>
                                {d.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={isDetectingDevices}
                            onClick={() =>
                              void refreshMediaDevices({
                                requestVideoPermission: true,
                                startPreview: false,
                              })
                            }
                            className="h-9 px-3 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-xs text-slate-200 shrink-0 inline-flex items-center gap-1.5"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isDetectingDevices ? 'animate-spin' : ''}`} />
                            Detectar
                          </button>
                        </div>
                      </FormRow>
                    ) : (
                      <FormRow label="URL real do stream">
                        <input
                          type="text"
                          value={streamInputUrl}
                          onChange={(e) => setStreamInputUrl(e.target.value)}
                          placeholder="https://seu-relay.local/live/drone.m3u8"
                          className={inputClass}
                        />
                      </FormRow>
                    )}
                  </div>
                );
              })()
            ) : (
              <p className="text-xs text-slate-400">
                Escolha acima o método real de conexão do seu equipamento DJI (placa UVC/HDMI ou endpoint HTTP/HLS).
              </p>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Recebemos apenas a imagem: nunca comandamos o voo, a câmera ou o gimbal. Voe dentro das regras (SARPAS/DECEA e ANAC no Brasil).
            </p>
          </div>
        )}

        {/* 7. Repórter / Navegador REMOVIDOS - Chamada / Convidado */}
        {activeDef.id === 'smix_call_guest' && (
          <div className="space-y-4">
            <FormRow label="Nome do convidado:">
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className={inputClass}
              />
            </FormRow>

            <FormRow label="Qualidade de captura:">
              <select
                value={guestVideoMode}
                onChange={(e) => setGuestVideoMode(e.target.value)}
                className={selectClass}
              >
                <option value="Automática (o aparelho do convidado decide)">
                  Automática (resolução da aba/janela)
                </option>
                <option value="1080p Full HD">1080p Full HD</option>
                <option value="720p HD">720p HD</option>
                <option value="480p Baixa latência">480p Baixa latência</option>
              </select>
            </FormRow>

            <div className="rounded-xl border border-sky-500/30 bg-[#080a0f] p-3.5 text-xs text-slate-300 leading-relaxed space-y-1.5">
              <div className="font-semibold text-sky-300">
                Captura real de chamada via navegador (Web DisplayMedia)
              </div>
              <p className="text-slate-400">
                Ao clicar em <strong>Adicionar</strong>, o navegador abrirá o seletor para você escolher a aba ou janela do Zoom, Google Meet, WhatsApp Web ou Discord. Marque <strong>&ldquo;Também compartilhar o áudio&rdquo;</strong> para enviar o vídeo para a cena e o áudio real direto para o Audio Mixer.
              </p>
            </div>
          </div>
        )}

        {/* 11. Arquivo de vídeo */}
        {activeDef.id === 'arquivo_video' && (
          <div className="space-y-3.5">
            <input
              ref={videoFileInputRef}
              type="file"
              accept="video/*,.mp4,.webm,.mov,.m4v,.mkv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setVideoUrlOrPath(URL.createObjectURL(file));
                setMediaFileName(file.name);
                setMediaMimeType(file.type || 'video/mp4');
                if (!sourceName.trim() || sourceName === 'Vídeo') {
                  setSourceName(file.name.replace(/\.[^/.]+$/, ''));
                }
              }}
              className="hidden"
            />

            <StudioCheck
              checked={videoLocalFile}
              onChange={setVideoLocalFile}
              label="Arquivo local"
            />

            <FormRow label={videoLocalFile ? 'Arquivo local' : 'Entrada (URL)'}>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={mediaFileName || videoUrlOrPath}
                  onChange={(e) => {
                    setMediaFileName('');
                    setVideoUrlOrPath(e.target.value);
                  }}
                  placeholder={videoLocalFile ? 'Escolha um arquivo de vídeo...' : 'https://...'}
                  className={`${inputClass} flex-1`}
                />
                {videoLocalFile && (
                  <button
                    type="button"
                    onClick={() => videoFileInputRef.current?.click()}
                    className="h-9 px-3 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-slate-200 shrink-0"
                    title="Selecionar arquivo"
                  >
                    <Folder className="w-4 h-4" />
                  </button>
                )}
              </div>
            </FormRow>

            <div className="space-y-2">
              <div>
                <StudioCheck checked={videoLoop} onChange={setVideoLoop} label="Loop" />
              </div>
              <div>
                <StudioCheck
                  checked={videoRestartActive}
                  onChange={setVideoRestartActive}
                  label="Reiniciar reprodução quando a fonte se tornar ativa"
                />
              </div>
              <div>
                <StudioCheck
                  checked={videoHideOnEnd}
                  onChange={setVideoHideOnEnd}
                  label="Não mostrar nada quando terminar a reprodução"
                />
              </div>
              <div>
                <StudioCheck
                  checked={videoCloseInactive}
                  onChange={setVideoCloseInactive}
                  label="Fechar arquivo quando inativo"
                />
              </div>
            </div>

            <FormRow label="Velocidade">
              <div className="flex items-center gap-3">
                <RangeSlider
                  min={10}
                  max={400}
                  step={5}
                  value={videoSpeedPct}
                  onChange={(e) => setVideoSpeedPct(Number(e.target.value))}
                  onReset={() => setVideoSpeedPct(100)}
                  className="flex-1"
                />
                <div className="w-28 shrink-0">
                  <NumberUnitStepper
                    value={videoSpeedPct}
                    min={10}
                    max={400}
                    step={5}
                    suffix="%"
                    onChange={setVideoSpeedPct}
                  />
                </div>
              </div>
            </FormRow>
          </div>
        )}

        {/* 13. Lista de vídeos */}
        {activeDef.id === 'lista_videos' && (
          <div className="space-y-4">
            <input
              ref={videoPlaylistInputRef}
              type="file"
              multiple
              accept="video/*,.mp4,.webm,.mov,.m4v,.mkv"
              onChange={(e) => {
                const files = e.target.files;
                if (!files || files.length === 0) return;
                const mapped = Array.from(files).map((f, idx) => ({
                  id: `pl_${Date.now()}_${idx}`,
                  name: f.name,
                  url: URL.createObjectURL(f),
                }));
                setVideoPlaylist((prev) => [...prev, ...mapped]);
              }}
              className="hidden"
            />

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Fila de vídeos ({videoPlaylist.length})</div>
              <div className="rounded-lg border border-neutral-800 bg-[#080a0f] min-h-[110px] max-h-40 overflow-y-auto divide-y divide-neutral-800/60">
                {videoPlaylist.length === 0 ? (
                  <div className="h-[110px] flex items-center justify-center text-xs text-slate-500">
                    Nenhum vídeo na lista ainda.
                  </div>
                ) : (
                  videoPlaylist.map((v, idx) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVideoPlIdx(idx)}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between ${
                        selectedVideoPlIdx === idx
                          ? 'bg-sky-500/15 text-sky-300'
                          : 'text-slate-200 hover:bg-slate-800/40'
                      }`}
                    >
                      <span className="truncate">{idx + 1}. {v.name}</span>
                    </button>
                  ))
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => videoPlaylistInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-xs text-slate-200"
                >
                  <Folder className="w-3.5 h-3.5" />
                  Adicionar arquivos...
                </button>
                <button
                  type="button"
                  disabled={selectedVideoPlIdx === null}
                  onClick={() => {
                    if (selectedVideoPlIdx === null) return;
                    setVideoPlaylist((prev) => prev.filter((_, i) => i !== selectedVideoPlIdx));
                    setSelectedVideoPlIdx(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 disabled:opacity-40 text-xs text-slate-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remover
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 14. Imagem */}
        {activeDef.id === 'imagem' && (
          <div className="space-y-3.5">
            <input
              ref={imgFileInputRef}
              type="file"
              accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.svg"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setImgFileUrl(URL.createObjectURL(file));
                setImgFileName(file.name);
                if (!sourceName.trim() || sourceName === 'Imagem') {
                  setSourceName(file.name.replace(/\.[^/.]+$/, ''));
                }
              }}
              className="hidden"
            />
            <FormRow label="Arquivo de imagem">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={imgFileName || imgFileUrl}
                  onChange={(e) => {
                    setImgFileName('');
                    setImgFileUrl(e.target.value);
                  }}
                  placeholder="Escolha PNG, JPG, GIF, SVG ou cole uma URL..."
                  className={`${inputClass} flex-1`}
                />
                <button
                  type="button"
                  onClick={() => imgFileInputRef.current?.click()}
                  className="h-9 px-3 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-slate-200 shrink-0"
                  title="Selecionar imagem"
                >
                  <Folder className="w-4 h-4" />
                </button>
              </div>
            </FormRow>

            {imgFileUrl && (
              <div className="rounded-lg border border-neutral-800 bg-[#080a0f] p-2.5 flex items-center gap-3">
                <img
                  src={imgFileUrl}
                  alt="Prévia"
                  className="w-16 h-10 object-contain rounded bg-black/50"
                />
                <span className="text-xs text-slate-300 truncate">{imgFileName || 'Imagem carregada'}</span>
              </div>
            )}

            <FormRow label="Tela vertical (9:16)">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setImgVerticalLayout('full')}
                  className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg border text-xs transition-colors ${
                    imgVerticalLayout === 'full'
                      ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200 font-semibold'
                      : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700'
                  }`}
                >
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Tela cheia</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImgVerticalLayout('top_half')}
                  className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg border text-xs transition-colors ${
                    imgVerticalLayout === 'top_half'
                      ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200 font-semibold'
                      : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700'
                  }`}
                >
                  <PanelTop className="w-3.5 h-3.5 shrink-0" />
                  <span>Por cima</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImgVerticalLayout('bottom_half')}
                  className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg border text-xs transition-colors ${
                    imgVerticalLayout === 'bottom_half'
                      ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200 font-semibold'
                      : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700'
                  }`}
                >
                  <PanelBottom className="w-3.5 h-3.5 shrink-0" />
                  <span>Por baixo</span>
                </button>
              </div>
            </FormRow>

            <FormRow label="Enquadramento">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setImgAspectFit('contain')}
                  className={`h-9 px-2.5 rounded-lg border text-xs transition-colors ${
                    imgAspectFit === 'contain'
                      ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200 font-semibold'
                      : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700'
                  }`}
                >
                  Inteira (Sem corte)
                </button>
                <button
                  type="button"
                  onClick={() => setImgAspectFit('fill')}
                  className={`h-9 px-2.5 rounded-lg border text-xs transition-colors ${
                    imgAspectFit === 'fill'
                      ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200 font-semibold'
                      : 'bg-[#080a0f] border-neutral-800 text-slate-300 hover:border-neutral-700'
                  }`}
                >
                  Cobrir quadro
                </button>
              </div>
            </FormRow>

            <div className="space-y-2 pt-1">
              <div>
                <StudioCheck
                  checked={imgUnloadInvisible}
                  onChange={setImgUnloadInvisible}
                  label="Descarregar imagem quando não estiver visível"
                />
              </div>
            </div>
          </div>
        )}

        {/* 15. Sequência de fotos */}
        {activeDef.id === 'sequencia_fotos' && (
          <div className="space-y-3">
            <input
              ref={photoFilesInputRef}
              type="file"
              multiple
              accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.svg"
              onChange={(e) => {
                const files = e.target.files;
                if (!files || files.length === 0) return;
                const mapped = Array.from(files).map((f, idx) => ({
                  id: `ph_${Date.now()}_${idx}`,
                  name: f.name,
                  url: URL.createObjectURL(f),
                  file: f,
                }));
                setPhotoItems((prev) => [...prev, ...mapped]);
              }}
              className="hidden"
            />

            <FormRow label="Visibilidade">
              <select
                value={photosVisibility}
                onChange={(e) => setPhotosVisibility(e.target.value)}
                className={selectClass}
              >
                <option value="Sempre reproduzir, mesmo quando não visível">
                  Sempre reproduzir, mesmo quando não visível
                </option>
                <option value="Parar quando não visível, reiniciar quando visível">
                  Parar quando não visível, reiniciar quando visível
                </option>
                <option value="Pausar quando não visível, continuar quando visível">
                  Pausar quando não visível, continuar quando visível
                </option>
              </select>
            </FormRow>

            <FormRow label="Modo de apresentação">
              <select
                value={photosMode}
                onChange={(e) => setPhotosMode(e.target.value)}
                className={selectClass}
              >
                <option value="Reprodução automática">Reprodução automática</option>
                <option value="Manual (Avançar por teclas/atalhos)">
                  Manual (Avançar por teclas/atalhos)
                </option>
              </select>
            </FormRow>

            <FormRow label="Transição">
              <select
                value={photosTransition}
                onChange={(e) => setPhotosTransition(e.target.value)}
                className={selectClass}
              >
                <option value="Esmaecer">Esmaecer</option>
                <option value="Corte">Corte</option>
                <option value="Deslizar">Deslizar</option>
              </select>
            </FormRow>

            <FormRow label="Tempo entre slides">
              <NumberUnitStepper
                value={photosSlideMs}
                min={200}
                max={60000}
                step={250}
                suffix=" ms"
                onChange={setPhotosSlideMs}
              />
            </FormRow>

            <FormRow label="Velocidade da transição">
              <NumberUnitStepper
                value={photosTransMs}
                min={50}
                max={5000}
                step={50}
                suffix=" ms"
                onChange={setPhotosTransMs}
              />
            </FormRow>

            <FormRow label="Modo de reprodução">
              <select
                value={photosPlaybackMode}
                onChange={(e) => setPhotosPlaybackMode(e.target.value)}
                className={selectClass}
              >
                <option value="Loop">Loop</option>
                <option value="Parar no último slide">Parar no último slide</option>
              </select>
            </FormRow>

            <StudioCheck
              checked={photosHideAtEnd}
              onChange={setPhotosHideAtEnd}
              label="Ocultar fonte no fim da apresentação"
            />

            <FormRow label="Tamanho da tela e proporção">
              <select
                value={photosAspectSize}
                onChange={(e) => setPhotosAspectSize(e.target.value)}
                className={selectClass}
              >
                <option value="1920x1080">1920x1080</option>
                <option value="1280x720">1280x720</option>
                <option value="1080x1920">1080x1920</option>
                <option value="Automático">Automático</option>
              </select>
            </FormRow>

            <FormRow label="Arquivos de imagem" alignTop>
              <div className="space-y-2">
                <div className="rounded-lg border border-neutral-800 bg-[#080a0f] min-h-[100px] max-h-36 overflow-y-auto divide-y divide-neutral-800/60">
                  {photoItems.length === 0 ? (
                    <div className="h-[100px] flex items-center justify-center text-xs text-slate-500">
                      Nenhuma imagem adicionada.
                    </div>
                  ) : (
                    photoItems.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPhotoIdx(idx)}
                        className={`w-full text-left px-3 py-1.5 text-xs truncate ${
                          selectedPhotoIdx === idx
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'text-slate-200 hover:bg-slate-800/40'
                        }`}
                      >
                        {idx + 1}. {p.name}
                      </button>
                    ))
                  )}
                </div>

                {showPhotoUrlInput && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={photoUrlDraft}
                      onChange={(e) => setPhotoUrlDraft(e.target.value)}
                      placeholder="Cole URL da imagem ou nome..."
                      className={`${inputClass} flex-1`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!photoUrlDraft.trim()) return;
                        setPhotoItems((prev) => [
                          ...prev,
                          {
                            id: `ph_${Date.now()}`,
                            name: photoUrlDraft.trim(),
                            url: photoUrlDraft.trim(),
                          },
                        ]);
                        setPhotoUrlDraft('');
                        setShowPhotoUrlInput(false);
                      }}
                      className="h-9 px-3 rounded-lg bg-sky-500 text-[#070a0f] text-xs font-bold"
                    >
                      Incluir
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => photoFilesInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-xs text-slate-200"
                  >
                    <Folder className="w-3.5 h-3.5" />
                    Adicionar arquivos...
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPhotoUrlInput((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-xs text-slate-200"
                  >
                    + Adicionar URL ou texto
                  </button>
                  <button
                    type="button"
                    disabled={selectedPhotoIdx === null}
                    onClick={() => {
                      if (selectedPhotoIdx === null) return;
                      setPhotoItems((prev) => prev.filter((_, i) => i !== selectedPhotoIdx));
                      setSelectedPhotoIdx(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 disabled:opacity-40 text-xs text-slate-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remover
                  </button>
                </div>
              </div>
            </FormRow>
          </div>
        )}

        {/* 16. Apresentação (.pptx ou Imagens) */}
        {activeDef.id === 'apresentacao' && (
          <div className="space-y-3.5">
            <input
              ref={pptFileInputRef}
              type="file"
              multiple
              accept=".pptx,image/*"
              onChange={(e) => handlePptFiles(e.target.files)}
              className="hidden"
            />

            <FormRow label="Arquivo da apresentação">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={pptFileName}
                  placeholder="Selecione um .pptx ou imagens de slides..."
                  className={`${inputClass} flex-1`}
                />
                <button
                  type="button"
                  onClick={() => pptFileInputRef.current?.click()}
                  className="h-9 px-3 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-slate-200 shrink-0"
                  title="Selecionar apresentação"
                >
                  <Folder className="w-4 h-4" />
                </button>
              </div>
            </FormRow>

            {isParsingPpt && (
              <div className="text-xs text-sky-400">Processando slides da apresentação...</div>
            )}
            {pptDeck && (
              <div className="rounded-lg border border-neutral-800 bg-[#080a0f] px-3 py-2 text-xs text-slate-300 flex items-center justify-between">
                <span>{pptDeck.fileName}</span>
                <span className="font-mono text-sky-400">{pptDeck.slides.length} slides</span>
              </div>
            )}
          </div>
        )}

        {/* 18. Texto (título simples) */}
        {activeDef.id === 'texto_simples' && (
          <div className="space-y-3">
            <input
              ref={txtFileInputRef}
              type="file"
              accept=".txt,.srt,.md"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setTxtBody(await file.text());
                }
              }}
              className="hidden"
            />

            <FormRow label="Fonte">
              <div className="grid grid-cols-[1fr_110px] gap-2">
                <select
                  value={txtFontFamily}
                  onChange={(e) => setTxtFontFamily(e.target.value)}
                  className={selectClass}
                >
                  <option value="Arial">Arial</option>
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                  <option value="Inter">Inter</option>
                  <option value="JetBrains Mono">JetBrains Mono</option>
                  <option value="Georgia">Georgia</option>
                </select>
                <NumberUnitStepper
                  value={txtFontSize}
                  min={12}
                  max={512}
                  step={4}
                  onChange={setTxtFontSize}
                />
              </div>
            </FormRow>

            <div className="flex items-center gap-3">
              <StudioCheck
                checked={txtLoadFile}
                onChange={setTxtLoadFile}
                label="Carregar do arquivo"
              />
              {txtLoadFile && (
                <button
                  type="button"
                  onClick={() => txtFileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded border border-neutral-700 bg-[#111620] text-xs text-slate-200 hover:bg-slate-800"
                >
                  Escolher .txt...
                </button>
              )}
            </div>

            <FormRow label="Texto" alignTop>
              <textarea
                rows={4}
                value={txtBody}
                onChange={(e) => setTxtBody(e.target.value)}
                placeholder="Digite o texto que aparece na tela..."
                className="w-full bg-[#080a0f] border border-neutral-800 hover:border-neutral-700 focus:border-sky-500 rounded-lg p-3 text-xs text-slate-100 focus:outline-none resize-y"
              />
            </FormRow>

            <StudioCheck
              checked={txtAntiAlias}
              onChange={setTxtAntiAlias}
              label="Ativar anti-aliasing"
            />

            <FormRow label="Transformação">
              <select
                value={txtTransform}
                onChange={(e) =>
                  setTxtTransform(
                    e.target.value as 'none' | 'uppercase' | 'lowercase' | 'capitalize'
                  )
                }
                className={selectClass}
              >
                <option value="none">Nenhuma</option>
                <option value="uppercase">MAIÚSCULAS</option>
                <option value="lowercase">minúsculas</option>
                <option value="capitalize">Capitalizar</option>
              </select>
            </FormRow>

            <StudioCheck
              checked={txtVertical}
              onChange={setTxtVertical}
              label="Vertical"
            />

            <FormRow label="Cor">
              <label className="h-9 w-full rounded-lg border border-neutral-800 hover:border-neutral-700 bg-[#080a0f] flex items-center justify-center gap-2 cursor-pointer px-3">
                <input
                  type="color"
                  value={txtColor}
                  onChange={(e) => setTxtColor(e.target.value.toUpperCase())}
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="text-xs font-mono text-slate-200">{txtColor.toUpperCase()}</span>
              </label>
            </FormRow>

            <FormRow label="Opacidade">
              <div className="flex items-center gap-3">
                <RangeSlider
                  min={0}
                  max={100}
                  step={1}
                  value={txtOpacity}
                  onChange={(e) => setTxtOpacity(Number(e.target.value))}
                  onReset={() => setTxtOpacity(100)}
                  className="flex-1"
                />
                <div className="w-28 shrink-0">
                  <NumberUnitStepper
                    value={txtOpacity}
                    min={0}
                    max={100}
                    step={5}
                    suffix="%"
                    onChange={setTxtOpacity}
                  />
                </div>
              </div>
            </FormRow>

            <StudioCheck
              checked={txtGradient}
              onChange={setTxtGradient}
              label="Gradiente"
            />

            <FormRow label="Cor do fundo">
              <label className="h-9 w-full rounded-lg border border-neutral-800 hover:border-neutral-700 bg-[#080a0f] flex items-center justify-center gap-2 cursor-pointer px-3">
                <input
                  type="color"
                  value={txtBgColor}
                  onChange={(e) => setTxtBgColor(e.target.value.toUpperCase())}
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="text-xs font-mono text-slate-200">{txtBgColor.toUpperCase()}</span>
              </label>
            </FormRow>

            <FormRow label="Opacidade do fundo">
              <div className="flex items-center gap-3">
                <RangeSlider
                  min={0}
                  max={100}
                  step={1}
                  value={txtBgOpacity}
                  onChange={(e) => setTxtBgOpacity(Number(e.target.value))}
                  onReset={() => setTxtBgOpacity(0)}
                  className="flex-1"
                />
                <div className="w-28 shrink-0">
                  <NumberUnitStepper
                    value={txtBgOpacity}
                    min={0}
                    max={100}
                    step={5}
                    suffix="%"
                    onChange={setTxtBgOpacity}
                  />
                </div>
              </div>
            </FormRow>

            <FormRow label="Alinhamento">
              <select
                value={txtAlign}
                onChange={(e) => setTxtAlign(e.target.value as 'left' | 'center' | 'right')}
                className={selectClass}
              >
                <option value="left">Esquerda</option>
                <option value="center">Centro</option>
                <option value="right">Direita</option>
              </select>
            </FormRow>

            <FormRow label="Alinhamento vertical">
              <select
                value={txtValign}
                onChange={(e) => setTxtValign(e.target.value as 'top' | 'middle' | 'bottom')}
                className={selectClass}
              >
                <option value="top">Em cima</option>
                <option value="middle">Centro</option>
                <option value="bottom">Embaixo</option>
              </select>
            </FormRow>

            <div className="space-y-2 pt-1">
              <div>
                <StudioCheck checked={txtOutline} onChange={setTxtOutline} label="Contorno" />
              </div>
              <div>
                <StudioCheck checked={txtChatMode} onChange={setTxtChatMode} label="Modo de chat" />
              </div>
              <div>
                <StudioCheck
                  checked={txtCustomDims}
                  onChange={setTxtCustomDims}
                  label="Usar dimensões de texto personalizadas"
                />
              </div>
            </div>
          </div>
        )}

        {/* 19. Título animado */}
        {activeDef.id === 'titulo_animado' && (
          <div className="space-y-3.5">
            <FormRow label="Modelo">
              <select
                value={animTemplate}
                onChange={(e) => setAnimTemplate(e.target.value)}
                className={selectClass}
              >
                <option value="Nomes na tela · Nome com barra">Nomes na tela · Nome com barra</option>
                <option value="Manchete · Quebra de notícia">Manchete · Quebra de notícia</option>
                <option value="Letreiro · Rodapé animado">Letreiro · Rodapé animado</option>
                <option value="Relógio · Hora ao vivo">Relógio · Hora ao vivo</option>
                <option value="Contagem regressiva">Contagem regressiva</option>
                <option value="Tela cheia · Cartela">Tela cheia · Cartela</option>
              </select>
            </FormRow>

            <FormRow label="Tema">
              <select
                value={animTheme}
                onChange={(e) => setAnimTheme(e.target.value)}
                className={selectClass}
              >
                <option value="SMIX (verde-limão)">SMIX (verde-limão)</option>
                <option value="Kontrast (azul céu)">Kontrast (azul céu)</option>
                <option value="Jornalismo (vermelho)">Jornalismo (vermelho)</option>
                <option value="Minimalista (branco)">Minimalista (branco)</option>
                <option value="Esportes (âmbar)">Esportes (âmbar)</option>
              </select>
            </FormRow>

            <FormRow label="Texto principal">
              <input
                type="text"
                value={animHeadline}
                onChange={(e) => setAnimHeadline(e.target.value)}
                className={inputClass}
              />
            </FormRow>
          </div>
        )}

        {/* 20. Placar de esportes */}
        {activeDef.id === 'placar_esportes' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              O placar do jogo como um input: vai ao Preview e ao Programa, entra num overlay ou numa camada de outro input. Os botões do painel de placar, os atalhos, o celular e a leitura por câmera ou por dados mudam o que ele mostra.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'compact_bar' as const,
                  label: 'Barra compacta',
                  preview: (
                    <div className="relative w-full aspect-video rounded-md overflow-hidden bg-emerald-900 border border-white/10">
                      <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.06)_0_18px,transparent_18px_36px)]" />
                      <div className="absolute inset-y-0 left-1/2 w-px bg-white/30" />
                      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full border border-white/30" />
                      <div className="absolute top-2 left-2 bg-slate-950/95 border border-white/20 rounded px-1.5 py-0.5 text-[7px] font-mono text-white flex items-center gap-1">
                        <span>AAA</span>
                        <span className="text-sky-400 font-bold">0 · 0</span>
                        <span>VIS</span>
                        <span className="text-emerald-400">1T 00:00</span>
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'large_scoreboard' as const,
                  label: 'Placar grande',
                  preview: (
                    <div className="relative w-full aspect-video rounded-md overflow-hidden bg-emerald-900 border border-white/10">
                      <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.06)_0_18px,transparent_18px_36px)]" />
                      <div className="absolute inset-y-0 left-1/2 w-px bg-white/30" />
                      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full border border-white/30" />
                      <div className="absolute top-2 inset-x-3 bg-slate-950/95 border border-white/20 rounded px-2 py-1 text-[8px] font-mono text-white flex items-center justify-between">
                        <span>CASA</span>
                        <span className="text-sky-400 font-bold text-[10px]">0 | 0</span>
                        <span>VISITANTE</span>
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'clock_only' as const,
                  label: 'Só o relógio',
                  preview: (
                    <div className="relative w-full aspect-video rounded-md overflow-hidden bg-emerald-900 border border-white/10">
                      <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.06)_0_18px,transparent_18px_36px)]" />
                      <div className="absolute inset-y-0 left-1/2 w-px bg-white/30" />
                      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full border border-white/30" />
                      <div className="absolute top-2 left-2 bg-slate-950/95 border border-white/20 rounded px-1.5 py-0.5 text-[7px] font-mono text-white">
                        1T <span className="font-bold">00:00</span>
                      </div>
                    </div>
                  ),
                },
              ].map((card) => {
                const selected = scoreboardLayout === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setScoreboardLayout(card.id)}
                    className={`rounded-xl p-2 border text-center transition-all ${
                      selected
                        ? 'bg-sky-500 border-sky-400 text-[#070a0f] shadow-lg shadow-sky-950/40'
                        : 'bg-[#080a0f] border-neutral-800 hover:border-neutral-700 text-slate-200'
                    }`}
                  >
                    {card.preview}
                    <div className="text-xs font-bold mt-2 mb-0.5">{card.label}</div>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Sincronizado automaticamente com a aba <strong>Scoreboard &amp; Ticker</strong> em Ferramentas de Produção. Alterar o placar, os times ou o cronômetro atualiza o input ao vivo.
            </p>
          </div>
        )}

        {/* 21. Telestrator */}
        {activeDef.id === 'telestrator' && (
          <div className="space-y-3.5">
            <FormRow label="Imagem de baixo">
              <select
                value={telestratorBg}
                onChange={(e) =>
                  setTelestratorBg(e.target.value as 'program' | 'preview' | 'none')
                }
                className={selectClass}
              >
                <option value="program">Programa</option>
                <option value="preview">Preview</option>
                <option value="none">Nenhuma (só fundo transparente)</option>
              </select>
            </FormRow>
            <p className="text-xs text-slate-400">
              Use as ferramentas de desenho na aba Telestrator (caneta, marca-texto, seta, círculo e caixa) diretamente sobre o monitor.
            </p>
          </div>
        )}

        {/* 22. Legenda ao vivo */}
        {activeDef.id === 'legenda_ao_vivo' && (
          <div className="space-y-3.5">
            <FormRow label="Idioma do reconhecimento">
              <select
                value={captionLang}
                onChange={(e) => setCaptionLang(e.target.value)}
                className={selectClass}
              >
                <option value="Português (Brasil)">Português (Brasil)</option>
                <option value="Inglês (EUA)">Inglês (EUA)</option>
                <option value="Espanhol">Espanhol</option>
              </select>
            </FormRow>
            <FormRow label="Posição na tela">
              <select
                value={captionPos}
                onChange={(e) => setCaptionPos(e.target.value)}
                className={selectClass}
              >
                <option value="Embaixo">Embaixo</option>
                <option value="Em cima">Em cima</option>
              </select>
            </FormRow>
            <div className="rounded-xl border border-sky-500/30 bg-[#080a0f] p-3 text-[11px] text-slate-400 leading-relaxed">
              Usa a <strong>Web Speech API</strong> nativa do navegador (requer permissão de microfone e conexão ativa) para transcrever a fala ao vivo direto sobre a cena no ar.
            </div>
          </div>
        )}

        {/* 23. Cor sólida */}
        {activeDef.id === 'cor_solida' && (
          <div className="space-y-3.5">
            <FormRow label="Cor">
              <label className="h-9 w-full rounded-lg border border-neutral-800 hover:border-neutral-700 bg-[#080a0f] flex items-center justify-center gap-2 cursor-pointer px-3">
                <input
                  type="color"
                  value={solidColorHex}
                  onChange={(e) => setSolidColorHex(e.target.value.toUpperCase())}
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="text-xs font-mono text-slate-200">
                  #FF{solidColorHex.replace('#', '').toUpperCase()}
                </span>
              </label>
            </FormRow>
            <FormRow label="Largura">
              <NumberUnitStepper
                value={solidWidth}
                min={16}
                max={7680}
                step={10}
                onChange={setSolidWidth}
              />
            </FormRow>
            <FormRow label="Altura">
              <NumberUnitStepper
                value={solidHeight}
                min={16}
                max={4320}
                step={10}
                onChange={setSolidHeight}
              />
            </FormRow>
          </div>
        )}

        {/* 25. Captura de tela / janela */}
        {(activeDef.id === 'captura_tela' || activeDef.id === 'captura_janela') && (
          <div className="space-y-3.5">
            <div className="rounded-xl border border-sky-500/30 bg-[#080a0f] p-3.5 text-xs text-slate-300 leading-relaxed space-y-1.5">
              <div className="font-semibold text-sky-300">
                Seletor nativo de tela / janela do navegador
              </div>
              <p className="text-slate-400">
                Ao clicar em <strong>Adicionar</strong>, o navegador abrirá a janela de seleção para escolher o monitor, janela de aplicativo ou aba desejada.
              </p>
            </div>
            <StudioCheck
              checked={displayIncludeAudio}
              onChange={setDisplayIncludeAudio}
              label="Solicitar áudio da guia ou do sistema (quando disponível no navegador)"
            />
          </div>
        )}

        {/* 27. Microfone ou linha */}
        {activeDef.id === 'microfone_linha' && (
          <div className="space-y-3.5">
            <FormRow label="Dispositivo">
              <div className="flex items-center gap-2">
                <select
                  value={micDeviceId}
                  onChange={(e) => setMicDeviceId(e.target.value)}
                  className={`${selectClass} flex-1`}
                >
                  <option value="default">Padrão</option>
                  {audioInputDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isDetectingDevices}
                  onClick={() => void refreshMediaDevices({ requestAudioPermission: true })}
                  className="h-9 px-3 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-xs text-slate-200 shrink-0 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isDetectingDevices ? 'animate-spin' : ''}`} />
                  Detectar
                </button>
              </div>
            </FormRow>
            <div className="space-y-2">
              <StudioCheck
                checked={micRawAudio}
                onChange={setMicRawAudio}
                label="Modo áudio bruto (desativar eco, supressão de ruído e ganho automático — ideal para mesa de som/interface)"
              />
              <div>
                <StudioCheck
                  checked={micUseTimestamp}
                  onChange={setMicUseTimestamp}
                  label="Usar data/hora do dispositivo"
                />
              </div>
            </div>
          </div>
        )}

        {/* 30. Som do computador */}
        {activeDef.id === 'som_computador' && (
          <div className="space-y-3.5">
            <div className="rounded-xl border border-sky-500/30 bg-[#080a0f] p-3.5 text-xs text-slate-300 leading-relaxed space-y-1.5">
              <div className="font-semibold text-sky-300">
                Captura real de áudio do sistema / navegador
              </div>
              <p className="text-slate-400">
                Ao clicar em <strong>Adicionar</strong>, o navegador abrirá a janela de compartilhamento. Escolha a tela inteira ou uma aba e marque a caixa <strong>&ldquo;Também compartilhar o áudio do sistema / aba&rdquo;</strong> para enviar o som real ao Audio Mixer.
              </p>
            </div>
            <StudioCheck
              checked={pcAudioTimestamp}
              onChange={setPcAudioTimestamp}
              label="Usar data/hora do dispositivo"
            />
          </div>
        )}

        {/* 31. Música ou arquivo de áudio */}
        {activeDef.id === 'musica_arquivo' && (
          <div className="space-y-3.5">
            <input
              ref={musicInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.aac,.m4a,.flac"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setMusicUrl(URL.createObjectURL(file));
                setMusicFileName(file.name);
                setMediaMimeType(file.type || 'audio/mpeg');
                if (!sourceName.trim() || sourceName === 'Música') {
                  setSourceName(file.name.replace(/\.[^/.]+$/, ''));
                }
              }}
              className="hidden"
            />

            <FormRow label="Arquivo de áudio">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={musicFileName || musicUrl}
                  onChange={(e) => {
                    setMusicFileName('');
                    setMusicUrl(e.target.value);
                  }}
                  placeholder="Selecione MP3, WAV, M4A, FLAC..."
                  className={`${inputClass} flex-1`}
                />
                <button
                  type="button"
                  onClick={() => musicInputRef.current?.click()}
                  className="h-9 px-3 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-slate-200 shrink-0"
                >
                  <Folder className="w-4 h-4" />
                </button>
              </div>
            </FormRow>

            <StudioCheck
              checked={musicLoop}
              onChange={setMusicLoop}
              label="Repetir (loop)"
            />

            <FormRow label="Entrada suave ao tocar (ms)">
              <div className="flex items-center gap-3">
                <RangeSlider
                  min={0}
                  max={10000}
                  step={100}
                  value={musicFadeInMs}
                  onChange={(e) => setMusicFadeInMs(Number(e.target.value))}
                  onReset={() => setMusicFadeInMs(0)}
                  className="flex-1"
                />
                <div className="w-28 shrink-0">
                  <NumberUnitStepper
                    value={musicFadeInMs}
                    min={0}
                    max={10000}
                    step={100}
                    onChange={setMusicFadeInMs}
                  />
                </div>
              </div>
            </FormRow>

            <FormRow label="Saída suave ao pausar (ms)">
              <div className="flex items-center gap-3">
                <RangeSlider
                  min={0}
                  max={10000}
                  step={100}
                  value={musicFadeOutMs}
                  onChange={(e) => setMusicFadeOutMs(Number(e.target.value))}
                  onReset={() => setMusicFadeOutMs(0)}
                  className="flex-1"
                />
                <div className="w-28 shrink-0">
                  <NumberUnitStepper
                    value={musicFadeOutMs}
                    min={0}
                    max={10000}
                    step={100}
                    onChange={setMusicFadeOutMs}
                  />
                </div>
              </div>
            </FormRow>
          </div>
        )}

        {/* 32. Lista de músicas (trilhas) */}
        {activeDef.id === 'lista_musicas' && (
          <div className="space-y-3.5">
            <input
              ref={musicListInputRef}
              type="file"
              multiple
              accept="audio/*,.mp3,.wav,.ogg,.aac,.m4a,.flac"
              onChange={(e) => {
                const files = e.target.files;
                if (!files || files.length === 0) return;
                const mapped = Array.from(files).map((f, idx) => ({
                  id: `tr_${Date.now()}_${idx}`,
                  name: f.name,
                  url: URL.createObjectURL(f),
                }));
                setMusicList((prev) => [...prev, ...mapped]);
              }}
              className="hidden"
            />

            <FormRow label="Músicas" alignTop>
              <div className="space-y-2">
                <div className="rounded-lg border border-neutral-800 bg-[#080a0f] min-h-[110px] max-h-36 overflow-y-auto divide-y divide-neutral-800/60">
                  {musicList.length === 0 ? (
                    <div className="h-[110px] flex items-center justify-center text-xs text-slate-500">
                      Nenhuma trilha adicionada.
                    </div>
                  ) : (
                    musicList.map((m, idx) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMusicIdx(idx)}
                        className={`w-full text-left px-3 py-1.5 text-xs truncate ${
                          selectedMusicIdx === idx
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'text-slate-200 hover:bg-slate-800/40'
                        }`}
                      >
                        {idx + 1}. {m.name}
                      </button>
                    ))
                  )}
                </div>

                {showMusicUrlInput && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={musicListUrlDraft}
                      onChange={(e) => setMusicListUrlDraft(e.target.value)}
                      placeholder="Cole URL da trilha ou nome..."
                      className={`${inputClass} flex-1`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!musicListUrlDraft.trim()) return;
                        setMusicList((prev) => [
                          ...prev,
                          {
                            id: `tr_${Date.now()}`,
                            name: musicListUrlDraft.trim(),
                            url: musicListUrlDraft.trim(),
                          },
                        ]);
                        setMusicListUrlDraft('');
                        setShowMusicUrlInput(false);
                      }}
                      className="h-9 px-3 rounded-lg bg-sky-500 text-[#070a0f] text-xs font-bold"
                    >
                      Incluir
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => musicListInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-xs text-slate-200"
                  >
                    <Folder className="w-3.5 h-3.5" />
                    Adicionar arquivos...
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMusicUrlInput((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-xs text-slate-200"
                  >
                    + Adicionar URL ou texto
                  </button>
                  <button
                    type="button"
                    disabled={selectedMusicIdx === null}
                    onClick={() => {
                      if (selectedMusicIdx === null) return;
                      setMusicList((prev) => prev.filter((_, i) => i !== selectedMusicIdx));
                      setSelectedMusicIdx(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 disabled:opacity-40 text-xs text-slate-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remover
                  </button>
                </div>
              </div>
            </FormRow>

            <div className="space-y-2">
              <div>
                <StudioCheck checked={musicShuffle} onChange={setMusicShuffle} label="Embaralhar" />
              </div>
              <div>
                <StudioCheck
                  checked={musicRepeatList}
                  onChange={setMusicRepeatList}
                  label="Repetir a lista"
                />
              </div>
              <div>
                <StudioCheck
                  checked={musicRepeatOne}
                  onChange={setMusicRepeatOne}
                  label="Repetir só a música atual"
                />
              </div>
            </div>

            <FormRow label="Mistura entre músicas (ms)">
              <div className="flex items-center gap-3">
                <RangeSlider
                  min={0}
                  max={10000}
                  step={100}
                  value={musicCrossfadeMs}
                  onChange={(e) => setMusicCrossfadeMs(Number(e.target.value))}
                  onReset={() => setMusicCrossfadeMs(3000)}
                  className="flex-1"
                />
                <div className="w-28 shrink-0">
                  <NumberUnitStepper
                    value={musicCrossfadeMs}
                    min={0}
                    max={10000}
                    step={100}
                    onChange={setMusicCrossfadeMs}
                  />
                </div>
              </div>
            </FormRow>

            <FormRow label="Entrada suave ao tocar (ms)">
              <div className="flex items-center gap-3">
                <RangeSlider
                  min={0}
                  max={10000}
                  step={100}
                  value={musicListFadeInMs}
                  onChange={(e) => setMusicListFadeInMs(Number(e.target.value))}
                  onReset={() => setMusicListFadeInMs(1000)}
                  className="flex-1"
                />
                <div className="w-28 shrink-0">
                  <NumberUnitStepper
                    value={musicListFadeInMs}
                    min={0}
                    max={10000}
                    step={100}
                    onChange={setMusicListFadeInMs}
                  />
                </div>
              </div>
            </FormRow>

            <FormRow label="Saída suave ao pausar (ms)">
              <div className="flex items-center gap-3">
                <RangeSlider
                  min={0}
                  max={10000}
                  step={100}
                  value={musicListFadeOutMs}
                  onChange={(e) => setMusicListFadeOutMs(Number(e.target.value))}
                  onReset={() => setMusicListFadeOutMs(1500)}
                  className="flex-1"
                />
                <div className="w-28 shrink-0">
                  <NumberUnitStepper
                    value={musicListFadeOutMs}
                    min={0}
                    max={10000}
                    step={100}
                    onChange={setMusicListFadeOutMs}
                  />
                </div>
              </div>
            </FormRow>
          </div>
        )}

        {/* 33. Áudio de um aplicativo */}
        {activeDef.id === 'audio_aplicativo' && (
          <div className="space-y-3.5">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="radio"
                name="app_audio_scope"
                checked={appAudioScope === 'single_app'}
                onChange={() => setAppAudioScope('single_app')}
                className="accent-sky-400"
              />
              <span className="text-xs font-medium text-white">
                Áudio de uma aba ou janela (Chrome / Edge / Meet / Spotify Web)
              </span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer pt-1">
              <input
                type="radio"
                name="app_audio_scope"
                checked={appAudioScope === 'all_except_smix'}
                onChange={() => setAppAudioScope('all_except_smix')}
                className="accent-sky-400"
              />
              <span className="text-xs font-medium text-slate-200">
                Todo o áudio do sistema (via compartilhamento de tela)
              </span>
            </label>

            <div className="rounded-xl border border-sky-500/30 bg-[#080a0f] p-3.5 text-xs text-slate-300 leading-relaxed space-y-1.5">
              <div className="font-semibold text-sky-300">
                Seletor nativo de áudio do navegador
              </div>
              <p className="text-slate-400">
                Por segurança do navegador, a seleção da aba ou tela ocorre diretamente no diálogo do sistema ao clicar em <strong>Adicionar</strong>. Marque <strong>&ldquo;Também compartilhar o áudio&rdquo;</strong> para capturar o sinal real no Audio Mixer.
              </p>
            </div>
          </div>
        )}

        {/* 34. Cabo virtual */}
        {activeDef.id === 'cabo_virtual' && (
          <div className="space-y-3.5">
            <div className="rounded-xl border border-neutral-800 bg-[#080a0f] min-h-[180px] p-3">
              {virtualCableDevices.length === 0 ? (
                <div className="text-xs text-slate-400">
                  Nenhum cabo virtual com lado de microfone neste computador.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {virtualCableDevices.map((d) => (
                    <button
                      key={d.deviceId}
                      type="button"
                      onClick={() => setSelectedVirtualCable(d.deviceId)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs border ${
                        selectedVirtualCable === d.deviceId
                          ? 'bg-sky-500/15 border-sky-500 text-sky-300'
                          : 'bg-[#0e1219] border-neutral-800 text-slate-200'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              O input ouve o lado de microfone do cabo: o que outro programa tocar no lado de saída dele (por exemplo, o alto-falante do Zoom escolhido como esse cabo) entra no mixer. Para um programa só, "Áudio de um aplicativo" faz isso sem cabo nenhum.
            </p>

            <div>
              <button
                type="button"
                onClick={() => setShowVirtualCableHelp((v) => !v)}
                className="text-xs text-sky-400 hover:text-sky-300 font-medium"
              >
                {showVirtualCableHelp
                  ? 'Ocultar instruções de instalação'
                  : 'Como instalar um cabo virtual'}
              </button>
              {showVirtualCableHelp && (
                <div className="mt-2 rounded-lg border border-neutral-800 bg-[#080a0f] p-3 text-xs text-slate-300 space-y-1">
                  <p>1. Baixe e instale o VB-Cable (Windows) ou BlackHole (macOS).</p>
                  <p>2. No programa de origem (ex.: Zoom), escolha "CABLE Input" como alto-falante.</p>
                  <p>3. Volte aqui ou clique em Atualizar dispositivos para escolher "CABLE Output".</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4">
      <div
        className={`w-full max-w-5xl bg-[#0b0e14] border rounded-2xl shadow-2xl overflow-hidden flex flex-col h-[86vh] max-h-[760px] transition-colors ${
          isDraggingFiles ? 'border-sky-400 ring-2 ring-sky-500/40' : 'border-neutral-800'
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFiles(true);
        }}
        onDragLeave={() => setIsDraggingFiles(false)}
        onDrop={handleDropModal}
      >
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-neutral-800 flex items-center justify-between bg-[#0e1219] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-5 h-5 rounded bg-sky-500 flex items-center justify-center text-[#070a0f]">
              <Play className="w-3 h-3 fill-current" />
            </div>
            <h2 className="text-sm font-semibold text-white">
              {isEditing
                ? `Opções do input — ${activeDef?.title || editingSource?.name || ''}`
                : 'Adicionar input'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Fechar"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row relative">
          {isDraggingFiles && (
            <div className="absolute inset-3 z-20 rounded-xl border-2 border-dashed border-sky-400 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center pointer-events-none">
              <Upload className="w-9 h-9 text-sky-400 mb-2" />
              <p className="text-sm font-bold text-white">
                Solte seus arquivos para configurar o input automaticamente
              </p>
              <p className="text-xs text-slate-300 mt-1">
                Vídeos, imagens, áudios ou apresentações (.pptx / .pdf)
              </p>
            </div>
          )}

          {/* Left Sidebar Catalog (shown only when adding a new input) */}
          {!isEditing && (
          <div className="w-full md:w-[275px] border-b md:border-b-0 md:border-r border-neutral-800 p-3 flex flex-col gap-2.5 bg-[#090c11] shrink-0 max-h-[240px] md:max-h-none">
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar tipo (câmera, vídeo, link...)"
                className="w-full h-9 bg-[#0e1219] border border-neutral-800 focus:border-sky-500 rounded-lg pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto rounded-xl border border-neutral-800/90 bg-[#080a0f] p-1.5 space-y-3">
              {filteredCatalog.length === 0 ? (
                <div className="py-8 px-3 text-center text-xs text-slate-500">
                  Nenhum input encontrado para "{searchQuery}".
                </div>
              ) : (
                CATEGORY_ORDER.map((cat) => {
                  const items = filteredCatalog.filter((i) => i.category === cat.id);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat.id} className="space-y-0.5">
                      {cat.label && (
                        <div className="px-2.5 pt-2 pb-1 text-[10px] font-bold tracking-wider uppercase text-slate-400">
                          {cat.label}
                        </div>
                      )}
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = selectedTypeId === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectType(item.id)}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors border ${
                              active
                                ? 'bg-sky-500/12 border-sky-500/60 text-white font-medium'
                                : item.locked
                                ? 'border-transparent text-slate-500 hover:bg-slate-800/35 hover:text-slate-300'
                                : 'border-transparent text-slate-200 hover:bg-slate-800/50'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                active
                                  ? 'text-sky-400'
                                  : item.locked
                                  ? 'text-slate-600'
                                  : 'text-slate-400'
                              }`}
                            />
                            <span className="truncate">{item.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
          </div>
          )}

          {/* Right Form / Landing Area */}
          <div className="flex-1 min-w-0 overflow-y-auto p-5 sm:p-6">
            {renderRightContent()}

            {errorMsg && (
              <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-xs text-red-200 space-y-2">
                <div>{errorMsg}</div>
                {activeDef?.id === 'usb_camera' && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        void refreshMediaDevices({
                          requestVideoPermission: true,
                          startPreview: true,
                        })
                      }
                      className="px-2.5 py-1 rounded border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-[11px] font-semibold text-sky-300"
                    >
                      Tentar detectar novamente
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-neutral-800 bg-[#0e1219] flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-slate-400">
            {isEditing
              ? 'As alterações são aplicadas imediatamente a esta fonte.'
              : 'O input entra no fim da lista, com o próximo número.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canAdd || isCapturing}
              onClick={() => void handleSubmit()}
              className={`h-9 px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                canAdd && !isCapturing
                  ? 'bg-sky-500 hover:bg-sky-400 text-[#070a0f]'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {isEditing ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {isCapturing ? 'Conectando...' : isEditing ? 'Salvar alterações' : 'Adicionar'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg border border-neutral-700 bg-[#111620] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
