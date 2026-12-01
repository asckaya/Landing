use anyhow::{Context, Result};
use serde::Serialize;
use sysinfo::{Disks, Networks, System};

#[derive(Debug, Clone, Serialize)]
pub struct NicCounter {
    pub name: String,
    pub rx_bytes: u64,
    pub tx_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DiskEntry {
    pub mount: String,
    pub used_bytes: u64,
    pub total_bytes: u64,
    pub pct: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct HostMetrics {
    pub os: String,
    pub kernel: String,
    pub spec: String,
    pub arch: String,
    pub uptime_sec: u64,
    pub cpu_cores: usize,
    pub cpu_pct: f32,
    pub per_core_cpu: Vec<f32>,
    pub ram_pct: f32,
    pub mem_used_bytes: u64,
    pub mem_total_bytes: u64,
    pub swap_used_bytes: u64,
    pub swap_total_bytes: u64,
    pub disk_pct: f32,
    pub disk_used_bytes: u64,
    pub disk_total_bytes: u64,
    pub disks: Vec<DiskEntry>,
    pub load: [f64; 3],
}

pub struct TelemetryCollector {
    sys: System,
    disks: Disks,
    networks: Networks,
    include_nics: Vec<String>,
    exclude_nics: Vec<String>,
}

impl TelemetryCollector {
    pub fn new(include_nics: Vec<String>, exclude_nics: Vec<String>) -> Result<Self> {
        let mut sys = System::new_all().context("failed to initialize sysinfo System")?;
        sys.refresh_cpu_usage();
        let disks =
            Disks::new_with_refreshed_list().context("failed to initialize sysinfo Disks")?;
        let networks = Networks::new_with_refreshed_list()
            .context("failed to initialize sysinfo Networks")?;

        Ok(Self {
            sys,
            disks,
            networks,
            include_nics,
            exclude_nics,
        })
    }

    /// Reads cumulative RX/TX bytes across filtered physical network interfaces.
    pub fn read_network_totals(&mut self) -> (u64, u64) {
        self.networks.refresh(true);
        let mut total_rx: u64 = 0;
        let mut total_tx: u64 = 0;

        for (iface, data) in &self.networks {
            let iface_name = iface.to_string_lossy();
            if !self.matches_nic(&iface_name) {
                continue;
            }
            total_rx = total_rx.saturating_add(data.total_received());
            total_tx = total_tx.saturating_add(data.total_transmitted());
        }

        (total_rx, total_tx)
    }

    pub fn nic_counters(&self) -> Vec<NicCounter> {
        let mut items: Vec<NicCounter> = self
            .networks
            .iter()
            .filter_map(|(iface, data)| {
                let name = iface.to_string_lossy();
                self.matches_nic(&name).then(|| NicCounter {
                    name: name.into_owned(),
                    rx_bytes: data.total_received(),
                    tx_bytes: data.total_transmitted(),
                })
            })
            .collect();
        items.sort_by(|a, b| {
            let b_tot = b.rx_bytes.saturating_add(b.tx_bytes);
            let a_tot = a.rx_bytes.saturating_add(a.tx_bytes);
            b_tot.cmp(&a_tot).then_with(|| a.name.cmp(&b.name))
        });
        items
    }

    /// Samples current CPU, memory, disk, load average, uptime, and OS specifications.
    pub fn sample_host(&mut self) -> HostMetrics {
        self.sys.refresh_cpu_usage();
        self.sys.refresh_memory();
        self.disks.refresh(true);

        let cpu_pct = clamp_pct(self.sys.global_cpu_usage());
        let per_core_cpu: Vec<f32> = self
            .sys
            .cpus()
            .iter()
            .map(|c| round_1(clamp_pct(c.usage())))
            .collect();
        let mem_total_bytes = self.sys.total_memory();
        let mem_used_bytes = self.sys.used_memory();
        let swap_total_bytes = self.sys.total_swap();
        let swap_used_bytes = self.sys.used_swap();
        let ram_pct =
            clamp_pct((mem_used_bytes as f64 / mem_total_bytes.max(1) as f64 * 100.0) as f32);

        let (disk_used_bytes, disk_total_bytes) = self.aggregate_disk_usage();
        let disk_pct = if disk_total_bytes > 0 {
            clamp_pct((disk_used_bytes as f64 / disk_total_bytes as f64 * 100.0) as f32)
        } else {
            0.0
        };
        let disks = self.list_disks();

        let load_avg = System::load_average().unwrap_or(sysinfo::LoadAvg {
            one: 0.0,
            five: 0.0,
            fifteen: 0.0,
        });
        let cpu_cores = per_core_cpu.len().max(1);
        let ram_gb = (mem_total_bytes as f64 / (1024.0 * 1024.0 * 1024.0)).round() as u64;
        let disk_gb = (disk_total_bytes as f64 / (1024.0 * 1024.0 * 1024.0)).round() as u64;

        HostMetrics {
            os: System::long_os_version().unwrap_or_else(|_| "Linux".to_string()),
            kernel: System::kernel_version().unwrap_or_else(|_| "unknown".to_string()),
            spec: format!("{cpu_cores} vCPU · {ram_gb} GB · {disk_gb} GB"),
            arch: std::env::consts::ARCH.to_string(),
            uptime_sec: System::uptime().unwrap_or(0),
            cpu_cores,
            cpu_pct: round_1(cpu_pct),
            per_core_cpu,
            ram_pct: round_1(ram_pct),
            mem_used_bytes,
            mem_total_bytes,
            swap_used_bytes,
            swap_total_bytes,
            disk_pct: round_1(disk_pct),
            disk_used_bytes,
            disk_total_bytes,
            disks,
            load: [
                round_2(load_avg.one),
                round_2(load_avg.five),
                round_2(load_avg.fifteen),
            ],
        }
    }

    fn list_disks(&self) -> Vec<DiskEntry> {
        let mut seen = std::collections::HashSet::new();
        let mut out = Vec::new();
        for disk in &self.disks {
            let total = disk.total_space();
            if total == 0 {
                continue;
            }
            let mount = disk.mount_point().to_string_lossy().into_owned();
            if mount.starts_with("/System/Volumes/") && mount != "/System/Volumes/Data" {
                continue;
            }
            if !seen.insert(mount.clone()) {
                continue;
            }
            let used = total.saturating_sub(disk.available_space());
            let pct = round_1(clamp_pct((used as f64 / total as f64 * 100.0) as f32));
            out.push(DiskEntry {
                mount,
                used_bytes: used,
                total_bytes: total,
                pct,
            });
        }
        out.sort_by(|a, b| {
            (a.mount != "/")
                .cmp(&(b.mount != "/"))
                .then_with(|| b.total_bytes.cmp(&a.total_bytes))
        });
        out.truncate(4);
        out
    }

    fn matches_nic(&self, iface: &str) -> bool {
        if !self.include_nics.is_empty() {
            return self.include_nics.iter().any(|inc| iface == inc);
        }
        !self
            .exclude_nics
            .iter()
            .any(|prefix| iface == prefix || iface.starts_with(prefix))
    }

    fn aggregate_disk_usage(&self) -> (u64, u64) {
        if let Some(root) = self
            .disks
            .iter()
            .find(|d| d.mount_point().to_str() == Some("/"))
        {
            let total = root.total_space();
            let used = total.saturating_sub(root.available_space());
            return (used, total);
        }

        self.disks
            .iter()
            .fold((0_u64, 0_u64), |(used_acc, total_acc), disk| {
                let total = disk.total_space();
                let used = total.saturating_sub(disk.available_space());
                (
                    used_acc.saturating_add(used),
                    total_acc.saturating_add(total),
                )
            })
    }
}

fn clamp_pct(v: f32) -> f32 {
    if v.is_finite() {
        v.clamp(0.0, 100.0)
    } else {
        0.0
    }
}

fn round_1(v: f32) -> f32 {
    (v * 10.0).round() / 10.0
}

fn round_2(v: f64) -> f64 {
    if v.is_finite() {
        (v * 100.0).round() / 100.0
    } else {
        0.0
    }
}
