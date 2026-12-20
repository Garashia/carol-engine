// Ease gravity on the way down, leaving the ascent unchanged.
#[link(wasm_import_module = "env")]
extern "C" {
    fn carol_get(field: i32) -> f64;
    fn carol_set(field: i32, value: f64);
}

#[no_mangle]
pub extern "C" fn carol_tick(_dt: f64) {
    const VY: i32 = 3;
    const GRAVITY: i32 = 6;
    // All calls are synchronous inside Carol's active physics tick.
    unsafe {
        if carol_get(VY) > 0.0 {
            carol_set(GRAVITY, carol_get(GRAVITY) * 0.7);
        }
    }
}
