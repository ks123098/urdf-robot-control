<div align="center">

# URDF Robot Control

**A full-stack web application for 3D visualization, simulation, and hardware control of robotic arms**

[![React](https://img.shields.io/badge/React-19.2-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-r182-000000?logo=three.js&logoColor=white)](https://threejs.org/)
[![Python](https://img.shields.io/badge/Python-3.x-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

---

## Overview

URDF Robot Control is a professional robotics simulation and control platform built around the **KUKA KR210** industrial robot arm. It combines a modern React/TypeScript frontend with Python backends to provide real-time 3D visualization, forward kinematics simulation, trajectory planning, and direct Arduino servo hardware control — all from the browser.

---

## Features

- **3D URDF Visualization** — Real-time rendering of robot models from `.urdf` files using Three.js
- **Joint Control** — Interactive sliders for live forward kinematics with transformation matrix display
- **Pyodide Integration** — Python runs directly in the browser; no server required for basic simulation
- **Simulation Server** — Python/PyBullet backend for accurate physics-based kinematics (WebSocket + HTTP)
- **Hardware Control** — Drive real Arduino servos via pyFirmata through the hardware server
- **Teach Pendant** — Industrial-style robot programming interface for waypoint teaching
- **ROS2 Integration** — Native topic publishing and subscribing via WebSocket bridge
- **Script Editor** — Write and execute Python motion scripts in-browser with Monaco Editor
- **Workspace Analysis** — Reachability map generation and trajectory optimization
- **TF Tree Viewer** — Visual transformation frame hierarchy
- **STEP Model Loader** — Import CAD geometry directly into the scene
- **Video Recording** — Capture simulation sessions as video

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| UI Framework | React 19 + TypeScript |
| 3D Rendering | Three.js, @react-three/fiber, @react-three/drei |
| State Management | Zustand |
| Code Editor | Monaco Editor |
| Build Tool | Vite |
| Browser Python | Pyodide |
| Simulation Backend | Python, PyBullet, urdf-parser-py |
| Hardware Backend | Python, pyFirmata |
| Robot Format | URDF + STL/DAE meshes |

---

## Project Structure

```
urdf-robot-control/
├── src/
│   ├── components/          # React UI components
│   │   ├── URDFViewer.tsx       # 3D robot renderer
│   │   ├── JointPanel.tsx       # Joint angle sliders
│   │   ├── TeachPendant.tsx     # Robot programming UI
│   │   ├── SimulationPanel.tsx  # Simulation controls
│   │   ├── PhysicalRobotPanel.tsx # Hardware servo control
│   │   ├── ROS2Panel.tsx        # ROS2 bridge
│   │   ├── ScriptPanel.tsx      # Python script editor
│   │   ├── WorkspacePanel.tsx   # Workspace analysis
│   │   └── ...
│   ├── store/
│   │   └── urdfStore.ts         # Global state (Zustand)
│   ├── hooks/
│   │   ├── usePyodide.ts        # In-browser Python
│   │   ├── useROS2Connection.ts # ROS2 WebSocket
│   │   └── useVideoRecorder.ts  # Recording
│   └── utils/
│       ├── manualKinematics.ts      # FK calculations
│       ├── workspaceAnalysis.ts     # Reachability
│       └── trajectoryOptimization.ts
├── simulation/
│   ├── simulation_server.py     # HTTP + WebSocket kinematics server
│   ├── forward_kinematics.py    # PyBullet FK core
│   └── requirements.txt
├── hardware/
│   ├── servo_server.py          # Arduino servo HTTP server
│   └── requirements.txt
├── urdf/
│   ├── kr210.urdf               # KUKA KR210 robot definition
│   ├── big_bazu.urdf
│   └── meshes/                  # STL/DAE mesh files
├── kuka_kr210_kinematic.py          # Demo: 6-DOF movements
├── kuka_kr210_pick_and_place.py     # Demo: Pick & place
├── kuka_kr210_circular_motion.py    # Demo: Circular trajectory
└── advanced_animation.py            # Demo: Complex sequences
```

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [Python](https://www.python.org/) 3.8+
- (Optional) Arduino with pyFirmata firmware for hardware control

---

### 1. Frontend

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

### 2. Simulation Server (optional)

Provides accurate PyBullet-based kinematics over HTTP/WebSocket on port **8765**.

```bash
cd simulation
pip install -r requirements.txt
python simulation_server.py
```

**API Endpoints:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/status` | Current simulation state |
| GET | `/api/link-poses` | All link positions/orientations |
| POST | `/api/set-joints` | Set joint angles |
| POST | `/api/start` | Start simulation |
| POST | `/api/pause` | Pause simulation |
| POST | `/api/reset` | Reset to home position |

---

### 3. Hardware Server (optional)

Controls up to 4 Arduino servos via pyFirmata on port **8777**.

```bash
cd hardware
pip install -r requirements.txt
python servo_server.py --com COM4 --pins 7 5 6 9 --http-port 8777
```

Then in the app, go to the **Robot** tab, enter `http://localhost:8777` as the server URL, and click **Connect**.

**Servo Command Format:**

```json
POST /api/set-servos
{
  "angles_deg": [10, 20, 30, 40]
}
```

---

### 4. Demo Scripts

Run standalone PyBullet simulation scripts (requires PyBullet installed):

```bash
pip install pybullet

python kuka_kr210_kinematic.py       # Basic 6-DOF joint demo
python kuka_kr210_pick_and_place.py  # Pick & place sequence
python kuka_kr210_circular_motion.py # Circular trajectory
python advanced_animation.py         # Full animation sequence
```

---

## Build for Production

```bash
npm run build
```

Output is in the `dist/` directory.

---

## Supported Robot Models

| Model | DOF | File |
|-------|-----|------|
| KUKA KR210 | 6 | `urdf/kr210.urdf` |
| Big Bazu | 6 | `urdf/big_bazu.urdf` |

You can load any custom URDF by dragging and dropping the file (+ mesh folder) into the app.

---

## Architecture

```
Browser
  ├── React App (Vite dev server :5173)
  │     ├── Three.js scene (URDF rendering)
  │     ├── Pyodide (Python in-browser FK)
  │     └── WebSocket clients
  │
  ├── Simulation Server (:8765)  ← PyBullet physics
  └── Hardware Server   (:8777)  ← Arduino servos
```

---

## License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">
Made by <a href="https://github.com/ks123098">Eyüp Altuğ Tunç</a>
</div>
