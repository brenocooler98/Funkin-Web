#[derive(Clone, Copy, Debug)]
pub struct Adjust {
    pub rows: [[f32; 4]; 3],
}

type Matrix = [[f32; 3]; 3];

fn hue_matrix(degrees: f32) -> Matrix {
    let (s, c) = degrees.to_radians().sin_cos();
    let (r, g, b) = (0.299, 0.587, 0.114);
    [
        [r + (1.0 - r) * c - r * s, g - g * c - g * s, b - b * c + (1.0 - b) * s],
        [r - r * c + 0.143 * s, g + (1.0 - g) * c + 0.14 * s, b - b * c - 0.283 * s],
        [r - r * c - (1.0 - r) * s, g - g * c + g * s, b + (1.0 - b) * c + b * s],
    ]
}

fn saturation_matrix(value: f32) -> Matrix {
    let s = 1.0 + if value > 0.0 { value * 3.0 } else { value } / 100.0;
    let inverse = 1.0 - s;
    let (r, g, b) = (0.2126 * inverse, 0.7152 * inverse, 0.0722 * inverse);
    [[r + s, g, b], [r, g + s, b], [r, g, b + s]]
}

fn contrast_factor(value: f32) -> f32 {
    let contrast = 1.0 + value / 100.0;
    if contrast <= 1.0 {
        return contrast;
    }
    (0.00852259 * (4.76454 * (contrast - 1.0)).exp() * 1.01 - 0.0086078159) * 10.0 + 1.0
}

impl Adjust {
    pub fn new(hue: f32, saturation: f32, brightness: f32, contrast: f32) -> Self {
        let h = hue_matrix(hue);
        let s = saturation_matrix(saturation);
        let c = contrast_factor(contrast);
        let pivot = 0.25;
        let offset = brightness / 255.0;
        let mut first = [[0.0; 4]; 3];
        for (row, source) in first.iter_mut().zip(h) {
            for channel in 0..3 {
                row[channel] = source[channel] * c;
            }
            row[3] = (source.iter().sum::<f32>() * offset - pivot) * c + pivot;
        }
        let mut rows = [[0.0; 4]; 3];
        for (row, weights) in rows.iter_mut().zip(s) {
            for (column, value) in row.iter_mut().enumerate() {
                *value = (0..3).map(|index| weights[index] * first[index][column]).sum();
            }
        }
        Self { rows }
    }

    pub fn apply(&self, color: [f32; 3]) -> [f32; 3] {
        self.rows.map(|row| (row[0] * color[0] + row[1] * color[1] + row[2] * color[2] + row[3]).clamp(0.0, 1.0))
    }

    pub fn apply_pixels(&self, pixels: &mut [u8]) {
        for pixel in pixels.chunks_exact_mut(4) {
            if pixel[3] == 0 {
                continue;
            }
            let color = self.apply([pixel[0], pixel[1], pixel[2]].map(|value| value as f32 / 255.0));
            for (target, value) in pixel.iter_mut().zip(color) {
                *target = to_byte(value);
            }
        }
    }
}

pub fn to_byte(value: f32) -> u8 {
    (value.clamp(0.0, 1.0) * 255.0 + 0.5) as u8
}

pub fn hsv_pixels(pixels: &mut [u8], hue: f32, saturation: f32, value: f32) {
    let brightness = value * (hue * 0.5 + 0.5);
    for pixel in pixels.chunks_exact_mut(4) {
        let [r, g, b] = [pixel[0], pixel[1], pixel[2]].map(|channel| channel as f32 / 255.0);
        let max = r.max(g).max(b);
        let delta = max - r.min(g).min(b);
        let h = if delta <= 0.0 {
            0.0
        } else if max == r {
            ((g - b) / delta / 6.0).rem_euclid(1.0)
        } else if max == g {
            ((b - r) / delta + 2.0) / 6.0
        } else {
            ((r - g) / delta + 4.0) / 6.0
        };
        let s = if max > 0.0 { delta / max * saturation } else { 0.0 };
        let v = max * brightness;
        for (target, shift) in pixel.iter_mut().zip([1.0, 2.0 / 3.0, 1.0 / 3.0]) {
            let ramp = (((h * hue + shift).rem_euclid(1.0) * 6.0 - 3.0).abs() - 1.0).clamp(0.0, 1.0);
            *target = to_byte(v * (1.0 - s + ramp * s));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn neutral_adjust_keeps_colors() {
        let mut pixels = vec![12, 130, 250, 255, 9, 9, 9, 0];
        let before = pixels.clone();
        Adjust::new(0.0, 0.0, 0.0, 0.0).apply_pixels(&mut pixels);
        assert_eq!(pixels, before);
    }

    #[test]
    fn brightness_moves_every_channel() {
        let color = Adjust::new(0.0, 0.0, -51.0, 0.0).apply([1.0, 0.5, 0.1]);
        assert!((color[0] - 0.8).abs() < 0.001 && (color[1] - 0.3).abs() < 0.001 && color[2] == 0.0);
    }

    #[test]
    fn no_saturation_turns_grey() {
        let [r, g, b] = Adjust::new(0.0, -100.0, 0.0, 0.0).apply([0.9, 0.2, 0.4]);
        assert!((r - g).abs() < 0.001 && (g - b).abs() < 0.001);
    }

    #[test]
    fn neutral_hsv_keeps_colors() {
        let mut pixels = vec![12, 130, 250, 255, 200, 40, 90, 120];
        let before = pixels.clone();
        hsv_pixels(&mut pixels, 1.0, 1.0, 1.0);
        for (value, original) in pixels.iter().zip(before) {
            assert!(value.abs_diff(original) <= 1);
        }
    }
}
