# BUGOU?! — V2.2 (3D Multiplayer)

Jogo de navegador 3D para **2 a 8 pessoas**, com telas separadas para perfil/menu, lobby e partida. Não usa Firebase, banco de dados, cadastro, compras ou APIs pagas.

## O que mudou nesta V2.2

- **Menu separado:** perfil, nome, escolha de avatar, criar sala e entrar por código.
- **Lobby separado da partida:** lista de participantes, código para compartilhar, indicador de anfitrião e botão de iniciar liberado somente com 2–8 pessoas.
- **Partida 3D própria:** arena com iluminação, plataformas, pilares, cristais coletáveis, câmera em terceira pessoa e placar.
- **Oito avatares gratuitos:** Bot, Geleca, Gato, Fantasma, Alien, Cubo, Raposa e Orbe. São modelos construídos em tempo real com geometria do Three.js, sem arquivos pagos.
- **Nomes exclusivos na sala:** o anfitrião valida os nomes sem diferenciar maiúsculas/minúsculas. Se alguém já estiver usando o nome, o segundo jogador recebe uma mensagem e precisa escolher outro.
- **Perfil editável:** nome e avatar podem ser alterados no lobby; o perfil também fica salvo localmente neste dispositivo.
- **Celular:** controles de toque com captura e liberação global de ponteiros, suporte de fallback a navegadores antigos sem Pointer Events, botão de pulo e corrida. Analógico com raio calculado pelo tamanho real do controle. No PC, use WASD/setas, espaço e Shift.
- **Compatibilidade mobile:** controles elevados sobre o canvas, prevenção de gestos/rolagem acidental durante o jogo, atualização de tamanho após rotação e ajuste de resolução para reduzir uso de GPU.
- **Correção do HUD:** corrigida a atualização do contador de jogadores, que podia interromper a lógica da interface no início/atualização da partida.
- **42 fragmentos no mapa** (antes eram 14); a meta passou para 22 pontos. A rodada dura 90 segundos; se o tempo acabar, vence quem estiver na frente.
- **Coleta mais precisa:** é necessário chegar bem mais perto do cristal; pegar fragmentos durante um salto também ficou mais restrito.
- **13 eventos aleatórios:** paredes que sobem, portões que deslizam, plataformas que emergem, buracos no chão, piso escorregadio, cristais que mudam de lugar, túneis de vento, labirinto escuro, controles invertidos, gravidade baixa, supervelocidade, falha visual e personagens gigantes.
- **Mudanças reais no cenário:** os eventos de paredes, portões, plataformas e labirinto criam obstáculos 3D com colisão; os buracos reposicionam o jogador e retiram um ponto; o campo de cristais muda a posição dos itens.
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


## Observação sobre celulares

Para jogar no celular, abra o link publicado no navegador atualizado (Chrome, Safari ou Firefox), permita o carregamento das bibliotecas externas e toque no analógico do canto inferior esquerdo. Segure **CORRER** para acelerar e toque **PULAR** para saltar. Se estiver usando uma versão anterior já aberta, feche a aba e abra novamente ou faça uma atualização completa da página.
