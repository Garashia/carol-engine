# Keep the Blender recipe alongside the model

[日本語](ja/generator.md) · [3D worlds](world.md) · [CLI](cli.md)

Save a trusted Python script as tower.py. Blender starts with an empty scene.

```python
import bpy
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 3))
bpy.context.object.scale = (2, 2, 6)
```

```sh
./carol generator add tower tower.py
./carol generator list
./carol generator run tower
# Edit generators/tower.py, then regenerate the same model.
./carol generator run tower --replace
```

The add command copies the source to generators/tower.py without executing it. Commit that copy for version history. The run command executes it with your account permissions in background Blender and imports a GLB from visible objects. Review any changed scripts before running them. Generators never run automatically on build. Only web/assets/models/tower.glb goes into the game. To place it, see [3D worlds](world.md).
