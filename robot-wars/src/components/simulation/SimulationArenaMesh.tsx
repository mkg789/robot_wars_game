import type { ArenaConfig } from "../../features/simulation/types/arena.types";
import ArenaEnvironmentMesh from "./ArenaEnvironmentMesh";
import type { ArenaVisualProfile } from "./arenaVisualProfiles";

interface SimulationArenaMeshProps {
  readonly arena: ArenaConfig;
  readonly collidedBarrierIds: readonly string[];
  readonly profile?: ArenaVisualProfile;
}

/**
 * Renders the simulation arena environment (floor, framed polycarbonate walls,
 * interior obstacles, and surrounding facility) from canonical ArenaConfig geometry.
 */
export default function SimulationArenaMesh({
  arena,
  collidedBarrierIds,
  profile,
}: SimulationArenaMeshProps) {
  return (
    <ArenaEnvironmentMesh
      arena={arena}
      collidedBarrierIds={collidedBarrierIds}
      profile={profile}
    />
  );
}
