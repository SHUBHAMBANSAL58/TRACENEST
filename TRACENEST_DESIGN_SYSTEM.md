# TRACENEST V20 — Nebula Ascendant Design System

## 1. Visual Philosophy
**Dark Futuristic Enterprise Intelligence** paired with high-legibility **Architectural Light Mode**.
Design communicates real product intelligence: crisp structural lines, layered obsidian/titanium surfaces, restrained bioluminescent status edges, tabular numerals, and zero decorative clutter.

---

## 2. Color & Theme Architecture
### 2.1 Dark Themes (Deep Obsidian Palette)
- **Void Base (`--tn-void`)**: `#040711` / `#060A14`
- **Panel Primary (`--tn-surface`)**: `rgba(11, 18, 34, 0.86)`
- **Panel Elevated (`--tn-surface-elevated`)**: `rgba(16, 26, 48, 0.94)`
- **Primary Text (`--tn-text-primary`)**: `#F1F5F9` (WCAG AAA against obsidian)
- **Secondary Text (`--tn-text-secondary`)**: `#94A3B8` (WCAG AA+)
- **Muted Text (`--tn-text-muted`)**: `#64748B` / `#7C8EA6` (ensured >= 4.5:1 on interactive labels)

### 2.2 Light Theme (Architectural Slate)
- **Canvas (`--tn-void`)**: `#F4F7FB`
- **Panel Primary (`--tn-surface`)**: `rgba(255, 255, 255, 0.94)`
- **Panel Elevated (`--tn-surface-elevated`)**: `#FFFFFF`
- **Primary Text (`--tn-text-primary`)**: `#0B1220`
- **Secondary Text (`--tn-text-secondary`)**: `#475569`

### 2.3 Semantic Status Accents
- **Verified / Safe**: Emerald (`#10B981` dark / `#059669` light)
- **Attention / Advisory**: Amber (`#F59E0B` dark / `#D97706` light)
- **Critical / Recall Alert**: Crimson (`#EF4444` dark / `#DC2626` light)
- **System / Intelligence**: Cyan & Cobalt (`#38BDF8`, `#2563EB`)

---

## 3. Surface Material Library (CSS Utility Classes)
Users can switch surface expression in the Environment Studio (`[data-surface-style]`):
1. **Obsidian Glass (`.tn-obsidian-glass`)**: Deep smoked navy glass (`blur(16px)`), 1px crisp inner top highlight, hairline outer border. *Never layered directly over a `<canvas>` WebGL viewport.*
2. **Dark Titanium (`.tn-surface-carbon`)**: Matte anodized slate-metal gradient with low specular glare for extended engineering review.
3. **Frosted Graphite (`.tn-frosted-graphite`)**: Balanced neutral translucent graphite (`rgba(15, 23, 42, 0.78)` dark / `rgba(248, 250, 252, 0.88)` light) with crisp border contrast.
4. **Soft Translucent (`.tn-translucent-panel`)**: Airy elevated card letting subtle ambient nebula/aurora gradients breathe underneath while holding text contrast >= 4.5:1.
5. **Metallic Edge (`.tn-metallic-edge`)**: Subtle directional edge sheen simulating machined aluminum/titanium bezels.
6. **Minimal Elevated (`.tn-surface-minimal`)**: Flat solid matte surface with zero backdrop blur for **Performance** profile or **Focus Silence**.

---

## 4. Eight Ambient Environment Presets
| ID | Label | Aesthetic Character | Grid Default |
| --- | --- | --- | --- |
| `nebula_ascendant` | **NEBULA ASCENDANT** | Deep cosmos FBM clouds + cobalt/cyan/violet ribbons & starfield | Subtle Horizon |
| `aurora` | **AURORA DIMENSION** | Sweeping multi-ribbon atmospheric aurora curtains + fluid parallax | Off |
| `cosmos` | **INFINITE COSMOS** | Deep void + high-depth star constellation & subtle gravitational halos | Off |
| `quantum` | **QUANTUM GRID** | Isometric perspective grid + topographic telemetry waves + optical reticle | On |
| `engineering` | **CYBER ATMOSPHERE** | Precision blueprint horizon + emerald/cobalt coordinate calibration | On |
| `obsidian` | **TITANIUM MINIMAL** | Architectural graphite haze + crisp horizon geometry, low distraction | Subtle |
| `minimal` | **PROFESSIONAL LIGHT** | Clean paper-slate / void with ultra-subtle micro-grid only | Off |
| `focus_silence` | **FOCUS SILENCE** | Zero particle motion, deep calm contrast for long reading & audits | Off |

*(Legacy `'nebula'` values normalize seamlessly to `'nebula_ascendant'`.)*

---

## 5. Typography & Zero-Pill Metadata Discipline
- **UI Sans**: `Inter` / `Plus Jakarta Sans` (`--font-sans`), crisp negative tracking on display numerals (`-0.025em`).
- **Telemetry Mono**: `JetBrains Mono` (`--font-mono`) with `font-variant-numeric: tabular-nums` on all KPIs, serials, dates, counts, and timestamps.
- **Zero-Pill Discipline**: Passive metadata (IDs, timestamps, categories, readouts) render as plain monospace or muted secondary text separated by middots (`·`), reserving pill borders/backgrounds exclusively for interactive filters, tabs, or primary semantic status indicators (`Verified`, `Recall Match`, `Expiring`).

---

## 6. Motion & Performance Profiles
| Profile | Particle Scale | Blur / Shaders | Target FPS | Use Case |
| --- | --- | --- | --- | --- |
| **Performance** (`low_power`) | Minimal (`0–18`) | Solid elevated surfaces, no heavy blur | `0–24 fps` static/calm | Software WebGL, battery, low-end GPU |
| **Balanced** (`balanced`) | Moderate (`28`) | Standard glass, restrained aurora & spotlight | `30 fps` | Everyday desktop & laptop workflows |
| **Cinematic** (`full`) | Rich (`56` scaled by user slider) | Full FBM clouds, scan sweep, interactive ripples | `45–60 fps` | Dedicated GPU & presentation reviews |

All animations honor `prefers-reduced-motion: reduce` and pause cleanly when `document.hidden` is true.
