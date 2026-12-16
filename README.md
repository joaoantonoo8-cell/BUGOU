# BUGOU?! — V2.6 (3D Multiplayer)

Jogo 3D de navegador para **2 a 8 jogadores**, com menu, lobby e partida separados. Feito com HTML, CSS, JavaScript ES Modules e Three.js. Não usa Firebase, contas pagas ou chaves de API.

## Novidades da V2.6

- Oito personagens 3D em GLB com peças separadas e pivôs animáveis.
- Carregamento dos modelos por GLTFLoader; modelos procedurais antigos permanecem como fallback.
- Animações locais sincronizadas com a movimentação: braços, pernas, cabeça, caudas, bolhas e anéis.
- Projeto Blender com script gerador para montar uma coleção editável, rigs e clipes Idle/Walk/Run/Jump/Skill.


- **Arena maior:** mapa de 72 × 72 unidades, com limites e câmera ajustados para computador e celular.
- **Quatro temas de mapa:** NEXUS NEON, JARDIM TÓXICO, FÁBRICA DOCE e VALE DE CRISTAL. Cada tema tem paleta, iluminação e elementos próprios.
- **Geração procedural sincronizada:** o anfitrião sorteia uma semente (`mapSeed`). Todos os jogadores regeneram os mesmos 34 obstáculos, rotas e posições a partir dessa semente.
- **12 cristais raros por partida:** aparecem em posições diferentes, mais distantes do ponto de início, com maior espaçamento e próximos a obstáculos. Alguns ficam suspensos em pequenos pedestais e exigem pulo. A meta é coletar 8 fragmentos antes do tempo acabar.
- **Coleta mais precisa:** distância horizontal menor e verificação de altura para cristais suspensos.
- **Personagens animados:** caminhada com braços e pernas articulados, balanço de cauda para Gato e Raposa, squash-and-stretch da Geleca, flutuação do Fantasma, antenas pulsantes, movimento do anel do Orbe e animações de habilidade.
- **Oito habilidades exclusivas:** Bot — Dash de Dados; Geleca — Salto Elástico; Gato — Pulo Duplo; Fantasma — Modo Fantasma (atravessa obstáculos); Alien — Ímã Cósmico; Cubo — Blindagem; Raposa — Turbo; Orbe — Salto Dimensional.
- **Efeitos das habilidades:** aura, anéis e fragmentos orbitais aparecem ao ativar uma habilidade; cada avatar tem cor de efeito própria.
- **22 eventos de caos:** paredes que sobem, portões móveis, plataformas emergentes, buracos, gelo, cristais giratórios, vento, labirinto escuro, controles invertidos, gravidade baixa, supervelocidade, falha de realidade, personagens gigantes, ilhas móveis, feixes de energia, pilares pulsantes, arena que encolhe, blocos caindo, portais, cristais em órbita, paredes de corrupção e tempestade de pixels.
- **Bugs funcionais:** eventos alteram colisões, movimentação, coleta, teletransporte, gravidade, visibilidade e posição dos jogadores; não são apenas filtros de tela.
- **Nicknames no jogo:** placa flutuante acima de cada personagem.
- **PC e celular:** WASD/setas, Espaço, Shift e Q; botões visíveis com mouse; analógico e botões de toque com suporte a múltiplos dedos.
- **Perfil gratuito:** nome e avatar editáveis; nomes não podem se repetir dentro da mesma sala.

Os oito avatares do jogo agora são modelos GLB com materiais PBR e nós separados para cabeça, braços, pernas e acessórios. O jogo anima os pivôs por código e, quando um GLB contém clipes Blender, usa também AnimationMixer. Se os GLBs não carregarem, os modelos procedurais antigos entram como reserva.

### Arquivos Blender

O diretório `blender/` contém `create_bugou_characters.py`. Execute-o pelo workspace Scripting do Blender 4.1 ou superior. Ele cria uma cena editável com oito coleções independentes, rigs e clipes Idle, Walk, Run, Jump e Skill; salva `BUGOU_8_Characters.blend` e exporta oito GLBs para `~/BUGOU_Blender_Character_Pack/assets/avatars/`. O ambiente desta entrega não tem o aplicativo Blender, então o `.blend` binário ainda precisa ser gerado executando esse script no Blender. Os GLBs incluídos no jogo já estão prontos e foram exportados e reabertos para verificação com Trimesh.

## Como executar localmente

O projeto usa módulos ES e precisa ser aberto por um servidor HTTP, não diretamente por `file://`.

Com Python instalado, execute nesta pasta:

```bash
python -m http.server 8000
```

Abra `http://localhost:8000`.

## Como publicar no GitHub Pages

1. Envie `index.html`, `styles.css`, `package.json`, `.nojekyll`, `README.md` e as pastas `js/`, `assets/` e `blender/` para a raiz do repositório.
2. Abra **Settings → Pages**.
3. Em **Build and deployment**, selecione **Deploy from a branch**, branch `main` e pasta `/ (root)`.
4. Salve e abra `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/`.

## Multiplayer sem Firebase

A sala usa PeerJS/WebRTC com o serviço público de sinalização padrão do PeerJS. O anfitrião coordena a sala, verifica nomes duplicados e valida coleta, eventos e habilidades. Os outros jogadores se conectam diretamente ao anfitrião.

**Limites:** nomes únicos são garantidos por sala, não globalmente. Não há banco de dados ou contas; o perfil fica no `localStorage` daquele navegador. O anfitrião precisa permanecer conectado. Algumas redes, firewalls ou configurações de NAT podem impedir uma conexão WebRTC direta. O serviço público de sinalização e as bibliotecas CDN exigem internet.

## Controles

**Computador:** WASD ou setas para andar, Espaço para pular, Shift para correr e Q para habilidade. Também há botões visíveis de movimento, corrida, pulo e habilidade no canto inferior esquerdo.

**Celular:** analógico virtual no lado esquerdo e botões de habilidade, corrida e pulo no lado direito. Abra em navegador atualizado e permita o carregamento de Three.js e PeerJS pelos CDNs.

## Testes desta entrega

- Sintaxe dos módulos JavaScript verificada com `node --check`.
- Oito arquivos GLB reabertos com Trimesh: 28–34 peças por personagem, nós de pivô nomeados e limites 3D válidos.
- Referências dos caminhos dos GLBs conferidas em relação à pasta `assets/avatars/`.
- Script Blender validado com compilação sintática Python; não foi executado dentro do Blender neste ambiente.
- Geração procedural testada em 500 combinações de sementes e mapas: 34 obstáculos e 12 cristais por combinação, sem cristais ou pontos de início dentro dos colisores.
- Caminhos em grade testados em 80 combinações de mapa/semente: os 12 cristais permaneceram alcançáveis a partir da área inicial.
- 51.840 posições alternativas de cristais em eventos de rotação/tempestade foram verificadas: nenhum item ficou dentro de obstáculos ou fora dos limites de movimento.
- A semente reproduz a mesma arena para o mesmo mapa e gera outra disposição com uma semente diferente.

Ainda não foi feita uma validação em celulares físicos nem um teste de partida real entre redes distintas. O código foi preparado para essas plataformas, mas isso não substitui teste em dispositivos reais.
