// Project extensions are trusted game code, loaded relative to this module on Pages.
const path = name => new URL('./plugins/' + name, import.meta.url);
async function read(name) {
    const res = await fetch(path(name), { cache: 'no-store' });
    if (!res.ok) throw new Error(name + ': HTTP ' + res.status);
    return res;
}

let luaVM;
async function loadLua(name) {
    if (!luaVM) {
        luaVM = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = path('fengari-web.js');
            script.onload = () => globalThis.fengari?.load
                ? resolve(globalThis.fengari)
                : reject(new Error('Expected a Fengari Web browser bundle'));
            script.onerror = () => reject(new Error('Missing plugins/fengari-web.js'));
            document.head.append(script);
        });
    }
    const vm = await luaVM;
    const source = await (await read(name)).text();
    // Fengari interop can supply JS "this" before the arguments. Use the last pair.
    const tick = vm.load(`
        local update = (function()
${source}
        end)()
        assert(type(update) == "function", "Expected a Lua update function")
        return function(...) update(select(-2, ...)) end
    `, '@' + name)();
    return (frame, dt) => tick(frame, dt);
}

async function loadWasm(name) {
    const bytes = await (await read(name)).arrayBuffer();
    let frame;
    const fields = ['x', 'y', 'vx', 'vy', 'speed', 'jump'];
    const env = {
        carol_get(index) {
            if (index >= 0 && index < fields.length) return frame.player[fields[index]];
            switch (index) {
                case 6: return frame.gravity;
                case 7: return +frame.player.grounded;
                case 8: return frame.input.x;
                case 9: return +frame.input.jump;
                case 10: return frame.time;
                case 11: return frame.score;
                default: throw new RangeError('Unknown Carol field ' + index);
            }
        },
        carol_set(index, value) {
            if (!Number.isFinite(value)) throw new RangeError('Invalid Carol field value');
            if (index >= 0 && index < fields.length) frame.player[fields[index]] = value;
            else if (index === 6) frame.gravity = value;
            else throw new RangeError('Not a writable Carol field ' + index);
        }
    };
    const { instance } = await WebAssembly.instantiate(bytes, { env });
    const tick = instance.exports.carol_tick;
    if (typeof tick !== 'function') throw new Error(name + ' needs carol_tick(dt)');
    return (state, dt) => {
        frame = state;
        try { tick(dt); } finally { frame = null; }
    };
}

export async function loadExtensions() {
    const names = await (await read('manifest.json')).json();
    if (!Array.isArray(names) || new Set(names).size !== names.length)
        throw new Error('Invalid or duplicate plugin names');
    const hooks = [];
    for (const name of names) {
        if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}\.(lua|wasm)$/.test(name))
            throw new Error('Invalid plugin filename');
        hooks.push(await (name.endsWith('.lua') ? loadLua(name) : loadWasm(name)));
    }
    return hooks;
}
