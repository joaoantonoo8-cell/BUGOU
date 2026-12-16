# Criar o projeto `.blend` do BUGOU?!

O script `create_bugou_characters.py` monta uma cena editável no Blender com oito coleções independentes: Bot, Geleca, Gato, Fantasma, Alien, Cubo, Raposa e Orbe.

Cada personagem recebe um rig com os pivôs `Head`, `Arm_L`, `Arm_R`, `Leg_L`, `Leg_R` e `Tail`, além de cinco clipes NLA: `Idle`, `Walk`, `Run`, `Jump` e `Skill`.

## Como gerar o arquivo Blender

1. Instale o Blender 4.1 ou superior.
2. Abra o Blender e vá à aba **Scripting**.
3. Clique em **Open** e selecione `create_bugou_characters.py`.
4. Clique em **Run Script**.
5. O script cria `~/BUGOU_Blender_Character_Pack/BUGOU_8_Characters.blend` e exporta os oito `.glb` em `~/BUGOU_Blender_Character_Pack/assets/avatars/`.

O exportador glTF 2.0 precisa estar disponível no Blender. Se a exportação não iniciar, ative/instale a extensão **glTF 2.0 format** em Preferences → Get Extensions.

## Como colocar os GLBs exportados no jogo

Copie os oito arquivos `.glb` exportados para `assets/avatars/` no repositório do BUGOU?!, substituindo os arquivos com os mesmos nomes. Mantenha os nomes `bot.glb`, `slime.glb`, `cat.glb`, `ghost.glb`, `alien.glb`, `cube.glb`, `fox.glb` e `orb.glb`.

O jogo procura automaticamente os clipes `Idle`, `Walk`, `Run`, `Jump` e `Skill`. Caso um arquivo exportado não tenha animações compatíveis, o jogo ainda anima os pivôs pelo código e mantém o modelo procedural como reserva se o GLB não carregar.

**Nota:** o pacote desta entrega já inclui oito GLBs leves e prontos para o jogo. O arquivo binário `.blend` é gerado localmente ao executar o script dentro do Blender; este ambiente de criação não possui o aplicativo Blender instalado.
