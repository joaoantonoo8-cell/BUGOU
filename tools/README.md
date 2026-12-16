# Ferramentas de personagens

- `build_avatar_glbs.py`: script Python auxiliar que recria os GLBs leves incluídos no jogo usando Trimesh. Requer `pip install trimesh numpy`.
- `../blender/create_bugou_characters.py`: script principal de Blender. Execute-o dentro do Blender para montar a cena editável, rigs, animações NLA e exportar os GLBs.

Os GLBs gerados pelo script Trimesh usam os mesmos nomes de pivô esperados pelo jogo. Os GLBs exportados pelo Blender podem adicionar clipes de animação para `AnimationMixer`.
