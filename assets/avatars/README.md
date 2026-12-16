# BUGOU?! Avatar GLB Pack

Eight GLB character assets used by `js/world.js`:

- `bot.glb`
- `slime.glb`
- `cat.glb`
- `ghost.glb`
- `alien.glb`
- `cube.glb`
- `fox.glb`
- `orb.glb`

Each model uses PBR materials and named pivot nodes: `Head`, `Arm_L`, `Arm_R`, `Leg_L`, `Leg_R`, `Tail`, and `Accessory`. The game loads these with Three.js `GLTFLoader` and animates the named nodes at runtime. Blender-generated replacements may also include clips named `Idle`, `Walk`, `Run`, `Jump`, and `Skill`; the game will play those clips automatically when present.
