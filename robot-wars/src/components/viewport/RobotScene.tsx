import {
  ContactShadows,
  Environment,
  Grid,
  Lightformer,
  OrbitControls,
} from "@react-three/drei";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";

import RobotObject from "./RobotObject";
import ComponentManipulationControls from "./ComponentManipulationControls";
import { WireHarnessLayer } from "./WireHarnessLayer";
import {
  getPropellerHubHeight,
  PROPELLER_CCW_COLOR,
  PROPELLER_CW_COLOR,
} from "../../hardware/shared/dronePrimitives";
import {
  computeQuadXMotorLayout,
  isMultirotorFoundation,
  resolveMultirotorFrameConfig,
} from "../../features/robot-builder/logic/multirotorFrame";
import type { ElectricalConnection } from "../../features/electrical/types/electrical.types";
import type { WireDisplayMode } from "../../features/electrical/logic/wireRouting";

import type {
  FoundationConfig,
  MoveAxisConstraint,
  RobotPart,
  TransformMode,
} from "../../features/robot-builder/types/robot.types";

import { useRobotStore } from "../../store/robotStore";
import {
  getMotorShaftMountPosition,
  type MountCandidate,
} from "../../features/robot-builder/logic/mounting";
import { generateMotorMountZones } from "../../features/robot-builder/logic/mountingZones";
import {
  hardwareRegistry,
  useMotorCatalogue,
  useWheelCatalogue,
} from "../../hardware";
import {
  DcGearMotorGraphics,
  WheelBaseGraphics,
} from "../../hardware/shared/graphicsPrimitives";
import {
  getWheelWorldMountTransform,
  resolveWheelMountCandidate,
} from "../../features/robot-builder/logic/wheelMounting";
import {
  applyRingRotationDelta,
  beginComponentDragSession,
  canCommitComponentPlacement,
  computeRingRotationAngleRad,
  evaluateLiveComponentPlacement,
  projectCursorToComponentPosition,
  resolveComponentPlacementProfile,
  resolveImportedFoundationSeatedPosition,
  type ComponentDragSession,
  type LivePlacementEvaluation,
} from "../../features/robot-builder/logic/componentPlacement3D";
import { cmToMeters } from "../../features/robot-builder/logic/units";
import { getPartCylinderDimensions } from "../../features/robot-builder/logic/geometryAdapters";
import {
  getCameraFocusDistance,
  resolveHiddenMountedWheelId,
  type CameraFocusRequest,
} from "../../features/robot-builder/logic/viewportFocus";

const NO_RAYCAST = () => {};

type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

type RobotSceneProps = {
  parts: RobotPart[];
  foundation?: FoundationConfig | null;
  electricalConnections?: readonly ElectricalConnection[];
  selectedElectricalConnectionId?: string | null;
  selectedElectricalPinId?: string | null;
  wireDisplayMode?: WireDisplayMode;
  showOpenPins?: boolean;
  onSelectElectricalConnection?: (connectionId: string | null) => void;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  transformMode: TransformMode;
  moveAxis?: MoveAxisConstraint;
  snapEnabled?: boolean;
  mountCandidate: MountCandidate | null;
  onMountCandidateChange: (candidate: MountCandidate | null) => void;
  onInteractionFinished?: () => void;
  onManipulationActiveChange?: (active: boolean) => void;
  onHoverInteractiveChange?: (hovering: boolean) => void;
  onPlacementBlocked?: (reason: string | null) => void;
  onActiveSurfaceChange?: (surfaceId: string | undefined) => void;
  liveEvaluation?: LivePlacementEvaluation | null;
  cameraFocusRequest: CameraFocusRequest;
};

type CameraTransition = {
  startPosition: Vector3;
  endPosition: Vector3;
  startTarget: Vector3;
  endTarget: Vector3;
  elapsed: number;
};

function CameraFocus({
  request,
  controlsRef,
  cancelSignalRef,
}: {
  request: CameraFocusRequest;
  controlsRef: RefObject<OrbitControlsHandle | null>;
  cancelSignalRef: RefObject<boolean>;
}) {
  const { camera } = useThree();
  const transitionRef = useRef<CameraTransition | null>(null);

  useEffect(() => {
    if (request.key === 0) return;
    const controls = controlsRef.current;
    if (!controls) return;

    cancelSignalRef.current = false;
    const startPosition = camera.position.clone();
    const startTarget = controls.target.clone();
    const direction = request.direction
      ? new Vector3(...request.direction)
      : startPosition.clone().sub(startTarget);
    if (direction.lengthSq() < 0.000001) {
      direction.set(1, 0.8, 1.2);
    }
    direction.normalize();

    const perspectiveCamera =
      camera instanceof PerspectiveCamera ? camera : null;
    const distance = getCameraFocusDistance(
      request.radius,
      perspectiveCamera?.fov ?? 44,
      perspectiveCamera?.aspect ?? 1
    );
    const endTarget = new Vector3(...request.target);
    const endPosition = endTarget.clone().addScaledVector(direction, distance);

    transitionRef.current = {
      startPosition,
      endPosition,
      startTarget,
      endTarget,
      elapsed: 0,
    };
  }, [camera, controlsRef, cancelSignalRef, request]);

  useFrame((_, delta) => {
    const transition = transitionRef.current;
    const controls = controlsRef.current;
    if (!transition || !controls) return;

    if (cancelSignalRef.current) {
      transitionRef.current = null;
      return;
    }

    transition.elapsed += delta;
    const progress = Math.min(1, transition.elapsed / 0.45);
    const easedProgress = progress * progress * (3 - 2 * progress);

    camera.position.lerpVectors(
      transition.startPosition,
      transition.endPosition,
      easedProgress
    );
    controls.target.lerpVectors(
      transition.startTarget,
      transition.endTarget,
      easedProgress
    );
    controls.update();

    if (progress === 1) {
      camera.position.copy(transition.endPosition);
      controls.target.copy(transition.endTarget);
      controls.update();
      transitionRef.current = null;
    }
  });

  return null;
}

function UndersideFloorObserver({
  onFloorVisibleChange,
}: {
  onFloorVisibleChange: (visible: boolean) => void;
}) {
  const { camera } = useThree();
  useFrame(() => {
    const visible = camera.position.y >= 0;
    onFloorVisibleChange(visible);
  });
  return null;
}

export default function RobotScene({
  parts,
  foundation: foundationProp,
  electricalConnections = [],
  selectedElectricalConnectionId = null,
  selectedElectricalPinId = null,
  wireDisplayMode = "realistic",
  showOpenPins = true,
  onSelectElectricalConnection,
  selectedId,
  setSelectedId,
  transformMode,
  moveAxis = "free",
  snapEnabled = true,
  mountCandidate,
  onMountCandidateChange,
  onInteractionFinished,
  onManipulationActiveChange,
  onHoverInteractiveChange,
  onPlacementBlocked,
  onActiveSurfaceChange,
  liveEvaluation,
  cameraFocusRequest,
}: RobotSceneProps) {
  const [orbitEnabled, setOrbitEnabled] = useState(true);
  const [showFloorPlane, setShowFloorPlane] = useState(true);
  const [activeSurfaceId, setActiveSurfaceId] = useState<string | undefined>();
  const [snappedTargetId, setSnappedTargetId] = useState<string | undefined>();
  const [activeRotationAxis, setActiveRotationAxis] = useState<
    "x" | "y" | "z" | null
  >(null);
  const [isDirectDragging, setIsDirectDragging] = useState(false);
  const [suppressChassisCooldown, setSuppressChassisCooldown] = useState(false);

  const cooldownTimerRef = useRef<number | null>(null);
  const activeDragCleanupRef = useRef<(() => void) | null>(null);
  const cancelCameraFocusRef = useRef(false);
  const controlsRef = useRef<OrbitControlsHandle>(null);

  // Reusable math scratchpads to avoid per-pixel allocations during drags
  const dragNdcRef = useRef(new Vector2());
  const dragRaycasterRef = useRef(new Raycaster());
  const dragCamDirRef = useRef(new Vector3());

  const { camera, gl } = useThree();

  useEffect(() => {
    onManipulationActiveChange?.(isDirectDragging || activeRotationAxis !== null);
  }, [onManipulationActiveChange, isDirectDragging, activeRotationAxis]);

  useEffect(() => {
    return () => {
      activeDragCleanupRef.current?.();
      activeDragCleanupRef.current = null;
      if (cooldownTimerRef.current !== null) {
        window.clearTimeout(cooldownTimerRef.current);
      }
    };
  }, []);

  const triggerChassisClickCooldown = () => {
    setSuppressChassisCooldown(true);
    if (cooldownTimerRef.current !== null) {
      window.clearTimeout(cooldownTimerRef.current);
    }
    cooldownTimerRef.current = window.setTimeout(() => {
      setSuppressChassisCooldown(false);
      cooldownTimerRef.current = null;
    }, 160);
  };

  const updatePartTransform = useRobotStore(
    (state) => state.updatePartTransform
  );
  const previewPartTransform = useRobotStore(
    (state) => state.previewPartTransform
  );
  const connections = useRobotStore((state) => state.connections);
  const hiddenPartIds = useRobotStore((state) => state.hiddenPartIds);
  const foundation = useRobotStore((state) => state.foundation);
  const stage = useRobotStore((state) => state.stage);
  const selectedMotorCatalogueId = useRobotStore(
    (state) => state.selectedMotorCatalogueId
  );
  const selectedMountZoneId = useRobotStore(
    (state) => state.selectedMountZoneId
  );
  const selectMountZone = useRobotStore((state) => state.selectMountZone);
  const selectedWheelCatalogueId = useRobotStore(
    (state) => state.selectedWheelCatalogueId
  );
  const selectedWheelMotorId = useRobotStore(
    (state) => state.selectedWheelMotorId
  );
  const selectedWheelDiameterCm = useRobotStore(
    (state) => state.selectedWheelDiameterCm
  );
  const selectedWheelWidthCm = useRobotStore(
    (state) => state.selectedWheelWidthCm
  );
  const selectWheelMotor = useRobotStore((state) => state.selectWheelMotor);

  const selectedManipulablePart = useMemo(() => {
    const candidate = parts.find((part) => part.id === selectedId);
    if (!candidate) return null;
    const profile = resolveComponentPlacementProfile(candidate, connections);
    if (transformMode === "rotate") {
      return profile.isRotatable ? candidate : null;
    }
    return profile.isMovable ? candidate : null;
  }, [parts, selectedId, connections, transformMode]);

  const chassisPart = useMemo(
    () => parts.find((part) => part.id === "foundation-chassis"),
    [parts]
  );

  const livePlacementEvaluation = useMemo(() => {
    if (liveEvaluation !== undefined) return liveEvaluation;
    return selectedManipulablePart
      ? evaluateLiveComponentPlacement({
          part: selectedManipulablePart,
          parts,
          connections,
          foundation,
          activeSurfaceId,
        })
      : null;
  }, [
    liveEvaluation,
    selectedManipulablePart,
    parts,
    connections,
    foundation,
    activeSurfaceId,
  ]);

  const updateSurfaceId = (nextSurfaceId: string | undefined) => {
    setActiveSurfaceId(nextSurfaceId);
    onActiveSurfaceChange?.(nextSurfaceId);
  };

  const commitOrRevertTransform = (params: {
    readonly part: RobotPart;
    readonly nextPos: [number, number, number];
    readonly nextRot: [number, number, number];
    readonly baselinePos: readonly [number, number, number];
    readonly baselineRot: readonly [number, number, number];
    readonly surfaceId?: string;
    readonly checkWheelCandidate?: boolean;
  }) => {
    const {
      part,
      nextPos,
      nextRot,
      baselinePos,
      baselineRot,
      surfaceId,
      checkWheelCandidate = false,
    } = params;
    const latestState = useRobotStore.getState();
    const latestPart = latestState.parts.find((p) => p.id === part.id);
    if (!latestPart) return;

    const finalEval = evaluateLiveComponentPlacement({
      part: latestPart,
      parts: latestState.parts,
      connections: latestState.connections,
      foundation: latestState.foundation,
      activeSurfaceId: surfaceId,
    });

    if (!canCommitComponentPlacement(finalEval)) {
      previewPartTransform(part.id, [...baselinePos], [...baselineRot]);
      onPlacementBlocked?.(finalEval.hardBlockReason ?? finalEval.summary);
      return;
    }

    updatePartTransform(
      part.id,
      nextPos,
      nextRot,
      undefined,
      surfaceId ? { activeSurfaceId: surfaceId } : undefined
    );
    if (checkWheelCandidate && part.type === "Wheel") {
      handleWheelTransformEnd(part.id, nextPos);
    }
  };

  const computePointerRay = (clientX: number, clientY: number) => {
    const rect = gl.domElement.getBoundingClientRect();
    const ndc = dragNdcRef.current.set(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
    const raycaster = dragRaycasterRef.current;
    raycaster.setFromCamera(ndc, camera);
    const camDir = dragCamDirRef.current;
    camera.getWorldDirection(camDir);
    return {
      rayOrigin: [
        raycaster.ray.origin.x,
        raycaster.ray.origin.y,
        raycaster.ray.origin.z,
      ] as [number, number, number],
      rayDirection: [
        raycaster.ray.direction.x,
        raycaster.ray.direction.y,
        raycaster.ray.direction.z,
      ] as [number, number, number],
      cameraDirection: [camDir.x, camDir.y, camDir.z] as [number, number, number],
    };
  };

  const handleComponentDirectPointerDown = (
    part: RobotPart,
    event: ThreeEvent<PointerEvent>
  ) => {
    activeDragCleanupRef.current?.();
    setSelectedId(part.id);
    setOrbitEnabled(false);
    setIsDirectDragging(true);
    onPlacementBlocked?.(null);

    const camDir = dragCamDirRef.current;
    camera.getWorldDirection(camDir);
    let session: ComponentDragSession = beginComponentDragSession({
      part,
      rayOrigin: [
        event.ray.origin.x,
        event.ray.origin.y,
        event.ray.origin.z,
      ],
      rayDirection: [
        event.ray.direction.x,
        event.ray.direction.y,
        event.ray.direction.z,
      ],
      cameraDirection: [camDir.x, camDir.y, camDir.z],
      moveAxis,
      foundation,
      chassisPart,
      structuralParts: parts,
    });

    const cleanup = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      if (activeDragCleanupRef.current === cleanup) {
        activeDragCleanupRef.current = null;
      }
      setIsDirectDragging(false);
      setSnappedTargetId(undefined);
      updateSurfaceId(undefined);
      setOrbitEnabled(true);
    };
    activeDragCleanupRef.current = cleanup;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const storeState = useRobotStore.getState();
      const livePart = storeState.parts.find((p) => p.id === part.id);
      if (!livePart) return;
      const liveChassis = storeState.parts.find(
        (p) => p.id === "foundation-chassis"
      );
      const { rayOrigin, rayDirection, cameraDirection } = computePointerRay(
        moveEvt.clientX,
        moveEvt.clientY
      );
      const projected = projectCursorToComponentPosition({
        session,
        part: livePart,
        rayOrigin,
        rayDirection,
        cameraDirection,
        foundation: storeState.foundation,
        chassisPart: liveChassis,
        parts: storeState.parts,
        snapEnabled: storeState.placementSnapEnabled,
      });
      session = projected.nextSession;
      updateSurfaceId(projected.activeSurfaceId);
      setSnappedTargetId(projected.snappedTargetId);
      previewPartTransform(
        part.id,
        projected.position,
        projected.rotation ?? [...session.baselineRotation]
      );
    };

    const onPointerUp = () => {
      const lastSurfaceId = session.activeSurfaceId;
      cleanup();
      triggerChassisClickCooldown();
      onInteractionFinished?.();
      const latestPart = useRobotStore
        .getState()
        .parts.find((p) => p.id === part.id);
      if (!latestPart) return;
      commitOrRevertTransform({
        part: latestPart,
        nextPos: [...latestPart.position],
        nextRot: [...(latestPart.rotation ?? session.baselineRotation)],
        baselinePos: session.baselinePosition,
        baselineRot: session.baselineRotation,
        surfaceId: lastSurfaceId,
        checkWheelCandidate: true,
      });
    };

    const onKeyDown = (keyEvt: KeyboardEvent) => {
      if (keyEvt.key !== "Escape") return;
      keyEvt.preventDefault();
      cleanup();
      previewPartTransform(
        part.id,
        [...session.baselinePosition],
        [...session.baselineRotation]
      );
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
  };

  const handleStartRotateRing = (
    axis: "x" | "y" | "z",
    event: ThreeEvent<PointerEvent>
  ) => {
    if (!selectedManipulablePart) return;
    activeDragCleanupRef.current?.();
    const targetPart = selectedManipulablePart;
    const targetPartId = targetPart.id;
    const isImportedFoundation =
      targetPartId === "foundation-chassis" && Boolean(targetPart.meshAssetId);
    const basePos: [number, number, number] = [...targetPart.position];
    const baseRot: [number, number, number] = isImportedFoundation
      ? [...(targetPart.meshTransform?.orientationRotation ?? [0, 0, 0])]
      : [...(targetPart.rotation ?? [0, 0, 0])];
    const startAngle =
      computeRingRotationAngleRad({
        center: basePos,
        axis,
        rayOrigin: [
          event.ray.origin.x,
          event.ray.origin.y,
          event.ray.origin.z,
        ],
        rayDirection: [
          event.ray.direction.x,
          event.ray.direction.y,
          event.ray.direction.z,
        ],
        ringOrientation: isImportedFoundation ? baseRot : undefined,
      }) ?? 0;

    setOrbitEnabled(false);
    setActiveRotationAxis(axis);
    onPlacementBlocked?.(null);

    const cleanup = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      if (activeDragCleanupRef.current === cleanup) {
        activeDragCleanupRef.current = null;
      }
      setActiveRotationAxis(null);
      setOrbitEnabled(true);
    };
    activeDragCleanupRef.current = cleanup;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const storeState = useRobotStore.getState();
      const { rayOrigin, rayDirection } = computePointerRay(
        moveEvt.clientX,
        moveEvt.clientY
      );
      const nextAngle = computeRingRotationAngleRad({
        center: basePos,
        axis,
        rayOrigin,
        rayDirection,
        ringOrientation: isImportedFoundation ? baseRot : undefined,
      });
      if (nextAngle === null) return;
      const rawDelta = nextAngle - startAngle;
      const shortestDelta = Math.atan2(
        Math.sin(rawDelta),
        Math.cos(rawDelta)
      );
      const nextRot = applyRingRotationDelta({
        baseRotation: baseRot,
        axis,
        deltaAngleRad: shortestDelta,
        snapEnabled: storeState.placementSnapEnabled,
        intrinsic: isImportedFoundation,
      });
      const livePart = storeState.parts.find((p) => p.id === targetPartId) ?? targetPart;
      const nextPos = isImportedFoundation
        ? resolveImportedFoundationSeatedPosition(
            livePart,
            nextRot,
            storeState.foundation,
            basePos
          )
        : basePos;
      previewPartTransform(targetPartId, nextPos, nextRot);
    };

    const onPointerUp = () => {
      cleanup();
      triggerChassisClickCooldown();
      onInteractionFinished?.();
      const latestPart = useRobotStore
        .getState()
        .parts.find((p) => p.id === targetPartId);
      if (!latestPart) return;
      const latestRot: [number, number, number] = isImportedFoundation
        ? [...(latestPart.meshTransform?.orientationRotation ?? baseRot)]
        : [...(latestPart.rotation ?? baseRot)];
      commitOrRevertTransform({
        part: latestPart,
        nextPos: [...latestPart.position],
        nextRot: latestRot,
        baselinePos: basePos,
        baselineRot: baseRot,
      });
    };

    const onKeyDown = (keyEvt: KeyboardEvent) => {
      if (keyEvt.key !== "Escape") return;
      keyEvt.preventDefault();
      cleanup();
      previewPartTransform(targetPartId, basePos, baseRot);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
  };

  const hiddenPartIdSet = useMemo(
    () => new Set(hiddenPartIds),
    [hiddenPartIds]
  );

  const attachedChildIdSet = useMemo(() => {
    const ids = new Set<string>();
    for (const connection of connections) {
      const target = connection.childId ?? connection.targetId;
      if (target) ids.add(target);
    }
    return ids;
  }, [connections]);

  const wheelMotorIds = useMemo(() => {
    const ids = new Set<string>();
    for (const connection of connections) {
      if (connection.type === "Motor-Wheel") {
        ids.add(connection.parentId);
      }
    }
    return ids;
  }, [connections]);

  const motorZones = useMemo(
    () =>
      stage === "motors" && foundation
        ? generateMotorMountZones(foundation)
        : [],
    [stage, foundation]
  );

  const selectedZone = useMemo(
    () =>
      selectedMountZoneId
        ? motorZones.find((zone) => zone.id === selectedMountZoneId)
        : undefined,
    [motorZones, selectedMountZoneId]
  );

  const occupiedZoneIds = useMemo(() => {
    const ids = new Set<string>();
    for (const part of parts) {
      if (part.type === "Motor" && part.mountingZoneId) {
        ids.add(part.mountingZoneId);
      }
    }
    return ids;
  }, [parts]);

  const motorCatalogue = useMotorCatalogue();
  const wheelCatalogue = useWheelCatalogue();

  const previewMotor = useMemo(
    () => motorCatalogue.find((motor) => motor.id === selectedMotorCatalogueId),
    [motorCatalogue, selectedMotorCatalogueId]
  );
  const previewMotorModule = previewMotor
    ? hardwareRegistry.get(previewMotor.id)
    : undefined;

  const previewWheel = useMemo(
    () => wheelCatalogue.find((wheel) => wheel.id === selectedWheelCatalogueId),
    [wheelCatalogue, selectedWheelCatalogueId]
  );
  const previewWheelModule = previewWheel
    ? hardwareRegistry.get(previewWheel.id)
    : undefined;
  const previewWheelDefinition = previewWheel
    ? {
        ...previewWheel,
        diameter: cmToMeters(selectedWheelDiameterCm),
        width: cmToMeters(selectedWheelWidthCm),
      }
    : undefined;

  const previewMotorPart = parts.find(
    (part) => part.id === selectedWheelMotorId && part.type === "Motor"
  );
  const previewMotorIsVisible = Boolean(
    previewMotorPart && !hiddenPartIdSet.has(previewMotorPart.id)
  );
  const previewWheelTransform =
    previewWheelDefinition && previewMotorPart
      ? getWheelWorldMountTransform(previewMotorPart, previewWheelDefinition)
      : null;

  const assignedPreviewMotorWheel = previewMotorPart
    ? parts.find(
        (part) =>
          part.type === "Wheel" &&
          connections.some(
            (connection) =>
              connection.type === "Motor-Wheel" &&
              connection.parentId === previewMotorPart.id &&
              connection.childId === part.id
          )
      )
    : undefined;
  const assignedWheelDimensions = assignedPreviewMotorWheel
    ? getPartCylinderDimensions(assignedPreviewMotorWheel)
    : null;

  const assignedWheelMatchesDraft = Boolean(
    assignedPreviewMotorWheel &&
      previewWheelDefinition &&
      assignedWheelDimensions &&
      assignedPreviewMotorWheel.wheelCatalogueId === previewWheelDefinition.id &&
      Math.abs(
        assignedWheelDimensions.diameter - previewWheelDefinition.diameter
      ) < 0.000001 &&
      Math.abs(assignedWheelDimensions.width - previewWheelDefinition.width) <
        0.000001
  );
  const previewWheelIsCompatible = Boolean(
    previewWheelDefinition &&
      previewMotorPart?.motorCatalogueId &&
      previewWheelDefinition.compatibleMotorIds.includes(
        previewMotorPart.motorCatalogueId
      )
  );
  const hiddenWheelId = resolveHiddenMountedWheelId({
    stage,
    hasPreviewWheel: Boolean(previewWheelDefinition),
    previewWheelIsCompatible,
    previewMotorIsVisible,
    assignedWheelId: assignedPreviewMotorWheel?.id,
    assignedWheelMatchesDraft,
  });

  const targetY = foundation ? foundation.height * 0.5 : 0.5;
  const hasFoundation = Boolean(foundation);
  const prevHasFoundationRef = useRef<boolean | null>(null);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (prevHasFoundationRef.current === hasFoundation) return;
    prevHasFoundationRef.current = hasFoundation;
    controls.target.set(0, targetY, 0);
    controls.update();
  }, [hasFoundation, targetY]);

  const hasProceduralMembers = useMemo(
    () => parts.some((p) => Boolean(p.foundationMemberRole)),
    [parts]
  );

  const groundScale = Math.max(
    foundation?.length ?? 2,
    foundation?.width ?? 1.5
  );

  const handleWheelTransformEnd = (
    wheelId: string,
    position: [number, number, number]
  ) => {
    const candidate = resolveWheelMountCandidate({
      wheelId,
      position,
      parts,
      connections,
    });
    onMountCandidateChange(candidate);
  };

  return (
    <>
      <hemisphereLight args={["#dce7f1", "#26313c", 0.58]} />
      <ambientLight intensity={0.36} />

      <directionalLight
        position={[5, 8, 6]}
        intensity={1.65}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={0.5}
        shadow-camera-far={25}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.00015}
      />
      <directionalLight position={[-5, 4, -4]} intensity={0.48} />

      {/* Robot Components */}
      {(() => {
        const connectedByPart = new Map<string, string[]>();
        for (const conn of electricalConnections) {
          const srcList = connectedByPart.get(conn.sourcePartId) ?? [];
          if (!srcList.includes(conn.sourceInterfaceId)) {
            srcList.push(conn.sourceInterfaceId);
          }
          connectedByPart.set(conn.sourcePartId, srcList);
          const dstList = connectedByPart.get(conn.targetPartId) ?? [];
          if (!dstList.includes(conn.targetInterfaceId)) {
            dstList.push(conn.targetInterfaceId);
          }
          connectedByPart.set(conn.targetPartId, dstList);
        }
        return parts
          .filter(
            (part) =>
              part.id !== hiddenWheelId && !hiddenPartIdSet.has(part.id)
          )
          .map((part) => (
            <RobotObject
              key={part.id}
              part={part}
              selected={selectedId === part.id}
              highlighted={
                mountCandidate?.motorId === part.id ||
                mountCandidate?.wheelId === part.id ||
                (stage === "wheels" && selectedWheelMotorId === part.id)
              }
              attached={Boolean(
                part.parentAttachmentId || attachedChildIdSet.has(part.id)
              )}
              transformMode={transformMode}
              hasProceduralMembers={hasProceduralMembers}
              foundation={foundationProp ?? foundation}
              connectedInterfaceIds={connectedByPart.get(part.id)}
              onSelect={() => setSelectedId(part.id)}
              onTransformUpdate={(position, rotation, size) =>
                updatePartTransform(part.id, position, rotation, size)
              }
              onTransformStart={() => setOrbitEnabled(false)}
              onTransformEnd={() => {
                triggerChassisClickCooldown();
                onInteractionFinished?.();
                setOrbitEnabled(true);
              }}
              onWheelTransformEnd={(position) =>
                handleWheelTransformEnd(part.id, position)
              }
              onComponentPointerDown={(event) =>
                handleComponentDirectPointerDown(part, event)
              }
              onHoverInteractiveChange={onHoverInteractiveChange}
              suppressChassisClick={
                isDirectDragging ||
                activeRotationAxis !== null ||
                suppressChassisCooldown ||
                (selectedManipulablePart !== null && transformMode === "translate")
              }
            />
          ));
      })()}

      <ComponentManipulationControls
        selectedPart={selectedManipulablePart}
        parts={parts}
        connections={connections}
        chassisPart={chassisPart}
        foundation={foundation}
        transformMode={transformMode}
        moveAxis={moveAxis}
        snapEnabled={snapEnabled}
        liveEvaluation={livePlacementEvaluation}
        activeSurfaceId={activeSurfaceId}
        snappedTargetId={snappedTargetId}
        activeRotationAxis={activeRotationAxis}
        isDragging={isDirectDragging}
        onHoverControlChange={onHoverInteractiveChange}
        onStartRotateRing={handleStartRotateRing}
      />

      {motorZones.map((zone) => {
        const occupied = occupiedZoneIds.has(zone.id);
        const isZoneSelected = selectedMountZoneId === zone.id;
        const baseZoneRadius = foundation
          ? Math.max(
              0.016,
              Math.min(0.065, Math.min(foundation.length, foundation.width) * 0.12)
            )
          : 0.024;
        const zoneRadius = isZoneSelected ? baseZoneRadius * 1.2 : baseZoneRadius;
        const zoneHeight = Math.max(0.006, Math.min(0.02, zoneRadius * 0.35));
        return (
          <group
            key={zone.id}
            position={zone.position}
            rotation={zone.rotation}
            onClick={(event) => {
              event.stopPropagation();
              selectMountZone(zone.id);
            }}
          >
            <mesh>
              <cylinderGeometry
                args={[zoneRadius, zoneRadius, zoneHeight, 24]}
              />
              <meshStandardMaterial
                color={
                  occupied
                    ? "#58889b"
                    : isZoneSelected
                      ? "#c79543"
                      : "#668b75"
                }
                emissive={
                  isZoneSelected ? "#76501d" : occupied ? "#1f3a46" : "#26372d"
                }
                emissiveIntensity={isZoneSelected ? 0.32 : 0.12}
                transparent
                opacity={isZoneSelected ? 0.58 : occupied ? 0.38 : 0.44}
                depthWrite={false}
                roughness={0.48}
              />
            </mesh>
          </group>
        );
      })}

      {stage === "motors" &&
        previewMotor &&
        selectedZone &&
        !occupiedZoneIds.has(selectedZone.id) && (
          <group
            position={selectedZone.position}
            rotation={selectedZone.rotation}
          >
            {previewMotorModule ? (
              <previewMotorModule.Graphics
                size={[
                  previewMotor.dimensions.length,
                  previewMotor.dimensions.height,
                  previewMotor.dimensions.width,
                ]}
                color={previewMotor.color}
                preview
                specs={previewMotorModule.specs}
              />
            ) : (
              <DcGearMotorGraphics
                size={[
                  previewMotor.dimensions.length,
                  previewMotor.dimensions.height,
                  previewMotor.dimensions.width,
                ]}
                housingColor={previewMotor.color}
                preview
              />
            )}
          </group>
        )}

      {stage === "wheels" &&
        parts
          .filter(
            (part) =>
              part.type === "Motor" && !hiddenPartIdSet.has(part.id)
          )
          .map((motor) => (
            <mesh
              key={`wheel-mount:${motor.id}`}
              position={getMotorShaftMountPosition(motor)}
              onClick={(event) => {
                event.stopPropagation();
                selectWheelMotor(motor.id);
              }}
            >
              <sphereGeometry args={[0.09, 20, 20]} />
              <meshStandardMaterial
                color={
                  selectedWheelMotorId === motor.id
                    ? "#fbbf24"
                    : wheelMotorIds.has(motor.id)
                      ? "#22c55e"
                      : "#38bdf8"
                }
                emissive={
                  selectedWheelMotorId === motor.id
                    ? "#f59e0b"
                    : wheelMotorIds.has(motor.id)
                      ? "#14532d"
                      : "#0c4a6e"
                }
                emissiveIntensity={0.75}
              />
            </mesh>
          ))}

      {stage === "wheels" &&
        previewWheelDefinition &&
        previewWheelTransform &&
        !assignedWheelMatchesDraft &&
        previewWheelIsCompatible &&
        previewMotorIsVisible &&
        (!assignedPreviewMotorWheel ||
          !hiddenPartIdSet.has(assignedPreviewMotorWheel.id)) && (
          <group
            position={previewWheelTransform.position}
            rotation={previewWheelTransform.rotation}
          >
            {previewWheelModule ? (
              <previewWheelModule.Graphics
                size={[
                  previewWheelDefinition.width,
                  previewWheelDefinition.diameter,
                  previewWheelDefinition.diameter,
                ]}
                color={previewWheelDefinition.color}
                preview
                specs={previewWheelModule.specs}
              />
            ) : (
              <WheelBaseGraphics
                radius={previewWheelDefinition.diameter / 2}
                width={previewWheelDefinition.width}
                color={previewWheelDefinition.color}
                preview
              />
            )}
          </group>
        )}

      <UndersideFloorObserver
        onFloorVisibleChange={(nextVisible) =>
          setShowFloorPlane((prev) =>
            prev === nextVisible ? prev : nextVisible
          )
        }
      />

      {showFloorPlane && (
        <group>
          <mesh
            position={[0, -0.025, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
            raycast={NO_RAYCAST}
          >
            <planeGeometry args={[100, 100]} />
            <meshStandardMaterial
              color="#0b1118"
              metalness={0.08}
              roughness={0.9}
            />
          </mesh>
          <ContactShadows
            position={[0, -0.014, 0]}
            opacity={0.28}
            scale={groundScale * 3}
            blur={2.2}
            far={3}
            resolution={256}
          />

          <Grid
            position={[0, -0.008, 0]}
            args={[40, 40]}
            cellSize={0.05}
            cellThickness={0.45}
            cellColor="#34404d"
            sectionSize={0.25}
            sectionThickness={0.9}
            sectionColor="#536273"
            fadeDistance={6}
            fadeStrength={0.85}
            infiniteGrid
          />
        </group>
      )}

      <WireHarnessLayer
        parts={parts}
        electricalConnections={electricalConnections}
        foundation={foundationProp ?? foundation}
        displayMode={wireDisplayMode}
        selectedConnectionId={selectedElectricalConnectionId}
        selectedPinId={selectedElectricalPinId}
        showUnconnectedPins={showOpenPins}
        onSelectConnection={onSelectElectricalConnection}
      />

      {(() => {
        const activeFoundation = foundationProp ?? foundation;
        if (!isMultirotorFoundation(activeFoundation)) return null;
        const quadCfg = resolveMultirotorFrameConfig(activeFoundation);
        const slots = computeQuadXMotorLayout(quadCfg);
        const motorPadTopY =
          (quadCfg.includeLandingSkids ? quadCfg.landingSkidHeightM : 0) +
          0.003 +
          quadCfg.armThicknessM * 1.15;
        // Fallback matches 2212 body (0.030) + bearing boss (0.0024) + prop hub half-height.
        const fallbackDiskY =
          motorPadTopY + 0.03 + 0.0024 + getPropellerHubHeight(0.015) * 0.5;
        return (
          <group name="multirotor-prop-sweep-guides">
            {slots.map((slot) => {
              const mountedProp = parts.find((p) => {
                const mod = hardwareRegistry.resolveForPart(p);
                if (!mod?.specs.propellerProfile) return false;
                return Math.hypot(p.position[0] - slot.tipX, p.position[2] - slot.tipZ) < 0.05;
              });
              const hasRealProp = Boolean(mountedProp);
              // Snap ring Y directly to the mounted propeller's blade mid-plane.
              const diskY = mountedProp ? mountedProp.position[1] : fallbackDiskY;
              const ringColor =
                slot.spinDirection === "cw"
                  ? PROPELLER_CW_COLOR
                  : PROPELLER_CCW_COLOR;
              return (
                <group
                  key={slot.id}
                  position={[slot.tipX, diskY, slot.tipZ]}
                  rotation={[-Math.PI / 2, 0, 0]}
                >
                  {!hasRealProp && (
                    <mesh raycast={NO_RAYCAST}>
                      <circleGeometry args={[quadCfg.propClearanceRadiusM, 36]} />
                      <meshBasicMaterial
                        color={ringColor}
                        transparent
                        opacity={0.09}
                        depthWrite={false}
                      />
                    </mesh>
                  )}
                  <mesh raycast={NO_RAYCAST}>
                    <ringGeometry
                      args={[
                        quadCfg.propClearanceRadiusM - 0.0025,
                        quadCfg.propClearanceRadiusM,
                        36,
                      ]}
                    />
                    <meshBasicMaterial
                      color={ringColor}
                      transparent
                      opacity={hasRealProp ? 0.34 : 0.45}
                      depthWrite={false}
                    />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })()}

      <CameraFocus
        request={cameraFocusRequest}
        controlsRef={controlsRef}
        cancelSignalRef={cancelCameraFocusRef}
      />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={orbitEnabled}
        enableDamping
        dampingFactor={0.075}
        minDistance={0.08}
        maxDistance={Math.max(20, cameraFocusRequest.radius * 10)}
        minPolarAngle={0.05}
        maxPolarAngle={Math.PI - 0.08}
        zoomSpeed={0.85}
        onStart={() => {
          cancelCameraFocusRef.current = true;
        }}
      />

      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#e2e8f0"
          position={[0, 6, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[12, 12, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#cbd5e1"
          position={[6, 3, 6]}
          rotation={[0, -Math.PI / 4, 0]}
          scale={[8, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.75}
          color="#94a3b8"
          position={[-6, 2, -6]}
          rotation={[0, (3 * Math.PI) / 4, 0]}
          scale={[8, 4, 1]}
        />
      </Environment>
    </>
  );
}