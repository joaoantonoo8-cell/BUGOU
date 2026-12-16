# BUGOU?! — V2.3 (3D Multiplayer)

Jogo de navegador 3D para **2 a 8 pessoas**, com telas separadas para perfil/menu, lobby e partida. Não usa Firebase, banco de dados, cadastro, compras ou APIs pagas.

## O que mudou nesta V2.3

- **Menu separado:** perfil, nome, escolha de avatar, criar sala e entrar por código.
- **Lobby separado da partida:** lista de participantes, código para compartilhar, indicador de anfitrião e botão de iniciar liberado somente com 2–8 pessoas.
- **Partida 3D própria:** quatro mapas sorteados entre NEXUS NEON, JARDIM TÓXICO, FÁBRICA DOCE e VALE DE CRISTAL. Cada mapa tem paleta, iluminação, objetos decorativos e cristais próprios; o anfitrião sincroniza o mapa escolhido com a sala.
- **Oito avatares gratuitos:** Bot, Geleca, Gato, Fantasma, Alien, Cubo, Raposa e Orbe. Os modelos são montados em tempo real com geometria estilizada, acessórios, braços, pernas, sapatos, materiais metálicos e detalhes emissivos, com visual de brinquedos low-poly modelados em 3D. Não são arquivos .blend importados.
- **Nomes exclusivos na sala:** o anfitrião valida os nomes sem diferenciar maiúsculas/minúsculas. Se alguém já estiver usando o nome, o segundo jogador recebe uma mensagem e precisa escolher outro.
- **Perfil editável:** nome e avatar podem ser alterados no lobby; o perfil também fica salvo localmente neste dispositivo.
- **PC:** teclado (WASD/setas, espaço e Shift) e controles visíveis para mouse com setas clicáveis de pressionar e segurar, botão de pulo e corrida.
- **Celular:** analógico virtual com Pointer Events e fallback para touch, botão de pulo e corrida que aceitam múltiplos dedos, bloqueio de gestos durante o controle e layout que se adapta à rotação.
- **Correção de entrada:** pointerup não cancela mais o clique sintético de navegadores híbridos; carregamento do módulo principal mostra uma mensagem de erro em vez de deixar a interface aparentemente morta.
- **Compatibilidade mobile:** controles elevados sobre o canvas, prevenção de gestos/rolagem acidental durante o jogo, atualização de tamanho após rotação e ajuste de resolução para reduzir uso de GPU.
- **Correção do HUD:** corrigida a atualização do contador de jogadores, que podia interromper a lógica da interface no início/atualização da partida.
- **42 fragmentos no mapa** (antes eram 14); a meta passou para 22 pontos. A rodada dura 90 segundos; se o tempo acabar, vence quem estiver na frente.
- **Coleta mais precisa:** é necessário chegar bem mais perto do cristal; pegar fragmentos durante um salto também ficou mais restrito.
- **20 eventos aleatórios:** paredes que sobem, portões móveis, plataformas que emergem, buracos, piso de gelo, cristais que mudam de lugar ou entram em órbita, túneis de vento, labirinto escuro, controles invertidos, gravidade baixa, supervelocidade, falha visual, personagens gigantes, ilhas móveis, feixes de energia, pilares pulsantes, arena que encolhe, blocos que caem e portais de teletransporte.
- **Mudanças reais no cenário:** cada evento gera obstáculos com geometria 3D, movimento sincronizado e colisão calculada no anfitrião. Portais reposicionam jogadores, buracos removem um ponto e os campos de cristais alteram a rota dos itens.
- **Sincronização de eventos:** o anfitrião envia o evento ativo e seu tempo decorrido para os participantes, para que cenário e regras acompanhem a mesma rodada.
- **Desempenho:** os novos 42 cristais reutilizam materiais e não criam uma luz dinâmica individual por item, reduzindo o custo no celular.

## Como executar localmente

O projeto usa módulos ES e precisa ser aberto por um servidor HTTP, não diretamente pelo `file://`.

Com Python instalado, entre nesta pasta no terminal e execute:

```bash
python -m http.server 8000
```

Abra `http://localhost:8000`.

Também pode usar a extensão Live Server do VS Code.

## Como publicar no GitHub Pages

1. Crie um repositório e envie `index.html`, `styles.css`, a pasta `js/` e este README para a raiz.
2. No GitHub, abra **Settings → Pages**.
3. Em **Build and deployment**, selecione **Deploy from a branch**, branch `main` e pasta `/ (root)`.
4. Salve e abra o endereço `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/`.

## Multiplayer sem Firebase

A sala usa PeerJS/WebRTC com o serviço público de sinalização padrão do PeerJS. O anfitrião é o coordenador da sala: ele mantém a lista de jogadores, verifica nomes duplicados, controla o início e valida a coleta de cristais. Os participantes conectam-se diretamente ao anfitrião.

**Limite importante:** nomes únicos são garantidos dentro de cada sala. Para impedir que o mesmo nome seja usado em salas diferentes, seria necessário um serviço central compartilhado que mantenha um registro global. Esta versão não finge oferecer essa exclusividade global.

O jogo não armazena contas nem perfis em servidor. O nome e o avatar são salvos apenas no `localStorage` do navegador de cada jogador. As salas dependem de internet e do serviço público de sinalização; algumas redes móveis, firewalls ou configurações de NAT podem impedir conexões WebRTC diretas. O anfitrião precisa permanecer conectado durante a partida.

## Tecnologias

- HTML, CSS e JavaScript ES Modules
- Three.js (renderização 3D)
- PeerJS / WebRTC (conexões entre jogadores)
- GitHub Pages (hospedagem estática)

Todas as bibliotecas são carregadas por CDN e não exigem chave de API.


## Controles e mapas da V2.3

No computador, use WASD ou as setas do teclado; Espaço pula e Shift corre. Também existem setas clicáveis com o mouse no canto inferior esquerdo durante a partida: mantenha pressionado para andar. No celular, use o analógico virtual, CORRER e PULAR.

O mapa é sorteado pelo anfitrião no início de cada rodada e enviado junto com o estado da partida para todos os participantes. O nickname aparece em uma placa flutuante acima de cada personagem.

## Observação sobre celulares

Para jogar no celular, abra o link publicado no navegador atualizado (Chrome, Safari ou Firefox), permita o carregamento das bibliotecas externas e toque no analógico do canto inferior esquerdo. Segure **CORRER** para acelerar e toque **PULAR** para saltar. Se estiver usando uma versão anterior já aberta, feche a aba e abra novamente ou faça uma atualização completa da página.
