use crate::collector::{HostMetrics, NicCounter};
use crate::config::BillingMode;
use crate::prober::ProbeReport;
use anyhow::Result;
use chrono::{DateTime, Local};
use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{self, Event, KeyCode, KeyEventKind, KeyModifiers};
use ratatui::layout::{Alignment, Constraint, Direction, Layout, Rect};
use ratatui::style::{Color, Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::{Block, BorderType, Cell, Paragraph, Row, Table, Widget};
use ratatui::{Frame, Terminal};
use std::collections::{HashMap, VecDeque};
use std::time::{Duration, Instant};

const GIB: f64 = 1_073_741_824.0;
const MAX_HISTORY: usize = 240;

const BG_CANVAS: Color = Color::Rgb(11, 13, 17);
const BG_PANEL: Color = Color::Rgb(16, 19, 25);
const BG_CHIP: Color = Color::Rgb(28, 33, 45);
const BORDER_DIM: Color = Color::Rgb(48, 56, 72);
const TRACK_EMPTY: Color = Color::Rgb(40, 47, 62);

const INK_BRIGHT: Color = Color::Rgb(236, 240, 248);
const INK_NORMAL: Color = Color::Rgb(186, 195, 212);
const INK_MUTED: Color = Color::Rgb(118, 128, 148);

const ACCENT_COBALT: Color = Color::Rgb(82, 133, 246);
const ACCENT_CYAN: Color = Color::Rgb(56, 189, 248);
const ACCENT_JADE: Color = Color::Rgb(36, 183, 132);
const ACCENT_VIOLET: Color = Color::Rgb(156, 118, 250);
const ACCENT_AMBER: Color = Color::Rgb(238, 170, 66);
const ACCENT_CARMINE: Color = Color::Rgb(240, 92, 108);

const BRAILLE_LEFT: [u8; 4] = [0x01, 0x02, 0x04, 0x40];
const BRAILLE_RIGHT: [u8; 4] = [0x08, 0x10, 0x20, 0x80];

#[derive(Debug, Clone)]
pub struct TuiSample {
    pub sampled_at: DateTime<Local>,
    pub node_name: String,
    pub iata: String,
    pub config_source: Option<String>,
    pub host: HostMetrics,
    pub rx_mbps: f64,
    pub tx_mbps: f64,
    pub nics: Vec<NicCounter>,
    pub rx_used_bytes: u64,
    pub tx_used_bytes: u64,
    pub quota_limit_gb: f64,
    pub alert_threshold: u8,
    pub reset_day: u8,
    pub cycle_key: String,
    pub probes: Vec<ProbeReport>,
}

struct NicRowData {
    name: String,
    rx_mbps: f64,
    tx_mbps: f64,
    rx_total: u64,
    tx_total: u64,
}

pub struct TuiState {
    pub billing_mode: BillingMode,
    pub paused: bool,
    pub interval_secs: u64,
    pub latest: TuiSample,
    cpu_hist: VecDeque<f64>,
    rx_hist: VecDeque<f64>,
    tx_hist: VecDeque<f64>,
    prev_nics: HashMap<String, (u64, u64)>,
    nic_rows: Vec<NicRowData>,
    last_sample_at: Instant,
}

impl TuiState {
    pub fn new(billing_mode: BillingMode, interval_secs: u64, initial: TuiSample) -> Self {
        let mut cpu_hist = VecDeque::with_capacity(MAX_HISTORY);
        let mut rx_hist = VecDeque::with_capacity(MAX_HISTORY);
        let mut tx_hist = VecDeque::with_capacity(MAX_HISTORY);
        cpu_hist.push_back(f64::from(initial.host.cpu_pct));
        rx_hist.push_back(initial.rx_mbps);
        tx_hist.push_back(initial.tx_mbps);

        let prev_nics: HashMap<String, (u64, u64)> = initial
            .nics
            .iter()
            .map(|n| (n.name.clone(), (n.rx_bytes, n.tx_bytes)))
            .collect();
        let nic_rows = initial
            .nics
            .iter()
            .map(|n| NicRowData {
                name: n.name.clone(),
                rx_mbps: 0.0,
                tx_mbps: 0.0,
                rx_total: n.rx_bytes,
                tx_total: n.tx_bytes,
            })
            .collect();

        Self {
            billing_mode,
            paused: false,
            interval_secs: interval_secs.clamp(1, 60),
            latest: initial,
            cpu_hist,
            rx_hist,
            tx_hist,
            prev_nics,
            nic_rows,
            last_sample_at: Instant::now(),
        }
    }

    pub fn push_sample(&mut self, sample: TuiSample) {
        let elapsed = self.last_sample_at.elapsed().as_secs_f64().max(0.2);
        self.last_sample_at = Instant::now();

        push_ring(&mut self.cpu_hist, f64::from(sample.host.cpu_pct));
        push_ring(&mut self.rx_hist, sample.rx_mbps);
        push_ring(&mut self.tx_hist, sample.tx_mbps);

        let mut next_prev = HashMap::with_capacity(sample.nics.len());
        let mut rows = Vec::with_capacity(sample.nics.len());
        for nic in &sample.nics {
            let (rx_rate, tx_rate) = match self.prev_nics.get(&nic.name) {
                Some(&(prev_rx, prev_tx)) => (
                    nic.rx_bytes.saturating_sub(prev_rx) as f64 / elapsed / 1_048_576.0,
                    nic.tx_bytes.saturating_sub(prev_tx) as f64 / elapsed / 1_048_576.0,
                ),
                None => (0.0, 0.0),
            };
            next_prev.insert(nic.name.clone(), (nic.rx_bytes, nic.tx_bytes));
            rows.push(NicRowData {
                name: nic.name.clone(),
                rx_mbps: rx_rate,
                tx_mbps: tx_rate,
                rx_total: nic.rx_bytes,
                tx_total: nic.tx_bytes,
            });
        }
        self.prev_nics = next_prev;
        self.nic_rows = rows;
        self.latest = sample;
    }

    fn cycle_billing_mode(&mut self) {
        self.billing_mode = match self.billing_mode {
            BillingMode::Both => BillingMode::Out,
            BillingMode::Out => BillingMode::In,
            BillingMode::In => BillingMode::Both,
        };
    }
}

fn push_ring(ring: &mut VecDeque<f64>, val: f64) {
    if ring.len() >= MAX_HISTORY {
        ring.pop_front();
    }
    ring.push_back(if val.is_finite() { val.max(0.0) } else { 0.0 });
}

pub async fn run_tui_loop<F>(
    billing_mode: BillingMode,
    interval_secs: u64,
    mut sample_fn: F,
) -> Result<()>
where
    F: AsyncFnMut() -> TuiSample,
{
    let initial = sample_fn().await;
    let mut state = TuiState::new(billing_mode, interval_secs, initial);

    let mut terminal = ratatui::init();
    let result = event_loop(&mut terminal, &mut state, &mut sample_fn).await;
    ratatui::restore();
    result
}

async fn event_loop<B, F>(
    terminal: &mut Terminal<B>,
    state: &mut TuiState,
    sample_fn: &mut F,
) -> Result<()>
where
    B: ratatui::backend::Backend,
    B::Error: std::error::Error + Send + Sync + 'static,
    F: AsyncFnMut() -> TuiSample,
{
    let mut next_tick = Instant::now() + Duration::from_secs(state.interval_secs);

    loop {
        terminal.draw(|frame| draw_ui(frame, state))?;

        let timeout = if state.paused {
            Duration::from_millis(100)
        } else {
            next_tick
                .saturating_duration_since(Instant::now())
                .min(Duration::from_millis(100))
        };

        if event::poll(timeout)?
            && let Event::Key(key) = event::read()?
            && key.kind == KeyEventKind::Press
        {
            match key.code {
                KeyCode::Char('q') | KeyCode::Esc => break,
                KeyCode::Char('c') if key.modifiers.contains(KeyModifiers::CONTROL) => break,
                KeyCode::Char(' ') => {
                    state.paused = !state.paused;
                    if !state.paused {
                        next_tick = Instant::now() + Duration::from_secs(state.interval_secs);
                    }
                }
                KeyCode::Char('m') => state.cycle_billing_mode(),
                KeyCode::Char('r') => {
                    let sample = sample_fn().await;
                    state.push_sample(sample);
                    next_tick = Instant::now() + Duration::from_secs(state.interval_secs);
                }
                KeyCode::Char('+') | KeyCode::Char('=') => {
                    state.interval_secs = (state.interval_secs + 1).min(60);
                    next_tick = Instant::now() + Duration::from_secs(state.interval_secs);
                }
                KeyCode::Char('-') => {
                    state.interval_secs = state.interval_secs.saturating_sub(1).max(1);
                    next_tick = Instant::now() + Duration::from_secs(state.interval_secs);
                }
                _ => {}
            }
        }

        if !state.paused && Instant::now() >= next_tick {
            let sample = sample_fn().await;
            state.push_sample(sample);
            next_tick = Instant::now() + Duration::from_secs(state.interval_secs);
        }
    }

    Ok(())
}

pub fn draw_ui(frame: &mut Frame, state: &TuiState) {
    let full = frame.area();
    frame.render_widget(Block::default().style(Style::default().bg(BG_CANVAS)), full);

    let root = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(1),
            Constraint::Percentage(34),
            Constraint::Percentage(42),
            Constraint::Min(7),
            Constraint::Length(1),
        ])
        .split(full);

    render_top_bar(frame, root[0], state);
    render_cpu_panel(frame, root[1], state);
    render_middle_panels(frame, root[2], state);
    render_bottom_panels(frame, root[3], state);
    render_footer(frame, root[4], state);
}

fn render_top_bar(frame: &mut Frame, area: Rect, state: &TuiState) {
    let s = &state.latest;
    let status = if state.paused {
        Span::styled(
            " ❚❚ PAUSED ",
            Style::default()
                .fg(BG_CANVAS)
                .bg(ACCENT_AMBER)
                .add_modifier(Modifier::BOLD),
        )
    } else {
        Span::styled(
            " ● LIVE ",
            Style::default()
                .fg(BG_CANVAS)
                .bg(ACCENT_JADE)
                .add_modifier(Modifier::BOLD),
        )
    };

    let cfg = s
        .config_source
        .as_deref()
        .and_then(|p| std::path::Path::new(p).file_name().and_then(|f| f.to_str()))
        .unwrap_or("standalone");
    let left = Line::from(vec![
        Span::styled(
            " ◆ LANDING ",
            Style::default()
                .fg(BG_CANVAS)
                .bg(ACCENT_COBALT)
                .add_modifier(Modifier::BOLD),
        ),
        Span::raw(" "),
        Span::styled(
            &s.node_name,
            Style::default()
                .fg(INK_BRIGHT)
                .add_modifier(Modifier::BOLD),
        ),
        Span::raw(" "),
        Span::styled(
            format!(" {} ", s.iata),
            Style::default()
                .fg(ACCENT_VIOLET)
                .bg(BG_CHIP)
                .add_modifier(Modifier::BOLD),
        ),
        Span::raw(" "),
        status,
        Span::styled(format!("  {cfg}  "), Style::default().fg(INK_MUTED)),
    ]);

    let right_os = format!("{} · {} ", s.host.os, s.host.arch);
    let right_up = format!("up {} ", format_uptime(s.host.uptime_sec));
    let right_clock = format!("{} ", s.sampled_at.format("%H:%M:%S"));
    let right_width = (right_os.chars().count()
        + 2
        + right_up.chars().count()
        + 2
        + right_clock.chars().count()) as u16;

    let right = Line::from(vec![
        Span::styled(right_os, Style::default().fg(INK_MUTED)),
        Span::styled("│ ", Style::default().fg(BORDER_DIM)),
        Span::styled(right_up, Style::default().fg(INK_NORMAL)),
        Span::styled("│ ", Style::default().fg(BORDER_DIM)),
        Span::styled(
            right_clock,
            Style::default()
                .fg(INK_BRIGHT)
                .add_modifier(Modifier::BOLD),
        ),
    ])
    .alignment(Alignment::Right);

    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Min(28), Constraint::Length(right_width)])
        .split(area);
    frame.render_widget(Paragraph::new(left), cols[0]);
    frame.render_widget(Paragraph::new(right), cols[1]);
}

fn render_cpu_panel(frame: &mut Frame, area: Rect, state: &TuiState) {
    let s = &state.latest;
    let cpu_color = heat_color(f64::from(s.host.cpu_pct) / 100.0);

    let title_left = Line::from(vec![
        Span::styled(" ¹", Style::default().fg(ACCENT_COBALT)),
        Span::styled(
            "cpu ",
            Style::default()
                .fg(INK_BRIGHT)
                .add_modifier(Modifier::BOLD),
        ),
        Span::styled("─ ", Style::default().fg(BORDER_DIM)),
        Span::styled(
            format!("{:.1}% ", s.host.cpu_pct),
            Style::default().fg(cpu_color).add_modifier(Modifier::BOLD),
        ),
        Span::styled(
            format!("· {} vCPU ", s.host.cpu_cores),
            Style::default().fg(INK_MUTED),
        ),
    ]);

    let title_right = Line::from(vec![
        Span::styled(" load ", Style::default().fg(INK_MUTED)),
        Span::styled(
            format!(
                "{:.2} {:.2} {:.2} ",
                s.host.load[0], s.host.load[1], s.host.load[2]
            ),
            Style::default().fg(INK_NORMAL),
        ),
        Span::styled("─ ", Style::default().fg(BORDER_DIM)),
        Span::styled(
            format!("kernel {} ", s.host.kernel),
            Style::default().fg(INK_MUTED),
        ),
    ])
    .alignment(Alignment::Right);

    let block = panel_block(title_left, title_right);
    let inner = block.inner(area);
    frame.render_widget(block, area);

    if inner.width < 24 || inner.height < 3 {
        return;
    }

    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([
            Constraint::Length(4),
            Constraint::Percentage(60),
            Constraint::Length(1),
            Constraint::Min(28),
        ])
        .split(inner);

    render_cpu_axis(frame, cols[0]);

    let graph = BrailleGraph {
        data: &state.cpu_hist,
        max_val: 100.0,
        inverted: false,
        low: (36, 183, 132),
        mid: (82, 133, 246),
        high: (240, 92, 108),
    };
    frame.render_widget(graph, cols[1]);

    let div_lines: Vec<Line> = (0..cols[2].height)
        .map(|_| Line::from(Span::styled("│", Style::default().fg(BORDER_DIM))))
        .collect();
    frame.render_widget(Paragraph::new(div_lines), cols[2]);

    render_cpu_cores(frame, cols[3], &s.host);
}

fn render_cpu_axis(frame: &mut Frame, area: Rect) {
    if area.height < 2 {
        return;
    }
    let mid_y = area.height / 2;
    let last_y = area.height - 1;
    let lines: Vec<Line> = (0..area.height)
        .map(|y| {
            let label = if y == 0 {
                "100 "
            } else if y == mid_y {
                " 50 "
            } else if y == last_y {
                "  0 "
            } else {
                "    "
            };
            Line::from(Span::styled(label, Style::default().fg(INK_MUTED)))
        })
        .collect();
    frame.render_widget(Paragraph::new(lines), area);
}

fn render_cpu_cores(frame: &mut Frame, area: Rect, host: &HostMetrics) {
    if area.width < 16 || area.height < 2 {
        return;
    }

    let mut lines: Vec<Line> = Vec::with_capacity(area.height as usize);
    let bar_w = (area.width as usize).saturating_sub(15).clamp(6, 30);
    let mut total_spans = vec![Span::styled(
        " Total ",
        Style::default()
            .fg(INK_BRIGHT)
            .add_modifier(Modifier::BOLD),
    )];
    total_spans.extend(gradient_meter(
        f64::from(host.cpu_pct),
        bar_w,
        (36, 183, 132),
        (238, 170, 66),
        (240, 92, 108),
    ));
    total_spans.push(Span::styled(
        format!(" {:>5.1}%", host.cpu_pct),
        Style::default()
            .fg(heat_color(f64::from(host.cpu_pct) / 100.0))
            .add_modifier(Modifier::BOLD),
    ));
    lines.push(Line::from(total_spans));
    lines.push(Line::from(Span::styled(
        format!(" {}", "─".repeat((area.width as usize).saturating_sub(2))),
        Style::default().fg(BORDER_DIM),
    )));

    let reserved_footer = if area.height >= 8 { 2 } else { 0 };
    let available_rows = (area.height as usize)
        .saturating_sub(2)
        .saturating_sub(reserved_footer)
        .max(1);
    let cores = &host.per_core_cpu;
    let two_col = area.width >= 36 && cores.len() >= 6;

    if two_col {
        let half_w = (area.width as usize).saturating_sub(3) / 2;
        let mini_bar = half_w.saturating_sub(9).clamp(4, 14);
        let row_count = cores.len().div_ceil(2).min(available_rows);
        for r in 0..row_count {
            let mut spans = Vec::new();
            spans.extend(core_cell_spans(r, cores[r], mini_bar));
            let right_idx = r + row_count;
            if right_idx < cores.len() {
                spans.push(Span::raw(" "));
                spans.extend(core_cell_spans(right_idx, cores[right_idx], mini_bar));
            }
            lines.push(Line::from(spans));
        }
    } else {
        let single_bar = (area.width as usize).saturating_sub(13).clamp(6, 28);
        for (idx, &val) in cores.iter().take(available_rows).enumerate() {
            lines.push(Line::from(core_cell_spans(idx, val, single_bar)));
        }
    }

    if lines.len() + 2 <= area.height as usize {
        lines.push(Line::from(Span::styled(
            format!(" {}", "─".repeat((area.width as usize).saturating_sub(2))),
            Style::default().fg(BORDER_DIM),
        )));
        lines.push(Line::from(vec![
            Span::styled(" Spec ", Style::default().fg(INK_MUTED)),
            Span::styled(&host.spec, Style::default().fg(INK_NORMAL)),
        ]));
    }
    if lines.len() < area.height as usize {
        lines.push(Line::from(vec![
            Span::styled(" Load ", Style::default().fg(INK_MUTED)),
            Span::styled(
                format!(
                    "{:.2} (1m)  {:.2} (5m)  {:.2} (15m)",
                    host.load[0], host.load[1], host.load[2]
                ),
                Style::default().fg(INK_NORMAL),
            ),
        ]));
    }

    frame.render_widget(Paragraph::new(lines), area);
}

fn core_cell_spans(idx: usize, pct: f32, bar_w: usize) -> Vec<Span<'static>> {
    let mut spans = vec![Span::styled(
        format!(" C{idx:<2} "),
        Style::default().fg(INK_MUTED),
    )];
    spans.extend(gradient_meter(
        f64::from(pct),
        bar_w,
        (36, 183, 132),
        (238, 170, 66),
        (240, 92, 108),
    ));
    spans.push(Span::styled(
        format!(" {:>3.0}%", pct),
        Style::default().fg(heat_color(f64::from(pct) / 100.0)),
    ));
    spans
}

fn render_middle_panels(frame: &mut Frame, area: Rect, state: &TuiState) {
    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Percentage(43), Constraint::Percentage(57)])
        .split(area);

    render_mem_disks(frame, cols[0], state);
    render_network_panel(frame, cols[1], state);
}

fn render_mem_disks(frame: &mut Frame, area: Rect, state: &TuiState) {
    let host = &state.latest.host;
    let ram_color = heat_color(f64::from(host.ram_pct) / 100.0);

    let title_left = Line::from(vec![
        Span::styled(" ²", Style::default().fg(ACCENT_VIOLET)),
        Span::styled(
            "mem & disks ",
            Style::default()
                .fg(INK_BRIGHT)
                .add_modifier(Modifier::BOLD),
        ),
    ]);
    let title_right = Line::from(vec![
        Span::styled(
            format!(" {:.1}% ", host.ram_pct),
            Style::default().fg(ram_color).add_modifier(Modifier::BOLD),
        ),
        Span::styled(
            format!("of {} ", format_bytes(host.mem_total_bytes)),
            Style::default().fg(INK_MUTED),
        ),
    ])
    .alignment(Alignment::Right);

    let block = panel_block(title_left, title_right);
    let inner = block.inner(area);
    frame.render_widget(block, area);

    if inner.width < 18 || inner.height < 4 {
        return;
    }

    let w = inner.width as usize;
    let bar_w = w.saturating_sub(15).clamp(8, 40);
    let avail_mem = host.mem_total_bytes.saturating_sub(host.mem_used_bytes);

    let mut lines: Vec<Line> = Vec::new();
    lines.push(Line::from(vec![
        Span::styled(
            " RAM   ",
            Style::default()
                .fg(INK_BRIGHT)
                .add_modifier(Modifier::BOLD),
        ),
        Span::styled(
            format!("{} used", format_bytes(host.mem_used_bytes)),
            Style::default().fg(ACCENT_VIOLET),
        ),
        Span::styled("  ·  ", Style::default().fg(BORDER_DIM)),
        Span::styled(
            format!("{} free", format_bytes(avail_mem)),
            Style::default().fg(INK_MUTED),
        ),
    ]));

    let mut ram_bar = vec![Span::raw("       ")];
    ram_bar.extend(gradient_meter(
        f64::from(host.ram_pct),
        bar_w,
        (82, 133, 246),
        (156, 118, 250),
        (240, 92, 108),
    ));
    ram_bar.push(Span::styled(
        format!(" {:>5.1}%", host.ram_pct),
        Style::default().fg(ram_color).add_modifier(Modifier::BOLD),
    ));
    lines.push(Line::from(ram_bar));

    if host.swap_total_bytes > 0 {
        let swap_pct =
            (host.swap_used_bytes as f64 / host.swap_total_bytes as f64 * 100.0).clamp(0.0, 100.0);
        let mut swap_line = vec![Span::styled(" Swap  ", Style::default().fg(INK_MUTED))];
        swap_line.extend(gradient_meter(
            swap_pct,
            bar_w,
            (56, 189, 248),
            (238, 170, 66),
            (240, 92, 108),
        ));
        swap_line.push(Span::styled(
            format!(" {:>5.1}%", swap_pct),
            Style::default().fg(INK_NORMAL),
        ));
        lines.push(Line::from(swap_line));
    } else {
        lines.push(Line::from(vec![
            Span::styled(" Swap  ", Style::default().fg(INK_MUTED)),
            Span::styled("disabled", Style::default().fg(BORDER_DIM)),
        ]));
    }

    let div_len = w.saturating_sub(11).max(4);
    lines.push(Line::from(vec![
        Span::styled(" ─ disks ", Style::default().fg(INK_MUTED)),
        Span::styled("─".repeat(div_len), Style::default().fg(BORDER_DIM)),
    ]));

    for disk in &host.disks {
        if lines.len() + 2 > inner.height as usize {
            break;
        }
        let mount_display = truncate_str(&disk.mount, 20);
        let sizes = format!(
            "{} / {}",
            format_bytes(disk.used_bytes),
            format_bytes(disk.total_bytes)
        );
        let pad = w
            .saturating_sub(2)
            .saturating_sub(mount_display.chars().count())
            .saturating_sub(sizes.chars().count())
            .max(1);
        lines.push(Line::from(vec![
            Span::styled(format!(" {mount_display}"), Style::default().fg(INK_BRIGHT)),
            Span::raw(" ".repeat(pad)),
            Span::styled(sizes, Style::default().fg(INK_MUTED)),
        ]));
        let mut d_bar = vec![Span::raw("       ")];
        d_bar.extend(gradient_meter(
            f64::from(disk.pct),
            bar_w,
            (36, 183, 132),
            (238, 170, 66),
            (240, 92, 108),
        ));
        d_bar.push(Span::styled(
            format!(" {:>5.1}%", disk.pct),
            Style::default().fg(heat_color(f64::from(disk.pct) / 100.0)),
        ));
        lines.push(Line::from(d_bar));
    }

    frame.render_widget(Paragraph::new(lines), inner);
}

fn render_network_panel(frame: &mut Frame, area: Rect, state: &TuiState) {
    let s = &state.latest;
    let primary_nic = state
        .nic_rows
        .first()
        .map(|n| n.name.as_str())
        .unwrap_or("none");

    let title_left = Line::from(vec![
        Span::styled(" ³", Style::default().fg(ACCENT_JADE)),
        Span::styled(
            "net ",
            Style::default()
                .fg(INK_BRIGHT)
                .add_modifier(Modifier::BOLD),
        ),
        Span::styled("─ ", Style::default().fg(BORDER_DIM)),
        Span::styled(
            format!("↓ {:.2} MB/s ", s.rx_mbps),
            Style::default()
                .fg(ACCENT_JADE)
                .add_modifier(Modifier::BOLD),
        ),
        Span::styled("· ", Style::default().fg(BORDER_DIM)),
        Span::styled(
            format!("↑ {:.2} MB/s ", s.tx_mbps),
            Style::default()
                .fg(ACCENT_VIOLET)
                .add_modifier(Modifier::BOLD),
        ),
    ]);
    let title_right = Line::from(vec![Span::styled(
        format!(" {primary_nic} · {} ifaces ", state.nic_rows.len()),
        Style::default().fg(INK_MUTED),
    )])
    .alignment(Alignment::Right);

    let block = panel_block(title_left, title_right);
    let inner = block.inner(area);
    frame.render_widget(block, area);

    if inner.width < 20 || inner.height < 6 {
        return;
    }

    let nic_table_h = (state.nic_rows.len().min(3) + 1) as u16;
    let rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Fill(1),
            Constraint::Length(1),
            Constraint::Fill(1),
            Constraint::Length(nic_table_h),
        ])
        .split(inner);

    let rx_peak = state.rx_hist.iter().copied().fold(1.0_f64, f64::max) * 1.15;
    let tx_peak = state.tx_hist.iter().copied().fold(1.0_f64, f64::max) * 1.15;

    let rx_graph = BrailleGraph {
        data: &state.rx_hist,
        max_val: rx_peak,
        inverted: false,
        low: (18, 128, 96),
        mid: (36, 183, 132),
        high: (56, 220, 188),
    };
    frame.render_widget(rx_graph, rows[0]);

    let rx_lbl = format!(" ↓ RX peak {rx_peak:.1} MB/s ");
    let tx_lbl = format!(" peak {tx_peak:.1} MB/s ↑ TX ");
    let dash_n = (inner.width as usize)
        .saturating_sub(rx_lbl.chars().count())
        .saturating_sub(tx_lbl.chars().count())
        .max(1);
    let mid_label = Line::from(vec![
        Span::styled(rx_lbl, Style::default().fg(ACCENT_JADE)),
        Span::styled("─".repeat(dash_n), Style::default().fg(BORDER_DIM)),
        Span::styled(tx_lbl, Style::default().fg(ACCENT_VIOLET)),
    ]);
    frame.render_widget(Paragraph::new(mid_label), rows[1]);

    let tx_graph = BrailleGraph {
        data: &state.tx_hist,
        max_val: tx_peak,
        inverted: true,
        low: (102, 82, 200),
        mid: (156, 118, 250),
        high: (212, 132, 252),
    };
    frame.render_widget(tx_graph, rows[2]);

    render_nic_compact_table(frame, rows[3], state);
}

fn render_nic_compact_table(frame: &mut Frame, area: Rect, state: &TuiState) {
    let header = Row::new([
        Cell::from(" IFACE"),
        Cell::from(Line::from("↓ RATE").alignment(Alignment::Right)),
        Cell::from(Line::from("↑ RATE").alignment(Alignment::Right)),
        Cell::from(Line::from("TOTAL RX").alignment(Alignment::Right)),
        Cell::from(Line::from("TOTAL TX ").alignment(Alignment::Right)),
    ])
    .style(Style::default().fg(INK_MUTED).add_modifier(Modifier::BOLD));

    let rows: Vec<Row> = state
        .nic_rows
        .iter()
        .take(3)
        .map(|nic| {
            Row::new([
                Cell::from(format!(" {}", nic.name)).style(Style::default().fg(INK_BRIGHT)),
                Cell::from(Line::from(format!("{:.2} MB/s", nic.rx_mbps)).alignment(Alignment::Right))
                    .style(Style::default().fg(ACCENT_JADE)),
                Cell::from(Line::from(format!("{:.2} MB/s", nic.tx_mbps)).alignment(Alignment::Right))
                    .style(Style::default().fg(ACCENT_VIOLET)),
                Cell::from(Line::from(format_bytes(nic.rx_total)).alignment(Alignment::Right))
                    .style(Style::default().fg(INK_NORMAL)),
                Cell::from(
                    Line::from(format!("{} ", format_bytes(nic.tx_total)))
                        .alignment(Alignment::Right),
                )
                .style(Style::default().fg(INK_NORMAL)),
            ])
        })
        .collect();

    let table = Table::new(
        rows,
        [
            Constraint::Fill(1),
            Constraint::Length(12),
            Constraint::Length(12),
            Constraint::Length(12),
            Constraint::Length(12),
        ],
    )
    .header(header);
    frame.render_widget(table, area);
}

fn render_bottom_panels(frame: &mut Frame, area: Rect, state: &TuiState) {
    if state.latest.probes.is_empty() {
        render_quota_panel(frame, area, state);
    } else {
        let cols = Layout::default()
            .direction(Direction::Horizontal)
            .constraints([Constraint::Percentage(60), Constraint::Percentage(40)])
            .split(area);
        render_quota_panel(frame, cols[0], state);
        render_probes_panel(frame, cols[1], state);
    }
}

fn render_quota_panel(frame: &mut Frame, area: Rect, state: &TuiState) {
    let s = &state.latest;
    let billable = billable_bytes(state.billing_mode, s.rx_used_bytes, s.tx_used_bytes);
    let limit_bytes = (s.quota_limit_gb.max(0.01) * GIB) as u64;
    let pct = (billable as f64 / limit_bytes.max(1) as f64 * 100.0).clamp(0.0, 999.9);
    let remaining_bytes = limit_bytes.saturating_sub(billable);

    let (status_tag, status_color) = if pct >= 100.0 {
        ("EXCEEDED", ACCENT_CARMINE)
    } else if pct >= f64::from(s.alert_threshold) {
        ("WARN", ACCENT_AMBER)
    } else {
        ("OK", ACCENT_JADE)
    };

    let title_left = Line::from(vec![
        Span::styled(" ⁴", Style::default().fg(ACCENT_AMBER)),
        Span::styled(
            "quota ",
            Style::default()
                .fg(INK_BRIGHT)
                .add_modifier(Modifier::BOLD),
        ),
        Span::styled("─ ", Style::default().fg(BORDER_DIM)),
        Span::styled(
            format!(
                "{} / {} ({:.1}%) ",
                format_bytes(billable),
                format_bytes(limit_bytes),
                pct
            ),
            Style::default()
                .fg(status_color)
                .add_modifier(Modifier::BOLD),
        ),
    ]);

    let title_right = Line::from(vec![
        Span::styled(
            format!(" day {} · ", s.reset_day),
            Style::default().fg(INK_MUTED),
        ),
        Span::styled(
            format!(" {status_tag} "),
            Style::default()
                .fg(BG_CANVAS)
                .bg(status_color)
                .add_modifier(Modifier::BOLD),
        ),
        Span::raw(" "),
    ])
    .alignment(Alignment::Right);

    let block = panel_block(title_left, title_right);
    let inner = block.inner(area);
    frame.render_widget(block, area);

    if inner.width < 24 || inner.height < 3 {
        return;
    }

    let bar_w = (inner.width as usize).saturating_sub(2).max(16);
    let bar_spans = quota_segmented_bar(
        state.billing_mode,
        s.rx_used_bytes,
        s.tx_used_bytes,
        limit_bytes,
        s.alert_threshold,
        bar_w,
    );

    let mode_chip = |mode: BillingMode, label: &'static str| -> Span<'static> {
        if state.billing_mode == mode {
            Span::styled(
                format!(" {label} "),
                Style::default()
                    .fg(BG_CANVAS)
                    .bg(match mode {
                        BillingMode::Both => ACCENT_COBALT,
                        BillingMode::Out => ACCENT_VIOLET,
                        BillingMode::In => ACCENT_JADE,
                    })
                    .add_modifier(Modifier::BOLD),
            )
        } else {
            Span::styled(
                format!(" {label} "),
                Style::default().fg(INK_MUTED).bg(BG_CHIP),
            )
        }
    };

    let rx_exempt = state.billing_mode == BillingMode::Out;
    let tx_exempt = state.billing_mode == BillingMode::In;

    let lines = vec![
        Line::from(vec![
            Span::styled(" Mode ", Style::default().fg(INK_MUTED)),
            mode_chip(BillingMode::Both, "BOTH RX+TX"),
            Span::raw(" "),
            mode_chip(BillingMode::Out, "OUT TX"),
            Span::raw(" "),
            mode_chip(BillingMode::In, "IN RX"),
            Span::styled(
                format!("  ·  Alert {}% (┃)  ·  {}", s.alert_threshold, s.cycle_key),
                Style::default().fg(INK_MUTED),
            ),
        ]),
        Line::from(Span::raw("")),
        Line::from(
            std::iter::once(Span::raw(" "))
                .chain(bar_spans)
                .collect::<Vec<_>>(),
        ),
        Line::from(vec![
            Span::styled(
                format!(
                    " ↓ RX {}{}",
                    format_bytes(s.rx_used_bytes),
                    if rx_exempt { " (free)" } else { "" }
                ),
                Style::default().fg(if rx_exempt { INK_MUTED } else { ACCENT_COBALT }),
            ),
            Span::styled("  ·  ", Style::default().fg(BORDER_DIM)),
            Span::styled(
                format!(
                    "↑ TX {}{}",
                    format_bytes(s.tx_used_bytes),
                    if tx_exempt { " (free)" } else { "" }
                ),
                Style::default().fg(if tx_exempt { INK_MUTED } else { ACCENT_VIOLET }),
            ),
            Span::styled("  ·  ", Style::default().fg(BORDER_DIM)),
            Span::styled(
                format!("Left {}", format_bytes(remaining_bytes)),
                Style::default().fg(INK_NORMAL),
            ),
        ]),
    ];

    let visible: Vec<Line> = if inner.height <= 3 {
        vec![lines[0].clone(), lines[2].clone(), lines[3].clone()]
    } else {
        lines
    };
    frame.render_widget(Paragraph::new(visible), inner);
}

fn render_probes_panel(frame: &mut Frame, area: Rect, state: &TuiState) {
    let ok_count = state.latest.probes.iter().filter(|p| p.ok).count();
    let total = state.latest.probes.len();

    let title_left = Line::from(vec![
        Span::styled(" ⁵", Style::default().fg(ACCENT_CYAN)),
        Span::styled(
            "probes ",
            Style::default()
                .fg(INK_BRIGHT)
                .add_modifier(Modifier::BOLD),
        ),
    ]);
    let title_right = Line::from(vec![Span::styled(
        format!(" {ok_count}/{total} ok "),
        Style::default().fg(if ok_count == total {
            ACCENT_JADE
        } else {
            ACCENT_AMBER
        }),
    )])
    .alignment(Alignment::Right);

    let block = panel_block(title_left, title_right);
    let inner = block.inner(area);
    frame.render_widget(block, area);

    let header = Row::new([
        Cell::from(" SERVICE"),
        Cell::from(Line::from("CODE").alignment(Alignment::Right)),
        Cell::from(Line::from("RTT").alignment(Alignment::Right)),
        Cell::from(Line::from("REG ").alignment(Alignment::Right)),
    ])
    .style(Style::default().fg(INK_MUTED).add_modifier(Modifier::BOLD));

    let rows: Vec<Row> = state
        .latest
        .probes
        .iter()
        .map(|p| {
            let code_color = if p.ok { ACCENT_JADE } else { ACCENT_CARMINE };
            let rtt_color = if !p.ok {
                ACCENT_CARMINE
            } else if p.latency_ms >= 200 {
                ACCENT_AMBER
            } else {
                INK_NORMAL
            };
            let code = if p.status_code == 0 {
                "ERR".to_string()
            } else {
                p.status_code.to_string()
            };
            Row::new([
                Cell::from(format!(" {}", p.service_id)).style(Style::default().fg(INK_BRIGHT)),
                Cell::from(Line::from(code).alignment(Alignment::Right))
                    .style(Style::default().fg(code_color)),
                Cell::from(Line::from(format!("{} ms", p.latency_ms)).alignment(Alignment::Right))
                    .style(Style::default().fg(rtt_color)),
                Cell::from(Line::from(format!("{} ", p.region)).alignment(Alignment::Right))
                    .style(Style::default().fg(INK_MUTED)),
            ])
        })
        .collect();

    let table = Table::new(
        rows,
        [
            Constraint::Fill(1),
            Constraint::Length(5),
            Constraint::Length(8),
            Constraint::Length(6),
        ],
    )
    .header(header);
    frame.render_widget(table, inner);
}

fn render_footer(frame: &mut Frame, area: Rect, state: &TuiState) {
    let key = |k: &'static str| {
        Span::styled(
            format!(" {k} "),
            Style::default()
                .fg(INK_BRIGHT)
                .bg(BG_CHIP)
                .add_modifier(Modifier::BOLD),
        )
    };
    let desc = |d: &'static str| Span::styled(format!(" {d}  "), Style::default().fg(INK_MUTED));

    let line = Line::from(vec![
        Span::raw(" "),
        key("q/Esc"),
        desc("Quit"),
        key("Space"),
        desc(if state.paused { "Resume" } else { "Pause" }),
        key("m"),
        desc("Billing Mode"),
        key("r"),
        desc("Refresh"),
        key("+/-"),
        Span::styled(
            format!(" Interval ({}s)", state.interval_secs),
            Style::default().fg(INK_MUTED),
        ),
    ]);
    frame.render_widget(Paragraph::new(line), area);
}

fn panel_block<'a>(title_left: Line<'a>, title_right: Line<'a>) -> Block<'a> {
    Block::bordered()
        .title_top(title_left)
        .title_top(title_right)
        .border_type(BorderType::Rounded)
        .border_style(Style::default().fg(BORDER_DIM))
        .style(Style::default().bg(BG_PANEL))
}

struct BrailleGraph<'a> {
    data: &'a VecDeque<f64>,
    max_val: f64,
    inverted: bool,
    low: (u8, u8, u8),
    mid: (u8, u8, u8),
    high: (u8, u8, u8),
}

impl Widget for BrailleGraph<'_> {
    fn render(self, area: Rect, buf: &mut Buffer) {
        if area.width == 0 || area.height == 0 {
            return;
        }
        let max_v = self.max_val.max(0.01);
        let sub_w = area.width as usize * 2;
        let sub_h = area.height as usize * 4;
        let data_len = self.data.len();

        let sample_at = |sx: usize| -> usize {
            let offset_from_right = sub_w.saturating_sub(1).saturating_sub(sx);
            if offset_from_right >= data_len {
                return 0;
            }
            let val = self.data[data_len - 1 - offset_from_right];
            ((val / max_v).clamp(0.0, 1.0) * sub_h as f64).round() as usize
        };

        for cx in 0..area.width as usize {
            let h_left = sample_at(cx * 2);
            let h_right = sample_at(cx * 2 + 1);

            for cy in 0..area.height as usize {
                let mut mask: u8 = 0;
                for dot_row in 0..4_usize {
                    let sy = if self.inverted {
                        cy * 4 + dot_row
                    } else {
                        sub_h.saturating_sub(1).saturating_sub(cy * 4 + dot_row)
                    };
                    if sy < h_left {
                        mask |= BRAILLE_LEFT[dot_row];
                    }
                    if sy < h_right {
                        mask |= BRAILLE_RIGHT[dot_row];
                    }
                }

                if mask != 0 {
                    let ratio = if self.inverted {
                        (cy as f64 + 0.5) / area.height as f64
                    } else {
                        1.0 - (cy as f64 + 0.5) / area.height as f64
                    };
                    let color = lerp_3(self.low, self.mid, self.high, ratio);
                    let ch = char::from_u32(0x2800 + u32::from(mask)).unwrap_or(' ');
                    if let Some(cell) = buf.cell_mut((area.x + cx as u16, area.y + cy as u16)) {
                        cell.set_char(ch).set_fg(color).set_bg(BG_PANEL);
                    }
                }
            }
        }
    }
}

fn gradient_meter(
    pct: f64,
    width: usize,
    low: (u8, u8, u8),
    mid: (u8, u8, u8),
    high: (u8, u8, u8),
) -> Vec<Span<'static>> {
    let clamped = pct.clamp(0.0, 100.0);
    let filled = ((clamped / 100.0) * width as f64).round() as usize;
    let mut spans = Vec::with_capacity(width);
    for i in 0..width {
        if i < filled {
            let t = i as f64 / width.saturating_sub(1).max(1) as f64;
            spans.push(Span::styled("━", Style::default().fg(lerp_3(low, mid, high, t))));
        } else {
            spans.push(Span::styled("─", Style::default().fg(TRACK_EMPTY)));
        }
    }
    spans
}

fn quota_segmented_bar(
    mode: BillingMode,
    rx_bytes: u64,
    tx_bytes: u64,
    limit_bytes: u64,
    alert_threshold: u8,
    width: usize,
) -> Vec<Span<'static>> {
    let limit = limit_bytes.max(1) as f64;
    let billable = billable_bytes(mode, rx_bytes, tx_bytes) as f64;
    let total_pct = (billable / limit * 100.0).clamp(0.0, 100.0);
    let override_color = if total_pct >= 95.0 {
        Some(ACCENT_CARMINE)
    } else if total_pct >= f64::from(alert_threshold) {
        Some(ACCENT_AMBER)
    } else {
        None
    };

    let (rx_cells, tx_cells) = match mode {
        BillingMode::Both => {
            let total_cells = ((total_pct / 100.0) * width as f64).round() as usize;
            let rx_part = if billable > 0.0 {
                ((rx_bytes as f64 / billable) * total_cells as f64).round() as usize
            } else {
                0
            };
            (rx_part.min(total_cells), total_cells.saturating_sub(rx_part))
        }
        BillingMode::Out => (0, ((total_pct / 100.0) * width as f64).round() as usize),
        BillingMode::In => (((total_pct / 100.0) * width as f64).round() as usize, 0),
    };

    let tick_pos =
        ((f64::from(alert_threshold) / 100.0) * width.saturating_sub(1) as f64).round() as usize;
    let rx_color = override_color.unwrap_or(if mode == BillingMode::In {
        ACCENT_JADE
    } else {
        ACCENT_COBALT
    });
    let tx_color = override_color.unwrap_or(ACCENT_VIOLET);

    let mut spans = Vec::with_capacity(width);
    for i in 0..width {
        if i == tick_pos {
            spans.push(Span::styled(
                "┃",
                Style::default()
                    .fg(ACCENT_AMBER)
                    .add_modifier(Modifier::BOLD),
            ));
        } else if i < rx_cells {
            spans.push(Span::styled("█", Style::default().fg(rx_color)));
        } else if i < rx_cells + tx_cells {
            spans.push(Span::styled("█", Style::default().fg(tx_color)));
        } else {
            spans.push(Span::styled("░", Style::default().fg(TRACK_EMPTY)));
        }
    }
    spans
}

fn lerp_3(a: (u8, u8, u8), b: (u8, u8, u8), c: (u8, u8, u8), t: f64) -> Color {
    let t = t.clamp(0.0, 1.0);
    let (from, to, local_t) = if t < 0.5 {
        (a, b, t * 2.0)
    } else {
        (b, c, (t - 0.5) * 2.0)
    };
    let mix = |x: u8, y: u8| -> u8 {
        (f64::from(x) + (f64::from(y) - f64::from(x)) * local_t).round() as u8
    };
    Color::Rgb(mix(from.0, to.0), mix(from.1, to.1), mix(from.2, to.2))
}

fn heat_color(ratio: f64) -> Color {
    if ratio >= 0.88 {
        ACCENT_CARMINE
    } else if ratio >= 0.72 {
        ACCENT_AMBER
    } else if ratio >= 0.45 {
        ACCENT_COBALT
    } else {
        ACCENT_JADE
    }
}

fn truncate_str(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        let mut out: String = s.chars().take(max.saturating_sub(1)).collect();
        out.push('…');
        out
    }
}

pub fn billable_bytes(mode: BillingMode, rx: u64, tx: u64) -> u64 {
    match mode {
        BillingMode::Both => rx.saturating_add(tx),
        BillingMode::Out => tx,
        BillingMode::In => rx,
    }
}

pub fn format_uptime(secs: u64) -> String {
    let days = secs / 86_400;
    let hours = (secs % 86_400) / 3_600;
    let mins = (secs % 3_600) / 60;
    if days > 0 {
        format!("{days}d {hours:02}h")
    } else if hours > 0 {
        format!("{hours}h {mins:02}m")
    } else {
        format!("{mins}m {}s", secs % 60)
    }
}

pub fn format_bytes(bytes: u64) -> String {
    const UNITS: [&str; 5] = ["B", "KiB", "MiB", "GiB", "TiB"];
    let mut val = bytes as f64;
    let mut unit = 0;
    while val >= 1024.0 && unit < UNITS.len() - 1 {
        val /= 1024.0;
        unit += 1;
    }
    if unit == 0 {
        format!("{bytes} B")
    } else {
        format!("{val:.2} {}", UNITS[unit])
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::collector::DiskEntry;
    use ratatui::backend::TestBackend;

    fn rich_state() -> TuiState {
        let base = TuiSample {
            sampled_at: Local::now(),
            node_name: "Tokyo Core 01".to_string(),
            iata: "NRT".to_string(),
            config_source: Some("/etc/landing-agent/config.toml".to_string()),
            host: HostMetrics {
                os: "Ubuntu 24.04.1 LTS".to_string(),
                kernel: "6.8.0-48-generic".to_string(),
                spec: "8 vCPU · 16 GB · 240 GB".to_string(),
                arch: "x86_64".to_string(),
                uptime_sec: 142 * 86_400 + 18 * 3_600,
                cpu_cores: 8,
                cpu_pct: 38.4,
                per_core_cpu: vec![52.0, 28.5, 64.2, 19.0, 44.8, 31.2, 76.5, 14.2],
                ram_pct: 58.4,
                mem_used_bytes: 10_032_000_000,
                mem_total_bytes: 17_179_869_184,
                swap_used_bytes: 536_870_912,
                swap_total_bytes: 4_294_967_296,
                disk_pct: 42.0,
                disk_used_bytes: 108_000_000_000,
                disk_total_bytes: 257_698_037_760,
                disks: vec![
                    DiskEntry {
                        mount: "/".to_string(),
                        used_bytes: 84_000_000_000,
                        total_bytes: 171_798_691_840,
                        pct: 48.9,
                    },
                    DiskEntry {
                        mount: "/var/lib/data".to_string(),
                        used_bytes: 24_000_000_000,
                        total_bytes: 85_899_345_920,
                        pct: 27.9,
                    },
                ],
                load: [0.64, 0.58, 0.49],
            },
            rx_mbps: 18.4,
            tx_mbps: 9.2,
            nics: vec![
                NicCounter {
                    name: "eth0".to_string(),
                    rx_bytes: 1_267_000_000_000,
                    tx_bytes: 1_567_000_000_000,
                },
                NicCounter {
                    name: "eth1".to_string(),
                    rx_bytes: 48_200_000_000,
                    tx_bytes: 21_400_000_000,
                },
            ],
            rx_used_bytes: 1_267_000_000_000,
            tx_used_bytes: 1_567_000_000_000,
            quota_limit_gb: 4096.0,
            alert_threshold: 85,
            reset_day: 1,
            cycle_key: "2026-12@d01".to_string(),
            probes: vec![
                ProbeReport {
                    service_id: "api.landing.app".to_string(),
                    region: "NRT".to_string(),
                    ok: true,
                    status_code: 200,
                    latency_ms: 18,
                },
                ProbeReport {
                    service_id: "hooks.landing.app".to_string(),
                    region: "NRT".to_string(),
                    ok: true,
                    status_code: 200,
                    latency_ms: 242,
                },
                ProbeReport {
                    service_id: "cdn.landing.app".to_string(),
                    region: "NRT".to_string(),
                    ok: true,
                    status_code: 200,
                    latency_ms: 11,
                },
            ],
        };

        let mut state = TuiState::new(BillingMode::Both, 1, base);
        state.cpu_hist.clear();
        state.rx_hist.clear();
        state.tx_hist.clear();
        for i in 0..160 {
            let x = i as f64 * 0.14;
            let cpu = (36.0 + (x * 0.9).sin() * 18.0 + (x * 2.3).cos() * 11.0 + (i % 7) as f64)
                .clamp(8.0, 92.0);
            let rx = (15.0 + (x * 1.1).sin() * 9.0 + (x * 2.7).cos() * 4.5).clamp(1.0, 32.0);
            let tx = (8.5 + (x * 0.8).cos() * 5.0 + (x * 1.9).sin() * 2.5).clamp(0.5, 19.0);
            state.cpu_hist.push_back(cpu);
            state.rx_hist.push_back(rx);
            state.tx_hist.push_back(tx);
        }
        state.nic_rows[0].rx_mbps = 18.42;
        state.nic_rows[0].tx_mbps = 9.18;
        state.nic_rows[1].rx_mbps = 0.84;
        state.nic_rows[1].tx_mbps = 0.31;
        state
    }

    #[test]
    fn billable_bytes_respects_billing_mode() {
        assert_eq!(billable_bytes(BillingMode::Both, 100, 250), 350);
        assert_eq!(billable_bytes(BillingMode::Out, 100, 250), 250);
        assert_eq!(billable_bytes(BillingMode::In, 100, 250), 100);
    }

    #[test]
    fn tui_renders_btop_layout_cleanly() {
        let mut state = rich_state();
        let backend = TestBackend::new(124, 36);
        let mut terminal = Terminal::new(backend).unwrap();

        terminal.draw(|f| draw_ui(f, &state)).unwrap();
        let buf = terminal.backend().buffer();
        let text: String = buf.content().iter().map(|c| c.symbol()).collect();
        assert!(text.contains("LANDING"));
        assert!(text.contains("Tokyo Core 01"));
        assert!(text.contains("quota"));
        assert!(text.contains("BOTH RX+TX"));

        state.cycle_billing_mode();
        terminal.draw(|f| draw_ui(f, &state)).unwrap();
        let out_text: String = terminal
            .backend()
            .buffer()
            .content()
            .iter()
            .map(|c| c.symbol())
            .collect();
        assert!(out_text.contains("(free)"));
    }
}
