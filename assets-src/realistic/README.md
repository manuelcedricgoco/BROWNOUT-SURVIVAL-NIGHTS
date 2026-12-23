# The realistic models from before

The game had these 13 models and 3 textures before it got its cubic look. Nothing uses them any more; they are kept so that no
work is lost. `models/` has the files the game downloaded, `blend/` the Blender projects, `blender/` the scripts, and `images/` how
they looked. The scripts write into this folder, not into the game:

```bash
blender --background --factory-startup --python assets-src/realistic/blender/build.py -- walker
```
