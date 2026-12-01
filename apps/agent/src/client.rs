use crate::config::BillingMode;
use crate::prober::ProbeReport;
use anyhow::{Context, Result, bail};
use backon::{ExponentialBuilder, Retryable};
use reqwest::Client;
use serde::Serialize;
use std::time::Duration;
use tracing::warn;

#[derive(Debug, Serialize)]
pub struct AgentIngestPayload {
    pub id: String,
    pub iata: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    pub region_group: String,
    pub location: String,
    pub ip: String,
    pub os: String,
    pub kernel: String,
    pub spec: String,
    pub arch: String,
    pub uptime_sec: u64,
    pub cpu_pct: f32,
    pub ram_pct: f32,
    pub disk_pct: f32,
    pub load: [f64; 3],
    pub rx_mbps: f64,
    pub tx_mbps: f64,
    pub billing_mode: BillingMode,
    pub rx_used_bytes: u64,
    pub tx_used_bytes: u64,
    pub quota_limit_gb: f64,
    pub alert_threshold: u8,
    pub reset_day: u8,
    pub cycle_key: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub probes: Vec<ProbeReport>,
}

pub fn build_http_client() -> Result<Client> {
    Client::builder()
        .user_agent(concat!("landing-agent/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(5))
        .timeout(Duration::from_secs(10))
        .build()
        .context("failed to build reqwest rustls HTTP client")
}

/// Pushes telemetry to the Cloudflare Worker ingest endpoint with exponential backoff & jitter.
pub async fn push_telemetry(
    client: &Client,
    endpoint: &str,
    token: &str,
    payload: &AgentIngestPayload,
) -> Result<()> {
    let url = format!("{endpoint}/api/agent/ingest");

    let send_once = || async {
        let mut req = client.post(&url).json(payload);
        if !token.is_empty() {
            req = req.bearer_auth(token);
        }

        let res = req
            .send()
            .await
            .with_context(|| format!("failed to send telemetry to {url}"))?;

        if !res.status().is_success() {
            let status = res.status();
            let body = res.text().await.unwrap_or_default();
            bail!("ingest endpoint rejected payload with {status}: {body}");
        }

        Ok(())
    };

    let policy = ExponentialBuilder::default()
        .with_min_delay(Duration::from_millis(300))
        .with_max_delay(Duration::from_secs(3))
        .with_max_times(2)
        .with_jitter();

    send_once
        .retry(policy)
        .notify(|err, dur| {
            warn!(error = %err, retry_in_ms = dur.as_millis(), "retrying telemetry push");
        })
        .await
}
