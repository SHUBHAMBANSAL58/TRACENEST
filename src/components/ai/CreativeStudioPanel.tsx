import { useState } from 'react';
import { Film, Image as ImageIcon, Music, Sparkles, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { GeometricLoader } from '../StatePrimitives';

export function CreativeStudioPanel() {
  const { user, apiFetch } = useAuth();
  const [subMode, setSubMode] = useState<'image' | 'music' | 'video'>('image');

  // Image Gen / Edit
  const [imgPrompt, setImgPrompt] = useState(
    'Minimalist futuristic exploded CAD product diagram of a solid-state LiFePO4 battery module with brushed titanium housing on deep midnight slate background, crisp studio lighting',
  );
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [highQuality, setHighQuality] = useState(false);
  const [sourceImage, setSourceImage] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [generatingImg, setGeneratingImg] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [imgError, setImgError] = useState<string | null>(null);

  // Lyria Music
  const [musicPrompt, setMusicPrompt] = useState(
    'Calm futuristic ambient electronic soundscape, warm analog synth pads, subtle precision pulse, cleanroom telemetry mood, instrumental',
  );
  const [proMusic, setProMusic] = useState(false);
  const [generatingMusic, setGeneratingMusic] = useState(false);
  const [musicResult, setMusicResult] = useState<{ audioDataUrl: string; lyrics: string } | null>(null);
  const [musicError, setMusicError] = useState<string | null>(null);

  // Omni Video (Text-to-Video & Image-to-Video)
  const [videoPrompt, setVideoPrompt] = useState(
    'Smooth slow cinematic orbital camera pan around an industrial cleanroom hardware testbench with glowing diagnostic telemetry displays, photorealistic lighting',
  );
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoSourceImage, setVideoSourceImage] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [videoResult, setVideoResult] = useState<{ videoDataUrl: string; interactionId: string } | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  const readBase64 = (
    file: File,
    cb: (data: { base64: string; mimeType: string; name: string }) => void,
  ) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      cb({ base64: raw.split(',')[1] || '', mimeType: file.type, name: file.name });
    };
    reader.readAsDataURL(file);
  };

  const runImage = async () => {
    if (!user || !imgPrompt.trim()) return;
    setImgError(null);
    setGeneratingImg(true);
    try {
      const res = await apiFetch<{ images: string[] }>('/api/ai/images', {
        method: 'POST',
        body: JSON.stringify({
          prompt: imgPrompt,
          aspectRatio,
          highQuality,
          sourceImageBase64: sourceImage?.base64,
          sourceImageMimeType: sourceImage?.mimeType,
        }),
      });
      setGeneratedImages(res.images);
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Image generation failed.');
    } finally {
      setGeneratingImg(false);
    }
  };

  const runMusic = async () => {
    if (!user || !musicPrompt.trim()) return;
    setMusicError(null);
    setGeneratingMusic(true);
    try {
      const res = await apiFetch<{ audioDataUrl: string; lyrics: string }>('/api/ai/music', {
        method: 'POST',
        body: JSON.stringify({
          prompt: musicPrompt,
          proMode: proMusic,
        }),
      });
      setMusicResult(res);
    } catch (err) {
      setMusicError(err instanceof Error ? err.message : 'Music generation failed.');
    } finally {
      setGeneratingMusic(false);
    }
  };

  const runVideo = async () => {
    if (!user || !videoPrompt.trim()) return;
    setVideoError(null);
    setGeneratingVideo(true);
    try {
      const res = await apiFetch<{ videoDataUrl: string; interactionId: string }>('/api/ai/video', {
        method: 'POST',
        body: JSON.stringify({
          prompt: videoPrompt,
          aspectRatio: videoAspect,
          duration: '6s',
          resolution: '720p',
          sourceImageBase64: videoSourceImage?.base64,
          sourceImageMimeType: videoSourceImage?.mimeType,
        }),
      });
      setVideoResult(res);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Video generation failed.');
    } finally {
      setGeneratingVideo(false);
    }
  };

  return (
    <div className="tn-panel p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--tn-border)]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[var(--tn-cyan)]" aria-hidden="true" />
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Multimodal Creative Studio (Image Edit · Lyria Music · Omni Video)
            </h3>
            <p className="text-xs text-[var(--tn-text-muted)]">
              Synthesize product diagrams, edit inspection renders, compose Lyria soundtracks, or animate images into video.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg tn-panel-elevated p-0.5 text-xs">
          {(
            [
              ['image', 'Images & Edit', ImageIcon],
              ['music', 'Music (Lyria)', Music],
              ['video', 'Video & Animate', Film],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubMode(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
                subMode === id
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {!user ? (
        <p className="text-sm text-[var(--tn-text-secondary)] py-6 text-center">
          Sign in or launch Demo Workspace to invoke creative media models.
        </p>
      ) : subMode === 'image' ? (
        <div className="space-y-4">
          <textarea
            rows={3}
            value={imgPrompt}
            onChange={(e) => setImgPrompt(e.target.value)}
            className="tn-input w-full px-3.5 py-2.5 text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Image aspect ratio"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value)}
              className="tn-input px-3 py-2 text-xs"
            >
              <option value="1:1">1:1 Square</option>
              <option value="16:9">16:9 Widescreen</option>
              <option value="4:3">4:3 Standard</option>
              <option value="9:16">9:16 Vertical</option>
            </select>
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--tn-text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={highQuality}
                onChange={(e) => setHighQuality(e.target.checked)}
              />
              Nano Banana 3 (High Quality)
            </label>
            <label
              htmlFor="creative-edit-image"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs tn-panel-elevated rounded-lg cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {sourceImage ? `Edit: ${sourceImage.name}` : 'Optional Source Image to Edit'}
            </label>
            <input
              id="creative-edit-image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => e.target.files?.[0] && readBase64(e.target.files[0], setSourceImage)}
              className="sr-only"
            />
            <button
              type="button"
              disabled={generatingImg}
              onClick={runImage}
              className="px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
            >
              {generatingImg ? 'Generating...' : sourceImage ? 'Edit Image' : 'Generate Image'}
            </button>
          </div>
          {generatingImg && <GeometricLoader variant="ai" label="Rendering Gemini Visual Asset" />}
          {imgError && (
            <div role="alert" className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs text-amber-300">
              {imgError}
            </div>
          )}
          {generatedImages.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {generatedImages.map((src, idx) => (
                <img
                  key={idx}
                  src={src}
                  alt={`Generated asset ${idx + 1}`}
                  className="rounded-xl border border-[var(--tn-border)] w-full max-h-96 object-contain bg-slate-950"
                />
              ))}
            </div>
          )}
        </div>
      ) : subMode === 'music' ? (
        <div className="space-y-4">
          <textarea
            rows={3}
            value={musicPrompt}
            onChange={(e) => setMusicPrompt(e.target.value)}
            className="tn-input w-full px-3.5 py-2.5 text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--tn-text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={proMusic}
                onChange={(e) => setProMusic(e.target.checked)}
              />
              Lyria 3 Pro (`lyria-3-pro-preview`)
            </label>
            <button
              type="button"
              disabled={generatingMusic}
              onClick={runMusic}
              className="px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
            >
              {generatingMusic ? 'Composing...' : 'Compose Music'}
            </button>
          </div>
          {generatingMusic && <GeometricLoader variant="ai" label="Synthesizing Lyria Audio Stream" />}
          {musicError && (
            <div role="alert" className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs text-amber-300">
              {musicError}
            </div>
          )}
          {musicResult && (
            <div className="tn-panel-elevated rounded-xl p-4 space-y-3">
              <audio src={musicResult.audioDataUrl} controls className="w-full" />
              {musicResult.lyrics && (
                <p className="text-xs text-[var(--tn-text-secondary)] whitespace-pre-wrap">{musicResult.lyrics}</p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <textarea
            rows={3}
            value={videoPrompt}
            onChange={(e) => setVideoPrompt(e.target.value)}
            className="tn-input w-full px-3.5 py-2.5 text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Video aspect ratio"
              value={videoAspect}
              onChange={(e) => setVideoAspect(e.target.value as any)}
              className="tn-input px-3 py-2 text-xs"
            >
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Portrait</option>
            </select>
            <label
              htmlFor="creative-animate-image"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs tn-panel-elevated rounded-lg cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {videoSourceImage ? `Animate: ${videoSourceImage.name}` : 'Optional Start Image (Image-to-Video)'}
            </label>
            <input
              id="creative-animate-image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => e.target.files?.[0] && readBase64(e.target.files[0], setVideoSourceImage)}
              className="sr-only"
            />
            <button
              type="button"
              disabled={generatingVideo}
              onClick={runVideo}
              className="px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
            >
              {generatingVideo ? 'Rendering Video...' : videoSourceImage ? 'Animate Image to Video' : 'Generate Text-to-Video'}
            </button>
          </div>
          {generatingVideo && (
            <GeometricLoader variant="ai" label="Generating Omni 1.2 Flash Video" sublabel="Rendering MP4 frames (may take 30-90 seconds)..." />
          )}
          {videoError && (
            <div role="alert" className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs text-amber-300">
              {videoError}
            </div>
          )}
          {videoResult && (
            <video
              src={videoResult.videoDataUrl}
              controls
              className="w-full max-h-[420px] rounded-xl border border-[var(--tn-border)] bg-black"
            />
          )}
        </div>
      )}
    </div>
  );
}
