import React from 'react';
import { Img, interpolate, Loop, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { SarueRig, type SarueAction, type SarueProp, type CameraPreset } from './characters/SarueRig';
import type { SceneTimeline } from '../shared/contracts';
import { shotWindow } from '../shared/shot-timing';

export interface SceneProps {
  timeline: SceneTimeline;
  showCaptions?: boolean;
}

export const Scene: React.FC<SceneProps> = ({ timeline, showCaptions = true }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  // 1. Determina o plano ativo usando as mesmas posições da timeline.
  const shotIndex = Math.max(0, timeline.shots.findIndex((_, index) => {
    const window = shotWindow(index, timeline.shots.length, timeline.frameCount);
    return frame >= window.start && frame < window.end;
  }));
  const currentShot = timeline.shots[shotIndex];
  const window = shotWindow(shotIndex, timeline.shots.length, timeline.frameCount);
  const camera: CameraPreset = currentShot ? currentShot.camera : 'medium';
  const imageScale = interpolate(frame, [window.start, Math.max(window.start + 1, window.end - 1)], [1, 1.06], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // 2. Determina a ação ativa e objeto (prop)
  let activeAction: SarueAction = 'idle';
  let activeProp: SarueProp = 'none';
  let actionStartFrame = 0;

  for (const actionCue of timeline.actions) {
    const start = actionCue.startFrame ?? 0;
    const duration = actionCue.durationFrames ?? 72;
    if (frame >= start && frame < start + duration) {
      activeAction = actionCue.actionId as SarueAction;
      actionStartFrame = start;
      if (actionCue.target === 'phone') activeProp = 'phone';
      if (actionCue.target === 'timer') activeProp = 'timer';
      if (actionCue.target === 'notebook') activeProp = 'notebook';
      break;
    }
  }

  // Se nenhuma ação específica estiver ativa no momento, mantém prop se configurado no shot
  if (activeAction === 'idle') {
    if (currentShot && currentShot.actions.some((a) => a.actionId === 'pick_up_phone' || a.target === 'phone')) {
      activeProp = 'phone';
    } else if (currentShot && currentShot.actions.some((a) => a.target === 'notebook')) {
      activeProp = 'notebook';
    }
  }

  // 3. Determina o estado da boca (mouth cues)
  let mouthState: 'closed' | 'open' = 'closed';
  const currentMouthCue = timeline.mouthCues.find((m) => m.frame === frame);
  if (currentMouthCue) {
    mouthState = currentMouthCue.mouthState;
  } else {
    // Se estiver no intervalo de uma legenda, anima a boca com base no ritmo da fala
    const isSpeaking = timeline.captions.some(
      (c) => frame >= c.startFrame && frame <= c.endFrame
    );
    if (isSpeaking) {
      // Simulação de fala: boca abre e fecha a cada 4-6 quadros nas sílabas
      mouthState = frame % 6 < 3 ? 'open' : 'closed';
    }
  }

  // 4. Determina a legenda ativa (se houver)
  const activeCaption = timeline.captions.find(
    (c) => frame >= c.startFrame && frame <= c.endFrame
  );

  const setId = currentShot?.setId ?? 'studio';

  return (
    <div
      style={{
        width,
        height,
        backgroundColor: '#090d16',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* ========================================================
          CENÁRIOS DE FUNDO
          ======================================================== */}
      {currentShot?.videoAsset && currentShot.videoDurationFrames ? (
        <Sequence from={window.start} durationInFrames={Math.max(1, window.end - window.start)}>
          <Loop durationInFrames={currentShot.videoDurationFrames}>
            <OffthreadVideo src={staticFile(currentShot.videoAsset)} muted
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          </Loop>
        </Sequence>
      ) : currentShot?.imageAsset ? (
        <Img
          src={staticFile(currentShot.imageAsset)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${imageScale})` }}
        />
      ) : setId === 'living_room_sofa' ? (
        <>
          {/* Sala com Sofá: Iluminação Quente e Acolhedora */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'radial-gradient(circle at 50% 35%, #291e14 0%, #17110c 60%, #080604 100%)',
            }}
          />
          {/* Encosto e almofadas do sofá ao fundo */}
          <svg
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
            viewBox="0 0 720 1280"
          >
            {/* Abajur / Luz de cabeceira suave */}
            <circle cx="620" cy="400" r="160" fill="radial-gradient(circle, rgba(251, 146, 60, 0.25) 0%, transparent 70%)" />
            {/* Encosto do sofá estofado */}
            <rect x="60" y="520" width="600" height="240" rx="35" fill="#3b2314" stroke="#52311c" strokeWidth="4" />
            <rect x="90" y="540" width="250" height="190" rx="20" fill="#452917" />
            <rect x="380" y="540" width="250" height="190" rx="20" fill="#452917" />
          </svg>
        </>
      ) : setId === 'sports_court' ? (
        <>
          {/* Detalhe de Quadra: Piso e Linhas Esportivas */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'radial-gradient(circle at 50% 30%, #064e3b 0%, #022c22 65%, #011510 100%)',
            }}
          />
          {/* Linhas da quadra estilizadas */}
          <svg
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', opacity: 0.35 }}
            viewBox="0 0 720 1280"
          >
            <circle cx="360" cy="500" r="220" fill="none" stroke="#f8fafc" strokeWidth="6" />
            <line x1="0" y1="500" x2="720" y2="500" stroke="#f8fafc" strokeWidth="6" />
            <rect x="240" y="200" width="240" height="300" fill="none" stroke="#f8fafc" strokeWidth="6" />
          </svg>
        </>
      ) : (
        <>
          {/* Estúdio Urbano Padrão com Iluminação de Borda */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'radial-gradient(circle at 50% 35%, #1e293b 0%, #0f172a 60%, #020617 100%)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: '10%',
              right: '10%',
              height: '25%',
              background: 'radial-gradient(ellipse at 50% 0%, rgba(56, 189, 248, 0.15) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />
        </>
      )}

      {/* Camada do Personagem Saruê */}
      {!currentShot?.imageAsset && !currentShot?.videoAsset && <div style={{ flex: 1, width: '100%', position: 'relative', zIndex: 10 }}>
        <SarueRig
          action={activeAction}
          actionStartFrame={actionStartFrame}
          prop={activeProp}
          camera={camera}
          mouthState={mouthState}
          frame={frame}
          fps={fps}
          showDesk={camera === 'medium'}
        />
      </div>}

      {/* Camada de Legendas (Posicionada respeitando a margem de segurança editorial) */}
      {showCaptions && activeCaption && (
        <div
          style={{
            position: 'absolute',
            bottom: 233, // Margem de segurança inferior de 233px no 720×1280
            left: 40,    // Margem lateral de 40px
            right: 40,
            zIndex: 100,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              backgroundColor: 'rgba(2, 6, 23, 0.85)',
              padding: '16px 28px',
              borderRadius: 20,
              border: '2px solid rgba(56, 189, 248, 0.4)',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.8)',
              backdropFilter: 'blur(8px)',
              maxWidth: 620,
            }}
          >
            <span
              style={{
                fontSize: 32,
                fontWeight: 800,
                color: '#ffffff',
                lineHeight: 1.3,
                letterSpacing: '-0.01em',
                fontFamily: 'system-ui, -apple-system, sans-serif',
                textShadow: '0 2px 4px rgba(0,0,0,0.8)',
              }}
            >
              {activeCaption.text}
            </span>
          </div>
        </div>
      )}

    </div>
  );
};
