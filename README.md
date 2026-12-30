# Fábrica de Bermudas 2.0

Estúdio local para produzir vídeos verticais com o Saruê. Da escrita do roteiro à exportação, o projeto reúne direção por cena, voz em português, legendas e animação 2D.

## Fluxo de produção

```mermaid
flowchart LR
    A["Roteiro"] --> B{"Direção"}
    B -->|"Gemini configurado"| C["Plano por cena"]
    B -->|"Mock local"| C
    A --> D["Voz Piper local"]
    C --> E["Timeline e legendas SRT"]
    D --> E
    E --> F["Revisão no estúdio"]
    F --> G["Render vertical com Remotion"]
    G --> H["Vídeo MP4 e legendas SRT"]
```

## Requisitos

- Node.js na versão indicada em `.nvmrc` e npm.
- FFmpeg, ffprobe e Chrome ou Chromium para renderizar vídeos.
- Para voz local, `uvx` e o modelo Piper PT-BR em `storage/models/piper/`.

Instale as dependências e confira o ambiente:

```bash
npm ci
npm run doctor
```

## Abrir o estúdio

```bash
npm run dev
```

Acesse [http://localhost:5173](http://localhost:5173).

1. Cole o roteiro e separe as cenas com uma linha em branco; clique em **Criar direção**.
2. Em cada cena, ajuste os planos do personagem ou envie imagens PNG, JPEG ou WebP (até 12 MB) e vídeos MP4 (até 60 MB). Use **Adicionar plano** para criar cortes.
3. Salve a edição e clique em **Gerar vídeo atualizado**. Também é possível abrir um projeto salvo pelo seletor no topo da página.
4. Assista ao resultado e baixe o MP4 ou as legendas SRT. Alterar o roteiro exige criar uma nova direção; a revisão visual não altera o texto já salvo.

As imagens são quadros inteiros com um zoom suave, não animação de pessoas. Vídeos importados aparecem sem seu áudio original e se repetem se forem mais curtos que o plano. Os cortes são distribuídos automaticamente pela duração da cena. A narração atual continua sendo uma voz única por cena; diálogo com vozes diferentes e ajuste manual de duração ainda não estão disponíveis. A produção e os arquivos ficam no computador, e o Gemini continua opcional para planejar a direção.

## Direção e credenciais

O diretor pode usar o modo local `mock` ou o Gemini. Para reutilizar a configuração da versão anterior da Fábrica:

```bash
npm run config:link -- "/caminho/para/config.toml"
```

O aplicativo lê o arquivo vinculado em modo somente leitura e guarda apenas o caminho em `storage/local-settings.json`. Com Gemini, o texto do roteiro é enviado ao serviço para gerar o plano de cenas; o modo `mock` não faz essa chamada. Não versionamos chaves nem arquivos de `storage/`.

## Exemplos de renderização

```bash
npm run render:diagnostic
npm run demo:pilot
npm run demo:episode
```

Os arquivos de diagnóstico, projetos, áudios e vídeos ficam em `storage/`, que é ignorada pelo Git.

## Desenvolvimento

```bash
npm test
npm run typecheck
```

## Código principal

- `src/web/App.tsx`: interface do estúdio.
- `src/server/director.ts`: planejamento de cenas.
- `src/server/voice.ts`: síntese de voz local com Piper.
- `src/server/timeline.ts` e `src/server/jobs.ts`: timeline, legendas e fluxo dos projetos.
- `src/video/`: personagem, cenas e renderização com Remotion.
- `assets/characters/sarue/rig.json`: rig e catálogo de ações do Saruê.

O [plano original de implementação](docs/archive/plano-original-de-implementacao.md) foi arquivado como referência histórica.
