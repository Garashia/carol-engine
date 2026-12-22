# Blender の生成スクリプトを管理する

[English](../generator.md) · [3Dワールド](world.md) · [CLI](cli.md)

信頼できる Python スクリプトを tower.py として用意します。Blender は空のシーンで開始します。

```python
import bpy
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 3))
bpy.context.object.scale = (2, 2, 6)
```

```sh
./carol generator add tower tower.py
./carol generator list
./carol generator run tower
# generators/tower.py を編集してから再生成
./carol generator run tower --replace
```

add は実行せずに generators/tower.py にコピーします。このコピーをコミットすると履歴を追えます。run は利用者の権限で Blender をバックグラウンド実行し、表示対象を GLB に変換して取り込みます。変更されたスクリプトは実行前に確認してください。ビルド時には自動実行しません。ゲームには web/assets/models/tower.glb のみが入ります。配置方法は [3Dワールド](world.md) を参照してください。
