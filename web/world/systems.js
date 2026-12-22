// Project code. Hooks are synchronous and run in the order documented in docs/world-modules.md.
// The object is shared across frames. Use self.time and self.dt for repeatable motion.
export function setup(self) {}
export function update(self) {
  // self.scene.getObjectByName('orb').rotation.y = self.time;
}
export function pose(self,id,camera) {
  // if(id==='watch') { camera.position.x=10*Math.cos(self.time); camera.lookAt(self.actor.position); }
}
