import React, { useEffect, useRef } from 'react';
import {
  FarmerKinematicState,
  FarmerSimulationParams,
  evaluateFarmerHoeingState,
} from '../engine/farmerTutorialKinematics';

interface FarmerHoeingStageCanvasProps {
  currentTime: number;
  showRigOverlay: boolean;
  highlightFocus?: 'environment' | 'rig' | 'hoe' | 'keyframes' | 'secondary' | 'camera_audio' | null;
  params: FarmerSimulationParams;
  onStateSample?: (state: FarmerKinematicState) => void;
}

function rotYZ(y: number, z: number, rx: number): { y: number; z: number } {
  const c = Math.cos(rx);
  const s = Math.sin(rx);
  return {
    y: y * c - z * s,
    z: y * s + z * c,
  };
}

export const FarmerHoeingStageCanvas: React.FC<FarmerHoeingStageCanvasProps> = ({
  currentTime,
  showRigOverlay,
  highlightFocus = null,
  params,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const state = evaluateFarmerHoeingState(currentTime, params);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // World-to-canvas projection (+Z goes right, +Y goes up)
      // Frame Y up to ~3.4m so raised hoe (Angkat 1) stays cleanly inside canvas below HUD
      const compact = width < 480;
      const scalePx = Math.min(width / 5.9, height / 4.25);
      const originX = width * 0.41;
      const groundY = height * 0.81;
      const toScreen = (z: number, y: number): { x: number; y: number } => ({
        x: originX + z * scalePx,
        y: groundY - y * scalePx,
      });

      // 1. Sunset Sky Backdrop (sunset_world)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
      skyGrad.addColorStop(0, '#162038');
      skyGrad.addColorStop(0.45, '#47304d');
      skyGrad.addColorStop(0.78, '#b4532a');
      skyGrad.addColorStop(1, '#f59e0b');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, groundY + 4);

      // Warm Setting Sun
      const sunPos = toScreen(1.95, 1.82);
      const sunGlow = ctx.createRadialGradient(
        sunPos.x,
        sunPos.y,
        scalePx * 0.08,
        sunPos.x,
        sunPos.y,
        scalePx * 1.25
      );
      sunGlow.addColorStop(0, 'rgba(254, 243, 199, 0.95)');
      sunGlow.addColorStop(0.3, 'rgba(251, 191, 36, 0.45)');
      sunGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunPos.x, sunPos.y, scalePx * 1.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(sunPos.x, sunPos.y, scalePx * 0.24, 0, Math.PI * 2);
      ctx.fill();

      // Distant Mountain Silhouette
      ctx.fillStyle = '#27293c';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(0, groundY - scalePx * 0.65);
      ctx.lineTo(width * 0.18, groundY - scalePx * 1.25);
      ctx.lineTo(width * 0.36, groundY - scalePx * 0.78);
      ctx.lineTo(width * 0.58, groundY - scalePx * 1.4);
      ctx.lineTo(width * 0.78, groundY - scalePx * 0.85);
      ctx.lineTo(width, groundY - scalePx * 1.1);
      ctx.lineTo(width, groundY);
      ctx.closePath();
      ctx.fill();

      // 2. Background Bamboo Hut (Gubuk Sawah Bambu) on left back
      const hutBase = toScreen(-1.72, 0.04);
      ctx.save();
      ctx.fillStyle = '#6f5228';
      ctx.fillRect(hutBase.x - scalePx * 0.46, hutBase.y - scalePx * 0.85, scalePx * 0.07, scalePx * 0.85);
      ctx.fillRect(hutBase.x + scalePx * 0.38, hutBase.y - scalePx * 0.85, scalePx * 0.07, scalePx * 0.85);
      // Bamboo floor
      ctx.fillStyle = '#9b783e';
      ctx.fillRect(hutBase.x - scalePx * 0.52, hutBase.y - scalePx * 0.42, scalePx * 1.04, scalePx * 0.07);
      // Thatch roof
      ctx.fillStyle = '#5c4422';
      ctx.beginPath();
      ctx.moveTo(hutBase.x - scalePx * 0.68, hutBase.y - scalePx * 0.82);
      ctx.lineTo(hutBase.x, hutBase.y - scalePx * 1.38);
      ctx.lineTo(hutBase.x + scalePx * 0.68, hutBase.y - scalePx * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 3. Rice Stalks Swaying (Rumpun Padi) framing left & right paddy edges
      const drawRiceClump = (zPos: number, baseH: number, color: string) => {
        const p = toScreen(zPos, 0.02);
        ctx.save();
        ctx.translate(p.x, p.y);
        for (let b = -2; b <= 2; b++) {
          ctx.save();
          ctx.rotate(state.riceSwayRad + b * 0.11);
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(2, scalePx * 0.026);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(b * scalePx * 0.04, -baseH * 0.5, b * scalePx * 0.09, -baseH);
          ctx.stroke();
          // Golden-green rice panicle tip
          ctx.fillStyle = '#bef264';
          ctx.beginPath();
          ctx.ellipse(b * scalePx * 0.09, -baseH, scalePx * 0.025, scalePx * 0.055, b * 0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      };
      drawRiceClump(-1.12, scalePx * 0.48, '#65a30d');
      drawRiceClump(-0.84, scalePx * 0.54, '#84cc16');
      drawRiceClump(2.04, scalePx * 0.5, '#65a30d');
      drawRiceClump(2.36, scalePx * 0.56, '#84cc16');

      // 4. Paddy Ground Layers (Hamparan Dasar, Petak Lumpur, Petak Air Irigasi, Pematang)
      const groundGrad = ctx.createLinearGradient(0, groundY - 8, 0, height);
      groundGrad.addColorStop(0, '#5b3a20');
      groundGrad.addColorStop(0.35, '#432b18');
      groundGrad.addColorStop(1, '#26180d');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, groundY, width, height - groundY);

      // Left green paddy terrace & bund (Pematang)
      const bundLeft = toScreen(-0.92, 0.05);
      ctx.fillStyle = '#4d6a2d';
      ctx.beginPath();
      ctx.roundRect(0, bundLeft.y - 4, bundLeft.x, scalePx * 0.14, 4);
      ctx.fill();

      // Right irrigated water paddy (Petak Air Irigasi)
      const waterStart = toScreen(1.82, 0.01);
      const waterGrad = ctx.createLinearGradient(waterStart.x, waterStart.y, width, waterStart.y);
      waterGrad.addColorStop(0, '#2a5f6e');
      waterGrad.addColorStop(0.5, '#3b7b8e');
      waterGrad.addColorStop(1, '#4ea0b5');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(waterStart.x, groundY - 3, width - waterStart.x, height - groundY + 3);

      // Irrigation Bamboo Spout & Water Stream (Pancuran Irigasi Bambu)
      const spoutOrigin = toScreen(2.72, 0.42);
      ctx.save();
      ctx.strokeStyle = '#a17f3d';
      ctx.lineWidth = Math.max(5, scalePx * 0.075);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(spoutOrigin.x + scalePx * 0.45, spoutOrigin.y - scalePx * 0.14);
      ctx.lineTo(spoutOrigin.x, spoutOrigin.y);
      ctx.stroke();

      // Flowing water stream
      ctx.strokeStyle = `rgba(186, 230, 253, ${0.65 + state.waterFlowPulse * 0.3})`;
      ctx.lineWidth = Math.max(3, scalePx * (0.042 + state.waterFlowPulse * 0.012));
      ctx.beginPath();
      ctx.moveTo(spoutOrigin.x, spoutOrigin.y);
      ctx.quadraticCurveTo(
        spoutOrigin.x - scalePx * 0.16,
        spoutOrigin.y + scalePx * 0.08,
        spoutOrigin.x - scalePx * 0.24,
        groundY
      );
      ctx.stroke();
      ctx.restore();

      // Pematang Pembatas antara Lumpur dan Air
      const bundMid = toScreen(1.8, 0.08);
      ctx.fillStyle = '#4a6529';
      ctx.beginPath();
      ctx.roundRect(bundMid.x - scalePx * 0.14, bundMid.y, scalePx * 0.28, scalePx * 0.16, 4);
      ctx.fill();

      // Mud Mound (Gundukan Lumpur Cangkulan) in front of farmer at Z = 1.15m
      const moundPos = toScreen(1.15, 0.02);
      const moundW = scalePx * state.moundScaleX * 0.72;
      const moundH = scalePx * state.moundScaleY * 1.35;
      ctx.fillStyle = '#462b17';
      ctx.beginPath();
      ctx.ellipse(moundPos.x, moundPos.y + 4, moundW, moundH, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Highlight ring if step focus is environment or secondary
      if (highlightFocus === 'environment' || highlightFocus === 'secondary') {
        ctx.save();
        ctx.strokeStyle = highlightFocus === 'secondary' ? 'rgba(56, 189, 248, 0.65)' : 'rgba(245, 158, 11, 0.65)';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(moundPos.x - moundW - 10, moundPos.y - moundH - 12, moundW * 2 + 20, moundH + 22);
        ctx.restore();
      }

      // Impact ring on strike
      if (state.phase === 'hantam') {
        const ringAlpha = Math.max(0.15, 0.7 - Math.abs((state.time % 2.5) - 1.48) * 2.5);
        ctx.strokeStyle = `rgba(251, 191, 36, ${ringAlpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(moundPos.x, moundPos.y + 2, moundW * 1.15, scalePx * 0.06, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 5. Articulated Farmer Rig (matching sampleProjects.ts coordinates)
      const rootZ = 0.0;
      const rootY = 0.04;
      const hipZ = rootZ;
      const hipY = rootY + 0.86;

      // Back Leg & Boot (Kaki Kanan)
      const legBackKnee = toScreen(rootZ - 0.14, rootY + 0.42);
      const legBackHip = toScreen(hipZ - 0.04, hipY);
      const bootBack = toScreen(rootZ - 0.18, rootY + 0.03);

      ctx.lineCap = 'round';
      ctx.strokeStyle = '#172033';
      ctx.lineWidth = scalePx * 0.15;
      ctx.beginPath();
      ctx.moveTo(legBackHip.x, legBackHip.y);
      ctx.lineTo(legBackKnee.x, legBackKnee.y);
      ctx.lineTo(bootBack.x, bootBack.y);
      ctx.stroke();

      ctx.fillStyle = '#291d14';
      ctx.beginPath();
      ctx.roundRect(bootBack.x - scalePx * 0.08, bootBack.y - scalePx * 0.05, scalePx * 0.24, scalePx * 0.1, 4);
      ctx.fill();

      // Front Leg & Boot (Kaki Kiri)
      const legFrontKnee = toScreen(rootZ + 0.16, rootY + 0.42);
      const legFrontHip = toScreen(hipZ + 0.04, hipY);
      const bootFront = toScreen(rootZ + 0.14, rootY + 0.03);

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = scalePx * 0.16;
      ctx.beginPath();
      ctx.moveTo(legFrontHip.x, legFrontHip.y);
      ctx.lineTo(legFrontKnee.x, legFrontKnee.y);
      ctx.lineTo(bootFront.x, bootFront.y);
      ctx.stroke();

      ctx.fillStyle = '#332419';
      ctx.beginPath();
      ctx.roundRect(bootFront.x - scalePx * 0.07, bootFront.y - scalePx * 0.05, scalePx * 0.25, scalePx * 0.1, 4);
      ctx.fill();

      // Torso Pivot -> Shoulder -> Elbow -> Hand -> Hoe
      const torsoPitch = state.torsoRx;
      const shoulderLocal = rotYZ(0.60, 0.02, torsoPitch);
      const shoulderZ = hipZ + shoulderLocal.z;
      const shoulderY = hipY + shoulderLocal.y;

      const neckLocal = rotYZ(0.75, 0.02, torsoPitch);
      const neckZ = hipZ + neckLocal.z;
      const neckY = hipY + neckLocal.y;

      // Left (far) arm drawn behind torso
      const leftArmAng = torsoPitch + state.leftShoulderRx;
      const leftUpperVec = rotYZ(-0.36, 0, leftArmAng);
      const leftElbowZ = shoulderZ + leftUpperVec.z;
      const leftElbowY = shoulderY + leftUpperVec.y;
      const leftForeAng = leftArmAng + state.leftElbowRx;
      const leftForeVec = rotYZ(-0.35, 0, leftForeAng);
      const leftHandZ = leftElbowZ + leftForeVec.z;
      const leftHandY = leftElbowY + leftForeVec.y;

      const pShL = toScreen(shoulderZ, shoulderY);
      const pElbL = toScreen(leftElbowZ, leftElbowY);
      const pHandL = toScreen(leftHandZ, leftHandY);

      ctx.strokeStyle = '#1e40af';
      ctx.lineWidth = scalePx * 0.11;
      ctx.beginPath();
      ctx.moveTo(pShL.x, pShL.y);
      ctx.lineTo(pElbL.x, pElbL.y);
      ctx.stroke();
      ctx.strokeStyle = '#b47747';
      ctx.lineWidth = scalePx * 0.09;
      ctx.beginPath();
      ctx.moveTo(pElbL.x, pElbL.y);
      ctx.lineTo(pHandL.x, pHandL.y);
      ctx.stroke();

      // Torso body (Sarung waist + Blue farmer shirt + Neck towel)
      const pHip = toScreen(hipZ, hipY);
      const pShoulder = toScreen(shoulderZ, shoulderY);
      const pNeck = toScreen(neckZ, neckY);

      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = scalePx * 0.27;
      ctx.beginPath();
      ctx.moveTo(pHip.x, pHip.y);
      ctx.lineTo(pShoulder.x, pShoulder.y);
      ctx.stroke();

      // Sarung sash around waist
      ctx.save();
      ctx.translate(pHip.x, pHip.y);
      ctx.rotate(torsoPitch);
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.roundRect(-scalePx * 0.16, -scalePx * 0.09, scalePx * 0.32, scalePx * 0.14, 4);
      ctx.fill();
      ctx.restore();

      // Neck & Towel
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = scalePx * 0.16;
      ctx.beginPath();
      ctx.moveTo(pShoulder.x, pShoulder.y);
      ctx.lineTo(pNeck.x, pNeck.y);
      ctx.stroke();

      // Head & Woven Bamboo Caping
      const headPitch = torsoPitch + state.headRx;
      const headCenterLocal = rotYZ(0.14, 0, headPitch);
      const headZ = neckZ + headCenterLocal.z;
      const headY = neckY + headCenterLocal.y;
      const pHead = toScreen(headZ, headY);

      ctx.save();
      ctx.translate(pHead.x, pHead.y);
      ctx.rotate(headPitch);
      // Head sphere
      ctx.fillStyle = '#cc8b56';
      ctx.beginPath();
      ctx.arc(0, 0, scalePx * 0.14, 0, Math.PI * 2);
      ctx.fill();
      // Eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(scalePx * 0.09, -scalePx * 0.02, scalePx * 0.02, 0, Math.PI * 2);
      ctx.fill();
      // Caping bamboo cone
      ctx.fillStyle = '#cfa04e';
      ctx.beginPath();
      ctx.moveTo(-scalePx * 0.38, -scalePx * 0.05);
      ctx.lineTo(0, -scalePx * 0.30);
      ctx.lineTo(scalePx * 0.38, -scalePx * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#785022';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Right (near) Arm + Hoe (Cangkul)
      const rightArmAng = torsoPitch + state.shoulderRx;
      const rightUpperVec = rotYZ(-0.36, 0, rightArmAng);
      const rightElbowZ = shoulderZ + rightUpperVec.z;
      const rightElbowY = shoulderY + rightUpperVec.y;

      const rightForeAng = rightArmAng + state.elbowRx;
      const rightForeVec = rotYZ(-0.35, 0, rightForeAng);
      const rightHandZ = rightElbowZ + rightForeVec.z;
      const rightHandY = rightElbowY + rightForeVec.y;

      const pElbR = toScreen(rightElbowZ, rightElbowY);
      const pHandR = toScreen(rightHandZ, rightHandY);

      // Cangkul geometry in world space from handR
      const hoeTotalAngle = state.hoeWorldAngleRad;
      const handleStartVec = rotYZ(0, -0.14, hoeTotalAngle);
      const handleEndVec = rotYZ(0, 1.02, hoeTotalAngle);
      const bladeTipVec = rotYZ(-0.29, 1.04, hoeTotalAngle);

      const pHoeStart = toScreen(rightHandZ + handleStartVec.z, rightHandY + handleStartVec.y);
      const pHoeEnd = toScreen(rightHandZ + handleEndVec.z, rightHandY + handleEndVec.y);
      const pBladeTip = toScreen(rightHandZ + bladeTipVec.z, rightHandY + bladeTipVec.y);

      // Draw Wooden Handle (Gagang Kayu Cangkul)
      ctx.strokeStyle = highlightFocus === 'hoe' ? '#f59e0b' : '#9c6835';
      ctx.lineWidth = Math.max(4, scalePx * 0.048);
      ctx.beginPath();
      ctx.moveTo(pHoeStart.x, pHoeStart.y);
      ctx.lineTo(pHoeEnd.x, pHoeEnd.y);
      ctx.stroke();

      // Draw Iron Collar & Blade (Leher & Mata Besi Cangkul)
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = Math.max(6, scalePx * 0.068);
      ctx.beginPath();
      ctx.moveTo(pHoeEnd.x, pHoeEnd.y);
      ctx.lineTo(pBladeTip.x, pBladeTip.y);
      ctx.stroke();

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(3, scalePx * 0.036);
      ctx.beginPath();
      ctx.moveTo(pHoeEnd.x, pHoeEnd.y);
      ctx.lineTo(pBladeTip.x, pBladeTip.y);
      ctx.stroke();

      // Right Upper & Forearm
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = scalePx * 0.125;
      ctx.beginPath();
      ctx.moveTo(pShoulder.x, pShoulder.y);
      ctx.lineTo(pElbR.x, pElbR.y);
      ctx.stroke();

      ctx.strokeStyle = '#c88753';
      ctx.lineWidth = scalePx * 0.105;
      ctx.beginPath();
      ctx.moveTo(pElbR.x, pElbR.y);
      ctx.lineTo(pHandR.x, pHandR.y);
      ctx.stroke();

      // Right Hand Fist
      ctx.fillStyle = '#c88753';
      ctx.beginPath();
      ctx.arc(pHandR.x, pHandR.y, scalePx * 0.06, 0, Math.PI * 2);
      ctx.fill();

      // 6. Flying Mud Clods (Bongkahan Lumpur Terlempar)
      const drawClod = (clod: { x: number; y: number; rot: number; visible: boolean }, color: string, sizePx: number) => {
        if (!clod.visible) return;
        const p = toScreen(1.15 + clod.x * 0.9, clod.y);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(clod.rot);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(-sizePx, -sizePx * 0.75, sizePx * 2, sizePx * 1.5, 3);
        ctx.fill();
        ctx.restore();
      };
      drawClod(state.clod1, '#3b2414', Math.max(5, scalePx * 0.055));
      drawClod(state.clod2, '#52331d', Math.max(4, scalePx * 0.045));

      // 7. Optional Rig Skeleton & Joint Pivot Overlay
      if (showRigOverlay) {
        const pRoot = toScreen(rootZ, rootY);
        const drawBone = (a: { x: number; y: number }, b: { x: number; y: number }, color: string) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.restore();
        };
        const drawJointNode = (
          p: { x: number; y: number },
          label: string,
          color: string,
          offsetX: number,
          offsetY: number
        ) => {
          ctx.save();
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, compact ? 4.5 : 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0d1016';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.font = compact
            ? '600 10px "JetBrains Mono", monospace'
            : '600 10.5px "JetBrains Mono", monospace';
          const textW = ctx.measureText(label).width;
          const minY = compact ? 50 : 48;
          const maxY = groundY - 8;
          const bx = Math.max(10, Math.min(width - textW - 12, p.x + offsetX));
          const by = Math.max(minY, Math.min(maxY, p.y + offsetY));

          // Leader line from joint dot to clamped tag box
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(bx + (offsetX < 0 ? textW + 4 : -4), by - 3);
          ctx.stroke();

          ctx.fillStyle = 'rgba(13, 16, 22, 0.88)';
          ctx.beginPath();
          ctx.roundRect(bx - 4, by - 11, textW + 8, 15, 3);
          ctx.fill();
          ctx.fillStyle = color;
          ctx.fillText(label, bx, by + 0.5);
          ctx.restore();
        };

        drawBone(pRoot, pHip, '#fbbf24');
        drawBone(pHip, pShoulder, '#fbbf24');
        drawBone(pShoulder, pNeck, '#38bdf8');
        drawBone(pShoulder, pElbR, '#34d399');
        drawBone(pElbR, pHandR, '#34d399');
        drawBone(pHandR, pHoeEnd, '#f472b6');

        drawJointNode(pRoot, 'farmer_root', '#fbbf24', compact ? -86 : -96, -4);
        drawJointNode(
          pHip,
          compact ? 'Pinggang' : `Pinggang (${state.torsoRx.toFixed(2)})`,
          '#fbbf24',
          compact ? -76 : -130,
          -4
        );
        drawJointNode(pNeck, 'Kepala', '#38bdf8', compact ? -62 : -76, -12);
        drawJointNode(
          pShoulder,
          compact ? 'Bahu R' : `Bahu R (${state.shoulderRx.toFixed(2)})`,
          '#34d399',
          22,
          -14
        );
        drawJointNode(
          pElbR,
          compact ? 'Siku R' : `Siku R (${state.elbowRx.toFixed(2)})`,
          '#34d399',
          26,
          6
        );
        drawJointNode(pHandR, 'cangkul_root', '#f472b6', 18, 24);
      }

      // 8. Top HUD Tag Bar (non-overlapping on both desktop and 390px mobile; crisp 3px corners)
      ctx.save();
      ctx.font = compact
        ? '600 10.5px "Plus Jakarta Sans", sans-serif'
        : '600 12px "Plus Jakarta Sans", sans-serif';
      const phaseTitle = compact
        ? state.cycleNumber > 0
          ? `S${state.cycleNumber}/3 · ${state.phaseLabel}`
          : state.phaseLabel
        : state.cycleNumber > 0
        ? `Siklus ${state.cycleNumber}/3 · ${state.phaseLabel}`
        : state.phaseLabel;
      const titleW = ctx.measureText(phaseTitle).width;
      const hudPadX = compact ? 8 : 11;
      const hudH = compact ? 22 : 26;
      ctx.fillStyle = 'rgba(13, 16, 22, 0.82)';
      ctx.beginPath();
      ctx.roundRect(12, 12, titleW + hudPadX * 2, hudH, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fcd34d';
      ctx.fillText(phaseTitle, 12 + hudPadX, compact ? 26.5 : 29);

      if (state.activeSfx) {
        const sfxText = compact ? state.activeSfx.label : `Audio: ${state.activeSfx.label}`;
        const sfxW = ctx.measureText(sfxText).width;
        const boxW = sfxW + hudPadX * 2;
        const rightEdge = width - 12;
        const leftBoxRight = 12 + titleW + hudPadX * 2 + 8;
        const sfxY = rightEdge - boxW < leftBoxRight ? 12 + hudH + 6 : 12;
        const sfxX = rightEdge - boxW < leftBoxRight ? 12 : rightEdge - boxW;
        ctx.fillStyle = 'rgba(13, 16, 22, 0.85)';
        ctx.beginPath();
        ctx.roundRect(sfxX, sfxY, boxW, hudH, 3);
        ctx.fill();
        ctx.strokeStyle =
          state.activeSfx.kind === 'impact'
            ? 'rgba(244, 63, 94, 0.55)'
            : 'rgba(56, 189, 248, 0.55)';
        ctx.stroke();
        ctx.fillStyle = state.activeSfx.kind === 'impact' ? '#fda4af' : '#7dd3fc';
        ctx.fillText(sfxText, sfxX + hudPadX, sfxY + (compact ? 14.5 : 17));
      }
      ctx.restore();

      // 9. Bottom Subtitle Bar (matching 3D scene subtitles)
      if (state.activeSubtitle) {
        ctx.save();
        ctx.font = compact
          ? '500 10.5px "Plus Jakarta Sans", sans-serif'
          : '500 12.5px "Plus Jakarta Sans", sans-serif';
        const maxW = width - 24;
        const text = state.activeSubtitle;
        const measuredW = Math.min(maxW, ctx.measureText(text).width + 24);
        const boxX = (width - measuredW) / 2;
        const boxY = height - (compact ? 34 : 40);
        ctx.fillStyle = 'rgba(13, 16, 22, 0.86)';
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, measuredW, compact ? 24 : 28, 3);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(text, width / 2, boxY + (compact ? 15.5 : 18.5), maxW - 14);
        ctx.restore();
      }

      ctx.restore();
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    return () => ro.disconnect();
  }, [state, showRigOverlay, highlightFocus]);

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-[16/10] rounded-lg overflow-hidden border border-white/10 bg-[#0d1016]"
      data-phase={state.phase}
    >
      <canvas
        ref={canvasRef}
        data-testid="farmer-tutorial-canvas"
        aria-label="Simulasi interaktif animasi petani mencangkul di sawah"
        className="w-full h-full block"
      />
    </div>
  );
};
