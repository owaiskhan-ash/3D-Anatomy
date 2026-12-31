#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

// ---------------------------------------------------------------------------
// Static WASM Linear Memory Buffers (zero heap allocations, ultra-fast)
// ---------------------------------------------------------------------------
const TEX_SIZE: usize = 512;
const TEX_BYTES: usize = TEX_SIZE * TEX_SIZE * 4;

static mut NORMAL_TEX: [u8; TEX_BYTES] = [0; TEX_BYTES];
static mut ROUGH_TEX: [u8; TEX_BYTES] = [0; TEX_BYTES];
static mut OUT_VEC: [f32; 4] = [0.0; 4];

// ---------------------------------------------------------------------------
// Deterministic Hash & Seamless Multi-Octave Value Noise (Tileable)
// ---------------------------------------------------------------------------
#[inline]
fn hash2d(mut x: i32, mut y: i32, seed: u32) -> f32 {
    x = x.wrapping_mul(374761393);
    y = y.wrapping_mul(668265263);
    let mut h = (x ^ y) as u32 ^ seed;
    h = (h ^ (h >> 13)).wrapping_mul(1274126177);
    h = h ^ (h >> 16);
    (h & 0x00FF_FFFF) as f32 / 16777216.0
}

#[inline]
fn smoothstep(t: f32) -> f32 {
    t * t * (3.0 - 2.0 * t)
}

#[inline]
fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

fn tileable_noise(u: f32, v: f32, period_x: i32, period_y: i32, seed: u32) -> f32 {
    let x = u * (period_x as f32);
    let y = v * (period_y as f32);

    let xi = x as i32;
    let yi = y as i32;
    let xf = smoothstep(x - (xi as f32));
    let yf = smoothstep(y - (yi as f32));

    let x0 = ((xi % period_x) + period_x) % period_x;
    let y0 = ((yi % period_y) + period_y) % period_y;
    let x1 = (x0 + 1) % period_x;
    let y1 = (y0 + 1) % period_y;

    let n00 = hash2d(x0, y0, seed);
    let n10 = hash2d(x1, y0, seed);
    let n01 = hash2d(x0, y1, seed);
    let n11 = hash2d(x1, y1, seed);

    let nx0 = lerp(n00, n10, xf);
    let nx1 = lerp(n01, n11, xf);
    lerp(nx0, nx1, yf)
}

/// Evaluates organic cortical bone micro-height at UV in [0, 1):
/// - Anisotropic longitudinal Haversian osteon striations
/// - Fine trabecular / periosteal porosity
/// - Scattered nutrient canal micro-pits
fn cortical_bone_height(u: f32, v: f32) -> f32 {
    // Longitudinal osteon grain (stretched along V axis)
    let osteon_1 = tileable_noise(u, v, 32, 8, 101);
    let osteon_2 = tileable_noise(u, v, 64, 16, 202);
    // Fine periosteal micro-roughness
    let grain = tileable_noise(u, v, 48, 48, 303);
    // Macro organic surface undulation
    let macro_n = tileable_noise(u, v, 8, 8, 404);
    // Nutrient foramina micro-pitting (sharp dips where noise > 0.86)
    let pores_raw = tileable_noise(u, v, 40, 40, 505);
    let pit = if pores_raw > 0.84 {
        (pores_raw - 0.84) * 3.8
    } else {
        0.0
    };

    let h = macro_n * 0.34 + osteon_1 * 0.30 + osteon_2 * 0.20 + grain * 0.16 - pit * 0.35;
    if h < 0.0 {
        0.0
    } else if h > 1.0 {
        1.0
    } else {
        h
    }
}

#[inline]
fn fast_inv_sqrt(x: f32) -> f32 {
    if x <= 0.0 {
        return 1.0;
    }
    let mut y = f32::from_bits(0x5f37_59df - (x.to_bits() >> 1));
    // Two Newton-Raphson iterations for high precision
    y = y * (1.5 - 0.5 * x * y * y);
    y = y * (1.5 - 0.5 * x * y * y);
    y
}

// ---------------------------------------------------------------------------
// Exported WASM API
// ---------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn total_adult_bones() -> u32 {
    206
}

#[no_mangle]
pub extern "C" fn axial_bone_count() -> u32 {
    80
}

#[no_mangle]
pub extern "C" fn appendicular_bone_count() -> u32 {
    126
}

#[no_mangle]
pub extern "C" fn tex_size() -> u32 {
    TEX_SIZE as u32
}

/// Generates a seamless 256x256 tangent-space RGBA normal map for cortical bone.
/// Returns a pointer to the RGBA byte buffer in WASM linear memory.
#[no_mangle]
pub extern "C" fn generate_bone_normal_map(strength: f32) -> *const u8 {
    let inv = 1.0 / (TEX_SIZE as f32);
    let bump = if strength <= 0.0 { 2.2 } else { strength };

    unsafe {
        for y in 0..TEX_SIZE {
            let v = (y as f32) * inv;
            let vm = (((y + TEX_SIZE - 1) % TEX_SIZE) as f32) * inv;
            let vp = (((y + 1) % TEX_SIZE) as f32) * inv;

            for x in 0..TEX_SIZE {
                let u = (x as f32) * inv;
                let um = (((x + TEX_SIZE - 1) % TEX_SIZE) as f32) * inv;
                let up = (((x + 1) % TEX_SIZE) as f32) * inv;

                let hl = cortical_bone_height(um, v);
                let hr = cortical_bone_height(up, v);
                let hd = cortical_bone_height(u, vm);
                let hu = cortical_bone_height(u, vp);

                let dx = (hl - hr) * bump;
                let dy = (hd - hu) * bump;
                let dz = 1.0f32;

                let inv_len = fast_inv_sqrt(dx * dx + dy * dy + dz * dz);
                let nx = dx * inv_len;
                let ny = dy * inv_len;
                let nz = dz * inv_len;

                let idx = (y * TEX_SIZE + x) * 4;
                NORMAL_TEX[idx] = ((nx * 0.5 + 0.5) * 255.0) as u8;
                NORMAL_TEX[idx + 1] = ((ny * 0.5 + 0.5) * 255.0) as u8;
                NORMAL_TEX[idx + 2] = ((nz * 0.5 + 0.5) * 255.0) as u8;
                NORMAL_TEX[idx + 3] = 255;
            }
        }
        NORMAL_TEX.as_ptr()
    }
}

/// Generates a seamless 256x256 RGBA roughness/periosteal detail map for cortical bone.
/// Green channel encodes PBR roughness (~0.42 to 0.78), RGB carries subtle organic variation.
#[no_mangle]
pub extern "C" fn generate_bone_roughness_map() -> *const u8 {
    let inv = 1.0 / (TEX_SIZE as f32);
    unsafe {
        for y in 0..TEX_SIZE {
            let v = (y as f32) * inv;
            for x in 0..TEX_SIZE {
                let u = (x as f32) * inv;
                let h = cortical_bone_height(u, v);
                // Smoother on raised cortical ridges, rougher inside trabecular pores
                let rough = 0.74 - h * 0.30;
                let r_u8 = (rough * 255.0) as u8;
                let idx = (y * TEX_SIZE + x) * 4;
                ROUGH_TEX[idx] = r_u8;
                ROUGH_TEX[idx + 1] = r_u8;
                ROUGH_TEX[idx + 2] = r_u8;
                ROUGH_TEX[idx + 3] = 255;
            }
        }
        ROUGH_TEX.as_ptr()
    }
}

/// Computes anatomically coherent exploded-view displacement (dx, dy, dz) in meters.
/// region_id:
///   0 = Cranium, 1 = Facial, 2 = Ossicles, 3 = Hyoid, 4 = Spine,
///   5 = Thorax, 6 = Pectoral, 7 = Upper Limb, 8 = Pelvis, 9 = Lower Limb,
///   10 = Cartilage, 11 = Teeth, 12 = Muscles
/// side: -1 = Right (-X in anatomical +Z facing), 0 = Midline, +1 = Left (+X)
#[no_mangle]
pub extern "C" fn compute_explode_offset(
    region_id: u32,
    side: i32,
    cx: f32,
    cy: f32,
    cz: f32,
    factor: f32,
) {
    let f = if factor < 0.0 {
        0.0
    } else if factor > 1.0 {
        1.0
    } else {
        factor
    };
    let s = side as f32;

    // Body center reference (meters, soles at y = 0, height ~1.75m)
    let rx = cx;
    let ry = cy - 0.95;
    let rz = cz;

    let (dx, dy, dz) = match region_id {
        // Cranium: lift superiorly and slightly radially
        0 => (rx * 1.4, 0.24 + (cy - 1.58) * 1.6, rz * 1.4),
        // Facial: project anteriorly and slightly superiorly
        1 => (rx * 1.6, 0.16 + (cy - 1.55) * 1.1, 0.16 + rz * 1.3),
        // Auditory Ossicles: pull laterally out of temporal cavities for inspection
        2 => (s * 0.22, 0.20, 0.03),
        // Hyoid: pull anteriorly out from neck
        3 => (0.0, 0.10, 0.16),
        // Spine: subtle posterior pull + vertical decompression
        4 => (0.0, ry * 0.35, -0.14),
        // Thorax (Ribs & Sternum): radiate outward from thoracic axis
        5 => {
            let sternum_push = if side == 0 { 0.22 } else { 0.08 };
            (rx * 1.35 + s * 0.06, (cy - 1.25) * 0.45, rz * 1.1 + sternum_push)
        }
        // Pectoral girdle (Clavicle & Scapula): push laterally & slightly up
        6 => (s * 0.24 + rx * 0.5, 0.12, rz * 0.9),
        // Upper limbs: abduct laterally and fan hands distally
        7 => (s * 0.34 + rx * 0.55, (cy - 1.15) * 0.25, rz * 0.6),
        // Pelvis: slight lateral separation
        8 => (s * 0.18 + rx * 0.4, -0.06, rz * 0.5),
        // Lower limbs: separate laterally and inferiorly
        9 => (s * 0.20 + rx * 0.45, (cy - 0.85) * 0.32 - 0.08, rz * 0.5),
        // Cartilage: follow thoracic/spinal expansion slightly further forward
        10 => (rx * 1.4, ry * 0.3, rz * 1.25 + 0.12),
        // Teeth: project anteriorly from maxilla/mandible
        11 => (rx * 1.6, 0.14, 0.24),
        // Muscles: peel outward around the skeleton
        _ => (rx * 1.85 + s * 0.15, ry * 0.22, rz * 1.6),
    };

    unsafe {
        OUT_VEC[0] = dx * f;
        OUT_VEC[1] = dy * f;
        OUT_VEC[2] = dz * f;
        OUT_VEC[3] = 1.0;
    }
}

#[no_mangle]
pub extern "C" fn get_out_x() -> f32 {
    unsafe { OUT_VEC[0] }
}

#[no_mangle]
pub extern "C" fn get_out_y() -> f32 {
    unsafe { OUT_VEC[1] }
}

#[no_mangle]
pub extern "C" fn get_out_z() -> f32 {
    unsafe { OUT_VEC[2] }
}

// ---------------------------------------------------------------------------
// Phase 2: Physiological Arterial Pulse Wave Solver (72 BPM with Dicrotic Notch)
// ---------------------------------------------------------------------------
#[inline]
fn fast_exp(x: f32) -> f32 {
    // Accurate Padé/polynomial approximation for x in [-10, 0]
    if x < -10.0 {
        return 0.0;
    }
    let t = 1.0 + x * 0.0625; // (1 + x/16)^16
    let t2 = t * t;
    let t4 = t2 * t2;
    let t8 = t4 * t4;
    t8 * t8
}

/// Computes instantaneous arterial radius scale multiplier (1.0 .. 1.065)
/// from cardiac cycle phase `cycle_t` in [0, 1) and distance from heart in meters.
/// Models systolic upstroke + dicrotic notch propagation at ~6.5 m/s.
#[no_mangle]
pub extern "C" fn arterial_pulse_scale(cycle_t: f32, dist_from_heart: f32) -> f32 {
    // Pulse wave delay (~0.15s per meter)
    let mut t = cycle_t - dist_from_heart * 0.14;
    t = t - (t as i32 as f32);
    if t < 0.0 {
        t += 1.0;
    }
    // Primary systolic peak around t = 0.16
    let ds = (t - 0.16) / 0.075;
    let systolic = fast_exp(-ds * ds);
    // Secondary dicrotic wave around t = 0.38
    let dd = (t - 0.38) / 0.09;
    let dicrotic = 0.34 * fast_exp(-dd * dd);
    // Attenuate slightly in distal extremities
    let atten = 1.0 / (1.0 + dist_from_heart * 0.45);
    1.0 + (systolic + dicrotic) * 0.055 * atten
}

/// Phase 3: Physiological 72 BPM cardiac chamber contraction curve.
/// `cycle_t` in [0.0, 1.0) (one beat = 0.833s). `is_atrium`: 1 = atria (P-wave), 0 = ventricles (QRS).
/// Returns radial/volumetric scale multiplier around 1.0.
#[no_mangle]
pub extern "C" fn cardiac_chamber_scale(cycle_t: f32, is_atrium: i32) -> f32 {
    let mut t = cycle_t - (cycle_t as i32) as f32;
    if t < 0.0 {
        t += 1.0;
    }
    if is_atrium != 0 {
        // Atrial systole peaks right before ventricular systole (t ~ 0.06..0.18)
        let d = (t - 0.08) / 0.06;
        let contract = if d > -2.5 && d < 2.5 {
            1.0 / (1.0 + d * d * 2.2)
        } else {
            0.0
        };
        1.0 - 0.045 * contract
    } else {
        // Ventricular systole (contraction t ~ 0.16..0.42), rapid diastolic filling recovery
        let d_sys = (t - 0.25) / 0.095;
        let sys = if d_sys > -2.5 && d_sys < 2.5 {
            1.0 / (1.0 + d_sys * d_sys * 1.9)
        } else {
            0.0
        };
        // Slight diastolic relaxation expansion around t ~ 0.62
        let d_fill = (t - 0.65) / 0.18;
        let fill = if d_fill > -2.0 && d_fill < 2.0 {
            1.0 / (1.0 + d_fill * d_fill * 1.4)
        } else {
            0.0
        };
        1.0 - 0.055 * sys + 0.018 * fill
    }
}

/// Phase 3: Physiological 14 breaths/min respiratory cycle (period ~ 4.285s).
/// Asymmetric inspiration (40%) + passive elastic recoil expiration (60%).
/// Returns scale multiplier in [0.985, 1.045].
#[no_mangle]
pub extern "C" fn respiratory_lung_scale(time_s: f32) -> f32 {
    let period = 4.285_714_f32;
    let cycles = time_s / period;
    let mut phase = cycles - (cycles as i32) as f32;
    if phase < 0.0 {
        phase += 1.0;
    }
    let level = if phase < 0.40 {
        // Smooth inspiration ramp (0 -> 1)
        let u = phase / 0.40;
        u * u * (3.0 - 2.0 * u)
    } else {
        // Smooth passive elastic recoil (1 -> 0)
        let u = (phase - 0.40) / 0.60;
        let s = u * u * (3.0 - 2.0 * u);
        1.0 - s
    };
    0.985 + 0.055 * level
}
