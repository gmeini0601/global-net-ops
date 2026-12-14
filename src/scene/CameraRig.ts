import * as THREE from 'three';
import { DEG2RAD, GLOBE_RADIUS } from '../utils/geo';

export interface CameraRigOptions {
  domElement: HTMLElement;
  camera: THREE.PerspectiveCamera;
  onTap: (clientX: number, clientY: number) => void;
  onZoomChange?: (distance: number) => void;
}

interface PointerRecord {
  id: number;
  x: number;
  y: number;
}

/**
 * Mobile-First Spherical Orbit Camera Rig:
 * - 1-finger drag / left-mouse drag with zoom-adaptive sensitivity & smooth exponential inertia
 * - 2-finger pinch-to-zoom & mouse wheel zoom (global overview -> strait close-up)
 * - Clean Tap-vs-Drag detection (< 8px movement && < 280ms duration)
 * - Smooth flyTo(lat, lon, dist) animation
 */
export class CameraRig {
  private readonly dom: HTMLElement;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly onTap: (x: number, y: number) => void;
  private readonly onZoomChange?: (distance: number) => void;

  public minDistance = 1.24;
  public maxDistance = 3.95;
  public autoRotate = true;
  public autoRotateSpeed = 0.042; // rad/s

  // Spherical angles: theta = longitude-like azimuth, phi = polar angle from +Y
  private targetTheta = 0.16; // Starts centered over Europe / Atlantic / Africa
  private targetPhi = Math.PI * 0.36; // ~25°N latitude view
  private targetDistance = 2.62;

  private curTheta = this.targetTheta;
  private curPhi = this.targetPhi;
  private curDistance = this.targetDistance;

  private velTheta = 0;
  private velPhi = 0;

  private pointers = new Map<number, PointerRecord>();
  private pinchStartDist = 0;
  private pinchStartCamDist = 2.6;

  // Tap detection
  private tapCandidate: {
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    moved: boolean;
  } | null = null;

  private isInteracting = false;
  private lastInteractionTime = 0;
  private lastReportedDistance = -1;

  // FlyTo transition
  private flyTarget: { theta: number; phi: number; distance: number } | null = null;

  constructor(opts: CameraRigOptions) {
    this.dom = opts.domElement;
    this.camera = opts.camera;
    this.onTap = opts.onTap;
    this.onZoomChange = opts.onZoomChange;

    this.applyCamera();
    this.bindEvents();
  }

  public get distance(): number {
    return this.curDistance;
  }

  /** Normalized zoom factor: 0 = fully zoomed out, 1 = fully zoomed in */
  public get zoomFactor(): number {
    return THREE.MathUtils.clamp(
      (this.maxDistance - this.curDistance) / (this.maxDistance - this.minDistance),
      0,
      1
    );
  }

  /** Smoothly fly camera to look at geographic coordinates */
  public flyTo(lat: number, lon: number, distance?: number): void {
    const phi = THREE.MathUtils.clamp((90 - lat) * DEG2RAD, 0.18, Math.PI - 0.18);
    // Match latLonToVec3: x = -r sin(phi) cos(lon+180), z = r sin(phi) sin(lon+180)
    const theta = (lon + 180) * DEG2RAD;

    // Shortest angular path for theta
    let dTheta = ((theta - this.targetTheta + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dTheta < -Math.PI) dTheta += Math.PI * 2;

    this.flyTarget = {
      theta: this.targetTheta + dTheta,
      phi,
      distance: THREE.MathUtils.clamp(distance ?? Math.min(this.curDistance, 1.95), this.minDistance, this.maxDistance),
    };
    this.velTheta = 0;
    this.velPhi = 0;
  }

  public zoomBy(factor: number): void {
    this.flyTarget = null;
    this.targetDistance = THREE.MathUtils.clamp(
      this.targetDistance * factor,
      this.minDistance,
      this.maxDistance
    );
    this.lastInteractionTime = performance.now();
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.flyTarget) {
      const k = 1 - Math.exp(-5.5 * safeDt);
      this.targetTheta = THREE.MathUtils.lerp(this.targetTheta, this.flyTarget.theta, k);
      this.targetPhi = THREE.MathUtils.lerp(this.targetPhi, this.flyTarget.phi, k);
      this.targetDistance = THREE.MathUtils.lerp(this.targetDistance, this.flyTarget.distance, k);

      if (
        Math.abs(this.targetTheta - this.flyTarget.theta) < 0.002 &&
        Math.abs(this.targetPhi - this.flyTarget.phi) < 0.002 &&
        Math.abs(this.targetDistance - this.flyTarget.distance) < 0.004
      ) {
        this.flyTarget = null;
      }
    } else if (!this.isInteracting) {
      // Inertial coasting
      if (Math.abs(this.velTheta) > 1e-5 || Math.abs(this.velPhi) > 1e-5) {
        this.targetTheta += this.velTheta * safeDt;
        this.targetPhi = THREE.MathUtils.clamp(
          this.targetPhi + this.velPhi * safeDt,
          0.16,
          Math.PI - 0.16
        );
        const damping = Math.exp(-6.2 * safeDt);
        this.velTheta *= damping;
        this.velPhi *= damping;
      } else if (this.autoRotate && performance.now() - this.lastInteractionTime > 2600) {
        // Gentle globe spin scaled down when zoomed in
        const speedScale = THREE.MathUtils.clamp((this.curDistance - GLOBE_RADIUS) / 1.8, 0.15, 1.0);
        this.targetTheta -= this.autoRotateSpeed * speedScale * safeDt;
      }
    }

    // Smooth exponential interpolation to current camera state
    const smooth = 1 - Math.exp(-13 * safeDt);
    this.curTheta += (this.targetTheta - this.curTheta) * smooth;
    this.curPhi += (this.targetPhi - this.curPhi) * smooth;
    this.curDistance += (this.targetDistance - this.curDistance) * smooth;

    this.applyCamera();

    if (this.onZoomChange && Math.abs(this.curDistance - this.lastReportedDistance) > 0.003) {
      this.lastReportedDistance = this.curDistance;
      this.onZoomChange(this.curDistance);
    }
  }

  private applyCamera(): void {
    const sinPhi = Math.sin(this.curPhi);
    const x = -this.curDistance * sinPhi * Math.cos(this.curTheta);
    const y = this.curDistance * Math.cos(this.curPhi);
    const z = this.curDistance * sinPhi * Math.sin(this.curTheta);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(0, 0, 0);
  }

  private bindEvents(): void {
    this.dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.dom.addEventListener('wheel', this.onWheel, { passive: false });
    this.dom.addEventListener('contextmenu', this.onContextMenu);
  }

  public dispose(): void {
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.dom.removeEventListener('wheel', this.onWheel);
    this.dom.removeEventListener('contextmenu', this.onContextMenu);
  }

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button === 2) return;
    this.flyTarget = null;
    this.isInteracting = true;
    this.lastInteractionTime = performance.now();
    this.velTheta = 0;
    this.velPhi = 0;

    this.pointers.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY });

    if (this.pointers.size === 1) {
      this.tapCandidate = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: performance.now(),
        moved: false,
      };
    } else if (this.pointers.size === 2) {
      // Pinch started -> cancel tap
      this.tapCandidate = null;
      const [p1, p2] = Array.from(this.pointers.values());
      this.pinchStartDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      this.pinchStartCamDist = this.targetDistance;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;
    this.lastInteractionTime = performance.now();

    if (this.tapCandidate && this.tapCandidate.pointerId === e.pointerId) {
      const totalDist = Math.hypot(
        e.clientX - this.tapCandidate.startX,
        e.clientY - this.tapCandidate.startY
      );
      if (totalDist >= 8) {
        this.tapCandidate.moved = true;
      }
    }

    if (this.pointers.size === 1) {
      // Sensitivity adapts linearly to altitude above globe surface
      const altitude = Math.max(0.22, this.curDistance - GLOBE_RADIUS);
      const scale = 0.0028 * altitude;
      const dTheta = -dx * scale;
      const dPhi = -dy * scale;

      this.targetTheta += dTheta;
      this.targetPhi = THREE.MathUtils.clamp(this.targetPhi + dPhi, 0.16, Math.PI - 0.16);

      // Estimate angular velocity for smooth release inertia
      this.velTheta = THREE.MathUtils.lerp(this.velTheta, dTheta * 38, 0.45);
      this.velPhi = THREE.MathUtils.lerp(this.velPhi, dPhi * 38, 0.45);
    } else if (this.pointers.size === 2) {
      e.preventDefault();
      const [p1, p2] = Array.from(this.pointers.values());
      const curDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (this.pinchStartDist > 10 && curDist > 10) {
        const ratio = this.pinchStartDist / curDist;
        this.targetDistance = THREE.MathUtils.clamp(
          this.pinchStartCamDist * ratio,
          this.minDistance,
          this.maxDistance
        );
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);

    if (this.tapCandidate && this.tapCandidate.pointerId === e.pointerId) {
      const elapsed = performance.now() - this.tapCandidate.startTime;
      const movedDist = Math.hypot(
        e.clientX - this.tapCandidate.startX,
        e.clientY - this.tapCandidate.startY
      );
      if (!this.tapCandidate.moved && movedDist < 8 && elapsed < 280) {
        this.velTheta = 0;
        this.velPhi = 0;
        this.onTap(e.clientX, e.clientY);
      }
      this.tapCandidate = null;
    }

    if (this.pointers.size === 1) {
      // One finger remains after pinch -> reset pinch state
      this.pinchStartDist = 0;
    }

    if (this.pointers.size === 0) {
      this.isInteracting = false;
      this.lastInteractionTime = performance.now();
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.flyTarget = null;
    this.lastInteractionTime = performance.now();
    const delta = THREE.MathUtils.clamp(e.deltaY, -120, 120);
    const zoomFactor = Math.exp(delta * 0.0014);
    this.targetDistance = THREE.MathUtils.clamp(
      this.targetDistance * zoomFactor,
      this.minDistance,
      this.maxDistance
    );
  };
}
