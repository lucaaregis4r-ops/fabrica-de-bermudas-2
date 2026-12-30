import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { createApp } from '../src/server/index.js';
import { getProjectDir } from '../src/server/jobs.js';
import type { Server } from 'node:http';

describe('API REST do Estúdio Fábrica de Bermudas (Sprint 5)', () => {
  const app = createApp();
  let server: Server;
  let baseUrl = '';
  const createdProjectIds: string[] = [];

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      // Porta 0 permite escolher porta livre do sistema operacional dinamicamente
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (typeof addr === 'object' && addr !== null) {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    for (const id of createdProjectIds) {
      const pDir = getProjectDir(id);
      if (fs.existsSync(pDir)) {
        fs.rmSync(pDir, { recursive: true, force: true });
      }
    }
  });

  it('GET /api/health responde 200 com status ok', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('ok');
    expect(json.service).toBe('fabrica-de-bermudas-2');
  });

  it('GET /api/doctor responde 200 com diagnóstico das ferramentas', async () => {
    const res = await fetch(`${baseUrl}/api/doctor`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.node.installed).toBe(true);
    expect(json.ffmpeg.installed).toBe(true);
    expect(json.ffprobe.installed).toBe(true);
  });

  it('POST /api/projects cria novo projeto e GET /api/projects lista ele', async () => {
    const createRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Episódio API Teste',
        scriptText: 'Eu sentei no sofá pra descansar.\n\nPeguei o celular pra olhar a hora.',
      }),
    });

    expect(createRes.status).toBe(201);
    const createdMeta = await createRes.json();
    expect(createdMeta.projectId).toMatch(/^proj-/);
    createdProjectIds.push(createdMeta.projectId);

    // Listar projetos
    const listRes = await fetch(`${baseUrl}/api/projects`);
    expect(listRes.status).toBe(200);
    const list = await listRes.json();
    expect(Array.isArray(list)).toBe(true);
    expect(list.some((p: { projectId: string }) => p.projectId === createdMeta.projectId)).toBe(true);

    // Obter detalhes
    const getRes = await fetch(`${baseUrl}/api/projects/${createdMeta.projectId}`);
    expect(getRes.status).toBe(200);
    const project = await getRes.json();
    expect(project.meta.title).toBe('Episódio API Teste');
    expect(project.scriptText).toContain('Eu sentei no sofá');
  });

  it('PUT /api/projects/:id/plan atualiza plano e POST /api/projects/:id/approve conclui revisão', async () => {
    // 1. Criar projeto
    const createRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Projeto Revisão API',
        scriptText: 'Cena única para teste de atualização de plano.',
      }),
    });
    const meta = await createRes.json();
    createdProjectIds.push(meta.projectId);

    // 2. Atualizar plano
    const dummyPlan = {
      schemaVersion: '1.0',
      scriptRevisionId: 'rev-api',
      rigVersion: '1.0.0',
      scenes: [
        {
          sceneId: 'scene-1',
          startChar: 0,
          endChar: 46,
          shots: [
            {
              shotId: 'shot-1',
              setId: 'studio',
              camera: 'medium',
              actions: [{ actionId: 'point' }],
            },
          ],
        },
      ],
    };

    const updateRes = await fetch(`${baseUrl}/api/projects/${meta.projectId}/plan`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dummyPlan),
    });
    expect(updateRes.status).toBe(200);

    // 3. Uma edição visual precisa ser compilada antes da aprovação.
    const prematureApprove = await fetch(`${baseUrl}/api/projects/${meta.projectId}/approve`, { method: 'POST' });
    expect(prematureApprove.status).toBe(400);
    const generateRes = await fetch(`${baseUrl}/api/projects/${meta.projectId}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voiceProfile: { voiceKey: 'mock-api', provider: 'mock' } }),
    });
    expect(generateRes.status).toBe(200);

    // 4. Aprovar revisão compilada
    const approveRes = await fetch(`${baseUrl}/api/projects/${meta.projectId}/approve`, {
      method: 'POST',
    });
    expect(approveRes.status).toBe(200);
    const approvedMeta = await approveRes.json();
    expect(approvedMeta.status).toBe('completed');
  });

  it('guarda imagem no projeto e aceita apenas imagens locais válidas', async () => {
    const createRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Imagem de teste', scriptText: 'Uma cena.' }),
    });
    const meta = await createRes.json();
    createdProjectIds.push(meta.projectId);
    const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XwvoAAAAASUVORK5CYII=', 'base64');
    const upload = await fetch(`${baseUrl}/api/projects/${meta.projectId}/images`, {
      method: 'POST', headers: { 'Content-Type': 'image/png' }, body: image,
    });
    expect(upload.status).toBe(201);
    const { imageAsset } = await upload.json();
    expect(imageAsset).toMatch(/^[a-f0-9]{64}\.png$/);
    const stored = await fetch(`${baseUrl}/media/projects/${meta.projectId}/assets/${imageAsset}`);
    expect(stored.status).toBe(200);
    const plan = {
      schemaVersion: '1.0', scriptRevisionId: meta.currentRevisionId, rigVersion: '1.0.0',
      scenes: [{ sceneId: 'scene-1', startChar: 0, endChar: 9, shots: [
        { shotId: 'shot-1', setId: 'studio', camera: 'close', actions: [{ actionId: 'idle' }], imageAsset },
      ] }],
    };
    const save = await fetch(`${baseUrl}/api/projects/${meta.projectId}/plan`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan),
    });
    expect(save.status).toBe(200);
    const retrieved = await (await fetch(`${baseUrl}/api/projects/${meta.projectId}`)).json();
    expect(retrieved.plan.scenes[0].shots[0].imageAsset).toBe(imageAsset);
    const missingImagePlan = structuredClone(plan);
    missingImagePlan.scenes[0].shots[0].imageAsset = 'a'.repeat(64) + '.png';
    const missing = await fetch(`${baseUrl}/api/projects/${meta.projectId}/plan`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(missingImagePlan),
    });
    expect(missing.status).toBe(400);
    const invalid = await fetch(`${baseUrl}/api/projects/${meta.projectId}/images`, {
      method: 'POST', headers: { 'Content-Type': 'image/png' }, body: 'não é uma imagem',
    });
    expect(invalid.status).toBe(400);
  });

  it('importa MP4 para um plano e verifica sua duração', async () => {
    const created = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Vídeo de teste', scriptText: 'Uma cena.' }),
    });
    const meta = await created.json();
    createdProjectIds.push(meta.projectId);
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fabrica-video-'));
    try {
      const videoPath = path.join(temp, 'curto.mp4');
      execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=64x64:r=24',
        '-t', '0.5', '-an', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', videoPath]);
      const upload = await fetch(`${baseUrl}/api/projects/${meta.projectId}/videos`, {
        method: 'POST', headers: { 'Content-Type': 'video/mp4' }, body: fs.readFileSync(videoPath),
      });
      expect(upload.status).toBe(201);
      const asset = await upload.json();
      expect(asset.videoAsset).toMatch(/^[a-f0-9]{64}\.mp4$/);
      expect(asset.videoDurationFrames).toBe(12);
      const plan = {
        schemaVersion: '1.0', scriptRevisionId: meta.currentRevisionId, rigVersion: '1.0.0',
        scenes: [{ sceneId: 'scene-1', startChar: 0, endChar: 9, shots: [
          { shotId: 'shot-1', setId: 'studio', camera: 'medium', actions: [], ...asset },
        ] }],
      };
      const save = await fetch(`${baseUrl}/api/projects/${meta.projectId}/plan`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan),
      });
      expect(save.status).toBe(200);
      plan.scenes[0].shots[0].videoDurationFrames += 100;
      const invalid = await fetch(`${baseUrl}/api/projects/${meta.projectId}/plan`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan),
      });
      expect(invalid.status).toBe(400);
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  });
});
