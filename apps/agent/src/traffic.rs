use anyhow::{Context, Result};
use chrono::{Datelike, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::Path;
use tempfile::NamedTempFile;

/// Persisted monthly cycle traffic state that survives VPS reboots and NIC counter resets.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct TrafficState {
    pub cycle_key: String,
    pub rx_used_bytes: u64,
    pub tx_used_bytes: u64,
    pub last_raw_rx: u64,
    pub last_raw_tx: u64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TrafficSample {
    pub rx_delta_bytes: u64,
    pub tx_delta_bytes: u64,
    pub rx_used_bytes: u64,
    pub tx_used_bytes: u64,
}

impl TrafficState {
    pub fn load_or_init(path: &Path, reset_day: u8, raw_rx: u64, raw_tx: u64) -> Self {
        let today = Utc::now().date_naive();
        let expected_cycle = compute_cycle_key(today, reset_day);

        if let Ok(content) = fs::read_to_string(path)
            && let Ok(mut parsed) = serde_json::from_str::<Self>(&content)
        {
            if parsed.cycle_key != expected_cycle {
                parsed.cycle_key = expected_cycle;
                parsed.rx_used_bytes = 0;
                parsed.tx_used_bytes = 0;
                parsed.last_raw_rx = raw_rx;
                parsed.last_raw_tx = raw_tx;
            }
            return parsed;
        }

        Self {
            cycle_key: expected_cycle,
            rx_used_bytes: 0,
            tx_used_bytes: 0,
            last_raw_rx: raw_rx,
            last_raw_tx: raw_tx,
        }
    }

    /// Updates accumulated monthly RX/TX bytes safely across reboots and billing cycle rollovers.
    pub fn record_sample(
        &mut self,
        date: NaiveDate,
        reset_day: u8,
        raw_rx: u64,
        raw_tx: u64,
    ) -> TrafficSample {
        let current_cycle = compute_cycle_key(date, reset_day);
        if self.cycle_key != current_cycle {
            self.cycle_key = current_cycle;
            self.rx_used_bytes = 0;
            self.tx_used_bytes = 0;
            self.last_raw_rx = raw_rx;
            self.last_raw_tx = raw_tx;
            return TrafficSample {
                rx_delta_bytes: 0,
                tx_delta_bytes: 0,
                rx_used_bytes: 0,
                tx_used_bytes: 0,
            };
        }

        // If raw counter dropped below last observation, the host rebooted or NIC reset.
        let rx_delta = if raw_rx >= self.last_raw_rx {
            raw_rx - self.last_raw_rx
        } else {
            raw_rx
        };
        let tx_delta = if raw_tx >= self.last_raw_tx {
            raw_tx - self.last_raw_tx
        } else {
            raw_tx
        };

        self.rx_used_bytes = self.rx_used_bytes.saturating_add(rx_delta);
        self.tx_used_bytes = self.tx_used_bytes.saturating_add(tx_delta);
        self.last_raw_rx = raw_rx;
        self.last_raw_tx = raw_tx;

        TrafficSample {
            rx_delta_bytes: rx_delta,
            tx_delta_bytes: tx_delta,
            rx_used_bytes: self.rx_used_bytes,
            tx_used_bytes: self.tx_used_bytes,
        }
    }

    /// Crash-safe atomic persistence via `tempfile::NamedTempFile::persist`
    /// (automatically removes temp files on drop if write fails).
    pub fn save_atomic(&self, path: &Path) -> Result<()> {
        let dir = path
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));
        fs::create_dir_all(dir)
            .with_context(|| format!("failed to create state dir {}", dir.display()))?;

        let mut tmp = NamedTempFile::new_in(dir)
            .with_context(|| format!("failed to create temp state file in {}", dir.display()))?;
        let json =
            serde_json::to_string_pretty(self).context("failed to serialize traffic state")?;
        tmp.write_all(json.as_bytes())
            .context("failed to write traffic state payload")?;
        tmp.as_file().sync_all().ok();
        tmp.persist(path)
            .map_err(|e| e.error)
            .with_context(|| format!("failed to atomically persist state to {}", path.display()))?;
        Ok(())
    }
}

/// Computes a stable billing cycle identifier (e.g. `2026-11@d12`) for a given date & reset day.
pub fn compute_cycle_key(date: NaiveDate, reset_day: u8) -> String {
    let clamped = reset_day.clamp(1, 28) as u32;
    let (year, month) = if date.day() >= clamped {
        (date.year(), date.month())
    } else if date.month() == 1 {
        (date.year() - 1, 12)
    } else {
        (date.year(), date.month() - 1)
    };
    format!("{year:04}-{month:02}@d{clamped:02}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn record_sample_should_accumulate_normal_deltas() {
        let date = NaiveDate::from_ymd_opt(2026, 12, 5).unwrap();
        let mut state = TrafficState {
            cycle_key: compute_cycle_key(date, 1),
            rx_used_bytes: 1_000,
            tx_used_bytes: 2_000,
            last_raw_rx: 5_000,
            last_raw_tx: 8_000,
        };

        let sample = state.record_sample(date, 1, 6_500, 9_200);
        assert_eq!(sample.rx_delta_bytes, 1_500);
        assert_eq!(sample.tx_delta_bytes, 1_200);
        assert_eq!(state.rx_used_bytes, 2_500);
        assert_eq!(state.tx_used_bytes, 3_200);
    }

    #[test]
    fn record_sample_should_preserve_monthly_totals_after_reboot_counter_drop() {
        let date = NaiveDate::from_ymd_opt(2026, 12, 10).unwrap();
        let mut state = TrafficState {
            cycle_key: compute_cycle_key(date, 1),
            rx_used_bytes: 500_000,
            tx_used_bytes: 900_000,
            last_raw_rx: 500_000,
            last_raw_tx: 900_000,
        };

        // Counter restarted from 0 after reboot and accumulated 12_000 / 24_000 bytes
        let sample = state.record_sample(date, 1, 12_000, 24_000);
        assert_eq!(sample.rx_delta_bytes, 12_000);
        assert_eq!(sample.tx_delta_bytes, 24_000);
        assert_eq!(state.rx_used_bytes, 512_000);
        assert_eq!(state.tx_used_bytes, 924_000);
    }

    #[test]
    fn record_sample_should_reset_counters_on_new_billing_cycle() {
        let prev_date = NaiveDate::from_ymd_opt(2026, 11, 29).unwrap();
        let next_date = NaiveDate::from_ymd_opt(2026, 12, 12).unwrap();
        let mut state = TrafficState {
            cycle_key: compute_cycle_key(prev_date, 12),
            rx_used_bytes: 999_999,
            tx_used_bytes: 888_888,
            last_raw_rx: 999_999,
            last_raw_tx: 888_888,
        };

        let sample = state.record_sample(next_date, 12, 1_050_000, 950_000);
        assert_eq!(state.cycle_key, "2026-12@d12");
        assert_eq!(sample.rx_used_bytes, 0);
        assert_eq!(sample.tx_used_bytes, 0);
    }
}
