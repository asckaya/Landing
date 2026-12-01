mod client;
mod collector;
mod config;
mod prober;
mod traffic;
mod tui;

use anyhow::Result;
use chrono::{Local, Utc};
use clap::Parser;
use client::{AgentIngestPayload, build_http_client, push_telemetry};
use collector::TelemetryCollector;
use config::{AgentConfig, CliArgs, Commands, TuiArgs};
use prober::run_regional_probes;
use std::time::{Duration, Instant};
use tokio::time;
use tracing::{error, info, warn};
use traffic::TrafficState;
use tui::{TuiSample, run_tui_loop};

struct AgentRuntime {
    cfg: AgentConfig,
    http: reqwest::Client,
    collector: TelemetryCollector,
    traffic: TrafficState,
    last_tick: Instant,
}

impl AgentRuntime {
    fn init(cfg: AgentConfig) -> Result<Self> {
        let http = build_http_client()?;
        let mut collector =
            TelemetryCollector::new(cfg.include_nics.clone(), cfg.exclude_nics.clone())?;
        let (init_rx, init_tx) = collector.read_network_totals();
        let traffic = TrafficState::load_or_init(&cfg.state_file, cfg.reset_day, init_rx, init_tx);

        Ok(Self {
            cfg,
            http,
            collector,
            traffic,
            last_tick: Instant::now(),
        })
    }

    async fn collect_payload(&mut self, persist_state: bool) -> AgentIngestPayload {
        let elapsed_secs = self.last_tick.elapsed().as_secs_f64().max(0.2);
        self.last_tick = Instant::now();

        let host = self.collector.sample_host();
        let (raw_rx, raw_tx) = self.collector.read_network_totals();
        let sample = self.traffic.record_sample(
            Utc::now().date_naive(),
            self.cfg.reset_day,
            raw_rx,
            raw_tx,
        );

        if persist_state && let Err(err) = self.traffic.save_atomic(&self.cfg.state_file) {
            warn!(error = %err, "failed to persist traffic state file");
        }

        let rx_mbps = round_2(sample.rx_delta_bytes as f64 / elapsed_secs / 1_048_576.0);
        let tx_mbps = round_2(sample.tx_delta_bytes as f64 / elapsed_secs / 1_048_576.0);

        let probes = if self.cfg.probes.is_empty() {
            Vec::new()
        } else {
            run_regional_probes(&self.http, &self.cfg.location, &self.cfg.probes).await
        };

        AgentIngestPayload {
            id: self.cfg.node_id.clone(),
            iata: self.cfg.iata.clone(),
            name: self.cfg.node_name.clone(),
            summary: self.cfg.summary.clone(),
            region_group: self.cfg.region_group.clone(),
            location: self.cfg.location.clone(),
            ip: self.cfg.ip.clone(),
            os: host.os,
            kernel: host.kernel,
            spec: host.spec,
            arch: host.arch,
            uptime_sec: host.uptime_sec,
            cpu_pct: host.cpu_pct,
            ram_pct: host.ram_pct,
            disk_pct: host.disk_pct,
            load: host.load,
            rx_mbps,
            tx_mbps,
            billing_mode: self.cfg.billing_mode,
            rx_used_bytes: sample.rx_used_bytes,
            tx_used_bytes: sample.tx_used_bytes,
            quota_limit_gb: self.cfg.quota_limit_gb,
            alert_threshold: self.cfg.alert_threshold,
            reset_day: self.cfg.reset_day,
            cycle_key: self.traffic.cycle_key.clone(),
            probes,
        }
    }

    async fn collect_tui_sample(
        &mut self,
        config_source: Option<&str>,
        include_probes: bool,
    ) -> TuiSample {
        let elapsed_secs = self.last_tick.elapsed().as_secs_f64().max(0.2);
        self.last_tick = Instant::now();

        let host = self.collector.sample_host();
        let (raw_rx, raw_tx) = self.collector.read_network_totals();
        let sample = self.traffic.record_sample(
            Utc::now().date_naive(),
            self.cfg.reset_day,
            raw_rx,
            raw_tx,
        );

        let rx_mbps = round_2(sample.rx_delta_bytes as f64 / elapsed_secs / 1_048_576.0);
        let tx_mbps = round_2(sample.tx_delta_bytes as f64 / elapsed_secs / 1_048_576.0);

        let probes = if include_probes && !self.cfg.probes.is_empty() {
            run_regional_probes(&self.http, &self.cfg.location, &self.cfg.probes).await
        } else {
            Vec::new()
        };

        TuiSample {
            sampled_at: Local::now(),
            node_name: self.cfg.node_name.clone(),
            iata: self.cfg.iata.clone(),
            config_source: config_source.map(str::to_string),
            host,
            rx_mbps,
            tx_mbps,
            nics: self.collector.nic_counters(),
            rx_used_bytes: sample.rx_used_bytes,
            tx_used_bytes: sample.tx_used_bytes,
            quota_limit_gb: self.cfg.quota_limit_gb,
            alert_threshold: self.cfg.alert_threshold,
            reset_day: self.cfg.reset_day,
            cycle_key: self.traffic.cycle_key.clone(),
            probes,
        }
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    let args = CliArgs::parse();

    match args.command.clone() {
        Some(Commands::Tui(tui_args)) => run_tui(&args, &tui_args).await,
        None | Some(Commands::Run) => run_daemon(&args).await,
    }
}

async fn run_tui(args: &CliArgs, tui_args: &TuiArgs) -> Result<()> {
    let (cfg, source_path) = AgentConfig::load_for_status(args)?;
    let source_str = source_path.as_ref().map(|p| p.display().to_string());
    let billing_mode = cfg.billing_mode;
    let mut runtime = AgentRuntime::init(cfg)?;

    time::sleep(Duration::from_millis(250)).await;

    run_tui_loop(billing_mode, tui_args.interval, async || {
        runtime
            .collect_tui_sample(source_str.as_deref(), tui_args.probes)
            .await
    })
    .await
}

async fn run_daemon(args: &CliArgs) -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    let cfg = AgentConfig::load(args)?;
    let mut runtime = AgentRuntime::init(cfg)?;

    if runtime.cfg.dry_run {
        time::sleep(Duration::from_millis(300)).await;
        let payload = runtime.collect_payload(false).await;
        println!("{}", serde_json::to_string_pretty(&payload)?);
        return Ok(());
    }

    info!(
        node_id = %runtime.cfg.node_id,
        endpoint = %runtime.cfg.endpoint,
        billing_mode = ?runtime.cfg.billing_mode,
        reset_day = runtime.cfg.reset_day,
        interval_secs = runtime.cfg.interval_secs,
        "landing-agent started"
    );

    let mut ticker = time::interval(Duration::from_secs(runtime.cfg.interval_secs));
    ticker.set_missed_tick_behavior(time::MissedTickBehavior::Delay);

    loop {
        tokio::select! {
            _ = ticker.tick() => {
                let payload = runtime.collect_payload(true).await;
                if let Err(err) = push_telemetry(
                    &runtime.http,
                    &runtime.cfg.endpoint,
                    &runtime.cfg.token,
                    &payload,
                ).await {
                    warn!(error = %err, "telemetry push cycle failed after retries");
                }
            }
            _ = shutdown_signal() => {
                info!("shutdown signal received, flushing traffic state");
                if let Err(err) = runtime.traffic.save_atomic(&runtime.cfg.state_file) {
                    error!(error = %err, "failed to flush traffic state on exit");
                }
                break;
            }
        }
    }

    Ok(())
}

fn round_2(v: f64) -> f64 {
    if v.is_finite() {
        (v * 100.0).round() / 100.0
    } else {
        0.0
    }
}

async fn shutdown_signal() {
    #[cfg(unix)]
    {
        use tokio::signal::unix::{SignalKind, signal};
        let mut sigterm = signal(SignalKind::terminate()).ok();
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {}
            _ = async {
                if let Some(ref mut s) = sigterm {
                    s.recv().await;
                } else {
                    std::future::pending::<()>().await;
                }
            } => {}
        }
    }

    #[cfg(not(unix))]
    {
        let _ = tokio::signal::ctrl_c().await;
    }
}
