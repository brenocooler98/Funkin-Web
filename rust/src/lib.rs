mod batch;
mod color;

use batch::{Batch, Quad, EFFECT_SHIFT, SMOOTH};
use color::Adjust;
use std::cell::UnsafeCell;

#[derive(Default)]
struct Engine {
    batch: Batch,
    scales: Vec<f32>,
    scratch: Vec<u8>,
    floats: [f32; 12],
}

struct Shared(UnsafeCell<Option<Engine>>);

unsafe impl Sync for Shared {}

static ENGINE: Shared = Shared(UnsafeCell::new(None));

fn engine() -> &'static mut Engine {
    unsafe { (*ENGINE.0.get()).get_or_insert_with(Engine::default) }
}

#[no_mangle]
pub extern "C" fn begin() {
    engine().batch.begin();
}

#[no_mangle]
pub extern "C" fn instances() -> *const batch::Instance {
    engine().batch.instances.as_ptr()
}

#[no_mangle]
pub extern "C" fn instance_count() -> u32 {
    engine().batch.instances.len() as u32
}

#[no_mangle]
pub extern "C" fn commands() -> *const batch::Command {
    engine().batch.commands.as_ptr()
}

#[no_mangle]
pub extern "C" fn command_count() -> u32 {
    engine().batch.commands.len() as u32
}

#[no_mangle]
pub extern "C" fn texture(id: u32, scale: f32) {
    let scales = &mut engine().scales;
    if scales.len() <= id as usize {
        scales.resize(id as usize + 1, 1.0);
    }
    scales[id as usize] = scale;
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn draw(
    texture: u32, sx: f32, sy: f32, sw: f32, sh: f32,
    a: f32, b: f32, c: f32, d: f32, x: f32, y: f32,
    alpha: f32, blend: u32, smooth: u32, effect: u32,
    r: f32, g: f32, bl: f32, ro: f32, go: f32, bo: f32,
) {
    let engine = engine();
    let scale = engine.scales.get(texture as usize).copied().unwrap_or(1.0);
    engine.batch.quad(Quad {
        texture,
        source: [sx * scale, sy * scale, sw * scale, sh * scale],
        size: [sw.abs(), sh.abs()],
        matrix: [a, b, c, d, x, y],
        alpha,
        blend,
        flags: if smooth != 0 { SMOOTH } else { 0 } | effect << EFFECT_SHIFT,
        multiply: [r, g, bl],
        offset: [ro, go, bo],
    });
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn rect(width: f32, height: f32, a: f32, b: f32, c: f32, d: f32, x: f32, y: f32, color: u32, alpha: f32, blend: u32) {
    engine().batch.quad(Quad {
        texture: 0,
        source: [0.0; 4],
        size: [width, height],
        matrix: [a, b, c, d, x, y],
        alpha,
        blend,
        flags: 0,
        multiply: [16, 8, 0].map(|shift| ((color >> shift) & 255) as f32 / 255.0),
        offset: [0.0; 3],
    });
}

#[no_mangle]
pub extern "C" fn push_layer() {
    engine().batch.push_layer();
}

#[no_mangle]
pub extern "C" fn pop_layer() {
    engine().batch.pop_layer();
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn clip(x0: f32, y0: f32, x1: f32, y1: f32, x2: f32, y2: f32, x3: f32, y3: f32) {
    engine().batch.clip(&[x0, y0, x1, y1, x2, y2, x3, y3]);
}

#[no_mangle]
pub extern "C" fn unclip() {
    engine().batch.unclip();
}

#[no_mangle]
pub extern "C" fn scratch(length: usize) -> *mut u8 {
    let scratch = &mut engine().scratch;
    scratch.resize(length, 0);
    scratch.as_mut_ptr()
}

#[no_mangle]
pub extern "C" fn release_scratch() {
    engine().scratch = Vec::new();
}

#[no_mangle]
pub extern "C" fn adjust_rows(hue: f32, saturation: f32, brightness: f32, contrast: f32) -> *const f32 {
    let floats = &mut engine().floats;
    for (target, value) in floats.iter_mut().zip(Adjust::new(hue, saturation, brightness, contrast).rows.into_iter().flatten()) {
        *target = value;
    }
    floats.as_ptr()
}

#[no_mangle]
pub extern "C" fn adjust_pixels(hue: f32, saturation: f32, brightness: f32, contrast: f32) {
    Adjust::new(hue, saturation, brightness, contrast).apply_pixels(&mut engine().scratch);
}

#[no_mangle]
pub extern "C" fn adjust_rgb(color: u32, hue: f32, saturation: f32, brightness: f32, contrast: f32) -> u32 {
    let source = [16, 8, 0].map(|shift| ((color >> shift) & 255) as f32 / 255.0);
    let [r, g, b] = Adjust::new(hue, saturation, brightness, contrast).apply(source).map(|value| color::to_byte(value) as u32);
    r << 16 | g << 8 | b
}

#[no_mangle]
pub extern "C" fn hsv_pixels(hue: f32, saturation: f32, value: f32) {
    color::hsv_pixels(&mut engine().scratch, hue, saturation, value);
}
