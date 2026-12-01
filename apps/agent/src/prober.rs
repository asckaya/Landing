use crate::config::ProbeTarget;
use futures_util::future::join_all;
use reqwest::Client;
use serde::Serialize;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize)]
pub struct ProbeReport {
    pub service_id: String,
    pub region: String,
    pub ok: bool,
    pub status_code: u16,
    pub latency_ms: u64,
}

/// Runs all configured regional HTTP/HTTPS probes concurrently from this VPS node.
pub async fn run_regional_probes(
    client: &Client,
    region: &str,
    targets: &[ProbeTarget],
) -> Vec<ProbeReport> {
    let tasks = targets.iter().map(|target| async move {
        let started = Instant::now();
        let outcome = client
            .get(&target.url)
            .timeout(Duration::from_secs(6))
            .send()
            .await;

        let latency_ms = started.elapsed().as_millis().max(1) as u64;
        let (ok, status_code) = match outcome {
            Ok(resp) => {
                let code = resp.status().as_u16();
                let healthy = code == target.expected_status || (200..400).contains(&code);
                (healthy, code)
            }
            Err(_) => (false, 0),
        };

        ProbeReport {
            service_id: target.service_id.clone(),
            region: region.to_string(),
            ok,
            status_code,
            latency_ms,
        }
    });

    join_all(tasks).await
}
