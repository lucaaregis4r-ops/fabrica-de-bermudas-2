import React, { useCallback, useEffect, useState } from 'react';
import type { DoctorReport, HealthStatus, ScenePlan, Shot } from '../shared/contracts';

interface ProjectMeta {
  projectId: string;
  title: string;
  status: string;
  renderedPlanHash?: string;
}

interface ProjectData {
  meta: ProjectMeta;
  scriptText: string;
  plan?: ScenePlan;
  timelines?: unknown[];
}

const ACTIONS = [
  ['idle', 'Parado'], ['blink', 'Piscar'], ['raise_brow', 'Erguer sobrancelha'],
  ['pick_up_phone', 'Pegar celular'], ['put_down_phone', 'Largar celular'],
  ['show_prop', 'Mostrar objeto'], ['point', 'Apontar'], ['tired', 'Cansaço'],
  ['store_phone', 'Guardar celular'], ['relax', 'Relaxar'], ['look_desk', 'Olhar para a mesa'],
] as const;
const SETS = [['studio', 'Estúdio'], ['living_room_sofa', 'Sala com sofá'], ['sports_court', 'Quadra']] as const;
const CAMERAS = [['wide', 'Aberto'], ['medium', 'Médio'], ['close', 'Close']] as const;
const PROPS = [['', 'Nenhum'], ['phone', 'Celular'], ['timer', 'Cronômetro'], ['desk', 'Mesa'], ['notebook', 'Caderno']] as const;

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    let message = `Falha na operação (HTTP ${response.status}).`;
    try { message = (await response.json()).error || message; } catch { /* Resposta sem JSON. */ }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

const jsonRequest = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const App: React.FC = () => {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [doctor, setDoctor] = useState<DoctorReport | null>(null);
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [projectId, setProjectId] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [script, setScript] = useState('');
  const [projectScript, setProjectScript] = useState('');
  const [plan, setPlan] = useState<ScenePlan | null>(null);
  const [savedPlan, setSavedPlan] = useState<ScenePlan | null>(null);
  const [compiled, setCompiled] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDoctor, setShowDoctor] = useState(false);
  const [status, setStatus] = useState('Cole um roteiro ou abra um projeto para começar.');

  const dirty = !!plan && JSON.stringify(plan) !== JSON.stringify(savedPlan);
  const scriptChanged = !!projectId && script !== projectScript;
  const mediaRoot = projectId ? `/media/projects/${encodeURIComponent(projectId)}` : '';

  const refreshProjects = useCallback(async () => {
    setProjects(await request<ProjectMeta[]>('/api/projects'));
  }, []);

  useEffect(() => {
    Promise.all([
      request<HealthStatus>('/api/health').then(setHealth),
      request<DoctorReport>('/api/doctor').then(setDoctor),
      refreshProjects(),
    ]).catch(() => setStatus('Não foi possível conectar ao servidor local da Fábrica.'));
  }, [refreshProjects]);

  const loadProject = async (id: string) => {
    if (!id) return;
    setBusy(true);
    try {
      const project = await request<ProjectData>(`/api/projects/${encodeURIComponent(id)}`);
      setProjectId(id);
      setProjectTitle(project.meta.title);
      setScript(project.scriptText);
      setProjectScript(project.scriptText);
      setPlan(project.plan ?? null);
      setSavedPlan(project.plan ?? null);
      setCompiled(!!project.timelines?.length);
      setVideoUrl(project.meta.renderedPlanHash ? `/media/projects/${encodeURIComponent(id)}/output/final.mp4?t=${Date.now()}` : '');
      setStatus(project.plan ? 'Projeto aberto. Revise os planos e salve suas alterações.' : 'Projeto sem direção visual. Crie uma nova direção pelo roteiro.');
    } catch (error) {
      setStatus(`Não foi possível abrir o projeto: ${String(error)}`);
    } finally { setBusy(false); }
  };

  const createDirection = async () => {
    if (!script.trim()) { setStatus('Cole um roteiro antes de criar a direção.'); return; }
    setBusy(true);
    setStatus('Criando projeto e direção de cenas...');
    try {
      const created = await request<ProjectMeta>('/api/projects', jsonRequest('POST', {
        title: `Episódio ${new Date().toLocaleString('pt-BR')}`,
        scriptText: script,
        characterId: 'sarue',
      }));
      // O projeto criado precisa continuar acessível mesmo se a direção falhar.
      setProjectId(created.projectId);
      setProjectTitle(created.title);
      setProjectScript(script);
      setPlan(null);
      setSavedPlan(null);
      setCompiled(false);
      setVideoUrl('');
      await refreshProjects();
      const result = await request<{ plan: ScenePlan }>(`/api/projects/${created.projectId}/generate`, jsonRequest('POST', {
        targetStep: 'plan',
        planOptions: { provider: 'auto', fallbackToLocalStoryboard: true },
      }));
      setPlan(result.plan);
      setSavedPlan(result.plan);
      setStatus('Direção criada. Agora você pode trocar imagens, planos e ações.');
      await refreshProjects();
    } catch (error) {
      setStatus(`Não foi possível criar a direção: ${String(error)}`);
    } finally { setBusy(false); }
  };

  const updateShot = (sceneIndex: number, shotIndex: number, update: (shot: Shot) => Shot) => {
    setPlan((previous) => previous && ({
      ...previous,
      scenes: previous.scenes.map((scene, i) => i !== sceneIndex ? scene : {
        ...scene,
        shots: scene.shots.map((shot, j) => j !== shotIndex ? shot : update(shot)),
      }),
    }));
  };

  const uploadImage = async (file: File | undefined, sceneIndex: number, shotIndex: number) => {
    if (!file || !projectId) return;
    if (file.size > 12 * 1024 * 1024) { setStatus('A imagem precisa ter até 12 MB.'); return; }
    setBusy(true);
    try {
      const result = await request<{ imageAsset: string }>(`/api/projects/${encodeURIComponent(projectId)}/images`, {
        method: 'POST', headers: { 'Content-Type': file.type }, body: file,
      });
      updateShot(sceneIndex, shotIndex, ({ videoAsset: _video, videoDurationFrames: _duration, ...shot }) => ({ ...shot, imageAsset: result.imageAsset }));
      setStatus('Imagem adicionada ao plano. Salve a edição antes de renderizar.');
    } catch (error) {
      setStatus(`Não foi possível adicionar a imagem: ${String(error)}`);
    } finally { setBusy(false); }
  };

  const uploadVideo = async (file: File | undefined, sceneIndex: number, shotIndex: number) => {
    if (!file || !projectId) return;
    if (file.size > 60 * 1024 * 1024) { setStatus('O vídeo precisa ter até 60 MB.'); return; }
    setBusy(true);
    try {
      const result = await request<{ videoAsset: string; videoDurationFrames: number }>(`/api/projects/${encodeURIComponent(projectId)}/videos`, {
        method: 'POST', headers: { 'Content-Type': 'video/mp4' }, body: file,
      });
      updateShot(sceneIndex, shotIndex, ({ imageAsset: _image, ...shot }) => ({ ...shot, ...result }));
      setStatus('Vídeo adicionado ao plano. O som original fica mudo; salve a edição.');
    } catch (error) {
      setStatus(`Não foi possível adicionar o vídeo: ${String(error)}`);
    } finally { setBusy(false); }
  };

  const persistPlan = async (): Promise<void> => {
    if (!projectId || !plan) throw new Error('Crie ou abra um projeto primeiro.');
    if (scriptChanged) throw new Error('O roteiro foi alterado. Crie uma nova direção para esse texto.');
    await request(`/api/projects/${encodeURIComponent(projectId)}/plan`, jsonRequest('PUT', plan));
    setSavedPlan(plan);
    setCompiled(false);
    setVideoUrl('');
  };

  const savePlan = async () => {
    setBusy(true);
    try {
      await persistPlan();
      setStatus('Edição salva. Renderize novamente para ver o vídeo atualizado.');
      await refreshProjects();
    } catch (error) { setStatus(`Não foi possível salvar: ${String(error)}`); }
    finally { setBusy(false); }
  };

  const render = async () => {
    if (!projectId || !plan || scriptChanged) return;
    setBusy(true);
    setVideoUrl('');
    try {
      if (dirty) {
        setStatus('Salvando a edição...');
        await persistPlan();
      }
      setStatus('Preparando voz e cenas. A voz existente será reaproveitada quando possível...');
      await request(`/api/projects/${encodeURIComponent(projectId)}/generate`, jsonRequest('POST', {}));
      setCompiled(true);
      setStatus('Renderizando o vídeo localmente. Isso pode levar alguns minutos...');
      await request(`/api/projects/${encodeURIComponent(projectId)}/render`, jsonRequest('POST', {}));
      setVideoUrl(`${mediaRoot}/output/final.mp4?t=${Date.now()}`);
      setStatus('Vídeo atualizado e pronto para assistir.');
      await refreshProjects();
    } catch (error) { setStatus(`Não foi possível concluir o vídeo: ${String(error)}`); }
    finally { setBusy(false); }
  };

  const addShot = (sceneIndex: number) => {
    setPlan((previous) => previous && ({ ...previous, scenes: previous.scenes.map((scene, i) => i !== sceneIndex ? scene : {
      ...scene,
      shots: [...scene.shots, { shotId: `shot-${Date.now()}-${Math.random().toString(16).slice(2)}`, setId: 'studio', camera: 'medium', actions: [{ actionId: 'idle' }] }],
    }) }));
  };
  const removeShot = (sceneIndex: number, shotIndex: number) => {
    setPlan((previous) => previous && ({ ...previous, scenes: previous.scenes.map((scene, i) => i !== sceneIndex ? scene : {
      ...scene, shots: scene.shots.filter((_, j) => j !== shotIndex),
    }) }));
  };

  return <div className="studio">
    <header className="topbar">
      <div><div className="eyebrow">SEU ESTÚDIO LOCAL</div><h1>Fábrica de Bermudas</h1><p>Roteiro, direção e edição em um só lugar.</p></div>
      <button className="connection" onClick={() => setShowDoctor(!showDoctor)}>{health ? '● Servidor conectado' : '● Servidor indisponível'} · Diagnóstico</button>
    </header>
    {showDoctor && <div className="notice">{doctor?.summary || 'Diagnóstico indisponível.'}</div>}
    <div className="status" role="status"><span className="status-dot" />{status}</div>
    <main className="layout">
      <section className="workspace">
        <div className="card">
          <div className="section-heading"><div><span className="step">01 / PROJETO</span><h2>Comece pelo roteiro</h2></div>
            <select aria-label="Abrir projeto" value={projectId} onChange={(e) => void loadProject(e.target.value)} disabled={busy}>
              <option value="">Abrir projeto salvo</option>
              {projects.map((p) => <option key={p.projectId} value={p.projectId}>{p.title}</option>)}
            </select>
          </div>
          {projectId && <p className="muted">Projeto: {projectTitle}</p>}
          <textarea aria-label="Roteiro" value={script} onChange={(e) => setScript(e.target.value)} disabled={busy} rows={7} placeholder="Cole seu roteiro aqui. Separe as cenas com uma linha em branco." />
          <div className="card-footer"><span className="muted">Uma linha em branco separa as cenas. {scriptChanged && 'O texto mudou: crie uma nova direção.'}</span>
            <button className="primary" disabled={busy || !script.trim()} onClick={() => void createDirection()}>Criar direção</button></div>
        </div>
        <div className="card">
          <div className="section-heading"><div><span className="step">02 / DIREÇÃO</span><h2>Edite cada cena</h2></div><span className="badge">{plan?.scenes.length || 0} cenas</span></div>
          {!plan ? <p className="empty">A direção aparecerá aqui. Você poderá trocar imagens, enquadramentos e ações de cada plano.</p> : <>
            <p className="muted">Adicione planos, imagens e vídeos seus para experimentar novos formatos. Os cortes são distribuídos automaticamente ao longo da fala.</p>
            <div className="scenes">{plan.scenes.map((scene, sceneIndex) => <article className="scene" key={scene.sceneId}>
              <div className="scene-top"><strong>Cena {sceneIndex + 1}</strong><span>{scene.shots.length} {scene.shots.length === 1 ? 'plano' : 'planos'}</span></div>
              <p className="scene-text">{projectScript.slice(scene.startChar, scene.endChar)}</p>
              {scene.shots.map((shot, shotIndex) => <div className="shot" key={shot.shotId}>
                <div className="shot-heading"><strong>Plano {shotIndex + 1}</strong>{scene.shots.length > 1 && <button className="text-button" disabled={busy} onClick={() => removeShot(sceneIndex, shotIndex)}>Remover plano</button>}</div>
                {shot.imageAsset || shot.videoAsset ? <div className="image-row">{shot.imageAsset ? <img src={`${mediaRoot}/assets/${shot.imageAsset}`} alt={`Imagem do plano ${shotIndex + 1}`} /> : <video src={`${mediaRoot}/assets/${shot.videoAsset}`} controls muted playsInline preload="metadata" />}<div><strong>{shot.imageAsset ? 'Imagem própria' : 'Vídeo próprio'}</strong><p className="muted">{shot.imageAsset ? 'A imagem ocupa o quadro com um movimento suave.' : 'O áudio original fica mudo. Se o vídeo for curto, ele se repete até o próximo corte.'} O personagem 2D fica oculto neste plano.</p><button className="text-button" disabled={busy} onClick={() => updateShot(sceneIndex, shotIndex, ({ imageAsset: _image, videoAsset: _video, videoDurationFrames: _duration, ...rest }) => rest)}>Voltar ao personagem 2D</button></div></div>
                : <div className="controls">
                  <label>Enquadramento<select value={shot.camera} disabled={busy} onChange={(e) => updateShot(sceneIndex, shotIndex, (s) => ({ ...s, camera: e.target.value as Shot['camera'] }))}>{CAMERAS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  <label>Cenário<select value={shot.setId} disabled={busy} onChange={(e) => updateShot(sceneIndex, shotIndex, (s) => ({ ...s, setId: e.target.value }))}>{SETS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  <label>Ação principal<select value={shot.actions[0]?.actionId || 'idle'} disabled={busy} onChange={(e) => updateShot(sceneIndex, shotIndex, (s) => ({ ...s, actions: [{ ...(s.actions[0] || {}), actionId: e.target.value }, ...s.actions.slice(1)] }))}>{ACTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  <label>Objeto<select value={shot.actions[0]?.target || ''} disabled={busy} onChange={(e) => updateShot(sceneIndex, shotIndex, (s) => ({ ...s, actions: [{ ...(s.actions[0] || { actionId: 'idle' }), target: e.target.value || undefined }, ...s.actions.slice(1)] }))}>{PROPS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                </div>}
                <div className="upload-row">
                  <label className="upload">{shot.imageAsset ? 'Trocar imagem' : 'Usar imagem'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => { void uploadImage(e.target.files?.[0], sceneIndex, shotIndex); e.target.value = ''; }} /></label>
                  <label className="upload">{shot.videoAsset ? 'Trocar vídeo' : 'Usar vídeo MP4'}<input type="file" accept="video/mp4,.mp4" disabled={busy} onChange={(e) => { void uploadVideo(e.target.files?.[0], sceneIndex, shotIndex); e.target.value = ''; }} /></label>
                </div>
              </div>)}
              <button className="secondary" disabled={busy} onClick={() => addShot(sceneIndex)}>+ Adicionar plano</button>
            </article>)}</div>
            <div className="card-footer"><span className="muted">{scriptChanged ? 'Roteiro alterado: crie uma nova direção.' : dirty ? 'Você tem alterações para salvar.' : 'Direção salva.'}</span><button className="secondary" disabled={busy || !dirty || scriptChanged} onClick={() => void savePlan()}>Salvar edição</button></div>
          </>}
        </div>
      </section>
      <aside className="preview-column">
        <div className="card preview-card"><span className="step">03 / VÍDEO</span><h2>Veja sua montagem</h2>
          <div className="player">{videoUrl && !dirty && !scriptChanged ? <video key={videoUrl} src={videoUrl} controls playsInline /> : <div className="player-empty"><span>▶</span><p>Seu vídeo atualizado aparecerá aqui depois da renderização.</p></div>}</div>
          <button className="primary full" disabled={busy || !plan || scriptChanged} onClick={() => void render()}>{busy ? 'Aguarde...' : 'Gerar vídeo atualizado'}</button>
          <p className="muted">A renderização acontece no computador. Imagens são quadros estáticos com movimento de câmera; vídeos importados ficam sem o áudio original.</p>
          <div className="downloads">{videoUrl && !dirty && !scriptChanged && <a href={videoUrl} download="episodio.mp4">Baixar vídeo</a>}{compiled && !dirty && !scriptChanged && <a href={`${mediaRoot}/subtitles.srt`} download="legendas.srt">Baixar legendas</a>}</div>
        </div>
      </aside>
    </main>
  </div>;
};

export default App;
