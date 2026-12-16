pub const WIDTH: f32 = 1280.0;
pub const HEIGHT: f32 = 720.0;
pub const SLOTS: usize = 8;

pub const NORMAL: u32 = 0;
pub const ADD: u32 = 1;
pub const FIRST_BACKDROP: u32 = 4;
pub const LAST_BACKDROP: u32 = 8;

pub const SMOOTH: u32 = 1 << 8;
pub const SOLID: u32 = 1 << 9;
pub const ADDITIVE: u32 = 1 << 10;
pub const EDGES: u32 = 1 << 11;
pub const EFFECT_SHIFT: u32 = 16;

pub const DRAW: u32 = 0;
pub const PUSH: u32 = 1;
pub const POP: u32 = 2;
pub const CLIP: u32 = 3;

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct Instance {
    pub axes: [f32; 4],
    pub origin: [f32; 2],
    pub source: [f32; 4],
    pub multiply: [u8; 4],
    pub offset: [u8; 4],
    pub info: u32,
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Command {
    pub kind: u32,
    pub first: u32,
    pub count: u32,
    pub blend: u32,
    pub used: u32,
    pub textures: [u32; SLOTS],
    pub planes: [f32; 12],
}

impl Command {
    const EMPTY: Self = Self { kind: DRAW, first: 0, count: 0, blend: 0, used: 0, textures: [0; SLOTS], planes: [0.0; 12] };
}

#[derive(Clone, Copy)]
pub struct Quad {
    pub texture: u32,
    pub source: [f32; 4],
    pub size: [f32; 2],
    pub matrix: [f32; 6],
    pub alpha: f32,
    pub blend: u32,
    pub flags: u32,
    pub multiply: [f32; 3],
    pub offset: [f32; 3],
}

#[derive(Default)]
pub struct Batch {
    pub instances: Vec<Instance>,
    pub commands: Vec<Command>,
    open: bool,
}

fn on_screen(axes: &[f32; 4], origin: &[f32; 2]) -> bool {
    let span = |start: f32, first: f32, second: f32| (start + first.min(0.0) + second.min(0.0), start + first.max(0.0) + second.max(0.0));
    let (left, right) = span(origin[0], axes[0], axes[2]);
    let (top, bottom) = span(origin[1], axes[1], axes[3]);
    left < WIDTH && right > 0.0 && top < HEIGHT && bottom > 0.0
}

impl Batch {
    pub fn begin(&mut self) {
        self.instances.clear();
        self.commands.clear();
        self.open = false;
    }

    fn slot(&mut self, texture: u32, blend: u32) -> u32 {
        let single = (FIRST_BACKDROP..=LAST_BACKDROP).contains(&blend);
        if self.open && !single {
            if let Some(command) = self.commands.last_mut() {
                if command.blend == blend {
                    let used = command.used as usize;
                    if texture == 0 {
                        return 0;
                    }
                    if let Some(index) = command.textures[..used].iter().position(|&entry| entry == texture) {
                        return index as u32;
                    }
                    if used < SLOTS {
                        command.textures[used] = texture;
                        command.used += 1;
                        return used as u32;
                    }
                }
            }
        }
        let mut command = Command { first: self.instances.len() as u32, blend, ..Command::EMPTY };
        if texture != 0 {
            command.textures[0] = texture;
            command.used = 1;
        }
        self.commands.push(command);
        self.open = !single;
        0
    }

    pub fn quad(&mut self, quad: Quad) {
        let [a, b, c, d, x, y] = quad.matrix;
        let [width, height] = quad.size;
        let axes = [a * width, b * width, c * height, d * height];
        let origin = [x, y];
        if quad.alpha <= 0.002 || !on_screen(&axes, &origin) {
            return;
        }
        let additive = quad.blend == ADD;
        let slot = self.slot(quad.texture, if additive { NORMAL } else { quad.blend });
        let rotated = a.abs() > 0.001 && b.abs() > 0.001;
        let solid = if quad.texture == 0 { SOLID | EDGES } else if rotated { EDGES } else { 0 };
        let mut multiply = [0; 4];
        let mut offset = [0; 4];
        for channel in 0..3 {
            let shift = quad.offset[channel] / 255.0;
            multiply[channel] = super::color::to_byte(quad.multiply[channel] + shift.min(0.0));
            offset[channel] = super::color::to_byte(shift);
        }
        multiply[3] = super::color::to_byte(quad.alpha);
        self.instances.push(Instance {
            axes,
            origin,
            source: quad.source,
            multiply,
            offset,
            info: slot | quad.flags | solid | if additive { ADDITIVE } else { 0 },
        });
        if let Some(command) = self.commands.last_mut() {
            command.count += 1;
        }
    }

    fn control(&mut self, kind: u32, planes: [f32; 12]) {
        self.open = false;
        self.commands.push(Command { kind, planes, ..Command::EMPTY });
    }

    pub fn push_layer(&mut self) {
        self.control(PUSH, [0.0; 12]);
    }

    pub fn pop_layer(&mut self) {
        self.control(POP, [0.0; 12]);
    }

    pub fn clip(&mut self, points: &[f32; 8]) {
        let point = |index: usize| (points[(index % 4) * 2], points[(index % 4) * 2 + 1]);
        let area: f32 = (0..4).map(|index| point(index).0 * point(index + 1).1 - point(index + 1).0 * point(index).1).sum();
        let sign = if area < 0.0 { -1.0 } else { 1.0 };
        let mut planes = [0.0; 12];
        for index in 0..4 {
            let (x, y) = point(index);
            let (next_x, next_y) = point(index + 1);
            let (dx, dy) = (next_x - x, next_y - y);
            let length = (dx * dx + dy * dy).sqrt().max(0.0001) * sign;
            let normal = (-dy / length, dx / length);
            planes[index * 3] = normal.0;
            planes[index * 3 + 1] = normal.1;
            planes[index * 3 + 2] = -(normal.0 * x + normal.1 * y);
        }
        self.control(CLIP, planes);
    }

    pub fn unclip(&mut self) {
        let mut planes = [0.0; 12];
        for index in 0..4 {
            planes[index * 3 + 2] = 1.0e6;
        }
        self.control(CLIP, planes);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn quad(texture: u32, blend: u32, x: f32) -> Quad {
        Quad {
            texture,
            source: [0.0, 0.0, 10.0, 10.0],
            size: [10.0, 10.0],
            matrix: [1.0, 0.0, 0.0, 1.0, x, 0.0],
            alpha: 1.0,
            blend,
            flags: 0,
            multiply: [1.0; 3],
            offset: [0.0; 3],
        }
    }

    #[test]
    fn joins_textures_and_additive_quads() {
        let mut batch = Batch::default();
        for texture in 1..=8 {
            batch.quad(quad(texture, NORMAL, 0.0));
        }
        batch.quad(quad(3, ADD, 0.0));
        batch.quad(quad(0, NORMAL, 0.0));
        assert_eq!(batch.commands.len(), 1);
        assert_eq!(batch.commands[0].count, 10);
        assert_eq!(batch.instances[8].info & 0xff, 2);
        batch.quad(quad(9, NORMAL, 0.0));
        assert_eq!(batch.commands.len(), 2);
        assert_eq!(batch.commands[1].first, 10);
    }

    #[test]
    fn skips_hidden_quads() {
        let mut batch = Batch::default();
        batch.quad(quad(1, NORMAL, -11.0));
        batch.quad(quad(1, NORMAL, 1280.0));
        batch.quad(Quad { alpha: 0.0, ..quad(1, NORMAL, 0.0) });
        assert!(batch.instances.is_empty() && batch.commands.is_empty());
    }

    #[test]
    fn backdrop_blends_stay_alone() {
        let mut batch = Batch::default();
        batch.quad(quad(1, FIRST_BACKDROP, 0.0));
        batch.quad(quad(1, FIRST_BACKDROP, 0.0));
        batch.quad(quad(1, NORMAL, 0.0));
        assert_eq!(batch.commands.len(), 3);
    }

    #[test]
    fn clip_accepts_both_windings() {
        let inside = |planes: &[f32; 12], x: f32, y: f32| (0..4).all(|index| planes[index * 3] * x + planes[index * 3 + 1] * y + planes[index * 3 + 2] >= 0.0);
        for points in [[0.0, 0.0, 10.0, 0.0, 10.0, 10.0, 0.0, 10.0], [0.0, 0.0, 0.0, 10.0, 10.0, 10.0, 10.0, 0.0]] {
            let mut batch = Batch::default();
            batch.clip(&points);
            let planes = batch.commands[0].planes;
            assert!(inside(&planes, 5.0, 5.0) && !inside(&planes, 11.0, 5.0) && !inside(&planes, 5.0, -1.0));
        }
    }
}
