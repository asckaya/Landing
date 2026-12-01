use anyhow::{Context, Result, bail};
use clap::{Args, Parser, Subcommand, ValueEnum};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

const DEFAULT_SYSTEM_CONFIG: &str = "/etc/landing-agent/config.toml";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ValueEnum)]
#[serde(rename_all = "lowercase")]
pub enum BillingMode {
    Both,
    Out,
    In,
}

#[derive(Debug, Clone, Subcommand)]
pub enum Commands {
    /// Run the telemetry daemon (default when no subcommand is specified)
    Run,
    /// Open interactive Ratatui dashboard for local VPS, network, and quota metrics
    #[command(visible_aliases = ["top", "status"])]
    Tui(TuiArgs),
}

#[derive(Debug, Clone, Args)]
pub struct TuiArgs {
    /// Sampling refresh interval in seconds
    #[arg(short, long, default_value_t = 1)]
    pub interval: u64,

    /// Execute and display configured regional HTTP probes
    #[arg(long, default_value_t = false)]
    pub probes: bool,
}

#[derive(Debug, Clone, Parser)]
#[command(name = "landing-agent", version, about = "Landing lightweight VPS telemetry agent")]
pub struct CliArgs {
    #[command(subcommand)]
    pub command: Option<Commands>,

    /// Path to TOML configuration file
    #[arg(short, long, global = true, env = "LANDING_CONFIG")]
    pub config: Option<PathBuf>,

    /// Landing Cloudflare Worker base URL (e.g. https://landing.example.com)
    #[arg(long, env = "LANDING_ENDPOINT")]
    pub endpoint: Option<String>,

    /// Bearer token matching Worker AGENT_TOKEN secret
    #[arg(long, env = "LANDING_TOKEN")]
    pub token: Option<String>,

    /// Unique node identifier (e.g. nrt-01)
    #[arg(long, env = "LANDING_NODE_ID")]
    pub id: Option<String>,

    /// Human-readable node name
    #[arg(long, env = "LANDING_NODE_NAME")]
    pub name: Option<String>,

    /// Reporting interval in seconds
    #[arg(long, env = "LANDING_INTERVAL_SECS")]
    pub interval: Option<u64>,

    /// Traffic quota billing mode (both | out | in)
    #[arg(long, value_enum, env = "LANDING_BILLING_MODE")]
    pub billing_mode: Option<BillingMode>,

    /// Monthly traffic quota limit in GB
    #[arg(long, env = "LANDING_QUOTA_LIMIT_GB")]
    pub quota_limit_gb: Option<f64>,

    /// Monthly traffic reset day (1..=28)
    #[arg(long, env = "LANDING_RESET_DAY")]
    pub reset_day: Option<u8>,

    /// Run a single collection & print JSON payload without sending (useful for local check)
    #[arg(long, default_value_t = false)]
    pub dry_run: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct FileConfig {
    pub endpoint: Option<String>,
    pub token: Option<String>,
    #[serde(default)]
    pub node: NodeSection,
    #[serde(default)]
    pub telemetry: TelemetrySection,
    #[serde(default)]
    pub traffic: TrafficSection,
    #[serde(default)]
    pub probes: Vec<ProbeTarget>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct NodeSection {
    pub id: Option<String>,
    pub iata: Option<String>,
    pub name: Option<String>,
    pub summary: Option<String>,
    pub region_group: Option<String>,
    pub location: Option<String>,
    pub ip: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TelemetrySection {
    #[serde(default = "default_interval")]
    pub interval_secs: u64,
    #[serde(default = "default_state_file")]
    pub state_file: PathBuf,
}

impl Default for TelemetrySection {
    fn default() -> Self {
        Self {
            interval_secs: default_interval(),
            state_file: default_state_file(),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct TrafficSection {
    #[serde(default = "default_billing_mode")]
    pub billing_mode: BillingMode,
    #[serde(default = "default_quota_gb")]
    pub quota_limit_gb: f64,
    #[serde(default = "default_alert_threshold")]
    pub alert_threshold: u8,
    #[serde(default = "default_reset_day")]
    pub reset_day: u8,
    #[serde(default)]
    pub include_nics: Vec<String>,
    #[serde(default = "default_exclude_nics")]
    pub exclude_nics: Vec<String>,
}

impl Default for TrafficSection {
    fn default() -> Self {
        Self {
            billing_mode: default_billing_mode(),
            quota_limit_gb: default_quota_gb(),
            alert_threshold: default_alert_threshold(),
            reset_day: default_reset_day(),
            include_nics: Vec::new(),
            exclude_nics: default_exclude_nics(),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct ProbeTarget {
    pub service_id: String,
    pub url: String,
    #[serde(default = "default_expected_status")]
    pub expected_status: u16,
}

#[derive(Debug, Clone)]
pub struct AgentConfig {
    pub endpoint: String,
    pub token: String,
    pub node_id: String,
    pub iata: String,
    pub node_name: String,
    pub summary: Option<String>,
    pub region_group: String,
    pub location: String,
    pub ip: String,
    pub interval_secs: u64,
    pub state_file: PathBuf,
    pub billing_mode: BillingMode,
    pub quota_limit_gb: f64,
    pub alert_threshold: u8,
    pub reset_day: u8,
    pub include_nics: Vec<String>,
    pub exclude_nics: Vec<String>,
    pub probes: Vec<ProbeTarget>,
    pub dry_run: bool,
}

impl AgentConfig {
    pub fn load(args: &CliArgs) -> Result<Self> {
        let file_cfg = match &args.config {
            Some(path) => load_toml(path)?,
            None => default_file_config(),
        };
        Self::from_parts(args, file_cfg, true)
    }

    pub fn load_for_status(args: &CliArgs) -> Result<(Self, Option<PathBuf>)> {
        let (file_cfg, source) = match &args.config {
            Some(path) => (load_toml(path)?, Some(path.clone())),
            None => {
                let sys_path = Path::new(DEFAULT_SYSTEM_CONFIG);
                if sys_path.is_file()
                    && let Ok(parsed) = load_toml(sys_path)
                {
                    (parsed, Some(sys_path.to_path_buf()))
                } else {
                    (default_file_config(), None)
                }
            }
        };
        Ok((Self::from_parts(args, file_cfg, false)?, source))
    }

    fn from_parts(args: &CliArgs, file_cfg: FileConfig, require_endpoint: bool) -> Result<Self> {
        let endpoint = args
            .endpoint
            .clone()
            .or(file_cfg.endpoint)
            .unwrap_or_else(|| "http://127.0.0.1:5173".to_string());

        let token = args.token.clone().or(file_cfg.token).unwrap_or_default();
        if require_endpoint && !args.dry_run && endpoint.trim().is_empty() {
            bail!("endpoint must be configured via --endpoint, LANDING_ENDPOINT, or config.toml");
        }

        let hostname = sysinfo::System::host_name().unwrap_or_else(|_| "vps-node".to_string());
        let node_id = args
            .id
            .clone()
            .or(file_cfg.node.id)
            .unwrap_or_else(|| hostname.clone());
        let node_name = args
            .name
            .clone()
            .or(file_cfg.node.name)
            .unwrap_or(hostname);
        let iata = file_cfg
            .node
            .iata
            .unwrap_or_else(|| node_id.chars().take(3).collect::<String>().to_uppercase());

        let reset_day = args
            .reset_day
            .unwrap_or(file_cfg.traffic.reset_day)
            .clamp(1, 28);

        Ok(Self {
            endpoint: endpoint.trim_end_matches('/').to_string(),
            token,
            node_id,
            iata,
            node_name,
            summary: file_cfg.node.summary,
            region_group: file_cfg
                .node
                .region_group
                .unwrap_or_else(|| "apac".to_string()),
            location: file_cfg
                .node
                .location
                .unwrap_or_else(|| "Self-Hosted".to_string()),
            ip: file_cfg.node.ip.unwrap_or_default(),
            interval_secs: args
                .interval
                .unwrap_or(file_cfg.telemetry.interval_secs)
                .max(2),
            state_file: file_cfg.telemetry.state_file,
            billing_mode: args
                .billing_mode
                .unwrap_or(file_cfg.traffic.billing_mode),
            quota_limit_gb: args
                .quota_limit_gb
                .unwrap_or(file_cfg.traffic.quota_limit_gb)
                .max(1.0),
            alert_threshold: file_cfg.traffic.alert_threshold.clamp(50, 99),
            reset_day,
            include_nics: file_cfg.traffic.include_nics,
            exclude_nics: file_cfg.traffic.exclude_nics,
            probes: file_cfg.probes,
            dry_run: args.dry_run,
        })
    }
}

fn default_file_config() -> FileConfig {
    FileConfig {
        endpoint: None,
        token: None,
        node: NodeSection::default(),
        telemetry: TelemetrySection::default(),
        traffic: TrafficSection::default(),
        probes: Vec::new(),
    }
}

fn load_toml(path: &Path) -> Result<FileConfig> {
    let raw = fs::read_to_string(path)
        .with_context(|| format!("failed to read config file {}", path.display()))?;
    toml::from_str(&raw).with_context(|| format!("failed to parse TOML in {}", path.display()))
}

const fn default_interval() -> u64 {
    20
}
fn default_state_file() -> PathBuf {
    PathBuf::from("./state.json")
}
const fn default_billing_mode() -> BillingMode {
    BillingMode::Both
}
const fn default_quota_gb() -> f64 {
    2048.0
}
const fn default_alert_threshold() -> u8 {
    85
}
const fn default_reset_day() -> u8 {
    1
}
const fn default_expected_status() -> u16 {
    200
}
fn default_exclude_nics() -> Vec<String> {
    vec![
        "lo".to_string(),
        "docker0".to_string(),
        "veth".to_string(),
        "br-".to_string(),
        "virbr".to_string(),
        "tailscale".to_string(),
        "wg".to_string(),
    ]
}
