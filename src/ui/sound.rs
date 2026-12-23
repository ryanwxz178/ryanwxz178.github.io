//! An optional, output-only synth. The audio thread owns its device. Failure
//! to open the default output never prevents a game or offline tool starting.
use cpal::{
    FromSample, SampleFormat, SizedSample, Stream,
    traits::{DeviceTrait, HostTrait, StreamTrait},
};
use little_workshop::arcade::Tone;
use std::{
    f32::consts::TAU,
    sync::{
        OnceLock,
        mpsc::{self, Receiver, SyncSender},
    },
    time::{Duration, Instant},
};
type Command = Option<Tone>;
static AUDIO: OnceLock<SyncSender<Command>> = OnceLock::new();
pub fn play(note: Tone) {
    let tx = AUDIO.get_or_init(|| {
        let (tx, rx) = mpsc::sync_channel::<Command>(32);
        let _ = std::thread::Builder::new()
            .name("workshop-synth".into())
            .spawn(move || {
                let mut device = None;
                let mut retry = Instant::now();
                while let Ok(event) = rx.recv() {
                    if event.is_some() && device.is_none() && Instant::now() >= retry {
                        device = open();
                        retry = Instant::now() + Duration::from_secs(5);
                    }
                    if let Some((_, out)) = &device {
                        if out.try_send(event).is_err() || event.is_none() {
                            device = None;
                            retry = Instant::now();
                        }
                    }
                }
            });
        tx
    });
    let _ = tx.try_send(Some(note));
}
pub fn silence() {
    if let Some(tx) = AUDIO.get() {
        let _ = tx.try_send(None);
    }
}
fn open() -> Option<(Stream, SyncSender<Command>)> {
    let device = cpal::default_host().default_output_device()?;
    let format = device.default_output_config().ok()?;
    let sample = format.sample_format();
    let cfg = format.config();
    let (tx, rx) = mpsc::sync_channel::<Command>(32);
    let stream = match sample {
        SampleFormat::F32 => connect::<f32>(&device, &cfg, rx),
        SampleFormat::I16 => connect::<i16>(&device, &cfg, rx),
        SampleFormat::U16 => connect::<u16>(&device, &cfg, rx),
        SampleFormat::I32 => connect::<i32>(&device, &cfg, rx),
        SampleFormat::F64 => connect::<f64>(&device, &cfg, rx),
        _ => return None,
    }?;
    stream.play().ok()?;
    Some((stream, tx))
}
struct Voice {
    t: f32,
    f: f32,
    length: f32,
    color: u8,
}
impl Voice {
    fn new(tone: Tone) -> Self {
        Self {
            t: -tone.delay,
            f: 440. * 2f32.powf((tone.note as f32 - 69.) / 12.),
            length: tone.duration.max(0.02),
            color: tone.color,
        }
    }
    fn sample(&mut self, dt: f32) -> f32 {
        self.t += dt;
        if self.t <= 0. || self.t >= self.length {
            return 0.;
        }
        let frac = self.t / self.length;
        let theta = TAU * self.t * self.f;
        let waveform = match self.color {
            1 => theta.sin() + 0.24 * (2.01 * theta).sin() + 0.17 * (theta * 3.).sin(),
            2 => (theta * (1. - frac * 0.32)).sin() * 0.58,
            3 => theta.sin() + 0.36 * (3. * theta).sin() + 0.14 * (theta * 5.).sin(),
            _ => theta.sin() + 0.17 * (theta * 2.).sin(),
        };
        let amp = (self.t * 160.).min(1.) * (1. - frac).powi(2);
        waveform * amp * 0.085
    }
}
fn connect<T: SizedSample + FromSample<f32>>(
    device: &cpal::Device,
    cfg: &cpal::StreamConfig,
    rx: Receiver<Command>,
) -> Option<Stream> {
    let dt = 1. / cfg.sample_rate.0 as f32;
    let chans = cfg.channels as usize;
    let mut voices = Vec::<Voice>::with_capacity(20);
    device
        .build_output_stream(
            cfg,
            move |data: &mut [T], _| {
                while let Ok(event) = rx.try_recv() {
                    match event {
                        Some(note) if voices.len() < 20 => voices.push(Voice::new(note)),
                        None => voices.clear(),
                        _ => {}
                    }
                }
                for chunk in data.chunks_exact_mut(chans) {
                    let wave = voices
                        .iter_mut()
                        .map(|v| v.sample(dt))
                        .sum::<f32>()
                        .clamp(-0.65, 0.65);
                    chunk.fill(T::from_sample(wave));
                }
                voices.retain(|v| v.t < v.length);
            },
            |_| {},
            None,
        )
        .ok()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pitch_delay_decay() {
        let mut voice = Voice::new(Tone {
            note: 69,
            duration: 0.2,
            delay: 0.03,
            color: 0,
        });
        let mut s = vec![];
        for _ in 0..14400 {
            s.push(voice.sample(1. / 48000.));
        }
        assert!(s[..1400].iter().all(|&x| x == 0.));
        let count = s.windows(2).filter(|w| w[0] < 0. && w[1] >= 0.).count();
        assert!((87..=89).contains(&count));
        assert!(s[11200..].iter().all(|&x| x == 0.));
    }
}
